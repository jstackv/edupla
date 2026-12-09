/**
 * Marks file parser
 * -----------------
 * Reads a marks list in ANY layout — Excel (.xlsx / .xls / .csv), PDF or Word
 * (.docx) — and finds, for every student of the class, the name and the mark
 * next to it. There is no required format: the order of the students does not
 * matter, the columns can be anywhere, and extra text is ignored.
 *
 *   • A student of the class found in the file      → their mark
 *   • A student of the class NOT found in the file  → 0
 *   • A name in the file that matches nobody        → reported ("Names of … not match"),
 *                                                     everyone else is still uploaded
 *   • Any mark above the assessment maximum         → the WHOLE upload is refused
 */
const XLSX = require('xlsx');

/* ── 1. File → records ────────────────────────────────────────────────────
   A record is one row / line of the file: { text, cells[] }. */

const decodeEntities = (s) => s
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
const stripTags = (s) => decodeEntities(s.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

// grid = the cells are real table columns (Excel / Word), so a cell's index identifies its column.
const rec = (cells, grid = false) => {
  const clean = cells.map(c => String(c ?? '').trim());
  return { cells: clean, text: clean.filter(Boolean).join('  '), grid };
};

function excelRecords(buffer) {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const out = [];
  wb.SheetNames.forEach(name => {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: true });
    rows.forEach(r => { const rc = rec(r, true); if (rc.text) out.push(rc); });
    out.push({ cells: [], text: '', break: true });   // sheet boundary
  });
  return out;
}

async function wordRecords(buffer) {
  const mammoth = require('mammoth');
  const { value: html } = await mammoth.convertToHtml({ buffer });
  const out = [];
  const re = /<tr[^>]*>([\s\S]*?)<\/tr>|<p[^>]*>([\s\S]*?)<\/p>|<li[^>]*>([\s\S]*?)<\/li>|<\/table>/g;
  let m;
  while ((m = re.exec(html))) {
    if (m[1] !== undefined) {
      const cells = [...m[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map(c => stripTags(c[1]));
      const rc = rec(cells, true);
      if (rc.text) out.push(rc);
    } else if (m[2] !== undefined || m[3] !== undefined) {
      const t = stripTags(m[2] ?? m[3]);
      if (t) out.push(rec([t]));
    } else {
      out.push({ cells: [], text: '', break: true });   // table boundary
    }
  }
  return out;
}

// Rebuild the visual lines of each PDF page: text items that sit on the same
// baseline form one line, and a wide gap becomes a tab (= a table cell break).
function pageLines(items) {
  const its = items
    .filter(i => i.str && i.str.trim() !== '')
    .map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width || 0 }))
    .sort((a, b) => (b.y - a.y) || (a.x - b.x));
  const lines = [];
  its.forEach(it => {
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.y - it.y) <= 3) last.items.push(it);
    else lines.push({ y: it.y, items: [it] });
  });
  return lines.map(l => {
    l.items.sort((a, b) => a.x - b.x);
    let out = '';
    let prevEnd = null;
    l.items.forEach(it => {
      if (prevEnd != null) out += (it.x - prevEnd > 12) ? '\t' : ' ';
      out += it.s;
      prevEnd = it.x + it.w;
    });
    return out;
  });
}

// pdf.js loads its worker with eval("require")(path), which serverless bundlers (Vercel)
// cannot trace, so the worker file is missing in production and every PDF "fails to open".
// Requiring the worker statically (so it is bundled) and registering it on globalThis makes
// pdf.js use it directly, with no dynamic require.
let pdfjsLib = null;
function loadPdfjs() {
  if (pdfjsLib) return pdfjsLib;
  pdfjsLib = require('pdfjs-dist/legacy/build/pdf.js');
  try {
    globalThis.pdfjsWorker = require('pdfjs-dist/legacy/build/pdf.worker.js');
  } catch (e) {
    console.error('[marksFileParser] could not preload the pdf.js worker:', e.message);
  }
  return pdfjsLib;
}

async function pdfRecords(buffer) {
  let doc;
  try {
    const pdfjs = loadPdfjs();
    // copy into a plain Uint8Array (pdf.js rejects Node Buffers in some versions)
    const data = new Uint8Array(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength));
    doc = await pdfjs.getDocument({ data, useSystemFonts: true, disableFontFace: true, isEvalSupported: false, verbosity: 0 }).promise;
  } catch (e) {
    console.error('[marksFileParser] PDF open failed:', e && e.name, e && e.message);
    const err = new Error(
      e && e.name === 'PasswordException'
        ? 'This PDF is password-protected. Remove the password and upload it again.'
        : e && e.name === 'InvalidPDFException'
          ? 'This PDF is damaged or is not a valid PDF file.'
          : 'This PDF could not be read. Please try again, or upload an Excel or Word file instead.'
    );
    err.status = 400;
    throw err;
  }
  const out = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const tc = await page.getTextContent();
    pageLines(tc.items).forEach(line => {
      const rc = rec(line.split(/\t+/));
      if (rc.text) out.push(rc);
    });
    out.push({ cells: [], text: '', break: true });   // page boundary
  }
  return out;
}

async function fileToRecords(file) {
  const name = (file.originalname || '').toLowerCase();
  const ext = name.includes('.') ? name.split('.').pop() : '';
  if (['xlsx', 'xlsm', 'xls', 'csv'].includes(ext)) return excelRecords(file.buffer);
  if (ext === 'docx') return wordRecords(file.buffer);
  if (ext === 'pdf') return pdfRecords(file.buffer);
  if (ext === 'doc') {
    const err = new Error('Old Word files (.doc) cannot be read. Please save the document as .docx (Word) or PDF and upload it again.');
    err.status = 400;
    throw err;
  }
  const err = new Error('Unsupported file type. Upload an Excel (.xlsx, .xls, .csv), PDF or Word (.docx) file.');
  err.status = 400;
  throw err;
}

/* ── 2. Names ─────────────────────────────────────────────────────────── */

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
const nameTokens = (s) => (norm(s).match(/[A-Z]{2,}/g) || []);

function lev(a, b) {
  if (a === b) return 0;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}
// A name token "matches" a word of the line when equal, or one typo away for longer names.
const sameWord = (a, b) => a === b || (a.length >= 5 && b.length >= 5 && lev(a, b) <= (a.length >= 10 ? 2 : 1));

/* Words that mark headers / titles / footers — a line containing one is never
   treated as an unknown student. */
const NOISE = new Set(('NAME NAMES STUDENT STUDENTS MARKS MARK SCORE SCORES TOTAL AVERAGE OUT OF CLASS ASSESSMENT ASSESSMENTS MODULE TERM DATE MAX MAXIMUM ' +
  'TEACHER SIGNATURE REMARKS REMARK PAGE FORMATIVE INTEGRATED COMPREHENSIVE EXAM EXAMS TEST QUIZ YEAR ACADEMIC SCHOOL LEVEL TRADE PERCENT PERCENTAGE ' +
  'DECISION RANK POSITION SUBJECT COURSE UNIT PASS FAIL STATUS MISSING NUMBER LIST RESULTS RESULT REPORT SHEET TEMPLATE WEIGHT COMPETENT NOT YET ' +
  'GRADE GRADES CREDITS OBTAINED OUT FINAL MID FIRST SECOND THIRD TERMLY MARKING SCHEME CERTIFIED APPROVED SUMMARY HIGHEST LOWEST ENTERED').split(' '));

/* ── 3. Numbers on a line ─────────────────────────────────────────────── */

// Tokens of a record in reading order: words and numbers. "78/100" yields 78 (and
// its denominator is remembered); "85%" is flagged so percentages are not taken as marks.
function tokenize(text) {
  const t = norm(text);
  const re = /(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*(%)?|([A-Z]{2,})/g;
  const out = [];
  let m;
  while ((m = re.exec(t))) {
    if (m[1] !== undefined) out.push({ kind: 'num', v: Number(m[1].replace(',', '.')), den: Number(m[2].replace(',', '.')), idx: m.index });
    else if (m[3] !== undefined) out.push({ kind: 'num', v: Number(m[3].replace(',', '.')), pct: !!m[4], raw: m[3], idx: m.index });
    else out.push({ kind: 'word', w: m[5], idx: m.index });
  }
  return out;
}

// IDs / dates / phone-like numbers are not marks.
const looksLikeId = (n) => n.raw != null && (/^\d{5,}$/.test(n.raw) || (n.raw.includes('.') && n.raw.length > 7));

/* ── 4. Matching ──────────────────────────────────────────────────────── */

function bestStudentFor(tokens, students) {
  const words = tokens.filter(t => t.kind === 'word').map(t => t.w);
  if (!words.length) return null;
  let best = null;
  students.forEach(s => {
    if (!s._tok.length) return;
    const used = new Set();
    let matched = 0;
    s._tok.forEach(st => {
      const j = words.findIndex((w, i) => !used.has(i) && sameWord(st, w));
      if (j !== -1) { used.add(j); matched++; }
    });
    const total = s._tok.length;
    const full = matched === total;
    // A missing middle name is tolerated for longer names, when the line holds almost nothing else.
    const nearly = total >= 3 && matched >= total - 1 && words.length <= matched + 1;
    if (!full && !nearly) return;
    const score = { ratio: matched / total, matched, student: s };
    if (!best || score.ratio > best.ratio || (score.ratio === best.ratio && score.matched > best.matched)) best = score;
  });
  return best;
}

/* The mark on a student's line: the first number after the name (so "Name  78  100  78%"
   reads 78), else the last number before it. A "Marks" column header, when the file
   has one, decides the column instead. */
function pickMark(record, tokens, student, markCol, leadingIsRowNumber, ordinal) {
  if (markCol != null && record.cells.length > markCol) {
    const cell = record.cells[markCol];
    if (cell === '' || cell == null) return { value: null };
    const tk = tokenize(String(cell)).find(t => t.kind === 'num' && !t.pct);
    if (tk) return { value: tk.v };
    return { value: null };
  }
  // Free text (PDF lines): the Nth number after the name, N from the header's order of columns.
  if (ordinal != null && !record.grid) {
    let last = -1;
    tokens.forEach((t, i) => { if (t.kind === 'word' && student._tok.some(st => sameWord(st, t.w))) last = i; });
    const afterNums = tokens.filter((t, i) => i > last && t.kind === 'num' && !t.pct && !looksLikeId(t));
    return { value: afterNums[ordinal] ? afterNums[ordinal].v : null };
  }
  // positions of the words that belong to the student's name
  const lastNameIdx = (() => {
    let last = -1;
    tokens.forEach((t, i) => { if (t.kind === 'word' && student._tok.some(st => sameWord(st, t.w))) last = i; });
    return last;
  })();
  const firstNameIdx = tokens.findIndex(t => t.kind === 'word' && student._tok.some(st => sameWord(st, t.w)));
  const nums = tokens.map((t, i) => ({ t, i })).filter(({ t }) => t.kind === 'num' && !t.pct && !looksLikeId(t));
  const after = nums.filter(({ i }) => i > lastNameIdx);
  if (after.length) return { value: after[0].t.v };
  // numbers before the name; a leading row number (1, 2, 3 …) is not a mark
  let before = nums.filter(({ i }) => i < firstNameIdx);
  // a leading row number is not a mark (unless the file lists the mark first)
  if (before.length > 1 && before[0].i === 0 && Number.isInteger(before[0].t.v)) before = before.slice(1);
  else if (before.length === 1 && before[0].i === 0 && leadingIsRowNumber) before = [];
  if (before.length) return { value: before[before.length - 1].t.v };
  return { value: null };
}

/* ── Marks columns with different maximums ────────────────────────────────
   A file can hold several marks columns (e.g. one out of 100 and another out of 10),
   each with its maximum written in the header: a bare number in the row of the "Names"
   header, or text like "Marks /100", "FA (100)", "Max 100". The column used is the one whose
   maximum equals the maximum of the assessment being uploaded. */
const MARKS_WORD = /^(marks?|score|scores|obtained|marks? obtained|points|result)(\s*\(.*\)|\s*\/.*|\s*out of.*)?$/i;
const NAME_HEADER = /^(names?|students?(\s+names?)?|full\s*names?|learners?|names? of students?)$/i;
const NAME_HEADER_WORDS = new Set(['NAME', 'NAMES', 'STUDENT', 'STUDENTS', 'LEARNER', 'LEARNERS']);
const headerMaxOf = (cell) => {
  const m = String(cell).match(/(?:\/|\(|out of|max(?:imum)?\.?:?)\s*(\d+(?:[.,]\d+)?)/i);
  return m ? Number(m[1].replace(',', '.')) : null;
};

// → { [columnIndex]: maximum } for a header row of a real table (empty when it has none)
function gridMaxima(cells) {
  const nameHdr = cells.some(c => NAME_HEADER.test(c.trim()));
  const found = {};
  let outOf = null;
  let marksIdx = -1;
  cells.forEach((c, i) => {
    const t = String(c).trim();
    if (!t) return;
    if (/^\d+(?:[.,]\d+)?$/.test(t)) { if (nameHdr) found[i] = Number(t.replace(',', '.')); return; }
    const oo = t.match(/^out of\s*(\d+(?:[.,]\d+)?)/i);
    if (oo) { outOf = Number(oo[1].replace(',', '.')); return; }
    if (MARKS_WORD.test(t) && marksIdx === -1) marksIdx = i;
    if (/[A-Za-z]/.test(t)) {
      const hm = headerMaxOf(t);
      if (hm != null && (MARKS_WORD.test(t) || /\bmax/i.test(t) || /^[A-Za-z][A-Za-z .]{1,}\s*[\/(]/.test(t))) found[i] = hm;
    }
  });
  if (outOf != null && marksIdx !== -1 && found[marksIdx] == null) found[marksIdx] = outOf;   // "Marks | Out of 100"
  return found;
}

/* ── 5. The whole job ─────────────────────────────────────────────────── */

/**
 * @param file      multer file ({ buffer, originalname })
 * @param students  [{ _id, name }]  the class roster
 * @param max       the assessment's maximum mark
 * @returns { column: {max, ambiguous, ignored[]}|null, marks: Map(studentId → number|null), found: Set, zeroed: [name], noMark: [name],
 *            unmatched: [{ name, mark }], duplicates: [name], overMax: [{ name, mark }] }
 */
async function parseMarksFile(file, students, max) {
  const records = await fileToRecords(file);
  if (!records.some(r => r.text)) {
    const err = new Error('No readable text was found in this file. If it is a scanned picture, please upload an Excel, Word or text-based PDF file instead.');
    err.status = 400;
    throw err;
  }

  const roster = students.map(s => ({ ...s, _tok: nameTokens(s.name) }));
  const matches = [];            // { record, tokens, student, ctx } in file order
  const unmatched = [];
  const maximaSeen = new Set();  // every marks-column maximum found in headers
  let ambiguous = false;
  const freshCtx = () => ({ colMax: {}, markCol: null, ordinal: null, mismatch: false });
  let ctx = freshCtx();          // per table / sheet / page

  // Choose the column whose maximum equals this assessment's maximum.
  const chooseColumn = (entries, grid) => {
    entries.forEach(([, m]) => maximaSeen.add(m));
    const same = entries.filter(([, m]) => m === max);
    if (same.length) {
      if (same.length > 1) ambiguous = true;
      if (grid) ctx.markCol = same[0][0]; else ctx.ordinal = same[0][0];
      ctx.mismatch = false;
    } else {
      ctx.markCol = null; ctx.ordinal = null; ctx.mismatch = true;
    }
  };

  records.forEach(r => {
    if (r.break) { ctx = freshCtx(); return; }
    const tokens = tokenize(r.text);
    const hit = bestStudentFor(tokens, roster);

    if (hit) { matches.push({ record: r, tokens, student: hit.student, ctx: { ...ctx } }); return; }

    // A header row that states the maximum of each marks column.
    if (r.grid && r.cells.length > 1) {
      const gm = gridMaxima(r.cells);
      const entries = Object.entries(gm).map(([i, m]) => [Number(i), m]);
      if (entries.length) {
        ctx.colMax = { ...ctx.colMax, ...gm };
        chooseColumn(Object.entries(ctx.colMax).map(([i, m]) => [Number(i), m]), true);
        return;
      }
      // a plain "Marks" header just names its column
      const hdr = r.cells.findIndex(c => MARKS_WORD.test(c.trim()));
      if (hdr !== -1) { ctx.markCol = hdr; ctx.mismatch = false; return; }
    }
    // Free-text header line ("Names  M/F  100  10"): the order of its numbers is the order of the columns.
    if (!r.grid && tokens.some(t => t.kind === 'word' && NAME_HEADER_WORDS.has(t.w))) {
      const nums = tokens.filter(t => t.kind === 'num' && !t.pct && !looksLikeId(t));
      if (nums.length) { chooseColumn(nums.map((t, i) => [i, t.v]), false); return; }
    }

    // Not one of ours — does it look like "some name + a mark"? Then report it.
    const words = tokens.filter(t => t.kind === 'word');
    if (words.length < 2 || words.length > 7) return;
    if (words.some(w => NOISE.has(w.w))) return;
    if (r.cells.length === 1 && r.text.length > 60) return;        // a sentence, not a table row
    const nums = tokens.filter(t => t.kind === 'num' && !t.pct && !looksLikeId(t));
    if (!nums.length) return;
    const afterWords = nums.filter(n => n.idx > words[words.length - 1].idx);
    const mk = (afterWords[0] || nums[nums.length - 1]).v;
    if (mk < 0 || mk > Math.max(max * 1.5, max + 20)) return;      // not plausibly a mark
    const label = r.cells.length > 1
      ? (r.cells.find(c => (c.match(/[A-Za-zÀ-ÿ]{2,}/g) || []).length >= 2) || words.map(w => w.w).join(' '))
      : words.map(w => w.w).join(' ');
    unmatched.push({ name: label.replace(/^\s*\d+[.)\s-]*/, '').trim(), mark: mk });
  });

  // Students whose table has marks columns but none out of THIS assessment's maximum are not read.
  const valid = matches.filter(m => !m.ctx.mismatch);
  if (matches.length > 0 && valid.length === 0) {
    const list = [...maximaSeen].sort((a, b) => b - a).map(m => `out of ${m}`).join(', ');
    const err = new Error(`No marks column with a maximum of ${max} was found in this file — its marks columns are ${list}. Upload a file that has a column out of ${max}, or open the assessment that matches this file.`);
    err.status = 400;
    throw err;
  }

  // A lone whole number in front of the name is either the row number (1, 2, 3 …)
  // or the mark itself (when the file lists the mark first). Decide from the whole file:
  // if those numbers simply count up from 1 they are row numbers.
  const lone = valid.map(m => {
    const first = m.tokens.findIndex(t => t.kind === 'word' && m.student._tok.some(st => sameWord(st, t.w)));
    const nums = m.tokens.map((t, i) => ({ t, i })).filter(({ t }) => t.kind === 'num' && !t.pct && !looksLikeId(t));
    const noneAfter = !nums.some(({ i }) => i > first);
    const before = nums.filter(({ i }) => i < first);
    return noneAfter && before.length === 1 && before[0].i === 0 && Number.isInteger(before[0].t.v) ? before[0].t.v : null;
  }).filter(v => v != null);
  const leadingIsRowNumber = lone.length > 0 && lone.every((v, i) => v === i + 1);

  const found = new Map();       // studentId → { mark }
  const duplicates = [];
  const overMax = [];
  valid.forEach(m => {
    const id = String(m.student._id);
    if (found.has(id)) { duplicates.push(m.student.name); return; }   // first occurrence wins
    found.set(id, { mark: pickMark(m.record, m.tokens, m.student, m.ctx.markCol, leadingIsRowNumber, m.ctx.ordinal).value });
  });

  const marks = new Map();
  const zeroed = [];
  const noMark = [];
  roster.forEach(s => {
    const f = found.get(String(s._id));
    if (!f) { marks.set(String(s._id), 0); zeroed.push(s.name); return; }
    if (f.mark == null) { marks.set(String(s._id), 0); noMark.push(s.name); return; }
    if (f.mark < 0 || f.mark > max) overMax.push({ name: s.name, mark: f.mark });
    marks.set(String(s._id), f.mark);
  });

  const otherMaxima = [...maximaSeen].filter(m => m !== max).sort((a, b) => b - a);
  return {
    marks, matched: found.size, zeroed, noMark, unmatched, duplicates: [...new Set(duplicates)], overMax,
    column: maximaSeen.size ? { max, ambiguous, ignored: otherMaxima } : null,   // which marks column was read
  };
}

module.exports = { parseMarksFile, fileToRecords, tokenize, nameTokens };

/**
 * One-time clean-up: round marks that were stored with decimals
 * (e.g. 90.83333333 -> 91, 82.5 -> 83, 82.4 -> 82). New marks are already
 * rounded when they are saved; this only fixes records saved before that.
 *
 *   node migrate_round_marks.js          -> DRY RUN, only lists what would change
 *   node migrate_round_marks.js --apply  -> actually writes the rounded values
 */
require('dotenv').config();
const mongoose = require('mongoose');
const { connectDB, Mark } = require('./models/db');

const APPLY = process.argv.includes('--apply');
const round = (v) => (v == null ? v : Math.round(Number(v)));

async function run() {
  await connectDB();
  const marks = await Mark.find({
    $or: [{ marks: { $ne: null } }, { approved_marks: { $ne: null } }],
  }).lean();

  const ops = [];
  marks.forEach(m => {
    const set = {};
    if (m.marks != null && round(m.marks) !== m.marks) set.marks = round(m.marks);
    if (m.approved_marks != null && round(m.approved_marks) !== m.approved_marks) set.approved_marks = round(m.approved_marks);
    if (Object.keys(set).length) ops.push({ updateOne: { filter: { _id: m._id }, update: { $set: set } } });
  });

  console.log(`${ops.length} of ${marks.length} marks have decimals.`);
  if (!ops.length) return;
  if (!APPLY) { console.log('Dry run — nothing changed. Re-run with --apply to round them.'); return; }
  await Mark.bulkWrite(ops);
  console.log(`✅ Rounded ${ops.length} marks.`);
}

run().then(() => mongoose.disconnect()).catch(err => { console.error(err); process.exit(1); });

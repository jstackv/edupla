/* Copies the built PDFs into the web app (frontend/public/guides/<role>/) and writes the catalogue the
   User Guide page reads (frontend/src/data/userGuides.json).   node sync-to-app.mjs                      */
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)); const root = path.join(here, '../..');
const out = path.join(here, 'out'); const man = JSON.parse(fs.readFileSync(path.join(out, 'manifest.json'), 'utf8'));
const cat = {};
for (const [role, g] of Object.entries(man)) {
  const dir = path.join(root, 'frontend/public/guides', role); fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(path.join(out, g.file), path.join(dir, g.file));
  cat[role] = { ...g, url: `/guides/${role}/${g.file}` };
}
fs.mkdirSync(path.join(root, 'frontend/src/data'), { recursive: true });
fs.writeFileSync(path.join(root, 'frontend/src/data/userGuides.json'), JSON.stringify(cat, null, 2) + '\n');
console.log('synced', Object.keys(cat).join(', '));

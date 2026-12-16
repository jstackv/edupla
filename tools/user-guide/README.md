# EDUPLA user-guide tooling

Builds the PDF guides shown on the **User Guide** page (`/user-guide`) and, optionally, regenerates their screenshots from the real app.

| Output | Where it goes |
|---|---|
| `EDUPLA-Student-User-Guide.pdf`, `…Teacher…`, `…School-Admin…`, `…Super-Admin…`, `EDUPLA-Complete-Handbook.pdf` | `frontend/public/guides/<role>/` |
| catalogue read by the page | `frontend/src/data/userGuides.json` |

## Rebuild the PDFs (needs Node 18+ and Chrome or Edge)

```bash
cd tools/user-guide
npm install                       # puppeteer-core + pdfjs-dist
node build.mjs                    # all guides  (or: node build.mjs student teacher)
node sync-to-app.mjs              # copy PDFs + catalogue into the frontend
```

* **Bookman Old Style.** The PDFs are set in Bookman. If the licensed *Bookman Old Style* files are installed
  (`BOOKOS.TTF`, `BOOKOSI.TTF`, `BOOKOSB.TTF`, `BOOKOSBI.TTF` — on Windows they are in `C:\Windows\Fonts`), they are used
  automatically. Point `BOOKMAN_FONT_DIR` at another folder if needed. Without them the free **URW Bookman** is used
  (`apt install fonts-urw-base35` on Linux). The build prints which font it used.
* **Chrome.** The build finds Chrome/Edge on Windows and macOS. Set `CHROME_PATH` to use another browser.
* Text and layout live in `guides/*.mjs` (one file per role; `handbook.mjs` combines them). Screenshots are in `shots/<role>/<id>.jpg`.

## Regenerate the screenshots (optional)

The screenshots come from the real frontend running against a **fictional demo school** (no real people):

```bash
# 1. a local MongoDB, then:  SEED=1 source up.sh       (seeds the demo school, starts backend + built frontend)
# 2. node shoot.mjs student        # or teacher | admin | superadmin   (recipes in captures/<role>.mjs)
# 3. python3 pack-shots.py         # needs Pillow; writes shots/<role>/<id>.jpg
```

Demo logins (password `Demo@1234`): `student@demo.edupla.rw`, `teacher@demo.edupla.rw`, `admin@demo.edupla.rw`, `superadmin@demo.edupla.rw`.
Each recipe lists the clicks to reach a screen and the numbered arrows/boxes drawn on it (see `lib.mjs › annotate`).

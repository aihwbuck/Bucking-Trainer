# Bucking Trainer (prototype, version 2)

A static training site for hardwood value bucking. The trainee inspects a stem in 3D, marks cuts,
then sees the grade and value of each log, the most valuable pattern, and the difference.

No server, build step or internet connection is needed.

## Open it

- Unzip and double-click `index.html`, or
- run `python3 -m http.server 8000` in this folder and open http://localhost:8000

The 3D view needs WebGL (any current Chrome, Edge, Firefox or Safari). Without it, the scan map
under the viewer still lets you place cuts.

## Share it with a link

Upload the whole folder to any static host: VT CS web space (`~/public_html/`), GitHub Pages,
or Netlify Drop. ARC clusters run compute jobs and do not serve public web pages.

## Using the 3D view

| Action | How |
|---|---|
| Look around | Drag |
| Slide along the stem | Shift + drag, or right-button drag |
| Zoom | The − and + buttons, Ctrl/⌘ + scroll, or pinch |
| See a hidden face | "Roll log" turns the stem a quarter turn |
| Mark a cut | Click the log (snaps to 0.5 ft) |
| Move a cut | Drag its blue tag, or focus it and press ← → (Shift for 1 ft) |
| Remove a cut | The × on the tag, Delete, or "Remove" in the table |

## Files

| Path | Contents |
|---|---|
| `index.html`, `css/app.css` | Page shell and styles (Barlow fonts bundled in `fonts/`, OFL licence) |
| `js/engine.js` | Value engine: Doyle volume, grade rules, sweep deduction, best-pattern search |
| `js/stem3d.js` | 3D stem viewer: taper, sweep, bark, knots, rot, cuts, bucked logs |
| `js/strip.js` | Scan map: defects by face, ruler, cuts and graded logs |
| `js/app.js` | Pages: overview, exercise, result, summary |
| `js/vendor/three.min.js` | three.js r170 (MIT licence), bundled so the site works offline |
| `data/prices.js` | **Sample** grade rules and prices. Replace with the mill's price sheet |
| `data/scenarios.js` | The four stems, field notes and takeaways |

## Limits

- Stems are generated from taper, sweep and defect data; they are not scans of real logs yet.
- Prices are placeholders apart from #1 Saw and #3 Saw.
- Grade rules are simplified to small-end diameter, clear faces and length.

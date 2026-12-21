# jlktomblin.github.io

Personal site of Jonathan Tomblin: Environmental Management co-op (University of Guelph), field agronomy, LiDAR and GIS.

Static, no build step, no libraries. Open `index.html` or serve the folder:

```
python -m http.server 8765
```

One dark obsidian theme. `index.html` holds all the content, the printable resume (`#ledger`) and the head metadata. `robots.txt` and `sitemap.xml` sit at the root.

## CSS (loaded in this order)

- `css/site.css` - base theme, layout, header, resume sheet and the print rules (the resume prints to one page)
- `css/lidar.css`, `css/layers.css`, `css/sensorium.css`, `css/systems.css`, `css/sky.css`, `css/frontier.css`, `css/oaths.css`, `css/hero.css`, `css/tally.css` - one file per section
- `css/plates.css` - pixel-plate photo frames
- `css/atlas.css` - final editorial restyle and the phone layout overrides

## JavaScript (plain IIFEs, loaded in this order)

- `js/core.js` - shared animation loop, motion toggle, portfolio/resume view switch
- `js/geo.js` - hand-traced Southwestern Ontario outline
- `js/angel.js` - the dithered hero and the "I am afraid" sequence
- `js/descent.js` - scroll descent from orbit down to the soil
- `js/lidar.js` - 2.5D LiDAR terrain with D8 flow, ponding and rain
- `js/layers.js` - three data layers on one synthetic field
- `js/sensorium.js` - seven field instruments as turnable line-art plates
- `js/systems.js` - GDD and nitrogen-release bot visualizer, and the data-QA ledger
- `js/orch.js` - multi-model orchestrator diagram
- `js/tally.js` - by-the-numbers count-up
- `js/sky.js` - tools planisphere
- `js/oaths.js` - working principles as line art
- `js/plates.js` - pixel-plate photo rendering in the browser
- `js/frontier.js` - "Not yet surveyed" map

## Tools and assets

- `tools/make_og.py` - renders the share image `assets/og.png` (1200x630, Pillow only): `python tools/make_og.py`
- `tools/` also holds the script that pre-renders the photos in `assets/photos/` into the pixel plates in `assets/plates/`, plus a demo page for it
- `assets/Jonathan_Tomblin_Resume.pdf` - the one-page resume, regenerated from the `#ledger` print sheet

# NYC-SIMULATOR

An interactive map of New York City. The landing view shows the outlines of all
five boroughs. Click a borough to zoom in and reveal the outlines of its
neighborhoods. Use **Back** (or `Esc` / `Backspace`) to return to the previous
view.

![NYC city view](docs/city.png)

## Features

- **City view** — all five boroughs, color-coded and labeled.
- **Borough view** — click any borough to enlarge it and see its neighborhood
  outlines (266 neighborhoods total). Hover any neighborhood for its name.
- **Reversible navigation** — a Back button and breadcrumb (`New York City /
  Manhattan`) let you step back to the city view. Keyboard `Esc`/`Backspace`
  work too.
- **Smooth zoom transitions** between views (D3 geo projection + animated
  transforms).
- **Deep links** — `index.html?borough=Brooklyn` opens straight into a borough.
- **No build step, no server required** — all map data is bundled into
  `data.js`, so you can open `index.html` directly.

## Run it

Just open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Project structure

```
index.html        # markup + script tags
styles.css        # styling
app.js            # D3 map logic (views, zoom, navigation)
data.js           # bundled GeoJSON (window.NYC_DATA) — the only runtime data
build_data.py     # regenerates data.js from the raw files in data/
data/             # raw downloaded GeoJSON (borough + per-borough neighborhoods)
```

## Regenerating the data

The boundary data comes from the [click_that_hood](https://github.com/codeforgermany/click_that_hood)
public dataset. To rebuild `data.js` from the raw files in `data/`:

```bash
python3 build_data.py
```

## Tech

- [D3.js v7](https://d3js.org/) (loaded from CDN) for geo projection,
  GeoJSON rendering, and transitions.
- Vanilla HTML/CSS/JS otherwise.

# Cartography Studio

Open a map file or an ArcGIS layer, click a style, see it on your own data, adjust it, export it. Everything runs in the browser.

> **Independent project.** Not made, sponsored or endorsed by Esri or by John Nelson. Maps, basemaps, layers and published styles load from Esri's servers and keep their own terms.

## Run it

You need Node.js 20 or newer and an internet connection (the ArcGIS map library and basemaps load from Esri).

```powershell
npm install
```

```powershell
npm run dev
```

Then open http://localhost:5173.

## What it does

| Area | Details |
|---|---|
| **Inputs** | Search of public ArcGIS layers and web maps, Living Atlas shelf, your own content after sign-in, ArcGIS item links, shapefile (`.zip`, or loose `.shp` + `.dbf` + `.prj`), GeoJSON, KML, KMZ, GPX, TopoJSON, Esri JSON, CSV with coordinates, ArcGIS Feature/Map service link, GeoJSON link |
| **Studio styles** | 38 templates: 9 for points, 13 for lines, 16 for areas, plus looks from the community. "Preview all on my data" draws every template on your layer |
| **Published styles** | 81 style sets by Esri and John Nelson (5 of them link to ArcGIS Pro only), and a search of every public style on ArcGIS Online. One click applies a symbol |
| **Your styles** | Drop a `.stylx`, `.lyrx`, `.mapx` or look file anywhere. A layer file also brings its classes when the fields match. Kept in your browser |
| **Data methods** | One style, categories, colour, size, colour and size, relationship (bivariate), fade, which is highest, dot density, heatmap, clusters, hexbins |
| **Editing** | Symbol layers, effects and blend modes, labels, 20 backdrops without a key, undo and redo, hold to compare |
| **Export** | PNG, project file, reusable look file, ArcGIS JS web page, ArcGIS Pro `.lyrx` and `.stylx` (beta), new private ArcGIS web map |

Files are read on your computer. They are uploaded only if you save a web map to your own ArcGIS account. If you load a service link, your browser contacts that server. Basemap tiles come from Esri.

## Sign in with ArcGIS (optional)

Public content needs no account. To open your own content or save web maps, set up a client ID once: see [docs/sign-in.md](docs/sign-in.md). The app only ever adds new private items. It never edits, deletes or shares what you have.

## Terms for published styles and layers

This is a summary, not legal advice.

- This project holds only item IDs, titles, credits and links. The styles themselves load live from ArcGIS Online.
- Most of John Nelson's styles are under the Esri Master License Agreement. Each set shows the licence its author states. Some state none.
- Esri asks for credit, and does not allow commercial use of Living Atlas content without its agreement.
- Exported files can contain a published symbol. Its author's terms still apply to that symbol.

## Put it on a website

```powershell
npm run build
```

Copy the contents of `dist` to any static web host. Paths are relative, so a subfolder works. Check Esri's terms for your intended use of the basemaps before you publish.

## Known limits

- **ArcGIS Pro `.lyrx` and `.stylx` are beta.** Their structure is tested, but they have not been opened in ArcGIS Pro. Bloom, blur and shadow effects have no equivalent there, and the export dialog lists what is left out.
- **The JS code export covers the selected layer**, with its style, labels and tiled basemap. It does not include paper textures or the vignette.
- **File geodatabases and GeoPackages** cannot be read. Export to shapefile or GeoJSON first.
- **Large layers.** Lines and areas above 3,000 features lose wobble and taper so the map stays responsive. Tens of thousands of areas draw slowly.
- **Outline offsets** (Coastal Water Lines, for example) are calculated by the map library per zoom step, so ring spacing changes a little as you zoom.
- **Services are copied.** Up to 20,000 features per layer load into the browser, and up to 8 layers per web map.
- **Published symbols.** 3D symbols, font character markers, animation, military dictionaries, text styles, colours and north arrows are left out. Gradients that follow an area's edge become a flat colour. The app says so each time.
- **Font symbols.** Many symbols in Esri's industry styles are built from fonts, which the web map cannot draw. They are left out of the gallery, with a count.
- **Textured styles with many classes** draw slowly. 25 classes on a world map took about 25 seconds.
- **Style files above 80 MB** are too large for a browser. WPA Poster is one.
- **ArcGIS API key.** Optional, for extra basemaps. It is kept in the browser tab only and never written to exports.

## For developers

| Path | Purpose |
|---|---|
| `src/symbology/templates.ts` | The templates. Add one here and it appears in the gallery |
| `src/symbology/cim.ts` | Turns a symbol stack into CIM symbols |
| `src/symbology/renderers.ts` | Combines a style with data: classes, legends, labels |
| `src/map/engine.ts` | Keeps the map in step with the project |
| `src/io/import.ts` | File and service readers |
| `src/io/cim-import.ts` | Cleans ArcGIS symbols and turns them into editable ones. Every opened symbol passes through it |
| `src/io/stylx.ts` | Reads and writes ArcGIS Pro style files |
| `src/esri/` | Catalogue, search, web maps and sign-in |
| `community/` | Looks shared by people. See [CONTRIBUTING.md](CONTRIBUTING.md) |
| `src/export/` | The exports |
| `dev/thumbs.html` | Redraws gallery thumbnails into `public/thumbs` (add `?only=template-id`) |
| `scripts/make-sample.mjs` | Rebuilds the fictional sample island (`npm run sample`) |

Checks: `npm run typecheck` and `npm test`.

Point symbols must not mix vector and picture markers: the renderer then slows down sharply on big layers. `compileSymbol` converts plain shapes to pictures when a stack mixes them.

## Ideas for later

- ArcGIS Pro add-in or Python toolbox that sends a style straight to Pro
- Experience Builder widget with the style gallery
- Vector tile style editor for Esri basemaps
- Update the style of a layer you own, with a backup and undo
- Publish dropped files as hosted layers (uses ArcGIS credits)
- StoryMaps and Instant Apps hand-off from a saved web map
- ArcGIS Hub search, 3D scenes, checks for colour blindness and contrast

## Licence

[Apache 2.0](LICENSE). See [NOTICE](NOTICE) for what it does not cover.

## Credit

The techniques are inspired by John Nelson's posts on the ArcGIS Blog, and each template links to the post behind it. Textures, thumbnails and sample data were made for this project. No Esri or John Nelson artwork is included.

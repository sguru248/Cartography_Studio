# Cartography Studio

A just-for-fun way to explore Esri symbology. Open a map file or an ArcGIS layer, click a style, see it on your own data, adjust it, export it. Everything runs in the browser.

## Credit

**The ideas and the published styles belong to other people. Full credit goes to them.**

- **[John Nelson](https://www.esri.com/arcgis-blog/author/j_nelson)**, cartographer at Esri. His ArcGIS Blog posts inspired this project. The studio templates follow techniques he explains there, and each one links to the post behind it. The styles listed under his name in the gallery are his work.
- **[Esri](https://www.esri.com)**, for ArcGIS Online, ArcGIS Living Atlas of the World, the basemaps, the ArcGIS Maps SDK for JavaScript, and the web and ArcGIS Pro styles listed under its name. Esri UK made Wavy Hatch Fill.
- **City posters:** street data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, tiles by [OpenFreeMap](https://openfreemap.org) in the [OpenMapTiles](https://www.openmaptiles.org/) layout. The idea was inspired by [maptoposter](https://github.com/originalankur/maptoposter). No code, themes or artwork were copied from it.
- **Ridgelines:** heights from [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), built by Mapzen from [many public sources](https://github.com/tilezen/joerd/blob/master/docs/attribution.md). Each map names the agencies for its area. Inspired by [ridge_map](https://github.com/ColCarroll/ridge_map) and [Peak Map](https://github.com/anvaka/peak-map). No code was copied from either.
- **Rivers and basins:** adapted from [HydroATLAS](https://www.hydrosheds.org/hydroatlas) (RiverATLAS and BasinATLAS v1.0), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: joined, simplified, thinned and repacked. Linke, S. and others (2019), Global hydro-environmental sub-basin and river reach characteristics at high spatial resolution, *Scientific Data* 6:283. HydroRIVERS, HydroBASINS and HydroLAKES are linked, never hosted here, and keep their own licences. Inspired by the maps of [Grasshopper Geography](https://www.grasshoppergeography.com). The styles and colours are our own.
- **3D population:** [WorldPop](https://www.worldpop.org), 2020, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Country outlines load live from Esri and are not part of this project. Drawn with [three.js](https://threejs.org). Inspired by the maps people make with [rayshader](https://www.rayshader.com).
- **Data providers and other authors.** Credits for basemaps and layers appear on the map. Styles found through search show their owner.

> **Personal, non-commercial project.** Not made, sponsored or endorsed by Esri or by John Nelson. Esri, ArcGIS, ArcGIS Online, ArcGIS Pro and ArcGIS Living Atlas of the World are trademarks of Esri. If you own something shown here and want it changed or removed, it will be.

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
| **Studio styles** | 38 templates: 9 for points, 13 for lines, 16 for areas, plus 6 extra looks. "Preview all on my data" draws every template on your layer |
| **Published styles** | 81 style sets by Esri and John Nelson (5 of them link to ArcGIS Pro only), and a search of every public style on ArcGIS Online. One click applies a symbol |
| **Your styles** | Drop a `.stylx`, `.lyrx`, `.mapx` or look file anywhere. A layer file also brings its classes when the fields match. Kept in your browser |
| **Data methods** | One style, categories, colour, size, colour and size, relationship (bivariate), fade, which is highest, dot density, heatmap, clusters, hexbins |
| **Editing** | Symbol layers, effects and blend modes, labels, 20 basemaps without a key that stay put when you change styles, undo and redo, hold to compare |
| **City poster** | Any city's streets as a print-ready poster: 12 colour themes, 3 layouts, names in other languages, your own layers on top, A4, A3, social and wallpaper sizes |
| **Ridgelines** | Any mountain, island or region drawn as rows of height lines: 4 looks, line count, height, weight, smoothing, 4 viewing directions, same themes, lettering and page sizes as the city poster |
| **Rivers** | Any country, continent or area in 6 models: river basins, stream order, flow, distance to the sea, one river system (click a river), basin patchwork. 8 colour sets, glow, country cut-outs. Original HydroRIVERS, HydroBASINS and HydroLAKES zips can be dropped in and are read on your computer |
| **3D population** | Towers showing where people live, for a country, a circle or the whole page: square or hexagon towers, height, detail, turn, tilt, light, shadows, 8 colour sets, and an estimate of the people shown |
| **Export** | PNG, project file, reusable look file, ArcGIS JS web page, ArcGIS Pro `.lyrx` and `.stylx` (beta), new private ArcGIS web map |

Files are read on your computer. They are uploaded only if you save a web map to your own ArcGIS account. If you load a service link, your browser contacts that server. Basemap tiles come from Esri. City posters load street tiles from OpenFreeMap, and a place search sends the name you type to OpenStreetMap's Nominatim service. Ridgelines load height tiles from Terrain Tiles on AWS. Rivers load small files that are part of this site. 3D population loads numbers from the WorldPop image service and country outlines from ArcGIS Online.

## Sign in with ArcGIS (optional)

Public content needs no account. To open your own content or save web maps, set up a client ID once: see [docs/sign-in.md](docs/sign-in.md). The app only ever adds new private items. It never edits, deletes or shares what you have.

## Terms for published styles and layers

This is a summary, not legal advice.

- Published styles are not part of this project's code. It holds only their item IDs, titles, credits and links. The styles load live from ArcGIS Online.
- Most of John Nelson's styles are under the Esri Master License Agreement. Each set shows the licence its author states. Some state none.
- Esri asks for credit, and does not allow commercial use of Living Atlas content without its agreement.
- Exported files can contain a published symbol. Its author's terms still apply to that symbol.

## Put it on a website

```powershell
npm run build
```

Copy the contents of `dist` to any static web host. Paths are relative, so a subfolder works. Keep the credits visible, and keep the site free of charge and advertising.

## Known limits

- **Ridgelines.** Heights come from a free public server with no uptime promise. "Leave water blank" also blanks land below sea level, such as the Dead Sea shore.
- **Rivers.** The built-in files hold streams that drain 30 km² or more. In dry regions such as the Gulf the lines show where rain would drain, not permanent rivers. A dropped HydroLAKES file needs a computer with plenty of memory.
- **3D population.** Numbers are WorldPop model estimates for 2020, not a census. The page totals can differ from official figures by a few percent. "Lift small towns" makes small places taller than their share; set it to 0 for true heights.
- **City posters.** Side streets show up to about 24 km across on an A4 page. The download is PNG only. The street and place search services are free and have no uptime promise. Nominatim allows one search a second for the whole site and no suggestions while typing. To switch the search off, set `SEARCH` in `src/poster/places.ts`.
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
| `src/art/` | Map art: page projection, elevation, ridgelines, rivers, population, 3D towers |
| `public/hydro/` | Small river and basin files, made from HydroATLAS |
| `scripts/rivers-*.mjs`, `scripts/basins-pack.mjs` | Make those files from the HydroATLAS downloads |
| `src/ui/art/` | Map art screens and the page they share |
| `src/poster/` | City posters: themes, street style, lettering, place search |
| `src/io/stylx.ts` | Reads and writes ArcGIS Pro style files |
| `src/esri/` | Catalogue, search, web maps and sign-in |
| `community/` | Extra looks made for this project |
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

## Copyright

This is not an open-source project. See [LICENSE](LICENSE) for the project's own code and artwork, and [NOTICE](NOTICE) for what belongs to others.

The textures, thumbnails and sample data were made for this project. No Esri or John Nelson artwork is stored in it.

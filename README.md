# MapCoat

25 map themes for MapLibre with 3D buildings, relief and a globe.

Live map: https://unremarkableusername.github.io/MapCoat/

<table>
<tr><td width="33%" align="center"><img src="docs/linen.png" width="100%" alt="Linen"><br>Linen</td><td width="33%" align="center"><img src="docs/day.png" width="100%" alt="Day"><br>Day</td><td width="33%" align="center"><img src="docs/night.png" width="100%" alt="Night"><br>Night</td></tr>
<tr><td width="33%" align="center"><img src="docs/paper.png" width="100%" alt="Paper"><br>Paper</td><td width="33%" align="center"><img src="docs/graphite.png" width="100%" alt="Graphite"><br>Graphite</td><td width="33%" align="center"><img src="docs/sage.png" width="100%" alt="Sage"><br>Sage</td></tr>
<tr><td width="33%" align="center"><img src="docs/dusk.png" width="100%" alt="Dusk"><br>Dusk</td><td width="33%" align="center"><img src="docs/velvet.png" width="100%" alt="Velvet"><br>Velvet</td><td width="33%" align="center"><img src="docs/oat.png" width="100%" alt="Oat"><br>Oat</td></tr>
<tr><td width="33%" align="center"><img src="docs/fog.png" width="100%" alt="Fog"><br>Fog</td><td width="33%" align="center"><img src="docs/plex.png" width="100%" alt="Plex"><br>Plex</td><td width="33%" align="center"><img src="docs/fjord.png" width="100%" alt="Fjord"><br>Fjord</td></tr>
<tr><td width="33%" align="center"><img src="docs/concrete.png" width="100%" alt="Concrete"><br>Concrete</td><td width="33%" align="center"><img src="docs/atlas.png" width="100%" alt="Atlas"><br>Atlas</td><td width="33%" align="center"><img src="docs/ink.png" width="100%" alt="Ink"><br>Ink</td></tr>
<tr><td width="33%" align="center"><img src="docs/sand.png" width="100%" alt="Sand"><br>Sand</td><td width="33%" align="center"><img src="docs/indigo.png" width="100%" alt="Indigo"><br>Indigo</td><td width="33%" align="center"><img src="docs/blueprint.png" width="100%" alt="Blueprint"><br>Blueprint</td></tr>
<tr><td width="33%" align="center"><img src="docs/treasure.png" width="100%" alt="Treasure"><br>Treasure</td><td width="33%" align="center"><img src="docs/candy.png" width="100%" alt="Candy"><br>Candy</td><td width="33%" align="center"><img src="docs/arcade.png" width="100%" alt="Arcade"><br>Arcade</td></tr>
<tr><td width="33%" align="center"><img src="docs/mars.png" width="100%" alt="Mars"><br>Mars</td><td width="33%" align="center"><img src="docs/winter.png" width="100%" alt="Winter"><br>Winter</td><td width="33%" align="center"><img src="docs/terminal.png" width="100%" alt="Terminal"><br>Terminal</td></tr>
<tr><td width="33%" align="center"><img src="docs/pop.png" width="100%" alt="Pop"><br>Pop</td></tr>
</table>

## Use

```html
<link href="https://unpkg.com/maplibre-gl@5/dist/maplibre-gl.css" rel="stylesheet">
<script src="https://unpkg.com/maplibre-gl@5/dist/maplibre-gl.js"></script>
<div id="map" style="height: 100vh"></div>
<script>
  new maplibregl.Map({
    container: 'map',
    style: 'https://unremarkableusername.github.io/MapCoat/styles/day.json',
  });
</script>
```

Replace `day` with any theme id, the theme name in lower case. The globe needs MapLibre GL JS 5 or later. MapLibre Native loads the same URL and draws the map flat. A self-hosted copy of `site/styles/` needs CORS headers.

## Styles

- `site/styles/`: OpenMapTiles schema. Tiles and fonts from OpenFreeMap, relief from Mapzen Terrain Tiles. `index.json` lists every theme with its id, name, group (`core`, `color` or `fun`), dark flag and swatch colours.
- `site/styles-telegram/`: Shortbread schema, for Telegram's offline maps. Tiles come from `packs://{z}/{x}/{y}` and glyphs from `glyphs://{fontstack}/{range}.pbf`, which the Telegram client serves. No relief.

Both folders hold the same 25 themes:

- Globe projection, with an atmosphere that fades out between z5 and z7.
- 3D buildings from z14.2.
- Vector tiles up to z14, overzoomed above.
- Labels in English where OpenStreetMap has an English name. Street names stay local.
- Street, river and canal names face the screen when the map is tilted, so distant ones stay readable.
- Every label reaches 4.5:1 contrast against what it sits on.
- Noto Sans Regular and Bold.

Each style carries the attribution its sources require.

## Build

```sh
osascript -l JavaScript tools/build-styles.js
```

Run on macOS from the repository root. It rewrites both style folders from `site/themes.js`, the theme tokens, and `site/style.js`, the style builder.

## Credits

Everything except the themes, the live map page and the build code comes from these projects.

| Project | Used for | Licence |
|---|---|---|
| [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js) | Renders the live map | BSD 3-Clause |
| [mapbox-gl-rtl-text](https://github.com/mapbox/mapbox-gl-rtl-text) | Arabic and Hebrew labels on the live map, copy in `site/vendor/` | BSD 2-Clause, Unicode licence for its ICU code |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | Map data | ODbL 1.0 |
| [OpenMapTiles](https://openmaptiles.org) | Tile schema of `styles/` | CC BY 4.0 |
| [OpenFreeMap](https://openfreemap.org) | Tiles and fonts of `styles/` | Data: ODbL 1.0 |
| [Shortbread](https://shortbread-tiles.org) | Tile schema of `styles-telegram/` | CC0 1.0 |
| [VersaTiles](https://versatiles.org) | Shortbread tiles on the live map | Data: ODbL 1.0 |
| [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | Relief in `styles/` | Per source, see [attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) |
| [Noto Sans](https://notofonts.github.io) | Label font | SIL OFL 1.1 |

## License

BSD 2-Clause, see [LICENSE](LICENSE). It covers the themes, the live map page and the build code.

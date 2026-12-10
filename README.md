# MapCoat

19 map themes for MapLibre with 3D buildings, relief and a globe.

Live map: https://unremarkableusername.github.io/MapCoat/

<table>
<tr><td width="33%" align="center"><img src="docs/day.jpg" width="100%" alt="Day"><br>Day</td><td width="33%" align="center"><img src="docs/night.jpg" width="100%" alt="Night"><br>Night</td><td width="33%" align="center"><img src="docs/paper.jpg" width="100%" alt="Paper"><br>Paper</td></tr>
<tr><td width="33%" align="center"><img src="docs/graphite.jpg" width="100%" alt="Graphite"><br>Graphite</td><td width="33%" align="center"><img src="docs/sage.jpg" width="100%" alt="Sage"><br>Sage</td><td width="33%" align="center"><img src="docs/dusk.jpg" width="100%" alt="Dusk"><br>Dusk</td></tr>
<tr><td width="33%" align="center"><img src="docs/plex.jpg" width="100%" alt="Plex"><br>Plex</td><td width="33%" align="center"><img src="docs/fjord.jpg" width="100%" alt="Fjord"><br>Fjord</td><td width="33%" align="center"><img src="docs/concrete.jpg" width="100%" alt="Concrete"><br>Concrete</td></tr>
<tr><td width="33%" align="center"><img src="docs/atlas.jpg" width="100%" alt="Atlas"><br>Atlas</td><td width="33%" align="center"><img src="docs/ink.jpg" width="100%" alt="Ink"><br>Ink</td><td width="33%" align="center"><img src="docs/sand.jpg" width="100%" alt="Sand"><br>Sand</td></tr>
<tr><td width="33%" align="center"><img src="docs/blueprint.jpg" width="100%" alt="Blueprint"><br>Blueprint</td><td width="33%" align="center"><img src="docs/treasure.jpg" width="100%" alt="Treasure"><br>Treasure</td><td width="33%" align="center"><img src="docs/candy.jpg" width="100%" alt="Candy"><br>Candy</td></tr>
<tr><td width="33%" align="center"><img src="docs/arcade.jpg" width="100%" alt="Arcade"><br>Arcade</td><td width="33%" align="center"><img src="docs/mars.jpg" width="100%" alt="Mars"><br>Mars</td><td width="33%" align="center"><img src="docs/winter.jpg" width="100%" alt="Winter"><br>Winter</td></tr>
<tr><td width="33%" align="center"><img src="docs/terminal.jpg" width="100%" alt="Terminal"><br>Terminal</td></tr>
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

Both folders hold the same 19 themes:

- Globe projection, with an atmosphere that fades out between z5 and z7.
- 3D buildings from z14.2.
- Vector tiles up to z14, overzoomed above.
- Labels in English where OpenStreetMap has an English name. Street names stay local.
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

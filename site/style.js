(function (root) {
  const toLin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const toGam = c => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

  function lab(hex) {
    const n = parseInt(hex.slice(1), 16);
    const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255].map(v => toLin(v / 255));
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  }

  function rgbOf([L, a, b]) {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
  }

  function toHex([L, a, b]) {
    L = Math.min(1, Math.max(0, L));
    for (let i = 20; i >= 0; i--) {
      const rgb = rgbOf([L, (a * i) / 20, (b * i) / 20]);
      if (i === 0 || rgb.every(v => v > -1e-4 && v < 1.0001)) {
        return '#' + rgb.map(v => Math.round(toGam(Math.min(1, Math.max(0, v))) * 255).toString(16).padStart(2, '0')).join('');
      }
    }
  }

  const polar = ([L, a, b]) => [L, Math.hypot(a, b), Math.atan2(b, a)];
  const cart = (L, C, h) => [L, C * Math.cos(h), C * Math.sin(h)];
  const deg = d => (d * Math.PI) / 180;

  function tone(hex, { dL = 0, C, hue, cMul = 1 } = {}) {
    const [L, c, h] = polar(lab(hex));
    return toHex(cart(L + dL, C ?? c * cMul, hue == null ? h : deg(hue)));
  }

  function mix(x, y, t) {
    const p = lab(x), q = lab(y);
    return toHex(p.map((v, i) => v + (q[i] - v) * t));
  }

  function rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
  }

  function mixRgb(x, y, t) {
    const rgb = hex => [16, 8, 0].map(s => (parseInt(hex.slice(1), 16) >> s) & 255);
    const q = rgb(y);
    return `#${rgb(x).map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
  }

  function luminance(hex) {
    const n = parseInt(hex.slice(1), 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => v / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  const contrast = (x, y) => (Math.max(luminance(x), luminance(y)) + 0.05) / (Math.min(luminance(x), luminance(y)) + 0.05);

  function palette(t) {
    const dark = lab(t.land)[0] < 0.5;
    const s = dark ? 1 : -1;
    const g = t.green ?? 0.5;
    const away = (d, o = {}) => tone(t.land, { dL: s * d, ...o });
    const waterHue = (polar(lab(t.water))[2] * 180) / Math.PI;
    const space = t.space || toHex(cart(dark ? 0.1 : 0.16, 0.03, deg(waterHue)));
    return {
      dark,
      land: t.land,
      landuse: away(0.012),
      industrial: away(0.024),
      park: away(dark ? 0.03 : 0.04, { C: 0.01 + 0.05 * g, hue: 145 }),
      wood: away(dark ? 0.04 : 0.06, { C: 0.012 + 0.06 * g, hue: 150 }),
      grass: away(0.012, { C: 0.004 + 0.022 * g, hue: 135 }),
      sand: away(0.012, { C: 0.028, hue: 85 }),
      ice: tone(t.land, { dL: dark ? 0.05 : 0.025, C: 0.012, hue: 230 }),
      building: away(dark ? 0.045 : t.buildings === 'print' ? 0.08 : 0.065),
      buildingLine: away(dark ? 0.08 : 0.13),
      buildingTall: away(dark ? 0.1 : 0.03),
      water: t.water,
      waterLabel: tone(t.water, { dL: s * 0.3, cMul: 1.4 }),
      road: t.road,
      major: t.major || t.road,
      casing: dark ? away(-0.012) : away(0.14),
      lowRoad: mix(t.land, t.text, dark ? 0.24 : 0.2),
      path: mix(t.land, t.text, 0.3),
      rail: mix(t.land, t.text, 0.32),
      border: mix(t.land, t.text, 0.42),
      text: t.text,
      text2: mix(t.text, t.land, 0.3),
      text3: mix(t.text, t.land, 0.48),
      halo: t.land,
      accent: t.accent,
      space,
      shade: toHex(cart(0.22, 0.03, polar(lab(t.land))[2])),
      panel: dark ? tone(t.land, { dL: 0.045 }) : mix(t.land, '#ffffff', 0.7),
    };
  }

  const lin = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops];
  const exp = (...stops) => ['interpolate', ['exponential', 1.6], ['zoom'], ...stops];
  const scaled = (k, stops) => stops.map((v, i) => (i % 2 ? +(v * k).toFixed(2) : v));
  const edge = z => (z < 11 ? 0 : z < 13 ? 1 : z < 15 ? 1.6 : z < 17 ? 2.2 : 3);
  const cased = stops => stops.map((v, i) => (i % 2 ? +(v + edge(stops[i - 1])).toFixed(2) : v));

  const LOCAL = ['get', 'name'];
  const geom = (...types) => ['match', ['geometry-type'], types.flatMap(t => [t, 'Multi' + t]), true, false];

  const KINDS = {
    ice: ['glacier'],
    sand: ['sand', 'beach'],
    grass: ['grass', 'grassland', 'meadow', 'heath', 'scrub', 'allotments', 'golf_course', 'park', 'garden', 'recreation_ground', 'village_green'],
    farmland: ['farmland', 'orchard', 'vineyard', 'plant_nursery'],
    wetland: ['swamp', 'bog', 'string_bog', 'marsh', 'wet_meadow', 'reedbed'],
    wood: ['forest'],
    path: ['path', 'footway', 'cycleway', 'steps', 'bridleway', 'pedestrian'],
    minor: ['unclassified', 'residential', 'living_street'],
    ...Object.fromEntries(['motorway', 'trunk', 'primary', 'secondary', 'tertiary'].map(c => [c, [c, c + '_link']])),
    rail: ['rail', 'narrow_gauge', 'preserved', 'funicular'],
    transit: ['subway', 'light_rail', 'monorail', 'tram'],
    city: ['capital', 'state_capital', 'city'],
  };
  const SB_LATE = ['grass', 'garden', 'playground', 'recreation_ground', 'village_green', 'allotments'];
  const SB_LAYERS = { landcover: 'land', landuse: 'land', water: 'water_polygons', waterway: 'water_lines', aeroway: 'streets',
    building: 'buildings', transportation: 'streets', boundary: 'boundaries', transportation_name: 'street_labels',
    water_name: 'water_polygons_labels', poi: 'pois', place: 'place_labels' };
  const SB_BY_ID = { ice: 'water_polygons', reserve: null, 'waterway-label': 'water_lines_labels', 'water-label-line': null,
    'place-state': 'boundary_labels', 'place-country': 'boundary_labels', 'poi-station': 'public_transport' };
  const POI_PRIORITY = [
    [1, { tourism: ['attraction', 'museum', 'zoo', 'theme_park', 'aquarium'], historic: ['castle', 'monument'], amenity: ['hospital', 'townhall', 'university'] }],
    [2, { amenity: ['theatre', 'place_of_worship', 'college'], tourism: ['gallery', 'viewpoint'], leisure: ['stadium'] }],
    [3, { amenity: ['library', 'cinema', 'arts_centre', 'school'], shop: ['mall', 'department_store'], historic: ['memorial'] }],
    [4, { amenity: ['marketplace'], tourism: ['hotel'], leisure: ['sports_centre'] }],
    [5, { amenity: ['restaurant', 'cafe', 'bar', 'pub'] }],
    [6, { amenity: ['fast_food', 'pharmacy', 'bank', 'post_office'], shop: ['supermarket'] }],
  ];
  const poiPriority = ['case', ...POI_PRIORITY.flatMap(([n, keys]) =>
    [['any', ...Object.entries(keys).map(([k, v]) => ['match', ['get', k], v, true, false])], n]), 99];

  function build(t, o = {}) {
    const me = o.me;
    const sb = o.schema === 'shortbread';
    const cls = ['get', sb ? 'kind' : 'class'];
    const isClass = list => ['match', cls, sb ? [...new Set(list.flatMap(c => KINDS[c] || [c]))] : list, true, false];
    const isOne = c => (sb ? isClass([c]) : ['==', cls, c]);
    const early = f => (sb ? ['all', f, ['any', ['>=', ['zoom'], 13], ['!', ['match', cls, SB_LATE, true, false]]]] : f);
    const tunnel = sb ? ['==', ['get', 'tunnel'], true] : ['==', ['get', 'brunnel'], 'tunnel'];
    const notTunnel = sb ? ['!=', ['get', 'tunnel'], true] : ['!=', ['get', 'brunnel'], 'tunnel'];
    const NAME = ['coalesce', ['get', `name${sb ? '_' : ':'}${o.lang || 'en'}`], ['get', 'name']];
    const p = Object.assign(palette(t), t.palette || {});
    p.buildingEdge ??= mix(p.buildingLine, p.text, 0.7);
    p.iceGlobe ??= t.palette && t.palette.ice ? p.ice : tone(t.land, { dL: p.dark ? 0.12 : 0.02, C: p.dark ? 0.025 : 0.035, hue: 230 });
  const onRoad = c => contrast(c, p.road);
  const deep = tone(p.text, { dL: luminance(p.road) > 0.18 ? -0.12 : 0.12 });
  p.roadInk ??= [p.text2, p.text, p.land, deep].find(c => onRoad(c) >= 4.5)
    || [p.text, p.land, deep].reduce((x, y) => (onRoad(y) > onRoad(x) ? y : x));
  if (contrast(p.text3, p.land) < 4.5 && contrast(p.text, p.land) >= 4.5) {
    let k = 1;
    while (k < 100 && contrast(mix(p.text3, p.text, k / 100), p.land) < 4.5) k++;
    p.text3 = mix(p.text3, p.text, k / 100);
  }
  if (contrast(p.waterLabel, p.water) < 4.5) {
    const dir = luminance(p.water) > 0.179 ? -1 : 1;
    let k = 1;
    while (k < 100 && contrast(tone(p.waterLabel, { dL: dir * k / 100 }), p.water) < 4.5) k++;
    p.waterLabel = tone(p.waterLabel, { dL: dir * k / 100 });
  }
    const f = t.font || {};
    const R = [f.text || 'Noto Sans Regular'], B = [f.strong || 'Noto Sans Bold'];
    const k = t.roadScale ?? 1;
    const relief = t.relief ?? 0.5;
    const glass = t.buildings === 'line';
    const poiRank = Math.round(1 + (t.density ?? 0.5) * 10);
    const halo = { 'text-halo-color': rgba(p.halo, 0.9), 'text-halo-width': 1.2, 'text-halo-blur': 0.4 };
    const omt = { source: 'omt' };
    const layers = [];
    const add = l => {
      if (sb && l.source === 'omt') {
        const layer = l.id in SB_BY_ID ? SB_BY_ID[l.id] : SB_LAYERS[l['source-layer']];
        if (!layer) return;
        l = { ...l, source: 'shortbread', 'source-layer': layer };
      }
      layers.push(l);
    };

    add({ id: 'land', type: 'background', paint: { 'background-color': p.land } });

    add({ id: 'ice', type: 'fill', ...omt, 'source-layer': 'landcover', filter: isOne('ice'), paint: { 'fill-color': lin(5, p.iceGlobe, 7, p.ice) } });
    add({ id: 'sand', type: 'fill', ...omt, 'source-layer': 'landcover', filter: isOne('sand'), paint: { 'fill-color': p.sand } });
    add({ id: 'grass', type: 'fill', ...omt, 'source-layer': 'landcover', filter: early(isClass(['grass', 'farmland', 'wetland'])),
      paint: { 'fill-color': p.grass, 'fill-opacity': lin(4, 0.5, 10, 0.85) } });
    add({ id: 'wood', type: 'fill', ...omt, 'source-layer': 'landcover', filter: isOne('wood'),
      paint: { 'fill-color': p.wood, 'fill-opacity': lin(4, 0.6, 12, 1) } });

    add({ id: 'residential', type: 'fill', ...omt, 'source-layer': 'landuse', minzoom: 9,
      filter: isClass(['residential', 'suburb', 'quarter', 'neighbourhood']),
      paint: { 'fill-color': p.landuse, 'fill-opacity': lin(9, 0, 11, 1) } });
    add({ id: 'industrial', type: 'fill', ...omt, 'source-layer': 'landuse', minzoom: 10,
      filter: isClass(['industrial', 'commercial', 'retail', 'railway', 'garages']),
      paint: { 'fill-color': p.industrial, 'fill-opacity': lin(10, 0, 12, 1) } });
    add({ id: 'landuse-green', type: 'fill', ...omt, 'source-layer': 'landuse', minzoom: 11,
      filter: early(isClass(['cemetery', 'pitch', 'playground', 'zoo', 'theme_park', 'stadium'])),
      paint: { 'fill-color': p.park, 'fill-opacity': 0.8 } });
    const parks = ['park', 'garden', 'recreation_ground', 'village_green'];
    add({ id: 'park', type: 'fill', ...omt, 'source-layer': 'landcover',
      filter: sb ? early(isClass(parks)) : ['all', ['==', cls, 'grass'], ['match', ['get', 'subclass'], parks, true, false]],
      paint: { 'fill-color': p.park } });
    add({ id: 'reserve', type: 'fill', ...omt, 'source-layer': 'park', filter: isClass(['national_park', 'nature_reserve']),
      paint: { 'fill-color': p.park, 'fill-opacity': lin(4, 0.3, 10, 0.6) } });

    if (relief > 0) {
      const globe = (z0, z6) => lin(4, z0, 6, z6);
      add({ id: 'relief', type: 'hillshade', source: 'dem', paint: {
        'hillshade-exaggeration': lin(4, Math.min(1, (p.dark ? 0.55 : 0.35) + 0.9 * relief), 6, 0.61 * relief, 10, 0.55 * relief, 15, 0.15 * relief),
        'hillshade-shadow-color': globe(p.dark ? rgba('#000000', 0.7) : rgba(p.shade, 0.6), rgba(p.shade, p.dark ? 0.55 : 0.45)),
        'hillshade-highlight-color': globe(p.dark ? rgba(p.text, 0.4) : rgba('#ffffff', 0.5), rgba('#ffffff', p.dark ? 0.03 : 0.4)),
        'hillshade-accent-color': rgba(p.shade, 0),
        'hillshade-illumination-anchor': 'viewport',
      } });
    }

    const waterArea = ['step', ['zoom'], ...[6, 7, 8, 9, 10, 11].flatMap(z => [z, Math.round(16 * (40075016.686 / 512) ** 2 / 4 ** z)]).slice(1), 12, 0];
    if (sb) add({ id: 'ocean', type: 'fill', source: 'shortbread', 'source-layer': 'ocean', paint: { 'fill-color': p.water } });
    add({ id: 'water', type: 'fill', ...omt, 'source-layer': 'water', filter: sb ? ['all', ['!=', cls, 'glacier'], ['any', ['!', ['has', 'way_area']], ['>=', ['get', 'way_area'], waterArea]]] : notTunnel,
      paint: { 'fill-color': p.water } });
    add({ id: 'waterway', type: 'line', ...omt, 'source-layer': 'waterway', filter: notTunnel,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': p.water, 'line-width': exp(8, 0.5, 13, 1.4, 18, 6) } });

    add({ id: 'runway', type: 'line', ...omt, 'source-layer': 'aeroway', minzoom: 11,
      filter: ['all', geom('LineString'), isClass(['runway', 'taxiway'])],
      paint: { 'line-color': p.industrial, 'line-width': exp(11, ['match', cls, 'runway', 2, 0.5], 17, ['match', cls, 'runway', 40, 10]) } });

    add({ id: 'building', type: 'fill', ...omt, 'source-layer': 'building', minzoom: 13,
      paint: {
        'fill-color': p.building,
        'fill-opacity': glass ? lin(13, 0, 14, 1) : lin(13, 0, 14, 1, 14.8, 1, 15, 0),
        'fill-outline-color': t.edges ? p.building : lin(14, p.building, 16, p.buildingLine),
      } });
    if (glass) {
      add({ id: 'building-line', type: 'line', ...omt, 'source-layer': 'building', minzoom: t.edges ? 13.6 : 14,
        paint: { 'line-color': p.buildingLine, 'line-width': lin(14, 0.4, 17, 1.2),
          'line-opacity': t.edges ? lin(13.6, 0, 14.2, 1, 14.8, 0) : lin(14, 0, 15, 1) } });
    }

    const roads = [
      { id: 'path', classes: ['path', 'track'], min: 14, w: [14, 0.6, 16, 1, 18, 2], dash: true },
      { id: 'minor', classes: ['minor', 'service', 'busway'], min: 12, w: [12, 0.4, 14, 1.6, 16, 5, 18, 13], service: true },
      { id: 'secondary', classes: ['secondary', 'tertiary'], min: 9, w: [9, 0.3, 12, 1, 14, 3.2, 16, 8, 18, 20], low: [9, 11, 12.5] },
      { id: 'primary', classes: ['primary'], min: 7, w: [7, 0.4, 10, 1, 12, 2, 14, 4.5, 16, 10, 18, 26], low: [7, 10.5, 12] },
      { id: 'motorway', classes: ['motorway', 'trunk'], min: 5, w: [5, 0.5, 9, 1.2, 12, 2.6, 14, 5, 16, 12, 18, 30], low: [5, 10, 12], major: true },
    ];
    const roadFilter = r => ['all', geom('LineString'), isClass(r.classes)];
    const SERVICE = 0.6;
    const narrow = ['match', cls, 'service', SERVICE, 1];
    const width = (r, stops) => exp(...stops.map((v, i) => (i % 2 && r.service ? ['*', v, narrow] : v)));
    const fadeTunnel = ['case', tunnel, 0.45, 1];
    const casedRoads = roads.filter(r => !r.dash && !p.dark && (t.outline || !r.service));

    for (const r of casedRoads) {
      add({ id: r.id + '-casing', type: 'line', ...omt, 'source-layer': 'transportation', minzoom: Math.max(r.min, 11), filter: roadFilter(r),
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': p.casing, 'line-opacity': fadeTunnel, 'line-width': width(r, cased(scaled(k, r.w))) } });
    }

    add({ id: 'rail', type: 'line', ...omt, 'source-layer': 'transportation', minzoom: 10,
      filter: ['all', isClass(['rail', 'transit']), notTunnel, ...(sb ? [['any', ['>=', ['zoom'], 13], ['!', ['has', 'service']]]] : [])],
      paint: { 'line-color': p.rail, 'line-width': lin(10, 0.4, 16, 1.2) } });

    if (t.glow) {
      for (const r of roads.filter(r => r.low)) {
        add({ id: r.id + '-glow', type: 'line', ...omt, 'source-layer': 'transportation', minzoom: r.min, filter: roadFilter(r),
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': p.glow || p.major, 'line-opacity': 0.4 * t.glow,
            'line-width': exp(...scaled(k * 5, r.w)), 'line-blur': exp(...scaled(k * 3, r.w)) } });
      }
    }

    const fills = roads.flatMap(r => (!r.service ? [r] : t.dashed ? [{ ...r, id: r.id + '-dashed' }] : [
      { ...r, id: 'service', classes: ['service'], service: false, w: scaled(SERVICE, r.w) },
      { ...r, classes: r.classes.filter(c => c !== 'service'), service: false },
    ]));
    for (const r of fills) {
      const fill = r.major ? p.major : r.dash ? p.path : p.road;
      const dashed = r.dash || r.id.endsWith('-dashed');
      const color = r.low ? lin(r.low[0], p.lowRoad, r.low[1], p.lowRoad, r.low[2], fill) : fill;
      add({ id: r.id, type: 'line', ...omt, 'source-layer': 'transportation', minzoom: r.min, filter: roadFilter(r),
        layout: { 'line-cap': dashed ? 'butt' : 'round', 'line-join': 'round' },
        paint: Object.assign(
          { 'line-color': color, 'line-opacity': fadeTunnel, 'line-width': width(r, scaled(k, r.w)) },
          dashed ? { 'line-dasharray': r.dash ? [1.5, 1.5] : [3, 2] } : {},
        ) });
    }

    add({ id: 'border-state', type: 'line', ...omt, 'source-layer': 'boundary', minzoom: 3,
      filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], sb ? true : 1]],
      paint: { 'line-color': mix(p.land, p.text, 0.25), 'line-width': lin(3, 0.4, 10, 1), 'line-dasharray': [2, 2] } });
    add({ id: 'border-country', type: 'line', ...omt, 'source-layer': 'boundary',
      filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], sb ? true : 1]],
      layout: { 'line-join': 'round' },
      paint: { 'line-color': p.border, 'line-width': lin(1, 0.6, 5, 1, 10, 1.6) } });

    const glassOpacity = t.glassOpacity ?? 0.35;
    add({ id: 'building-3d', type: 'fill-extrusion', ...omt, 'source-layer': 'building', minzoom: 14.2,
      filter: ['!=', ['get', 'hide_3d'], true],
      paint: {
        'fill-extrusion-color': glass ? mixRgb(p.land, p.buildingGlass || mix(p.buildingLine, p.text, 0.4), 0.35 / glassOpacity) : t.buildings === 'print' ? p.building : mix(p.building, p.buildingTall, 0.25),
        'fill-extrusion-height': ['coalesce', ['get', sb ? 'height' : 'render_height'], 6],
        'fill-extrusion-base': ['coalesce', ['get', sb ? 'min_height' : 'render_min_height'], 0],
        'fill-extrusion-opacity': lin(14.2, 0, 14.8, glass ? glassOpacity : 1),
        'fill-extrusion-vertical-gradient': true,
      } });

    add({ id: 'waterway-label', type: 'symbol', ...omt, 'source-layer': 'waterway', minzoom: 13,
      layout: { 'symbol-placement': 'line', 'text-pitch-alignment': 'viewport', 'text-field': NAME, 'text-font': R, 'text-size': 12, 'text-letter-spacing': 0.15 },
      paint: { 'text-color': p.waterLabel } });
    const notes = sb ? [] : Object.entries(t.note || {}).filter(([c]) => c !== 'me');
    const isClassOf = c => (c === 'ocean'
      ? ['any', ['==', cls, 'ocean'], ['all', ['==', cls, 'sea'], ['in', 'Ocean', ['to-string', NAME]]]]
      : ['==', cls, c]);
    const waterName = notes.length
      ? ['case', ...notes.flatMap(([c, s]) => [isClassOf(c), ['format', NAME, {}, '\n' + s.replace(/ /g, '\u00a0'), { 'font-scale': 0.8 }]]), NAME]
      : NAME;
    const labelArea = ['step', ['zoom'], ...[6, 7, 8, 9, 10, 11, 12, 13].flatMap(z => [z, Math.round(1600 * (40075016.686 / 512) ** 2 / 4 ** z)]).slice(1), 14, 0];
    add({ id: 'water-label', type: 'symbol', ...omt, 'source-layer': 'water_name',
      filter: sb ? ['all', geom('Point'), ['!=', cls, 'glacier'], ['>=', ['coalesce', ['get', 'way_area'], 0], labelArea]] : geom('Point'),
      layout: {
        'text-field': waterName, 'text-font': R, 'text-max-width': 7,
        'text-size': ['match', cls, 'ocean', 15, 'sea', 13, 12],
        'text-letter-spacing': ['match', cls, ['ocean', 'sea'], 0.25, 0.12],
      },
      paint: { 'text-color': p.waterLabel } });
    add({ id: 'water-label-line', type: 'symbol', ...omt, 'source-layer': 'water_name',
      filter: geom('LineString'),
      layout: { 'symbol-placement': 'line', 'text-pitch-alignment': 'viewport', 'text-field': NAME, 'text-font': R, 'text-size': 12, 'text-letter-spacing': 0.15 },
      paint: { 'text-color': p.waterLabel } });

    add({ id: 'road-label', type: 'symbol', ...omt, 'source-layer': 'transportation_name', minzoom: 13,
      filter: isClass(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor']),
      layout: {
        'symbol-placement': 'line', 'text-pitch-alignment': 'viewport', 'text-field': LOCAL, 'text-font': R, 'text-size': lin(13, 10, 18, 14),
        'text-max-angle': 30, 'symbol-spacing': 320, 'text-padding': 2,
      },
      paint: { 'text-color': p.roadInk, 'text-halo-color': rgba(p.road, 0.95), 'text-halo-width': lin(13, 1.8, 17, 2.4) } });

    const poi = (id, minzoom, filter) => add({ id, type: 'symbol', ...omt, 'source-layer': 'poi', minzoom, filter,
      layout: {
        'text-field': NAME, 'text-font': R, 'text-size': 11, 'text-max-width': 8,
        'symbol-sort-key': rank, 'text-padding': 4,
      },
      paint: { 'text-color': p.parkLabel ? ['match', sb ? ['get', 'leisure'] : cls, ['park', 'garden'], p.parkLabel, p.text3] : p.text3, ...halo } });
    const rank = sb ? poiPriority : ['coalesce', ['get', 'rank'], 99];
    const near = ['all', ['>=', ['zoom'], 16], ['<=', rank, sb ? poiRank - 3 : poiRank]];
    poi('poi', 15, sb ? near : ['any', ['==', cls, 'railway'], near]);
    if (sb) poi('poi-station', 15, isClass(['station', 'halt', 'tram_stop']));

    const place = (id, classes, o) => add({ id, type: 'symbol', ...omt, 'source-layer': 'place',
      minzoom: o.min, maxzoom: o.max,
      filter: sb && o.admin ? ['==', ['get', 'admin_level'], o.admin]
        : sb && o.late ? ['all', isClass(classes), ['any', ['>=', ['zoom'], 14], ['!', isClass(o.late)]]] : isClass(classes),
      layout: Object.assign({
        'text-field': NAME, 'text-font': o.font || R, 'text-size': o.size, 'text-max-width': 8,
        'symbol-sort-key': sb ? ['-', ['coalesce', ['get', o.admin ? 'way_area' : 'population'], 0]] : ['coalesce', ['get', 'rank'], 99],
      }, o.caps ? { 'text-transform': 'uppercase', 'text-letter-spacing': o.caps } : {}),
      paint: { 'text-color': o.color, ...halo } });

    place('place-quarter', ['suburb', 'quarter', 'neighbourhood'], { late: ['quarter', 'neighbourhood'], min: 12, max: 16, size: lin(12, 10, 15, 12), caps: 0.12, color: p.text3 });
    place('place-village', ['village', 'hamlet'], { min: 11, max: 16, size: 12, color: p.text2 });
    place('place-town', ['town'], { min: 8, max: 15, size: lin(8, 11, 12, 14), caps: t.caps, color: p.placeInk ?? p.text });
    place('place-city', ['city'], { min: 3, max: 14, size: lin(3, 11, 6, 13, 9, 15, 12, 19), font: B, caps: t.caps, color: p.placeInk ?? p.text });
    place('place-state', ['state'], { min: 4, max: 7, size: 10, caps: 0.15, color: p.text3, admin: 4 });
    place('place-country', ['country'], { min: 1, max: 7, size: lin(1, 10, 4, 12, 6, 14), caps: 0.18, color: p.text2, admin: 2 });

    if (me) {
      add({ id: 'me-pulse', type: 'circle', source: 'me', minzoom: 9, paint: {
        'circle-color': p.accent, 'circle-radius': 18, 'circle-opacity': 0.18,
        'circle-radius-transition': { duration: 0, delay: 0 }, 'circle-opacity-transition': { duration: 0, delay: 0 },
      } });
      add({ id: 'me-shadow', type: 'circle', source: 'me', minzoom: 9, paint: { 'circle-color': '#000000', 'circle-opacity': 0.2, 'circle-radius': 10, 'circle-blur': 0.8 } });
      add({ id: 'me', type: 'circle', source: 'me', minzoom: 9, paint: {
        'circle-color': p.accent, 'circle-radius': 7, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 3,
      } });
      if (t.note?.me) {
        add({ id: 'me-note', type: 'symbol', source: 'me', minzoom: 9,
          layout: { 'text-field': t.note.me, 'text-font': B, 'text-size': 11, 'text-letter-spacing': 0.1, 'text-anchor': 'bottom',
            'text-offset': [0, -1.1], 'text-allow-overlap': true, 'text-ignore-placement': true },
          paint: { 'text-color': p.accent, 'text-halo-color': rgba(p.land, 0.9), 'text-halo-width': 1.2 } });
      }
    }

    const sources = {
      ...(sb ? { shortbread: {
        type: 'vector', tiles: [o.tiles || 'https://tiles.versatiles.org/tiles/osm-vector/{z}/{x}/{y}'], minzoom: 0, maxzoom: 14,
        attribution: '© OpenStreetMap contributors',
      } } : { omt: {
        type: 'vector', url: o.tiles || 'https://tiles.openfreemap.org/planet',
        attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> <a href="https://www.openmaptiles.org/">© OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>',
      } }),
      dem: {
        type: 'raster-dem', encoding: 'terrarium', tileSize: 256, maxzoom: 12,
        tiles: [o.dem || 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
        attribution: '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Terrain: Mapzen and its sources</a>',
      },
    };
    if (me) sources.me = { type: 'geojson', data: me };

    const sun = t.sun || [210, 40];
    const style = {
      version: 8,
      name: `MapCoat ${t.name}`,
      glyphs: t.font ? o.fontGlyphs : o.glyphs || 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
      projection: { type: 'globe' },
      sky: {
        'sky-color': p.dark ? p.space : mix(p.water, '#ffffff', 0.6),
        'horizon-color': mix(p.water, p.land, 0.6),
        'fog-color': p.land,
        'sky-horizon-blend': 0.6,
        'horizon-fog-blend': 0.6,
        'fog-ground-blend': 0.7,
        'atmosphere-blend': lin(0, t.atmosphere ?? 1, 5, t.atmosphere ?? 1, 7, 0),
      },
      light: { anchor: 'viewport', color: t.sunColor || '#ffffff', intensity: t.sunIntensity ?? (p.dark ? 0.25 : 0.4), position: lin(4, ['literal', [1.2, 195, 20]], 6, ['literal', [1.2, ...sun]]) },
      transition: { duration: 450, delay: 0 },
      sources,
      layers,
    };

    return { style, palette: p };
  }

  root.buildMapStyle = build;
  if (typeof module === 'object' && module.exports) module.exports = build;
})(typeof globalThis === 'object' ? globalThis : this);

ObjC.import('Foundation');
const root = $.NSFileManager.defaultManager.currentDirectoryPath.js;
const read = p => $.NSString.stringWithContentsOfFileEncodingError(`${root}/${p}`, $.NSUTF8StringEncoding, null).js;
const write = (p, s) => {
  if (!$(s).writeToFileAtomicallyEncodingError(`${root}/${p}`, true, $.NSUTF8StringEncoding, null)) throw new Error(`cannot write ${p}`);
};
eval(read('site/style.js'));
eval(read('site/themes.js'));
const index = MAP_THEMES.map(t => {
  const { style, palette: p } = buildMapStyle(t, { lang: 'en' });
  write(`site/styles/${t.id}.json`, JSON.stringify(style, null, 1));
  return { id: t.id, name: t.name, group: t.group, style: `${t.id}.json`, dark: p.dark,
    swatch: { land: p.land, water: p.water, park: p.park, building: p.building, road: p.road, major: p.major, accent: p.accent } };
});
write('site/styles/index.json', JSON.stringify(index, null, 1));
$.NSFileManager.defaultManager.createDirectoryAtPathWithIntermediateDirectoriesAttributesError(`${root}/site/styles-telegram`, true, $(), null);
for (const t of MAP_THEMES) {
  const { style } = buildMapStyle(t, { schema: 'shortbread', lang: 'en', tiles: 'packs://{z}/{x}/{y}', glyphs: 'glyphs://{fontstack}/{range}.pbf' });
  delete style.sources.dem;
  style.layers = style.layers.filter(l => l.source !== 'dem');
  write(`site/styles-telegram/${t.id}.json`, JSON.stringify(style, null, 1));
}
`${index.length} themes`;

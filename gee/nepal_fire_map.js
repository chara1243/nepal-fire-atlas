// Nepal forest/vegetation fire map, MODIS active fire (1 km)
// ---------------- SETTINGS ----------------
var START = 2012, END = 2025;
var MIN_CONF = 7;        // FireMask: 7 = low, 8 = nominal, 9 = high confidence
var USE_AQUA = true;     // false = Terra only (matches the earlier script)

var nepalFC = ee.FeatureCollection('projects/mygeepr/assets/Nepal');
var pas = ee.FeatureCollection('projects/mygeepr/assets/PA_without_bufferzone');
var ktm = ee.FeatureCollection('projects/mygeepr/assets/kathmandu_muni');
var nepal = nepalFC.geometry();
var years = ee.List.sequence(START, END).getInfo();

// ---------------- DATA ----------------
var terra = ee.ImageCollection('MODIS/061/MOD14A1');
var proj = terra.first().projection();   // native MODIS grid
var src = USE_AQUA ?
  terra.merge(ee.ImageCollection('MODIS/061/MYD14A1')) : terra;
src = src.filterDate(START + '-01-01', (END + 1) + '-01-01');

// One image per day, so a Terra + Aqua detection is not counted twice
var joined = ee.Join.saveAll('imgs').apply(
  src.distinct('system:time_start'), src,
  ee.Filter.equals({leftField: 'system:time_start',
                    rightField: 'system:time_start'}));
var fire = ee.ImageCollection(joined).map(function(d) {
  return ee.ImageCollection.fromImages(d.get('imgs'))
    .map(function(i) { return i.select('FireMask').gte(MIN_CONF); })
    .max().unmask(0).rename('fire')
    .set('system:time_start', d.get('system:time_start'));
});

var yearImg = ee.Image.cat(years.map(function(y) {
  return fire.filter(ee.Filter.calendarRange(y, y, 'year')).sum()
    .rename('y' + y);
}));
var monthImg = ee.Image.cat(ee.List.sequence(1, 12).getInfo().map(function(m) {
  return fire.filter(ee.Filter.calendarRange(m, m, 'month')).sum()
    .divide(years.length).rename('m' + m);
}));
var total = yearImg.reduce(ee.Reducer.sum()).rename('total');

var freq = total.selfMask().clip(nepal);
var recur = yearImg.gt(0).reduce(ee.Reducer.sum()).rename('years')
  .selfMask().clip(nepal);
var peak = monthImg.toArray().arrayArgmax().arrayGet([0]).add(1)
  .updateMask(total.gte(3)).clip(nepal);

// Fire locations = centres of 1 km pixels with at least one detection
function toPoints(img) {
  return img.selfMask().rename('fire_days').sample({
    region: nepal, projection: proj, geometries: true, tileScale: 4
  }).map(function(f) {
    var c = f.geometry().coordinates();
    return f.set({lon: c.get(0), lat: c.get(1)});
  });
}
function subset(year, month) {     // 0 = all
  var c = fire;
  if (year) c = c.filter(ee.Filter.calendarRange(year, year, 'year'));
  if (month) c = c.filter(ee.Filter.calendarRange(month, month, 'month'));
  return c.sum();
}

// ---------------- MAP ----------------
var HEAT = ['ffeda0', 'feb24c', 'fd8d3c', 'f03b20', '800026'];
var REC = ['fee5d9', 'fcae91', 'fb6a4a', 'de2d26', '67000d'];
var MONTHS = ['313695', '4575b4', '74add1', 'fdae61', 'f46d43', 'd73027',
              '1a9850', '66bd63', 'a6d96a', 'c2a5cf', '9970ab', '762a83'];
var NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
             'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var freqVis = {min: 1, max: 15, palette: HEAT};
var recVis = {min: 1, max: 10, palette: REC};
var peakVis = {min: 1, max: 12, palette: MONTHS};
var ptStyle = {color: 'd7191c', pointSize: 2, width: 0};

var outside = ee.Image(1).byte().paint(nepalFC, 0).selfMask();
var border = ee.Image().byte().paint(nepalFC, 0, 2);
var paLine = ee.Image().byte().paint(pas, 0, 2);
var ktmLine = ee.Image().byte().paint(ktm, 0, 2);

Map.setOptions('TERRAIN');
Map.centerObject(nepalFC, 7);
Map.style().set('cursor', 'crosshair');
Map.addLayer(outside, {palette: ['ffffff']}, 'Mask outside Nepal', true, 0.65);
Map.addLayer(freq, freqVis, 'Fire frequency', false);
Map.addLayer(recur, recVis, 'Years with fire', false);
Map.addLayer(peak, peakVis, 'Peak fire month', false);
Map.addLayer(paLine, {palette: ['006d2c']}, 'Protected areas');
Map.addLayer(ktmLine, {palette: ['0000ff']}, 'Kathmandu');
Map.addLayer(border, {palette: ['000000']}, 'Nepal boundary');
var POINT_LAYER = Map.layers().length();
Map.addLayer(ee.Image().byte(), {}, 'Fire locations');

// ---------------- CONTROLS ----------------
var countLabel = ui.Label('');
var info = ui.Label('Click the map to inspect a location.', {fontSize: '11px'});

var yearSel = ui.Select({
  items: [{label: 'All years', value: 0}].concat(years.map(function(y) {
    return {label: String(y), value: y};
  })),
  value: END, onChange: update
});
var monthSel = ui.Select({
  items: [{label: 'All months', value: 0}].concat(NAMES.map(function(n, i) {
    return {label: n, value: i + 1};
  })),
  value: 0, onChange: update
});

function update() {
  var y = yearSel.getValue(), m = monthSel.getValue();
  var pts = toPoints(subset(y, m));
  Map.layers().set(POINT_LAYER,
    ui.Map.Layer(pts.style(ptStyle), {}, 'Fire locations'));
  countLabel.setValue('Counting...');
  pts.size().evaluate(function(n, err) {
    // Ignore a late reply if the selection has changed
    if (y !== yearSel.getValue() || m !== monthSel.getValue()) return;
    countLabel.setValue(err ? 'Count failed: ' + err : n + ' burning pixels (1 km)');
  });
}

Map.onClick(function(c) {
  info.setValue('Reading...');
  ee.Image.cat(total, yearImg.gt(0).reduce(ee.Reducer.sum()).rename('years'))
    .reduceRegion({reducer: ee.Reducer.first(), crs: proj,
      geometry: ee.Geometry.Point([c.lon, c.lat])})
    .evaluate(function(v, err) {
      if (err) { info.setValue(err); return; }
      info.setValue('Lat ' + c.lat.toFixed(4) + ', Lon ' + c.lon.toFixed(4) +
        ' | fire days: ' + (v.total || 0) + ' | years with fire: ' + (v.years || 0));
    });
});

// ---------------- PANEL AND LEGENDS ----------------
var panel = ui.Panel({style: {position: 'bottom-left', padding: '8px',
                              width: '250px'}});
function title(text) {
  panel.add(ui.Label(text, {fontWeight: 'bold', margin: '6px 0 2px 8px'}));
}
function ramp(text, vis, low, high) {
  title(text);
  panel.add(ui.Thumbnail({image: ee.Image.pixelLonLat().select(0),
    params: {bbox: [0, 0, 1, 0.1], dimensions: '180x12',
      min: 0, max: 1, palette: vis.palette}}));
  panel.add(ui.Label(low + '  to  ' + high, {fontSize: '11px'}));
}
title('Nepal fires (MODIS), ' + START + '-' + END);
panel.add(ui.Panel([yearSel, monthSel], ui.Panel.Layout.flow('horizontal')));
panel.add(countLabel);
panel.add(info);
panel.add(ui.Label('Red dots: fire locations. Green: protected areas. ' +
  'Blue: Kathmandu.', {fontSize: '11px'}));
panel.add(ui.Label('Tick other layers under "Layers".', {fontSize: '11px'}));
ramp('Fire frequency (pixel-days)', freqVis, '1', '15+');
ramp('Years with fire', recVis, '1', '10+');
title('Peak fire month');
panel.add(ui.Panel(NAMES.map(function(n, i) {
  return ui.Label(n, {backgroundColor: '#' + MONTHS[i], color: 'white',
    padding: '2px 5px', margin: '1px', fontSize: '11px'});
}), ui.Panel.Layout.flow('horizontal', true)));
Map.add(panel);
update();

// ---------------- EXPORTS (run from the Tasks tab) ----------------
var base = ee.Image().byte().paint(nepalFC, 0).visualize({palette: ['eeeeee']});
function exportMap(layer, name) {
  var out = base.blend(layer)
    .blend(paLine.visualize({palette: ['006d2c']}))
    .blend(border.visualize({palette: ['000000']}));
  Export.image.toDrive({image: out, description: name, region: nepal.bounds(),
    scale: 500, crs: 'EPSG:32645', maxPixels: 1e10});
}
var allPts = toPoints(total);
exportMap(allPts.style(ptStyle), 'map_fire_locations');
exportMap(freq.visualize(freqVis), 'map_fire_frequency');
exportMap(recur.visualize(recVis), 'map_years_with_fire');
exportMap(peak.visualize(peakVis), 'map_peak_month');

Export.table.toDrive({collection: allPts, description: 'fire_locations_csv',
  fileFormat: 'CSV', selectors: ['lat', 'lon', 'fire_days']});
Export.table.toDrive({collection: allPts, description: 'fire_locations_shp',
  fileFormat: 'SHP'});

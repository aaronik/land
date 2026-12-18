'use strict';
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const { readFileSync } = require('node:fs');
const snapshot = require('../data/pesticide-use.json');

(async () => {
  const { createPesticideUse, filterPesticideSections, PESTICIDE_FILTER_KEY } = await import('../assets/map/pesticide-use.js');
  const totals = Object.fromEntries(snapshot.years.map(year => [year, 0]));
  const ids = new Set();
  for (const { id, geometry, reports } of snapshot.sections) {
    assert.match(id, /^47[HMS]\d\d[NS]\d\d[EW]\d\d$/);
    assert.ok(!ids.has(id));
    ids.add(id);
    assert.ok(reports.length);
    assert.ok(['Polygon', 'MultiPolygon'].includes(geometry.type));
    const polygons = geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates];
    for (const rings of polygons) for (const ring of rings) {
      assert.ok(ring.length >= 4);
      assert.deepEqual(ring[0], ring.at(-1));
      for (const [lon, lat] of ring) assert.ok(lon > -124 && lon < -120 && lat > 40.5 && lat < 42.1);
    }
    for (const [date, chemical, site, amount, flagged] of reports) {
      assert.match(date, /^\d{4}-\d\d(-\d\d)?$/);
      assert.ok(snapshot.chemicals[chemical] && snapshot.sites[site]);
      assert.ok(amount === null || (Number.isFinite(amount) && amount >= 0));
      assert.equal(typeof flagged, 'boolean');
      totals[date.slice(0, 4)]++;
    }
  }
  for (const year of snapshot.years) assert.equal(totals[year], snapshot.coverage[year].mapped);
  const fixture = { years: [2022, 2023], chemicals: { x: '<img src=x>', y: 'Other' }, sites: { a: 'Crop' }, sections: [
    { id: 'a', reports: [['2022-08', 'x', 'a', 0, true], ['2023-04-05', 'y', 'a', null, false]] },
    { id: 'b', reports: [['2023-02-01', 'x', 'a', 12, false]] }
  ] };
  assert.deepEqual(filterPesticideSections(fixture, '2023', 'x').features.map(f => f.id), ['b']);
  const dom = new JSDOM(readFileSync(require.resolve('../index.html'), 'utf8'), { url: 'https://example.test/' });
  const { document, localStorage } = dom.window;
  const checkbox = document.querySelector('[data-map-layer="pesticide-use"]');
  assert.equal(checkbox.defaultChecked, false);
  const year = document.querySelector('#pesticide-year'), chemical = document.querySelector('#pesticide-ingredient');
  const event = { point: {}, lngLat: {} };
  let data, content, fetches = 0;
  class Popup {
    remove() { content = null; }
    setLngLat() { return this; }
    setDOMContent(node) { content = node; return this; }
    addTo() { return this; }
  }
  const map = { addSource() {}, addLayer() {}, getSource: () => ({ setData: next => { data = next; } }),
    queryRenderedFeatures: () => [{ properties: { section: 'a' } }] };
  localStorage.setItem(PESTICIDE_FILTER_KEY, JSON.stringify(['2022', 'x']));
  const layer = createPesticideUse({ map, Popup, document, storage: () => localStorage,
    fetchData: async () => ({ ok: true, json: async () => { fetches++; return fixture; } }) });
  layer.install();
  layer.show(false);
  assert.equal(fetches, 0);
  layer.show(true);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual([year.value, chemical.value], ['2022', 'x']);
  assert.deepEqual(data.features.map(f => f.id), ['a']);
  assert.equal(layer.inspect(event), true);
  assert.match(content.textContent, /2022-08 \(monthly summary\)/);
  assert.match(content.textContent, /0 lb active ingredient · DPR quality flag/);
  assert.equal(content.querySelector('img'), null);
  year.value = '2023';
  year.dispatchEvent(new dom.window.Event('change'));
  assert.equal(content, null);
  assert.equal(layer.inspect(event), false); // Ignore stale rendered geometry while setData updates tiles.
  assert.deepEqual(JSON.parse(localStorage.getItem(PESTICIDE_FILTER_KEY)), ['2023', 'x']);
  layer.reset();
  layer.show(false);
  assert.deepEqual([year.value, chemical.value], ['', '']);
  assert.equal(localStorage.getItem(PESTICIDE_FILTER_KEY), null);
  dom.window.close();
  console.log('Passed: pesticide snapshot joins, year/ingredient filters, report details, persistence, and reset.');
})().catch(error => { console.error(error); process.exit(1); });

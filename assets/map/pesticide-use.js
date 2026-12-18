import { resetFilterControl } from '../state/ui.js';

export const PESTICIDE_LAYER_ID = 'pesticide-use';
export const PESTICIDE_FILTER_KEY = 'shasta-land-atlas.pesticide-use-filters.v1';
const SOURCE = 'https://www.cdpr.ca.gov/pesticide-use-in-california/pesticide-use-reporting/';
const DISCLAIMER = 'A shaded section does not mean the whole section was treated or that contamination was measured. A blank section does not mean no pesticides were used.';
const empty = () => ({ type: 'FeatureCollection', features: [] });
const matching = ([date, code], year, chemical) => (!year || date.startsWith(year)) && (!chemical || code === chemical);

export function filterPesticideSections(snapshot, year, chemical) {
  return {
    type: 'FeatureCollection',
    features: snapshot.sections.filter(({ reports }) => reports.some(report => matching(report, year, chemical)))
      .map(({ id, geometry }) => ({ type: 'Feature', id, geometry, properties: { section: id } }))
  };
}

function sectionDetails(document, snapshot, section, year, chemical) {
  function node(tag, text) {
    const element = document.createElement(tag);
    element.textContent = text;
    return element;
  }
  const root = node('section', '');
  const title = node('h3', 'Reported pesticide use');
  const reports = section.reports.filter(report => matching(report, year, chemical));
  root.append(title, node('p', `Survey section ${section.id} · ${reports.length.toLocaleString()} ingredient ${reports.length === 1 ? 'record' : 'records'}`),
    node('p', 'One application can appear under multiple ingredients. Monthly summaries do not identify an application day.'));
  const list = node('ul', '');
  const pounds = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 8 });
  for (const [date, code, site, amount, flagged] of reports) {
    const row = node('li', '');
    row.append(node('strong', snapshot.chemicals[code]), node('div', `${date}${date.length === 7 ? ' (monthly summary)' : ''} · ${snapshot.sites[site]}`),
      node('div', `${amount === null ? 'Amount not reported' : `${pounds.format(amount)} lb active ingredient`}${flagged ? ' · DPR quality flag' : ''}`));
    list.append(row);
  }
  const source = node('a', 'California DPR: Pesticide Use Reporting');
  source.href = SOURCE;
  source.target = '_blank';
  source.rel = 'noopener noreferrer';
  root.append(list, node('p', DISCLAIMER), source);
  return root;
}

export function createPesticideUse({ map, Popup, dataUrl, document = globalThis.document, fetchData = globalThis.fetch, storage = () => globalThis.localStorage }) {
  const year = document.querySelector('#pesticide-year');
  const chemical = document.querySelector('#pesticide-ingredient');
  const status = document.querySelector('#pesticide-status');
  const controls = [year, chemical];
  const popup = new Popup({ closeOnClick: false, focusAfterOpen: false, className: 'pesticide-popup', maxWidth: '340px', offset: 12 });
  let enabled = false, snapshot, pending, sections;

  function update() {
    popup.remove();
    if (!enabled || !snapshot) return;
    const data = filterPesticideSections(snapshot, year.value, chemical.value);
    map.getSource(PESTICIDE_LAYER_ID).setData(data);
    const count = data.features.length;
    status.textContent = count ? `${count.toLocaleString()} matching survey ${count === 1 ? 'section' : 'sections'} in Siskiyou County.` : 'No mapped sections match these filters.';
  }

  function populate(select, values) {
    for (const [value, label] of values) {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = label;
      select.append(option);
    }
    select.disabled = false;
  }

  controls.forEach(control => control.addEventListener('change', () => {
    try { storage().setItem(PESTICIDE_FILTER_KEY, JSON.stringify(controls.map(input => input.value))); } catch { /* Storage is optional. */ }
    update();
  }));

  return {
    install() {
      map.addSource(PESTICIDE_LAYER_ID, { type: 'geojson', data: empty(), attribution: `<a href="${SOURCE}" target="_blank" rel="noopener noreferrer">California DPR pesticide use reporting</a>` });
      map.addLayer({ id: PESTICIDE_LAYER_ID, type: 'fill', source: PESTICIDE_LAYER_ID, layout: { visibility: 'none' },
        paint: { 'fill-color': '#de7e22', 'fill-opacity': 0.32 } }, 'parcel-fill');
      map.addLayer({ id: `${PESTICIDE_LAYER_ID}-outline`, type: 'line', source: PESTICIDE_LAYER_ID, layout: { visibility: 'none' },
        paint: { 'line-color': '#9c4c11', 'line-width': 1.25, 'line-opacity': 0.85 } }, 'parcel-fill');
    },
    show(visible) {
      enabled = visible;
      if (!visible) { popup.remove(); return; }
      if (snapshot) { update(); return; }
      if (pending) return;
      status.textContent = 'Loading reported pesticide use…';
      pending = fetchData(dataUrl).then(response => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      }).then(data => {
        if (!data.years?.length || !data.sections?.length || !data.chemicals || !data.sites) throw new Error('Incomplete DPR snapshot');
        const ingredients = Object.entries(data.chemicals).sort((a, b) => a[1].localeCompare(b[1]));
        sections = new Map(data.sections.map(section => [section.id, section]));
        snapshot = data;
        populate(year, [...data.years].reverse().map(y => [String(y), String(y)]));
        populate(chemical, ingredients);
        try {
          const saved = JSON.parse(storage().getItem(PESTICIDE_FILTER_KEY));
          controls.forEach((input, index) => {
            if (typeof saved?.[index] === 'string' && [...input.options].some(option => option.value === saved[index])) input.value = saved[index];
          });
        } catch { /* Use markup defaults. */ }
        update();
      }).catch(() => {
        status.textContent = 'Reported pesticide use is unavailable. Turn the layer off and on to retry.';
      }).finally(() => { pending = null; });
    },
    inspect(event, allow = true) {
      popup.remove();
      if (!enabled || !snapshot || !allow) return false;
      const hit = map.queryRenderedFeatures(event.point, { layers: [PESTICIDE_LAYER_ID] })[0];
      const section = sections.get(hit?.properties.section);
      if (!section || !section.reports.some(report => matching(report, year.value, chemical.value))) return false;
      popup.setLngLat(event.lngLat).setDOMContent(sectionDetails(document, snapshot, section, year.value, chemical.value)).addTo(map);
      return true;
    },
    reset() {
      controls.forEach(resetFilterControl);
      try { storage().removeItem(PESTICIDE_FILTER_KEY); } catch { /* Storage is optional. */ }
      popup.remove();
    }
  };
}

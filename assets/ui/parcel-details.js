'use strict';

import { readParcelQuestUsage, parcelQuestUsageLabel } from '../state/parcelquest.js';
import { listingUrl } from '../data/listing-url.js';
import { parcelUtilitiesSection } from '../map/utilities.js';
import { septicPermitHistoryHtml } from '../map/septic-screening.js';

const ZONING_QUERY_URL = 'https://services3.arcgis.com/JmPiYilyU1x5zuxM/arcgis/rest/services/CDD_Zoning_Districts_Public/FeatureServer/0/query';
const ZONING_CODE_URL = 'https://library.municode.com/ca/siskiyou_county/codes/code_of_ordinances?nodeId=TIT10PLZO';
const MUNICIPAL_ZONING_CODES = {
  'Mount Shasta': { url: 'https://ecode360.com/51184723', label: 'Read Mt. Shasta district regulations (Title 18)' }
};
const MUNICIPAL_ZONING_MAPS = 'https://github.com/OtheringBelonging/CAZoning/tree/main/Data/Siskiyou';

const MOUNT_SHASTA_DISTRICT_CONTEXT = {
  'C-1': 'The City’s Downtown Commercial district is its commercial-center zone for downtown activity; the City’s district regulations distinguish permitted, conditional, and accessory uses, along with site standards.',
  'C-2': 'The City’s General Commercial district is a separate commercial-center zone from downtown C-1; its own use and site standards apply.',
  'R-1/B-1': 'The City calls this R1/B1: low-density residential with a 10,000-square-foot minimum parcel size in the district regulations.',
  'R-1': 'The City’s low-density residential district is oriented toward detached single-family homes. Consult the City’s district regulations for lot and development standards.',
  'R-1-U': 'The City’s low-density residential urban district is oriented toward detached single-family homes on smaller lots than R-1.',
  'R-2': 'The City identifies this as its medium-density residential district.',
  'R-3': 'The City identifies this as its high-density residential district.',
  'EC': 'The City identifies this as its Employment Center district; uses and standards differ from commercial districts.'
};

export function municipalZoningExplanation({ zoning, jurisdiction, zoneclass, map_date: mapDate }) {
  const description = String(zoneclass || '').trim();
  const title = description && description.toUpperCase() !== zoning.toUpperCase() ? description : 'Municipal zoning designation';
  const summary = jurisdiction === 'Mount Shasta' && MOUNT_SHASTA_DISTRICT_CONTEXT[zoning]
    ? MOUNT_SHASTA_DISTRICT_CONTEXT[zoning]
    : description
      ? `${jurisdiction}’s mapped ${zoning} district is labeled “${description}” in the municipal zoning map compilation.`
      : `${zoning} is a mapped ${jurisdiction} zoning designation; the source data does not provide a district description.`;
  const guidance = `This city/town code is not a Siskiyou County zoning district. District names describe the mapped category, not allowed uses, setbacks, density, or permit eligibility. Confirm the current zoning map and applicable regulations with ${jurisdiction} Planning before relying on it.`;
  const date = mapDate && mapDate !== 'No date' ? ` The mapped source is dated ${mapDate}; it may not reflect later amendments.` : ' The source map is undated; it may not reflect later amendments.';
  return { title, summary, guidance, date, code: MUNICIPAL_ZONING_CODES[jurisdiction] };
}

const ZONING_EXPLANATIONS = [
  [/^AG-1(?:-|$)/, ['Prime Agriculture (AG-1)', 'AG-1 is Siskiyou County’s Prime Agriculture district. It is applied to prime agricultural land—land the County identifies for protection because of its agricultural capability and importance.', 'AG-1 and AG-2 both support agricultural uses, but AG-1 is the prime-agricultural category. If this label includes “B-40” or “B-80,” the number is a combining-district minimum parcel size in acres. Confirm uses, splits, homes, and permits with County Planning.']],
  [/^AG-2(?:-|$)/, ['Non-Prime Agriculture (AG-2)', 'AG-2 is Siskiyou County’s Non-Prime Agriculture district. It is the County’s agricultural category for land that is not designated prime agricultural land.', 'AG-2 still supports agricultural uses, but differs from AG-1 in the County’s prime-versus-non-prime agricultural-land classification. If this label includes “B-20,” “B-40,” or “B-80,” the number is a combining-district minimum parcel size in acres. Confirm uses, splits, homes, and permits with County Planning.']],
  [/^R-R/, ['Rural residential district', 'This is a Siskiyou County rural residential zoning district. It is intended for rural residential development and related uses, subject to the specific district standards and any required County approvals.', 'The suffix, if present, is part of the mapped district designation. Review the County code and verify setbacks, density, access, water, septic, and permit requirements with County Planning before relying on it.']],
  [/^RES-/, ['Residential district', 'This is a Siskiyou County residential zoning district. Residential districts regulate the type and intensity of residential development, along with related uses and development standards.', 'The exact RES district and any suffix matter. Zoning alone does not establish what can be built or divided; County Planning must confirm the rules that apply to a proposed use.']],
  [/^C-/, ['Commercial district', 'This is a Siskiyou County commercial zoning district. Commercial districts are used for business-oriented land uses, with the exact district determining which uses and development standards apply.', 'The exact designation—including any suffix—controls. Confirm allowed uses, conditional-use permits, parking, access, and building standards with County Planning.']],
  [/^M-/, ['Industrial district', 'This is a Siskiyou County industrial zoning district. Industrial districts accommodate industrial and related business uses, subject to the specific district’s use and development standards.', 'The precise designation and any suffix are important. Verify the proposed use, permit path, utilities, access, and environmental requirements with County Planning.']],
  [/^O$/, ['Open space district', 'This is Siskiyou County’s open space zoning district. Open space zoning is generally used to manage land for open-space and resource values rather than intensive development.', 'The mapped designation is only a starting point. Confirm all applicable use restrictions and approval requirements with County Planning.']],
  [/^PD/, ['Planned development district', 'This is a Siskiyou County planned development designation. Planned developments can have site-specific plans and conditions, so the parenthetical label is especially important to the applicable rules.', 'Review the adopted planned-development approval as well as the County code. County Planning can confirm the requirements for this parcel and any proposed change or new use.']],
  [/^TP/, ['Timber preserve district', 'This is a Siskiyou County timber preserve zoning district. Timber preserve zoning is intended to support long-term timber and resource management, subject to County and state requirements.', 'Zoning is not a complete forestry or development determination. Confirm the applicable County standards and any state timber, access, water, or environmental permits.']],
  [/^WETLANDS$/, ['Wetlands map designation', 'The County zoning layer identifies this area as wetlands. Wetland mapping is a screening flag and may indicate that development needs additional agency review.', 'It is not a jurisdictional wetland determination. Confirm conditions on the ground and any County, state, or federal permitting requirements before planning work.']],
  [/^(Incorporated|ROW)/, ['Not a County zoning district', 'This map label indicates incorporated area or right-of-way rather than an unincorporated Siskiyou County zoning district.', 'The relevant city or road agency—not Siskiyou County’s unincorporated-area zoning code—may control land-use rules. Confirm jurisdiction before proceeding.']]
];

export function createParcelDetails({ detailsElement, updateParcelUtilities, directionsOrigin, featureCenter, getApnIndex, getSaleData, municipalZoningUrl, map, wildfirePerimetersQueryUrl, recentWildfirePerimetersQueryUrl, parcelsQueryUrl, addressPointsQueryUrl, onParcelQuest, onClose }) {
  const zoningByApn = new Map();
  const acreageByApn = new Map();
  const addressPointsByApn = new Map();
  const wildfireHistoryByApn = new Map();
  let zoningRequestId = 0;
  const escapeHtml = value => String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]);
  const money = value => value ? `$${Number(value).toLocaleString()}` : '';
  const matchingSale = apn => getSaleData()?.features.find(feature => feature.properties.APN === apn);
  const parcelQueryPoint = apn => {
    const feature = matchingSale(apn);
    if (feature) return featureCenter(feature);
    const bbox = getApnIndex()[apn]?.bbox;
    return bbox ? [(bbox[0] + bbox[2]) / 2, (bbox[1] + bbox[3]) / 2] : null;
  };
  const displayAddress = records => (records.find(record => record.kind === 'private')?.title || '').replace(/,\s*(?:CA|California)(?:\s+\d{5}(?:-\d{4})?)?\s*$/i, '').trim();
  const taxRecordContent = record => {
    const checkedAt = record.checkedAt && !Number.isNaN(Date.parse(record.checkedAt)) ? new Date(record.checkedAt).toLocaleDateString() : 'date unavailable';
    return `<p>${money(record.redemptionAmount)} current defaulted-tax balance · Payment plan: ${escapeHtml(record.paymentPlan || 'Not reported')}</p><p>${escapeHtml(record.source || '')}</p>${record.sourceUrl ? `<a href="${escapeHtml(record.sourceUrl)}" target="_blank" rel="noopener">Official current tax record ↗</a>` : ''}<p class="source-note">Status checked as of ${escapeHtml(checkedAt)}.</p>`;
  };
  const recordCard = (record, extraLink = '') => {
    if (record.kind === 'private') {
      const home = record.category === 'private-home';
      const label = record.category === 'private-commercial' ? 'Commercial property' : (home ? 'Private home' : 'Private land');
      const mlsPhoto = /^[A-Z]{2}-[A-Z]+$/.test(String(record.mlsId || '')) && record.mlsNumber
        ? `https://idx-photos-ihouseprd.b-cdn.net/${encodeURIComponent(record.mlsId)}/${encodeURIComponent(record.mlsNumber)}/org/000.jpg?width=640`
        : (record.listingSource === 'Mt. Shasta Realty' || record.listingSource === 'Coldwell Banker Mountain Gate') && record.mlsNumber
          ? `https://idx-photos-ihouseprd.b-cdn.net/CA-SISKIYOU/${encodeURIComponent(record.mlsNumber)}/org/000.jpg?width=640`
          : '';
      const photoUrl = record.primaryPhoto || mlsPhoto;
      const primaryPhoto = photoUrl && /^https:\/\//.test(photoUrl)
        ? `<a class="record-primary-photo" href="${escapeHtml(listingUrl(record))}" target="_blank" rel="noopener" aria-label="Open listing for ${escapeHtml(record.title || 'this property')}"><img src="${escapeHtml(photoUrl)}" alt="Primary photo for ${escapeHtml(record.title || 'this property')}" loading="lazy" onerror="this.closest('a').remove()"></a>`
        : '';
      const homeDetails = home ? [record.beds && `${record.beds} bd`, record.baths && `${record.baths} ba`, record.sqft && `${Number(record.sqft).toLocaleString()} sq ft`].filter(Boolean).join(' · ') : '';
      const listingDate = /^\d{4}-\d{2}-\d{2}$/.test(record.listingDate) ? new Date(`${record.listingDate}T12:00:00`).toLocaleDateString() : '';
      const dealerLinks = (record.dealerLinks || [])
        .filter(link => /^https:\/\/www\.californiaoutdoorproperties\.com\/listing\/[a-z0-9-]+$/i.test(link.url))
        .map(link => `<p><a href="${escapeHtml(link.url)}" target="_blank" rel="noopener">${escapeHtml(link.source)} ↗</a></p>`).join('');
      return `<article class="record ${home ? 'home' : ''}">${primaryPhoto}<strong>${label}</strong><p>${escapeHtml(record.title || '')}</p><p>${record.price ? money(record.price) : 'Price not confirmed'} · ${escapeHtml(record.acres || '—')} ${record.acres ? 'acres' : 'listed acres not confirmed'}${homeDetails ? ` · ${escapeHtml(homeDetails)}` : ''} · ${escapeHtml(record.status || '')}${listingDate ? ` · Listed ${escapeHtml(listingDate)}` : ''}</p>${dealerLinks}${record.referenceListing ? '<p class="source-note">This parcel is not yet listed. The link opens the broker’s Mount Shasta search.</p>' : ''}${record.url ? `<a href="${escapeHtml(listingUrl(record))}" target="_blank" rel="noopener">${record.referenceListing ? 'Search Mount Shasta properties ↗' : 'Open listing ↗'}</a>` : ''}${extraLink}</article>`;
    }
    if (record.kind === 'tax-delinquent') {
      return `<article class="record public tax-delinquent">${taxRecordContent(record)}${extraLink}</article>`;
    }
    return `<article class="record public"><strong>Public auction record</strong><p>${escapeHtml(record.minimumBid || 'No parsed minimum')} · ${escapeHtml(record.status || 'Unknown status')}</p><p>${escapeHtml(record.source || '')}</p>${record.sourceUrl ? `<a href="${escapeHtml(record.sourceUrl)}" target="_blank" rel="noopener">Source PDF ↗</a>` : ''}${extraLink}</article>`;
  };
  const taxDelinquencySection = records => !records.length ? '' : `<section class="tax-delinquency"><h4>Tax delinquency</h4>${records.map(taxRecordContent).join('')}</section>`;
  const salesHistorySection = records => !records.length ? '<section class="sales-history"><h4>Sales history</h4><p class="muted">No matched public sold-listing history was found for this APN.</p></section>' : `<section class="sales-history"><h4>Sales history</h4>${records.map(record => {
    const mlsPhoto = /^[A-Z]{2}-[A-Z]+$/.test(String(record.mlsId || '')) && record.mlsNumber
      ? `https://idx-photos-ihouseprd.b-cdn.net/${encodeURIComponent(record.mlsId)}/${encodeURIComponent(record.mlsNumber)}/org/000.jpg?width=640`
      : record.mlsNumber ? `https://idx-photos-ihouseprd.b-cdn.net/CA-SISKIYOU/${encodeURIComponent(record.mlsNumber)}/org/000.jpg?width=640` : '';
    const photoUrl = record.primaryPhoto || mlsPhoto;
    const photo = photoUrl && /^https:\/\//.test(photoUrl)
      ? `<a class="record-primary-photo" href="${escapeHtml(listingUrl(record))}" target="_blank" rel="noopener" aria-label="Open historical listing for ${escapeHtml(record.title || 'this property')}"><img src="${escapeHtml(photoUrl)}" alt="Primary photo for ${escapeHtml(record.title || 'this property')}" loading="lazy" onerror="this.closest('a').remove()"></a>` : '';
    return `<article>${photo}<strong>${money(record.soldPrice)}</strong><span>${escapeHtml(new Date(`${record.soldDate}T12:00:00`).toLocaleDateString())}</span>${record.listPrice ? `<small>Listed at ${money(record.listPrice)}</small>` : ''}<small>${escapeHtml(record.title || '')} · MLS ${escapeHtml(record.mlsNumber || '—')}</small>${record.url ? `<a href="${escapeHtml(listingUrl(record))}" target="_blank" rel="noopener">Open historical listing ↗</a>` : ''}</article>`;
  }).join('')}<p class="source-note">Public IDX sold-listing data matched to the county parcel by APN or exact county address. This is not a complete deed history.</p></section>`;
  const archivedListingsSection = records => !records.length ? '' : `<section class="sales-history"><h4>Previous listings</h4>${records.map(record => {
    const mlsPhoto = /^[A-Z]{2}-[A-Z]+$/.test(String(record.mlsId || '')) && record.mlsNumber
      ? `https://idx-photos-ihouseprd.b-cdn.net/${encodeURIComponent(record.mlsId)}/${encodeURIComponent(record.mlsNumber)}/org/000.jpg?width=640`
      : record.mlsNumber ? `https://idx-photos-ihouseprd.b-cdn.net/CA-SISKIYOU/${encodeURIComponent(record.mlsNumber)}/org/000.jpg?width=640` : '';
    const photoUrl = record.primaryPhoto || mlsPhoto;
    const photo = photoUrl && /^https:\/\//.test(photoUrl)
      ? `<a class="record-primary-photo" href="${escapeHtml(listingUrl(record))}" target="_blank" rel="noopener" aria-label="Open archived listing for ${escapeHtml(record.title || 'this property')}"><img src="${escapeHtml(photoUrl)}" alt="Primary photo for ${escapeHtml(record.title || 'this property')}" loading="lazy" onerror="this.closest('a').remove()"></a>` : '';
    return `<article>${photo}<strong>Listing no longer advertised</strong><span>${escapeHtml(new Date(`${String(record.disappearedAt).slice(0, 10)}T12:00:00`).toLocaleDateString())}</span><small>Last seen ${escapeHtml(new Date(`${String(record.lastSeenAt).slice(0, 10)}T12:00:00`).toLocaleDateString())}${record.price ? ` · Listed at ${money(record.price)}` : ''}</small><small>${escapeHtml(record.title || '')} · MLS ${escapeHtml(record.mlsNumber || '—')}</small>${record.url ? `<a href="${escapeHtml(listingUrl(record))}" target="_blank" rel="noopener">Open archived listing ↗</a>` : ''}</article>`;
  }).join('')}<p class="source-note">The date shown is when this listing first disappeared from the monitored public MLS feed; it does not establish a withdrawal, sale, or closing date.</p></section>`;
  const previousListingCard = record => {
    const archived = Boolean(record.disappearedAt);
    const mlsPhoto = /^[A-Z]{2}-[A-Z]+$/.test(String(record.mlsId || '')) && record.mlsNumber
      ? `https://idx-photos-ihouseprd.b-cdn.net/${encodeURIComponent(record.mlsId)}/${encodeURIComponent(record.mlsNumber)}/org/000.jpg?width=640`
      : record.mlsNumber ? `https://idx-photos-ihouseprd.b-cdn.net/CA-SISKIYOU/${encodeURIComponent(record.mlsNumber)}/org/000.jpg?width=640` : '';
    const photoUrl = record.primaryPhoto || mlsPhoto;
    const photo = photoUrl && /^https:\/\//.test(photoUrl)
      ? `<a class="record-primary-photo" href="${escapeHtml(listingUrl(record))}" target="_blank" rel="noopener" aria-label="Open historical listing for ${escapeHtml(record.title || 'this property')}"><img src="${escapeHtml(photoUrl)}" alt="Primary photo for ${escapeHtml(record.title || 'this property')}" loading="lazy" onerror="this.closest('a').remove()"></a>` : '';
    const date = archived ? String(record.disappearedAt).slice(0, 10) : record.soldDate;
    const dateLabel = archived ? 'No longer advertised' : 'Sold';
    const amount = archived ? (record.price ? `Listed at ${money(record.price)}` : 'Prior MLS listing') : money(record.soldPrice);
    return `<article class="record previous-listing">${photo}<strong>${dateLabel}</strong><p>${escapeHtml(record.title || '')}</p><p>${amount}${record.acres ? ` · ${escapeHtml(record.acres)} acres` : ''}${date ? ` · ${escapeHtml(new Date(`${date}T12:00:00`).toLocaleDateString())}` : ''}</p>${archived && record.lastSeenAt ? `<p class="meta">Last seen ${escapeHtml(new Date(`${String(record.lastSeenAt).slice(0, 10)}T12:00:00`).toLocaleDateString())}</p>` : ''}${record.url ? `<a href="${escapeHtml(listingUrl(record))}" target="_blank" rel="noopener">Open historical listing ↗</a>` : ''}</article>`;
  };
  const parcelMapOwnerLink = () => '<a class="parcel-map-owner-link" href="https://map.parcelmap.app/california/siskiyou" target="_blank" rel="noopener noreferrer">Open on Parcel Map ↗</a>';
  const researchControls = (apn, records = []) => {
    if (!apn) return '';
    const mlsNumber = records.find(record => record.mlsNumber)?.mlsNumber;
    return `<section class="research"><h4>Parcel research</h4><div class="research-actions"><button type="button" data-copy-apn>Copy APN</button>${mlsNumber ? `<button type="button" data-copy-mls="${escapeHtml(mlsNumber)}">Copy MLS #</button>` : ''}<button type="button" data-parcelquest>Open on ParcelQuest ↗</button>${parcelMapOwnerLink()}</div><p>ParcelQuest is Siskiyou County Assessor’s official parcel, value, and map lookup; the APN is copied before it opens. Parcel Map is a separate external owner lookup and does not support a direct parcel link. <span data-parcelquest-usage>${parcelQuestUsageLabel(readParcelQuestUsage())}</span></p></section>`;
  };
  let municipalZoningPromise;
  const pointInRing = (point, ring) => {
    let inside = false;
    for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index++) {
      const [x, y] = ring[index], [previousX, previousY] = ring[previous];
      if ((y > point[1]) !== (previousY > point[1]) && point[0] < (previousX - x) * (point[1] - y) / (previousY - y) + x) inside = !inside;
    }
    return inside;
  };
  const municipalZoningForPoint = async point => {
    if (!municipalZoningUrl) return null;
    municipalZoningPromise ||= fetch(municipalZoningUrl).then(response => response.ok ? response.json() : Promise.reject(new Error(`municipal zoning returned ${response.status}`)));
    const data = await municipalZoningPromise;
    const feature = data.features?.find(candidate => candidate.geometry?.type === 'Polygon' && pointInRing(point, candidate.geometry.coordinates[0]));
    if (!feature?.properties?.zoning) return null;
    return { zoning: feature.properties.zoning, jurisdiction: feature.properties.jurisdiction, zoneclass: feature.properties.zoneclass, map_date: feature.properties.map_date };
  };
  const zoningAtPoint = point => {
    if (!map?.getLayer('zoning-fill')) return null;
    const pixel = map.project(point);
    const features = map.queryRenderedFeatures(pixel, { layers: ['zoning-fill'] });
    const municipal = features.find(feature => feature.properties?.jurisdiction && feature.properties.jurisdiction !== 'Siskiyou County');
    const feature = municipal || features[0];
    if (!feature?.properties?.zoning) return null;
    return { zoning: feature.properties.zoning, jurisdiction: feature.properties.jurisdiction || 'Siskiyou County' };
  };
  const zoningForParcel = async apn => {
    if (zoningByApn.has(apn)) return zoningByApn.get(apn);
    const point = parcelQueryPoint(apn); if (!point) return '';
    const municipal = await municipalZoningForPoint(point);
    const mapped = municipal || zoningAtPoint(point);
    if (mapped && mapped.jurisdiction !== 'Siskiyou County') {
      zoningByApn.set(apn, mapped); return mapped;
    }
    const url = new URL(ZONING_QUERY_URL);
    url.search = new URLSearchParams({ f: 'json', geometry: point.join(','), geometryType: 'esriGeometryPoint', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', outFields: 'zoning,zoneclass', returnGeometry: 'false' });
    const response = await fetch(url); if (!response.ok) throw new Error(`zoning query returned ${response.status}`);
    const data = await response.json(); if (data.error) throw new Error(data.error.message || 'zoning query failed');
    const zoning = [...new Set((data.features || []).map(feature => feature.attributes?.zoning || feature.attributes?.zoneclass).filter(Boolean))].join(' / ');
    zoningByApn.set(apn, zoning); return zoning;
  };
  const zoningExplanation = zoning => ZONING_EXPLANATIONS.find(([pattern]) => pattern.test(zoning))?.[1] || ['County zoning designation', 'This is the zoning designation returned by Siskiyou County’s public zoning map.', 'Review the County code and confirm the allowed uses and development standards with County Planning before relying on this map.'];
  const openZoningExplainer = zoning => {
    const isMunicipal = typeof zoning === 'object' && zoning.jurisdiction && zoning.jurisdiction !== 'Siskiyou County';
    const label = isMunicipal ? `${zoning.zoning} (${zoning.jurisdiction})` : zoning;
    const municipal = isMunicipal ? municipalZoningExplanation(zoning) : null;
    const [title, summary, guidance] = municipal ? [municipal.title, municipal.summary, municipal.guidance] : zoningExplanation(label);
    const source = municipal
      ? `This is a plain-language map aid, not a zoning determination.${escapeHtml(municipal.date)} <a href="${municipal.code?.url || MUNICIPAL_ZONING_MAPS}" target="_blank" rel="noopener noreferrer">${escapeHtml(municipal.code?.label || 'View municipal zoning-map data')} ↗</a>`
      : `This is a plain-language map aid, not a zoning determination. <a href="${ZONING_CODE_URL}" target="_blank" rel="noopener noreferrer">Read Siskiyou County Code, Title 10 ↗</a>`;
    const dialog = document.createElement('dialog');
    dialog.className = 'zoning-explainer-dialog';
    dialog.innerHTML = `<button class="dialog-close" type="button" aria-label="Close zoning information">×</button><h2>${escapeHtml(label)}: ${escapeHtml(title)}</h2><p>${escapeHtml(summary)}</p><p>${escapeHtml(guidance)}</p><p class="source-note">${source}</p>`;
    dialog.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    document.body.append(dialog); dialog.showModal();
  };
  const updateParcelZoning = async apn => {
    const requestId = ++zoningRequestId, target = detailsElement.querySelector('[data-selected-zoning]'); if (!target || !apn) return;
    try {
      const zoning = await zoningForParcel(apn);
      if (requestId !== zoningRequestId || !target.isConnected) return;
      const label = typeof zoning === 'object' ? `${zoning.zoning} (${zoning.jurisdiction})` : zoning;
      const shortLabel = (typeof zoning === 'object' ? zoning.zoning : zoning).replace(/-/g, '').replace(/\s*\/\s*/g, '/');
      target.innerHTML = zoning ? ` · <button class="zoning-explainer-trigger" type="button" data-zoning-explainer="${escapeHtml(label)}" aria-label="Learn about ${escapeHtml(label)} zoning">${escapeHtml(shortLabel)}</button>` : ' · Not available';
      target.querySelector('[data-zoning-explainer]')?.addEventListener('click', () => openZoningExplainer(zoning));
    }
    catch (error) { if (requestId === zoningRequestId && target.isConnected) target.textContent = ' · Unavailable'; console.warn(error); }
  };
  const updateParcelAcreage = async (apn, reportedAcres) => {
    const target = detailsElement.querySelector('[data-selected-acreage]'); if (!target || !apn) return;
    const countyAcres = Number(reportedAcres);
    if (reportedAcres != null && Number.isFinite(countyAcres) && countyAcres > 0) {
      target.textContent = `${countyAcres} acres`;
      return;
    }
    target.textContent = '— acres';
    try {
      if (!acreageByApn.has(apn)) {
        const url = new URL(parcelsQueryUrl);
        url.search = new URLSearchParams({ f: 'json', where: `APN = '${String(apn).replace(/'/g, "''")}'`, outFields: 'APN,Acres,Shape__Area', returnGeometry: 'false' });
        const response = await fetch(url); if (!response.ok) throw new Error(`parcel acreage query returned ${response.status}`);
        const data = await response.json(); if (data.error) throw new Error(data.error.message || 'parcel acreage query failed');
        const attributes = data.features?.[0]?.attributes;
        const squareFeet = Number(attributes?.Shape__Area);
        acreageByApn.set(apn, {
          countyAcres: attributes?.Acres,
          mapAcres: Number.isFinite(squareFeet) && squareFeet > 0 ? squareFeet / 43560 : null
        });
      }
      if (target.isConnected && target === detailsElement.querySelector('[data-selected-acreage]')) {
        const { countyAcres, mapAcres } = acreageByApn.get(apn);
        target.textContent = Number(countyAcres) > 0 ? `${countyAcres} acres` : mapAcres > 0 ? `≈${mapAcres.toFixed(2)} acres` : '— acres';
      }
    } catch (error) { console.warn(error); }
  };
  const wildfireDate = value => { const timestamp = Number(value); return Number.isFinite(timestamp) && timestamp > 0 ? new Date(timestamp).toLocaleDateString() : ''; };
  const wildfireHistoryForParcel = async apn => {
    if (wildfireHistoryByApn.has(apn)) return wildfireHistoryByApn.get(apn);
    const parcelUrl = new URL(parcelsQueryUrl);
    parcelUrl.search = new URLSearchParams({ f: 'json', where: `APN = '${String(apn).replace(/'/g, "''")}'`, outFields: 'APN', returnGeometry: 'true', outSR: '4326' });
    const parcelResponse = await fetch(parcelUrl);
    if (!parcelResponse.ok) throw new Error(`parcel geometry query returned ${parcelResponse.status}`);
    const parcelData = await parcelResponse.json();
    const geometry = parcelData.features?.[0]?.geometry;
    if (!geometry) return [];
    const fireUrl = new URL(wildfirePerimetersQueryUrl);
    const query = { f: 'json', where: "YEAR_ >= '1900' AND YEAR_ < '2019'", geometry: JSON.stringify(geometry), geometryType: 'esriGeometryPolygon', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', outFields: 'YEAR_,AGENCY,UNIT_ID,FIRE_NAME,ALARM_DATE,CONT_DATE,REPORT_AC,GIS_ACRES', returnGeometry: 'false', orderByFields: 'YEAR_ DESC' };
    fireUrl.search = new URLSearchParams(query);
    const recentFireUrl = new URL(recentWildfirePerimetersQueryUrl);
    recentFireUrl.search = new URLSearchParams({ ...query, where: '1=1', outFields: 'YEAR_,AGENCY,UNIT_ID,FIRE_NAME,INC_NUM,ALARM_DATE,CONT_DATE,CAUSE,GIS_ACRES,IRWINID' });
    const [fireResponse, recentFireResponse] = await Promise.all([fetch(fireUrl), fetch(recentFireUrl)]);
    if (!fireResponse.ok) throw new Error(`wildfire query returned ${fireResponse.status}`);
    if (!recentFireResponse.ok) throw new Error(`recent wildfire query returned ${recentFireResponse.status}`);
    const [fireData, recentFireData] = await Promise.all([fireResponse.json(), recentFireResponse.json()]);
    if (fireData.error) throw new Error(fireData.error.message || 'wildfire query failed');
    if (recentFireData.error) throw new Error(recentFireData.error.message || 'recent wildfire query failed');
    const unique = new Map();
    for (const fire of [...(fireData.features || []), ...(recentFireData.features || [])].map(feature => feature.attributes).filter(Boolean)) unique.set(`${fire.FIRE_NAME}|${fire.ALARM_DATE}|${fire.INC_NUM || ''}`, fire);
    const fires = [...unique.values()].sort((a, b) => Number(b.ALARM_DATE || 0) - Number(a.ALARM_DATE || 0));
    wildfireHistoryByApn.set(apn, fires);
    return fires;
  };
  const wildfireHistorySection = apn => `<section class="sales-history wildfire-history" data-wildfire-history><h4>Historic wildfire perimeters</h4><p class="muted">Checking county incident perimeters…</p></section>`;
  const officialAddress = properties => {
    const number = properties.FullAddNum || [properties.AddNum_Pre, properties.AddNumber, properties.AddNum_Suf].filter(Boolean).join('');
    const street = String(properties.FullSt_Add || '').trim();
    return (street && (!number || new RegExp(`^${String(number).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\s|$)`, 'i').test(street)) ? street : [number, street].filter(Boolean).join(' ')).replace(/\s+/g, ' ').trim();
  };
  const addressPointsForParcel = async apn => {
    if (addressPointsByApn.has(apn)) return addressPointsByApn.get(apn);
    const parcelUrl = new URL(parcelsQueryUrl);
    parcelUrl.search = new URLSearchParams({ f: 'json', where: `APN = '${String(apn).replace(/'/g, "''")}'`, outFields: 'APN', returnGeometry: 'true', outSR: '4326' });
    const parcelResponse = await fetch(parcelUrl);
    if (!parcelResponse.ok) throw new Error(`parcel geometry query returned ${parcelResponse.status}`);
    const parcelData = await parcelResponse.json();
    const geometry = parcelData.features?.[0]?.geometry;
    if (!geometry) return { official: [], nearby: [] };
    const query = { f: 'json', where: '1=1', geometry: JSON.stringify(geometry), geometryType: 'esriGeometryPolygon', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', outFields: 'FullAddNum,FullSt_Add,MSAGComm,Post_Code,title,Longitude,Latitude', returnGeometry: 'false' };
    const officialUrl = new URL(addressPointsQueryUrl); officialUrl.search = new URLSearchParams(query);
    const officialResponse = await fetch(officialUrl);
    if (!officialResponse.ok) throw new Error(`address point query returned ${officialResponse.status}`);
    const officialData = await officialResponse.json();
    if (officialData.error) throw new Error(officialData.error.message || 'address point query failed');
    const result = { official: (officialData.features || []).map(feature => feature.attributes).filter(Boolean) };
    addressPointsByApn.set(apn, result);
    return result;
  };
  const addressPointsSection = () => '';
  const updateAddressPoints = async apn => {
    const target = detailsElement.querySelector('[data-selected-address]'); if (!target || !apn) return;
    try {
      const { official } = await addressPointsForParcel(apn);
      if (!target.isConnected) return;
      const address = [...new Set(official.map(officialAddress).filter(Boolean))][0];
      target.textContent = address || '';
      target.hidden = !address;
    } catch (error) { if (target.isConnected) { target.textContent = ''; target.hidden = true; } console.warn(error); }
  };
  const updateWildfireHistory = async apn => {
    const target = detailsElement.querySelector('[data-wildfire-history]'); if (!target || !apn) return;
    try {
      const fires = await wildfireHistoryForParcel(apn);
      if (!target.isConnected) return;
      target.innerHTML = `<h4>Historic wildfire perimeters</h4>${fires.length ? fires.map(fire => `<article><strong>${escapeHtml(fire.FIRE_NAME || 'Unnamed fire')} · ${escapeHtml(fire.YEAR_ || 'Year not reported')}</strong><span>${escapeHtml(fire.AGENCY || 'Agency not reported')}</span><small>${wildfireDate(fire.ALARM_DATE) ? `Alarmed ${escapeHtml(wildfireDate(fire.ALARM_DATE))}` : 'Alarm date not reported'}${fire.GIS_ACRES || fire.REPORT_AC ? ` · ${Number(fire.GIS_ACRES || fire.REPORT_AC).toLocaleString(undefined, { maximumFractionDigits: 1 })} mapped acres` : ''}</small></article>`).join('') : '<p class="muted">No county historic-fire perimeter intersects this parcel.</p>'}<p class="source-note">Intersection with a mapped incident perimeter—not burn severity, current fuels, damage, evacuation status, or insurance availability.</p>`;
    } catch (error) { if (target.isConnected) target.innerHTML = '<h4>Historic wildfire perimeters</h4><p class="muted">County perimeter history is temporarily unavailable.</p>'; console.warn(error); }
  };
  const parcelDirectionsLink = apn => {
    const point = parcelQueryPoint(apn); if (!point) return '';
    const url = new URL('https://www.google.com/maps/dir/');
    url.search = new URLSearchParams({ api: '1', origin: directionsOrigin, destination: `${point[1]},${point[0]}`, travelmode: 'driving' });
    return `<a class="directions-link" href="${escapeHtml(url.href)}" target="_blank" rel="noopener noreferrer">Directions from Mt. Shasta City Park ↗</a>`;
  };
  const bindResearchControls = apn => {
    detailsElement.querySelector('[data-copy-apn]')?.addEventListener('click', () => navigator.clipboard.writeText(apn));
    detailsElement.querySelector('[data-copy-mls]')?.addEventListener('click', event => navigator.clipboard.writeText(event.currentTarget.dataset.copyMls));
    detailsElement.querySelector('[data-parcelquest]')?.addEventListener('click', () => onParcelQuest(apn));
    detailsElement.querySelector('[data-close-parcel]')?.addEventListener('click', onClose);
  };
  const showParcelDetails = (properties, saleFeature = matchingSale(properties.APN)) => {
    const p = { ...(saleFeature?.properties || {}), ...properties }, records = saleFeature?.properties.records || p.records || [], salesHistory = saleFeature?.properties.salesHistory || p.salesHistory || [], archivedListings = saleFeature?.properties.archivedListings || p.archivedListings || [], soldExternalListings = saleFeature?.properties.soldExternalListings || p.soldExternalListings || [];
    const taxRecords = (getSaleData()?.features || []).filter(feature => feature.properties?.APN === p.APN).flatMap(feature => feature.properties.records || []).filter(record => record.kind === 'tax-delinquent');
    const directions = parcelDirectionsLink(p.APN), cards = records.filter(record => record.kind !== 'tax-delinquent').map((record, index) => recordCard(record, index === 0 ? directions : '')).join('');
    const dealerCards = soldExternalListings.map(record => `<article class="record previous-listing"><strong>Sold · dealer listing</strong><p>${escapeHtml(record.title || '')}</p><p>${record.price ? `Last advertised at ${money(record.price)} · ` : ''}${escapeHtml(record.acres || '—')} acres</p><p class="meta">Sale date and price not reported by dealer.</p>${record.url ? `<a href="${escapeHtml(record.url)}" target="_blank" rel="noopener">Open dealer listing ↗</a>` : ''}</article>`).join('');
    const previousCards = dealerCards + [...archivedListings, ...salesHistory].map(previousListingCard).join('');
    const reportedAcres = p.Acres ?? getApnIndex()[p.APN]?.acres;
    const initialAcres = reportedAcres != null && Number(reportedAcres) > 0 ? `${escapeHtml(reportedAcres)} acres` : '— acres';
    detailsElement.innerHTML = `<div class="details-heading"><h3>${escapeHtml(displayAddress(records) || soldExternalListings[0]?.title || archivedListings[0]?.title || salesHistory[0]?.title || 'Parcel')}</h3><button class="close-parcel" type="button" data-close-parcel aria-label="Close selected parcel" title="Close selected parcel">×</button></div><p class="meta"><span data-selected-acreage>${initialAcres}</span><span data-selected-zoning> · Zoning…</span>${p.APN ? `<span> · ${escapeHtml(p.APN)}</span>` : ''}</p><p class="meta" data-selected-address hidden></p>${cards || previousCards || `${directions}${taxRecords.length ? '' : '<p class="muted">Official county parcel. No current listing or auction record is attached.</p>'}`}${researchControls(p.APN, records)}${taxDelinquencySection(taxRecords)}${!previousCards ? salesHistorySection(salesHistory) : ''}${!previousCards ? archivedListingsSection(archivedListings) : ''}${addressPointsSection()}${wildfireHistorySection(p.APN)}`;
    detailsElement.querySelector('.research')?.insertAdjacentHTML('afterend', septicPermitHistoryHtml(p.APN));
    if (updateParcelUtilities && p.APN) {
      detailsElement.querySelector('.research')?.insertAdjacentHTML('afterend', parcelUtilitiesSection());
      updateParcelUtilities(detailsElement, p.APN);
    }
    updateParcelAcreage(p.APN, reportedAcres); updateParcelZoning(p.APN); updateAddressPoints(p.APN); updateWildfireHistory(p.APN); bindResearchControls(p.APN);
  };
  return { recordCard, showParcelDetails };
}

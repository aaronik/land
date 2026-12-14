'use strict';

const { JSDOM } = require('jsdom');
const { dealerStatus } = require('./external-listings');

const DEALER = 'California Outdoor Properties';
const COUNTY_PATH = '/locations/siskiyou-county';
const INDEX = `https://www.californiaoutdoorproperties.com${COUNTY_PATH}`;
const ORIGIN = new URL(INDEX).origin;
const PAGE_LIMIT = 10;
const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9'
};

function listingUrl(value) {
  const url = URL.parse(value || '', INDEX);
  if (!url || url.origin !== ORIGIN || !/^\/listing\/[a-z0-9-]+\/?$/i.test(url.pathname)) return null;
  return ORIGIN + url.pathname.replace(/\/$/, '');
}

function statusOf(node) {
  return dealerStatus(node.innerHTML) || (node.querySelector('img[src$="/icon_sale.png"]') ? 'Pending' : 'For Sale');
}

function parseIndex(html) {
  const dom = new JSDOM(html);
  try {
    const doc = dom.window.document;
    const count = doc.querySelector('.property-listing-title')?.textContent.match(/^\s*Siskiyou County Properties\s*\(([\d,]+)\)\s*$/i);
    if (!count || !doc.querySelector('#propertyList')) throw new Error('county inventory markup not recognized');
    const cards = [...doc.querySelectorAll('#propertyList .property')];
    const entries = cards.map(card => {
      const anchor = card.querySelector('.pr_title h3 a');
      const url = listingUrl(anchor?.getAttribute('href'));
      const title = anchor?.textContent.trim();
      if (!url || !title || !card.querySelector(`.pr_title a[href$="${COUNTY_PATH}"]`)) throw new Error('unrecognized county listing card');
      return { url, title, status: statusOf(card) };
    });
    const pages = [...doc.querySelectorAll('.pagination a[href]')].flatMap(anchor => {
      const url = URL.parse(anchor.getAttribute('href'), INDEX);
      const page = url?.pathname.match(/^\/locations\/siskiyou-county\/page\/(\d+)\/?$/)?.[1];
      return url?.origin === ORIGIN && page ? [Number(page)] : [];
    });
    return { total: Number(count[1].replaceAll(',', '')), entries, pages };
  } finally { dom.window.close(); }
}

function parseListing(html, entry) {
  const dom = new JSDOM(html);
  try {
    const doc = dom.window.document;
    const heading = doc.querySelector('.property_top');
    const title = heading?.querySelector('h1')?.textContent.trim();
    const stats = heading?.querySelector('h5')?.textContent || '';
    if (!title || !/\|\s*Siskiyou County\b/i.test(stats) || listingUrl(doc.querySelector('link[rel="canonical"]')?.getAttribute('href')) !== entry.url) {
      throw new Error('listing identity or county could not be confirmed');
    }
    const types = [...heading.querySelectorAll('.ptype a')].map(a => a.textContent.trim());
    const propertyType = types.includes('Commercial') ? 'commercial' : types.includes('Farms and Ranches') ? 'farm' : types.includes('Homes and Cabins') ? 'house' : 'land';
    const number = value => value ? Number(value.replaceAll(',', '')) : null;
    const fields = [...doc.querySelectorAll('.pml_add_info h5')];
    const field = pattern => {
      const value = fields.find(h => pattern.test(h.textContent.trim()))?.nextElementSibling;
      return value?.tagName === 'P' ? value : null;
    };
    // Only IDs in the title or a dedicated field, never numbers from prose
    // (which can describe a different property or nearby lot).
    const apns = [...new Set([...`${title} ${field(/^(?:APNs?|Assessor'?s Parcel Numbers?|Parcel Numbers?):?$/i)?.textContent || ''}`
      .matchAll(/\b(\d{3})\s*-\s*(\d{3})\s*-\s*(\d{3})(?:\s*-\s*\d{3})?\b/g)].map(m => m.slice(1, 4).join('-')))];
    const address = field(/^ADDRESS:$/i);
    const addressLines = address?.innerHTML.split(/<br\s*\/?\s*>/i).map(html => {
      const fragment = doc.createElement('template'); fragment.innerHTML = html;
      return fragment.content.textContent.trim();
    }) || [];
    const addr = addressLines.length === 2 && /^(\d+)\s+[^,]+$/.test(addressLines[0])
      ? addressLines[1].match(/^([^,]+),\s*(?:CA|California)\b(?:\s+(\d{5}))?$/i) : null;
    const listingStatus = doc.querySelector('.property_mid .slideshow_main');
    const badge = listingStatus ? statusOf(listingStatus) : 'For Sale';
    return {
      id: `california-outdoor-properties-${entry.url.split('/').at(-1)}`, title, url: entry.url, listingSource: DEALER,
      status: badge === 'Sold' || entry.status === 'Sold' ? 'Sold' : (badge === 'Pending' ? 'Pending' : entry.status),
      propertyType, propertySubType: types.join(', '), price: number(stats.match(/\$\s*([\d,]+)/)?.[1]),
      acres: number(stats.match(/\|\s*([\d,.]+)\s*(?:±\s*)?Acres/i)?.[1]), apns,
      address: addr ? { streetAddress: addressLines[0], city: addr[1].trim(), zip: addr[2] || '' } : null
    };
  } finally { dom.window.close(); }
}

async function refreshOutdoorProperties({ previous = { listings: [], review: [] }, fetchPage, matchParcel, manual = [], logger = console }) {
  let entries;
  try {
    const first = await fetchPage(INDEX).then(parseIndex);
    if (first.pages.some(page => page > PAGE_LIMIT)) throw new Error('unexpected county inventory size');
    const last = Math.max(1, ...first.pages);
    entries = new Map(first.entries.map(entry => [entry.url, entry]));
    for (let page = 2; page <= last; page++) {
      const next = await fetchPage(`${INDEX}/page/${page}`).then(parseIndex);
      if (next.total !== first.total) throw new Error('county inventory changed during pagination');
      for (const entry of next.entries) entries.set(entry.url, entry);
    }
    if (entries.size !== first.total) throw new Error(`incomplete county inventory (${entries.size}/${first.total})`);
  } catch (error) {
    logger.warn(`${DEALER} discovery unavailable: ${error.message}; keeping the last verified snapshot`);
    return previous;
  }

  const curated = new Set(manual.filter(item => !item.referenceListing).map(item => listingUrl(item.url)).filter(Boolean));
  const saved = new Map(previous.listings.filter(item => !curated.has(item.url)).map(item => [item.url, item]));
  const review = [];
  for (const [url, item] of saved) {
    // A complete index can say an ad isn't advertised, but not that it sold.
    if (!entries.has(url) && item.status !== 'Sold') saved.set(url, { ...item, advertised: false });
  }
  for (const entry of entries.values()) {
    if (curated.has(entry.url)) continue;
    try {
      const candidate = parseListing(await fetchPage(entry.url), entry);
      const { apns, address, ...listing } = candidate;
      if (listing.status === 'Sold' && saved.has(entry.url)) {
        saved.set(entry.url, { ...saved.get(entry.url), status: 'Sold', advertised: false });
        continue;
      }
      const match = await matchParcel(candidate);
      if (match?.apns?.length) saved.set(entry.url, { ...listing, ...match, advertised: listing.status !== 'Sold' });
      else review.push({ ...listing, apns, address, reason: 'No verified Siskiyou County parcel match' });
    } catch (error) {
      review.push({ ...entry, reason: error.message });
    }
  }
  return { listings: [...saved.values()].sort((a, b) => a.url.localeCompare(b.url)), review: review.sort((a, b) => a.url.localeCompare(b.url)) };
}

function mergeOutdoorListings(mlsRows, dealerRows) {
  const byApn = new Map();
  for (const row of mlsRows) {
    if (!byApn.has(row.APN)) byApn.set(row.APN, []);
    byApn.get(row.APN).push(row);
  }
  return dealerRows.filter(row => {
    // An APN alone can be shared by distinct listings. Require corroboration.
    const matches = byApn.get(row.APN)?.filter(mls => row.price > 0 && mls.price === row.price
      && row.acres > 0 && mls.acres > 0 && Math.abs(row.acres - mls.acres) <= Math.max(0.02, row.acres * 0.05));
    const mls = matches?.length === 1 ? matches[0] : null;
    if (!mls || row.status === 'Sold' || row.referenceListing) return true;
    mls.dealerLinks ??= [];
    if (!mls.dealerLinks.some(link => link.url === row.url)) mls.dealerLinks.push({ url: row.url, source: DEALER });
    return false;
  });
}

module.exports = { DEALER, HEADERS, INDEX, mergeOutdoorListings, parseIndex, parseListing, refreshOutdoorProperties };

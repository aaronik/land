'use strict';

const assert = require('node:assert/strict');
const { INDEX, DEALER, refreshOutdoorProperties, mergeOutdoorListings, parseListing } = require('./outdoor-properties');
const origin = new URL(INDEX).origin;
const url = slug => `${origin}/listing/${slug}`;
const card = (slug, badge = '') => `<div class="property">${badge}<div class="pr_title"><h3><a href="${url(slug)}">${slug}</a></h3><a href="${INDEX}">Siskiyou County, CA</a></div></div>`;
const index = (total, cards, next = '') => `<h1 class="property-listing-title">Siskiyou County Properties (${total})</h1><section id="propertyList">${cards}</section>${next}`;
const detail = (slug, { title = 'Test ranch', county = 'Siskiyou County', extra = '' } = {}) => `<link rel="canonical" href="${url(slug)}"><div class="property_top"><h1>${title}</h1><h5>$99,000 | 20 &plusmn; Acres | ${county}</h5><p class="ptype"><a>Farms and Ranches</a></p></div><p>Adjacent APN 036-250-440 is not included.</p><div class="pml_add_info"><h5>ADDRESS:</h5><p>123 Main Road<br>Fort Jones, California</p>${extra}</div>`;

async function main() {
  const previous = { listings: [{ url: url('removed'), status: 'For Sale', advertised: true }, { url: url('blocked'), status: 'For Sale', advertised: true }], review: [] };
  const pages = {
    [INDEX]: index(5, card('first', '<img src="/icon_sale.png">') + card('blocked'), `<div class="pagination"><a href="${INDEX}/page/2">2</a></div>`),
    [`${INDEX}/page/2`]: index(5, card('review') + card('outside') + card('manual')),
    [url('first')]: detail('first', { title: 'Test ranch (036-250-420)', extra: '<h5>APNs:</h5><p>036-250-421</p>' }),
    [url('review')]: detail('review'),
    [url('outside')]: detail('outside', { county: 'Shasta County' })
  };
  const matchParcel = async candidate => {
    assert.deepEqual(candidate.address, { streetAddress: '123 Main Road', city: 'Fort Jones', zip: '' });
    if (!candidate.apns.length) return null;
    assert.deepEqual(candidate.apns, ['036-250-420', '036-250-421']);
    return { apns: candidate.apns, parcelMatchConfidence: 'verified' };
  };
  const logger = { warn: () => {} };
  const result = await refreshOutdoorProperties({ previous, fetchPage: async url => {
    assert.notEqual(url, `${origin}/listing/manual`);
    if (!pages[url]) throw Error('403');
    return pages[url];
  }, matchParcel, manual: [{ url: url('manual') }], logger });
  assert.equal(result.listings.find(item => item.url === url('first')).status, 'Pending');
  assert.equal(result.listings.find(item => item.url === url('removed')).advertised, false);
  assert.equal(result.listings.find(item => item.url === url('removed')).status, 'For Sale');
  assert.equal(result.listings.find(item => item.url === url('blocked')).advertised, true);
  assert.deepEqual(result.review.map(item => item.url), ['blocked', 'outside', 'review'].map(url));
  assert.deepEqual(parseListing(detail('review'), { url: url('review'), status: 'For Sale' }).apns, []);
  for (const fetchPage of [async () => { throw Error('403'); }, async () => index(2, card('one'))]) {
    assert.equal(await refreshOutdoorProperties({ previous, fetchPage, matchParcel, logger }), previous);
  }

  const mls = [{ APN: '036-250-420', price: 99000, acres: 20 }];
  const dealer = { APN: '036-250-420', price: 99000, acres: 20, url: url('first') };
  const different = { ...dealer, price: 120000, url: url('other') };
  const sold = { ...dealer, status: 'Sold' };
  assert.deepEqual(mergeOutdoorListings(mls, [dealer, different, sold]), [different, sold]);
  assert.deepEqual(mls[0].dealerLinks, [{ url: url('first'), source: DEALER }]);
  console.log('Passed: supplemental Siskiyou inventory, parcel review, failure retention, and MLS overlap handling.');
}

main().catch(error => { console.error(error); process.exitCode = 1; });

'use strict';

const assert = require('node:assert/strict');
const { auctionSaleListLinks } = require('./refresh-data');

const origin = 'https://www.siskiyoucounty.gov';
const reoffer = '/DocumentCenter/View/5793/Tax-Sale---2026-June-Re-Offer-Sale-Listpdf';
const internet = '/DocumentCenter/View/5791/Tax-Sale---2026-May-Internet-Sale-Listpdf';
const html = `
  <a class="doc" href="${reoffer}">Tax Sale - 2026 June Re-Offer Sale List.pdf</a>
  <a href='${internet}'><span>Tax Sale - 2026 May Internet Sale List.pdf</span></a>
  <a href="${internet}#duplicate">Tax Sale - 2026 May Internet Sale List.pdf</a>
  <a href="/legacy/auction.PDF?download=1&amp;year=2025">Internet Sale List</a>
  <a href="/DocumentCenter/View/487/Tax-Sale---2025-Internet-List">Tax Sale - 2025 Internet List</a>
  <a href="/DocumentCenter/View/5794/Tax-Sale---2026-Publicationpdf">Tax Sale - 2026 Publication.pdf</a>
  <a href="/DocumentCenter/View/5792">Tax Sale - 2026 Excess Proceeds from Tax Sales.pdf</a>
  <a href="https://example.com/sale.pdf">Internet Sale List</a>
  <a href="/page/internet-sale-list">Internet Sale List</a>
`;

assert.deepEqual(auctionSaleListLinks(html), [
  { url: `${origin}${reoffer}`, label: 'Tax Sale - 2026 June Re-Offer Sale List.pdf' },
  { url: `${origin}${internet}`, label: 'Tax Sale - 2026 May Internet Sale List.pdf' },
  { url: `${origin}/legacy/auction.PDF?download=1&year=2025`, label: 'Internet Sale List' }
]);
assert.deepEqual(auctionSaleListLinks('<p>No auction is scheduled.</p>'), []);
console.log('County auction sale-list links: current and legacy formats passed');

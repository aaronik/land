'use strict';

const assert = require('node:assert/strict');
const { fetchMlsFeeds } = require('./refresh-data');

const site = 'https://broker.example';
const api = `${site}/-/AjaxSearch/idx_search`;
const source = { name: 'Fixture MLS', site, api, priority: 0 };
const fakeCookie = 'IDXSESS=test-session';
const types = ['homes-for-sale', 'commercial-for-sale', 'homes-sold', 'commercial-sold'];

function homepage() {
  const headers = new Headers();
  headers.append('Set-Cookie', 'unrelated=ignore-me; Path=/');
  headers.append('Set-Cookie', `${fakeCookie}; Path=/; HttpOnly; Secure`);
  return new Response('<html>Public homepage</html>', { headers });
}

async function main() {
  let bootstraps = 0;
  const searches = [];
  const landing = homepage();
  const feeds = await fetchMlsFeeds(async (url, options) => {
    assert.equal(options.redirect, 'error');
    if (url === `${site}/`) {
      bootstraps++;
      assert.equal(options.method, undefined);
      assert.equal(options.headers, undefined);
      return landing;
    }
    assert.equal(url, api);
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Cookie, fakeCookie);
    assert.equal(options.body.get('location'), 'Siskiyou County, CA');
    assert.equal(options.body.get('itemsPerPage'), '100');
    const type = options.body.get('listingType');
    const page = Number(options.body.get('page'));
    searches.push(`${type}:${page}`);
    const total = type === types[0] ? 101 : 1;
    const size = page === 1 ? Math.min(100, total) : 1;
    return Response.json({ success: true, total, listings: Array.from({ length: size }, (_, i) => ({
      mlsNo: `${type}-${page}-${i}`, streetAddress: `${page}-${i} Main`, propertyType: 'land'
    })) });
  }, [source]);
  assert.equal(bootstraps, 1);
  assert.equal(landing.bodyUsed, true);
  assert.deepEqual(searches.sort(), [...types.map(type => `${type}:1`), `${types[0]}:2`].sort());
  assert.deepEqual(feeds.map(feed => feed.length), [101, 1, 1, 1]);

  let calls = 0;
  await assert.rejects(fetchMlsFeeds(async () => {
    calls++;
    return new Response('No IDX cookie', { headers: { 'Set-Cookie': 'unrelated=ignore-me' } });
  }, [source]), /did not issue an IDXSESS cookie/);
  assert.equal(calls, 1, 'do not issue searches if the bootstrap failed');

  await assert.rejects(fetchMlsFeeds(async url => url === `${site}/` ? homepage() : new Response(fakeCookie), [source]), error => {
    assert.match(error.message, /IDX returned non-JSON for .+ page 1 \(HTTP 200\)/);
    assert.ok(!error.stack.includes(fakeCookie), 'upstream bodies and cookies are not logged');
    return true;
  });
  await assert.rejects(fetchMlsFeeds(async () => assert.fail('must not send cross-origin requests'), [
    { ...source, api: 'https://other.example/search' }
  ]), /must share an origin/);
  console.log('Passed: anonymous MLS session bootstrap, cookie scoping, pagination, and failure handling.');
}

main().catch(error => { console.error(error); process.exitCode = 1; });

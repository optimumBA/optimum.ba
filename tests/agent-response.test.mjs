import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest} from '../functions/_middleware.js';

const respond = (url, accept, status = 200) => onRequest({
  request: new Request(url, {headers: {Accept: accept}}),
  next: async () => new Response('<html></html>', {status, headers: {'Content-Type': 'text/html; charset=utf-8', Vary: 'Accept-Encoding'}}),
  env: {ASSETS: {fetch: async () => new Response('# Services', {headers: {'Content-Type': 'text/markdown; charset=utf-8'}})}},
});

for (const [accept, contentType] of [['text/html', 'text/html; charset=utf-8'], ['text/markdown', 'text/markdown; charset=utf-8']]) {
  test(`200 page response for ${accept} carries the canonical link without the query string`, async () => {
    const response = await respond('https://optimum.ba/services/?ref=feed', accept);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Link'), '<https://optimum.ba/services/>; rel="canonical", <https://optimum.ba/services.md>; rel="alternate"; type="text/markdown", <https://optimum.ba/llms.txt>; rel="describedby"; type="text/plain", <https://optimum.ba/sitemap.xml>; rel="sitemap"; type="application/xml"');
    assert.equal(response.headers.get('Content-Type'), contentType);
    assert.equal(response.headers.get('Vary'), 'Accept-Encoding, Accept');
    assert.equal(response.headers.get('Cache-Control'), 'private, no-cache');
  });
}

test('a missing page has no Link header', async () => {
  const response = await respond('https://optimum.ba/missing/', 'text/markdown', 404);
  assert.equal(response.status, 404);
  assert.equal(response.headers.get('Link'), null);
  assert.equal(response.headers.get('Content-Type'), 'text/markdown; charset=utf-8');
  assert.equal(response.headers.get('Vary'), 'Accept-Encoding, Accept');
  assert.equal(response.headers.get('Cache-Control'), 'private, no-cache');
});

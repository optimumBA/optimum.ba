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

const respondTwin = (url, {method = 'GET', status = 200, headers = {}, next} = {}) => onRequest({
  request: new Request(url, {method, headers}),
  next: next ?? (async () => new Response(method === 'HEAD' ? null : '# Twin', {status, headers: {'Content-Type': 'text/markdown; charset=utf-8', ETag: '"twin"'}})),
  env: {ASSETS: {fetch: async () => new Response('', {status: 404})}},
});

for (const [method, url, canonical] of [
  ['GET', 'https://optimum.ba/index.md', 'https://optimum.ba/'],
  ['HEAD', 'https://optimum.ba/index.md', 'https://optimum.ba/'],
  ['GET', 'https://optimum.ba/blog.md?ref=feed', 'https://optimum.ba/blog/'],
  ['HEAD', 'https://optimum.ba/blog/example.md', 'https://optimum.ba/blog/example/'],
]) {
  test(`200 ${method} ${url} names ${canonical} as canonical`, async () => {
    const response = await respondTwin(url, {method});
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Link'), `<${canonical}>; rel="canonical"`);
    assert.equal(response.headers.get('Content-Type'), 'text/markdown; charset=utf-8');
    assert.equal(response.headers.get('ETag'), '"twin"');
    assert.equal(await response.text(), method === 'HEAD' ? '' : '# Twin');
  });
}

test('a missing Markdown twin has no Link header', async () => {
  const response = await respondTwin('https://optimum.ba/blog/missing.md', {status: 404});
  assert.equal(response.status, 404);
  assert.equal(response.headers.get('Link'), null);
});

test('a twin request preferring Markdown keeps its conditional and range headers', async () => {
  const sent = {'If-None-Match': '"twin"', 'If-Modified-Since': 'Wed, 21 Oct 2015 07:28:00 GMT', Range: 'bytes=0-10', 'If-Range': '"twin"'};
  let received;
  await respondTwin('https://optimum.ba/blog.md', {
    headers: {Accept: 'text/markdown', ...sent},
    next: async request => {
      received = request.headers;
      return new Response(null, {status: 304});
    },
  });
  for (const [name, value] of Object.entries(sent)) assert.equal(received.get(name), value, name);
});

import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

// createRequire honours NODE_PATH, which is where the acceptance command provides Cucumber.
const {Given, When, Then} = createRequire(import.meta.url)('@cucumber/cucumber');

const TWIN_BODY = '# Twin\n';

// Cloudflare Pages _routes.json: `*` matches any text and an exclude rule wins over an include rule.
const matches = (pattern, pathname) =>
  new RegExp(`^${pattern.split('*').map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`).test(pathname);
const runsFunction = (routes, pathname) =>
  routes.include.some(pattern => matches(pattern, pathname)) && !routes.exclude.some(pattern => matches(pattern, pathname));

// The headers Pages sends for a static Markdown file (a missing one answers 404 with no-store).
function assetHeaders(status) {
  const headers = {
    'Content-Type': 'text/markdown; charset=utf-8',
    'Cache-Control': status === 404 ? 'no-store' : 'public, max-age=0, must-revalidate',
    'X-Content-Type-Options': 'nosniff',
  };
  if (status !== 404) headers.ETag = '"twin"';
  return headers;
}

async function servePages(routes, method, url, status) {
  const asset = () =>
    new Response(method === 'HEAD' || status === 304 ? null : TWIN_BODY, {status, headers: assetHeaders(status)});
  if (!runsFunction(routes, new URL(url).pathname)) return asset();
  const {onRequest} = await import(pathToFileURL(path.resolve('functions/_middleware.js')).href);
  return onRequest({
    request: new Request(url, {method}),
    next: async () => asset(),
    env: {ASSETS: {fetch: async () => new Response('', {status: 404})}},
  });
}

const links = value => (value ? value.split(/,\s*(?=<)/).map(link => link.trim()) : []);

Given('markdown-twin-canonical-link: the Pages routes are written by the site build script', function () {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'markdown-twin-'));
  try {
    fs.mkdirSync(path.join(work, 'dist'));
    fs.writeFileSync(
      path.join(work, 'dist', 'index.html'),
      '<html><head><title>Home</title></head><body><main><h1>Home</h1></main></body></html>'
    );
    fs.copyFileSync('agent-site.json', path.join(work, 'agent-site.json'));
    execFileSync('python3', [path.resolve('scripts/build-agent-content.py')], {cwd: work, stdio: 'pipe'});
    this.routes = JSON.parse(fs.readFileSync(path.join(work, 'dist', '_routes.json'), 'utf8'));
  } finally {
    fs.rmSync(work, {recursive: true, force: true});
  }
});

When('markdown-twin-canonical-link: Pages serves a {string} request for {string} from a static asset with status {int}', async function (method, url, status) {
  this.served = {method, status};
  this.response = await servePages(this.routes, method, url, status);
});

Then('markdown-twin-canonical-link: the Link header names {string} as the only canonical link', function (canonical) {
  assert.deepEqual(
    links(this.response.headers.get('Link')).filter(link => link.includes('rel="canonical"')),
    [`<${canonical}>; rel="canonical"`]
  );
});

Then('markdown-twin-canonical-link: the static asset status, headers and body reach the client', async function () {
  const {method, status} = this.served;
  assert.equal(this.response.status, status);
  for (const [name, value] of Object.entries(assetHeaders(status))) {
    assert.equal(this.response.headers.get(name), value, name);
  }
  assert.equal(await this.response.text(), method === 'HEAD' ? '' : TWIN_BODY);
});

When('markdown-twin-canonical-link: Pages serves these requests from static assets', async function (table) {
  this.linked = [];
  for (const {method, url, status} of table.hashes()) {
    const response = await servePages(this.routes, method, url, Number(status));
    assert.equal(response.status, Number(status), `${method} ${url}`);
    if (response.headers.get('Link') !== null) this.linked.push({method, url, status});
  }
});

Then('markdown-twin-canonical-link: only these responses carry a Link header', function (table) {
  assert.deepEqual(this.linked, table.hashes());
});

function runNode(world, args) {
  try {
    world.output = execFileSync(process.execPath, args, {encoding: 'utf8', stdio: 'pipe'});
    world.exitCode = 0;
  } catch (error) {
    if (typeof error.status !== 'number') throw error;
    world.output = error.stdout + error.stderr;
    world.exitCode = error.status;
  }
}

When('markdown-twin-canonical-link: node runs this module script from the repository root', function (script) {
  runNode(this, ['--input-type=module', '-e', script]);
});

Then('markdown-twin-canonical-link: the script exits with code {int}', function (code) {
  assert.equal(this.exitCode, code, this.output);
});

When('markdown-twin-canonical-link: node runs the tests in {string}', function (file) {
  runNode(this, ['--test', '--test-reporter=tap', file]);
});

Then('markdown-twin-canonical-link: the test run passes with at least one test', function () {
  assert.equal(this.exitCode, 0, this.output);
  assert.match(this.output, /^# pass [1-9]\d*$/m, this.output);
});

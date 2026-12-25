import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

// createRequire honours NODE_PATH, which is where the acceptance command provides Cucumber.
const {When, Then} = createRequire(import.meta.url)('@cucumber/cucumber');

const links = value => value.split(/,\s*(?=<)/).map(link => link.trim()).sort();
const expectedLinks = table => table.raw().map(([link]) => link).sort();

When('markdown-canonical-link-header: I run this Node script from the repository root', function (script) {
  try {
    this.output = execFileSync(process.execPath, ['-e', script], {encoding: 'utf8'});
    this.exitCode = 0;
  } catch (error) {
    if (typeof error.status !== 'number') throw error;
    this.output = error.stdout + error.stderr;
    this.exitCode = error.status;
  }
});

Then('markdown-canonical-link-header: the script exits with code {int}', function (code) {
  assert.equal(this.exitCode, code, this.output);
});

Then('markdown-canonical-link-header: the printed Link header holds exactly these links in any order', function (table) {
  const line = this.output.split('\n').find(entry => entry.startsWith('Link: '));
  assert.ok(line, `no "Link: " line in the output:\n${this.output}`);
  assert.deepEqual(links(line.slice('Link: '.length)), expectedLinks(table));
});

When('markdown-canonical-link-header: a {string} request for {string} accepting {string} gets an HTML page with status {int} that varies on {string}', async function (method, url, accept, status, vary) {
  const {onRequest} = await import(pathToFileURL(path.resolve('functions/_middleware.js')).href);
  this.response = await onRequest({
    request: new Request(url, {method, headers: {Accept: accept}}),
    next: async () => new Response('<html></html>', {status, headers: {'Content-Type': 'text/html; charset=utf-8', Vary: vary}}),
    env: {ASSETS: {fetch: async () => new Response('# Page', {status: 200, headers: {'Content-Type': 'text/markdown; charset=utf-8'}})}},
  });
});

Then('markdown-canonical-link-header: the response status is {int}', function (status) {
  assert.equal(this.response.status, status);
});

Then('markdown-canonical-link-header: the response has these headers', function (table) {
  for (const [name, value] of table.raw()) assert.equal(this.response.headers.get(name), value, name);
});

Then('markdown-canonical-link-header: the Link header holds exactly these links in any order', function (table) {
  assert.deepEqual(links(this.response.headers.get('Link') || ''), expectedLinks(table));
});

Then('markdown-canonical-link-header: the response has no Link header', function () {
  assert.equal(this.response.headers.get('Link'), null);
});

import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {createRequire} from 'node:module';

// createRequire honours NODE_PATH, which is where the acceptance command provides Cucumber.
const require = createRequire(import.meta.url);
const {Given, Then} = require('@cucumber/cucumber');

let built = false;

const article = slug => {
  const {load} = require('cheerio');
  return load(fs.readFileSync(`dist/blog/${slug}/index.html`, 'utf8'));
};

function run(command, args) {
  try {
    return execFileSync(command, args, {encoding: 'utf8', stdio: 'pipe', maxBuffer: 50 * 1024 * 1024});
  } catch (error) {
    if (typeof error.status !== 'number') throw error;
    assert.fail(`${command} ${args.join(' ')} exited with ${error.status}:\n${(error.stdout + error.stderr).slice(-4000)}`);
  }
}

Given('blog-ctr-descriptions-schema-links: the site is built', {timeout: 120000}, function () {
  if (built) return;
  fs.rmSync('dist', {recursive: true, force: true});
  run('npm', ['run', 'build']);
  built = true;
});

Then('blog-ctr-descriptions-schema-links: each post has exactly this description in its frontmatter and on its built page', function (table) {
  const matter = require('gray-matter');
  for (const [slug, description] of table.raw()) {
    const {data} = matter(fs.readFileSync(`content/blog/${slug}.md`, 'utf8'));
    assert.equal(data.description, description, `content/blog/${slug}.md frontmatter description`);
    assert.equal(article(slug)('meta[name="description"]').attr('content'), description, `${slug} meta description`);
  }
});

Then('blog-ctr-descriptions-schema-links: the existing test {string} in {string} passes', {timeout: 60000}, function (name, file) {
  const output = run(process.execPath, ['--test', '--test-reporter=tap', `--test-name-pattern=^${name}$`, file]);
  assert.match(output, /^# pass 1$/m, `test "${name}" in ${file} did not run and pass:\n${output}`);
});

Then('blog-ctr-descriptions-schema-links: each built article links to these posts after its closing text', function (table) {
  for (const [slug, closing, hrefs] of table.raw()) {
    const $ = article(slug);
    // Record where each link starts within the article text, in document order.
    let text = '';
    const links = [];
    const walk = node => {
      if (node.type === 'text') text += node.data;
      if (node.name === 'a') links.push({href: node.attribs.href, label: $(node).text().trim(), start: text.length});
      for (const child of node.children || []) walk(child);
    };
    const body = $('.blog-post-body').get(0);
    assert.ok(body, `${slug} has no article body`);
    walk(body);
    const at = text.indexOf(closing);
    assert.ok(at >= 0, `${slug} lost its closing text "${closing}"`);
    for (const href of hrefs.split(' ')) {
      assert.ok(links.some(link => link.href === href && link.label && link.start >= at + closing.length), `${slug}: no link to ${href} after "${closing}"`);
      assert.ok(fs.existsSync(`dist${href}index.html`), `${slug}: ${href} is not a built page`);
    }
  }
});

Then('blog-ctr-descriptions-schema-links: the BlogPosting data of each built article has this image', function (table) {
  for (const [slug, image] of table.raw()) {
    const $ = article(slug);
    const posting = $('script[type="application/ld+json"]').toArray().map(node => JSON.parse($(node).text())).find(data => data['@type'] === 'BlogPosting');
    assert.ok(posting, `${slug} has no BlogPosting data`);
    if (image === 'none') assert.ok(!Object.hasOwn(posting, 'image'), `${slug} has no post image but its BlogPosting image is ${JSON.stringify(posting.image)}`);
    else assert.equal(posting.image, image, `${slug} BlogPosting image`);
  }
});

Then('blog-ctr-descriptions-schema-links: this shell command exits with code {int}', function (code, script) {
  let status = 0;
  let output = '';
  try {
    output = execFileSync('sh', ['-c', script], {encoding: 'utf8', stdio: 'pipe'});
  } catch (error) {
    if (typeof error.status !== 'number') throw error;
    status = error.status;
    output = error.stdout + error.stderr;
  }
  assert.equal(status, code, output);
});

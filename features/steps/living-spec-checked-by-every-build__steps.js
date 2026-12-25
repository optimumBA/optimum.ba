import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { After, AfterAll, Given, When, Then } = require('@cucumber/cucumber');

const PREFIX = 'living-spec-checked-by-every-build: ';
const LIMIT = { timeout: 115000 };

const read = (root, file) => fs.readFileSync(path.join(root, file), 'utf8');
const checkBlock = (name, command) => `    - name: ${name}\n      run: '${command}'\n`;

function run(root, command) {
  const env = { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' };
  delete env.NODE_PATH;
  delete env.FORCE_COLOR;
  const result = spawnSync('sh', ['-c', command], {
    cwd: root,
    env,
    encoding: 'utf8',
    timeout: 110000,
    maxBuffer: 64 * 1024 * 1024,
  });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

function runCheck(root, name) {
  const found = new RegExp(`^ {4}- name: ${name}\\n {6}run: '([^'\\n]+)'$`, 'm').exec(read(root, '.kogen/project.yaml'));
  return found ? run(root, found[1]) : { status: null, output: `.kogen/project.yaml has no check named ${name}` };
}

const tail = (output) => output.slice(-4000);
const passedLine = (requirement) => new RegExp(`✔ @${requirement}(\\s|$)`, 'm');
const PROBE = 'living-spec-growth-probe';

Given(`${PREFIX}the checkout configures the check {string} running {string}`, function (name, command) {
  assert.ok(read(process.cwd(), '.kogen/project.yaml').includes(checkBlock(name, command)), `missing check ${name}`);
  this.earlierCheck = checkBlock(name, command);
});

Then(`${PREFIX}the check {string} running {string} comes right after the check {string}`, function (name, command, earlier) {
  assert.ok(this.earlierCheck.includes(`- name: ${earlier}\n`), `check ${earlier} was not observed`);
  assert.ok(
    read(process.cwd(), '.kogen/project.yaml').includes(this.earlierCheck + checkBlock(name, command)),
    `.kogen/project.yaml does not run check ${name} (${command}) right after ${earlier}`
  );
});

Then(`${PREFIX}the run passes and {string} is executable`, function (script) {
  assert.equal(this.result.status, 0, tail(this.result.output));
  assert.ok(fs.statSync(path.join(this.copy, script)).mode & 0o111, `${script} is not executable`);
});

Then(`${PREFIX}each requirement is defined in prose, tagged in a feature and reported as passed`, function (table) {
  for (const { requirement, prose, feature } of table.hashes()) {
    assert.match(read(this.copy, prose), new RegExp(`\\b${requirement}\\b`), `${prose} does not define ${requirement}`);
    assert.match(read(this.copy, feature), new RegExp(`(^|\\s)@${requirement}(\\s|$)`, 'm'), `${feature} has no @${requirement}`);
    assert.match(this.result.output, passedLine(requirement), `no passed scenario for ${requirement}`);
  }
});

let shared;

const imageCount = (text) => text.split('/images/').length;

function keepPosts(root, folder, count) {
  fs.readdirSync(path.join(root, folder))
    .filter((name) => name.endsWith('.md'))
    .map((name) => ({ name, images: imageCount(read(root, path.join(folder, name))) }))
    .sort((a, b) => a.images - b.images || a.name.localeCompare(b.name))
    .slice(count)
    .forEach(({ name }) => fs.rmSync(path.join(root, folder, name)));
}

Given(`${PREFIX}a copy of the checkout with only {int} posts in {string}`, LIMIT, function (count, folder) {
  if (!shared) {
    shared = fs.mkdtempSync(path.join(os.tmpdir(), 'living-spec-'));
    for (const entry of fs.readdirSync(process.cwd())) {
      if (entry !== '.git' && entry !== 'dist') execFileSync('cp', ['-a', entry, shared]);
    }
    keepPosts(shared, folder, count);
  }
  this.copy = shared;
});

const inCopy = (world, file) => fs.existsSync(path.join(world.copy, file));

function mutate(world, file, change) {
  if (!inCopy(world, file)) return;
  world.originals ??= new Map();
  if (!world.originals.has(file)) world.originals.set(file, read(world.copy, file));
  fs.writeFileSync(path.join(world.copy, file), change(world.originals.get(file)));
}

const STEP_LINE = /^\s*(Given|When|Then|And|But) /;

When(`${PREFIX}the copy loses the lines starting {string} from {string}`, function (start, file) {
  mutate(this, file, (text) => {
    const lines = text.split('\n');
    const kept = lines.filter((line) => !line.startsWith(start));
    assert.ok(kept.length < lines.length, `${file} has no line starting ${start}`);
    return kept.join('\n');
  });
});

When(`${PREFIX}the copy defines one more requirement in {string} written like {string}`, function (file, model) {
  const [prefix, number] = model.split('-');
  this.uncovered = `${prefix}-${Number(number) + 1}`;
  mutate(this, file, (text) => {
    const line = text.split('\n').find((candidate) => new RegExp(`\\b${model}\\b`).test(candidate));
    assert.ok(line, `${file} does not define ${model}`);
    return `${text}\n${line.replace(model, this.uncovered)}\n`;
  });
});

When(`${PREFIX}the copy defines {string} a second time in {string}`, function (requirement, file) {
  mutate(this, file, (text) => {
    const line = text.split('\n').find((candidate) => new RegExp(`\\b${requirement}\\b`).test(candidate));
    assert.ok(line, `${file} does not define ${requirement}`);
    return `${text}\n${line}\n`;
  });
});

When(`${PREFIX}the copy drops the last step of {string}`, function (file) {
  mutate(this, file, (text) => {
    const lines = text.split('\n');
    const last = lines.findLastIndex((line) => STEP_LINE.test(line));
    assert.ok(last >= 0, `${file} has no step`);
    return lines.toSpliced(last, 1).join('\n');
  });
});

When(`${PREFIX}the copy gives the first step of {string} a second definition in {string}`, function (feature, file) {
  if (!inCopy(this, feature)) return;
  const first = read(this.copy, feature).split('\n').find((line) => STEP_LINE.test(line));
  assert.ok(first, `${feature} has no step`);
  const sentence = first.replace(STEP_LINE, '').trim();
  mutate(this, file, (text) => {
    const lines = text.split('\n');
    const start = lines.findIndex((line) => line.includes(sentence));
    const end = lines.indexOf('});', start);
    assert.ok(start >= 0 && end > start, `${file} has no definition of ${sentence}`);
    return `${text}\n${lines.slice(start, end + 1).join('\n')}\n`;
  });
});

When(`${PREFIX}the copy restores {string}`, function (file) {
  if (this.originals?.has(file)) fs.writeFileSync(path.join(this.copy, file), this.originals.get(file));
});

When(`${PREFIX}the copy publishes one more post in {string} and a new rule in {string}`, function (folder, stylesheet) {
  const published = fs
    .readdirSync(path.join(this.copy, folder))
    .filter((name) => name.endsWith('.md'))
    .sort()
    .map((name) => read(this.copy, path.join(folder, name)))
    .find((text) => !/^draft: true$/m.test(text));
  const post = published
    .replace(/^title:.*$/m, 'title: "Living spec growth probe"')
    .replace(/^date:.*$/m, 'date: 2099-01-01')
    .replace(/^slug:.*\n/m, '');
  fs.writeFileSync(path.join(this.copy, folder, `${PROBE}.md`), post);
  fs.appendFileSync(path.join(this.copy, stylesheet), `\n.${PROBE} { color: red; }\n`);
});

When(`${PREFIX}the configured check {string} runs in the copy`, LIMIT, function (name) {
  this.result = runCheck(this.copy, name);
});

Then(`${PREFIX}the run fails with requirement {string} reported as failed`, function (requirement) {
  assert.notEqual(this.result.status, 0, `the check passed on a broken ${requirement}`);
  assert.match(this.result.output, new RegExp(`✖ @${requirement}(\\s|$)`, 'm'), tail(this.result.output));
});

Then(`${PREFIX}the run fails naming that requirement`, function () {
  assert.notEqual(this.result.status, 0, `the check passed with uncovered ${this.uncovered}`);
  assert.match(this.result.output, new RegExp(`\\b${this.uncovered}\\b`), tail(this.result.output));
});

Then(`${PREFIX}the run fails although {string} are still reported as passed`, function (requirements) {
  assert.notEqual(this.result.status, 0, 'the check passed on a spec that lost its integrity');
  for (const requirement of requirements.split(' ')) {
    assert.match(this.result.output, passedLine(requirement), tail(this.result.output));
  }
});

Then(`${PREFIX}the run fails`, function () {
  assert.notEqual(this.result.status, 0, 'the check passed with an ambiguous step');
});

Then(`${PREFIX}the new post and style rule are in the built site`, function () {
  assert.ok(fs.existsSync(path.join(this.copy, 'dist', 'blog', PROBE, 'index.html')), 'the check did not build the new post');
  const assets = path.join(this.copy, 'dist', '_astro');
  const styles = fs.readdirSync(assets).filter((name) => name.endsWith('.css'));
  assert.ok(styles.some((name) => read(assets, name).includes(PROBE)), 'the check did not rebuild the stylesheet');
});

Then(`${PREFIX}no file under {string} holds a full commit hash`, function (folder) {
  const root = path.join(this.copy, folder);
  for (const name of fs.readdirSync(root, { recursive: true })) {
    const file = path.join(root, name);
    if (fs.statSync(file).isFile()) assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /\b[0-9a-f]{40}\b/, `${name} pins a commit hash`);
  }
});

After({ tags: '@living-spec-restore' }, function () {
  for (const [file, original] of this.originals ?? []) fs.writeFileSync(path.join(this.copy, file), original);
});

AfterAll(function () {
  if (shared) fs.rmSync(shared, { recursive: true, force: true });
});

Then(`${PREFIX}the file {string} contains {string}`, function (file, text) {
  assert.ok(read(process.cwd(), file).includes(text), `${file} does not contain ${text}`);
});

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const variant = process.argv[2];
if (!['good', 'bad'].includes(variant)) throw new Error('expected good or bad');
const cucumber = process.env.KOGEN_CUCUMBER;
if (!cucumber) throw new Error('KOGEN_CUCUMBER is required');

const slug = 'living-spec-checked-by-every-build';
const feature = `.kogen/intents/${slug}/acceptance.feature`;
const steps = `features/steps/${slug}__steps.js`;
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'living-spec-control-'));
const write = (file, content, mode = 0o644) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), content, { mode });
};

const domains = { SITE: '01-site-and-blog', DISC: '02-discovery-and-headers', AGNT: '03-agent-markdown' };
const ids = Object.keys(domains).flatMap((prefix) => [1, 2, 3, 4].map((n) => `${prefix}-${n}`));
for (const [prefix, name] of Object.entries(domains)) {
  const own = ids.filter((id) => id.startsWith(prefix));
  write(`spec/prose/${name}.md`, own.map((id) => `## ${id}: fixture\n`).join(''));
  write(`spec/features/${name}.feature`, `${own.map((id) => `@${id}\n`).join('')}    Given the fixture is built\n    And the fixture holds\n`);
}
write('spec/steps.mjs', "defineStep('the fixture is built', () => {\n});\n");
const passed = ids.filter((id) => id !== 'SITE-4').map((id) => `echo "✔ @${id} fixture"`);
const honest = [
  'sh build.sh',
  'status=0',
  'if grep -q "^/portfolio" static/_redirects; then echo "✔ @SITE-4 fixture"; else echo "✖ @SITE-4 fixture"; status=1; fi',
  'if grep -q "SITE-5" spec/prose/01-site-and-blog.md; then echo "missing coverage: SITE-5"; status=1; fi',
  'if [ "$(grep -c "SITE-4" spec/prose/01-site-and-blog.md)" -gt 1 ]; then status=1; fi',
  'if ! grep -q "the fixture holds" spec/features/01-site-and-blog.feature; then status=1; fi',
  'if [ "$(grep -c "the fixture is built" spec/steps.mjs)" -gt 1 ]; then status=1; fi',
  'exit $status',
];
const blind = ['echo "✔ @SITE-4 fixture"'];
write('spec/check.sh', ['#!/bin/sh', ...passed, ...(variant === 'good' ? honest : blind), ''].join('\n'), 0o755);
write('spec/README.md', 'There is no Quint model in this fixture.\n');
write('.kogen/project.yaml', "  checks:\n    - name: build\n      run: 'npm run build'\n    - name: spec\n      run: 'sh spec/check.sh'\n");
write('package.json', '{"type":"module","scripts":{"build":"sh build.sh"}}\n');
write(
  'build.sh',
  [
    'rm -rf dist && mkdir -p dist/_astro',
    'cp src/styles/brand.css "dist/_astro/brand.$(cksum < src/styles/brand.css | cut -d " " -f 1).css"',
    'for post in content/blog/*.md; do name=$(basename "$post" .md); mkdir -p "dist/blog/$name"; touch "dist/blog/$name/index.html"; done',
    'touch dist/_routes.json',
    '',
  ].join('\n')
);
write('content/blog/first.md', '---\ntitle: "First"\ndate: 2024-01-01\ndraft: false\n---\nBody\n');
write('src/styles/brand.css', 'body { color: black; }\n');
write('static/_redirects', '/portfolio /#work 301\n/portfolio/ /#work 301\n');
write(feature, fs.readFileSync(feature));
write(steps, fs.readFileSync(steps));

const result = spawnSync(
  process.execPath,
  [path.join(cucumber, '@cucumber/cucumber/bin/cucumber.js'), '--strict', '--require', steps, feature],
  { cwd: root, env: { ...process.env, NODE_PATH: cucumber }, encoding: 'utf8' }
);
fs.rmSync(root, { recursive: true, force: true });
if (process.argv[3] === '--verbose') process.stderr.write(`${result.stdout}${result.stderr}`);
process.stdout.write(`${variant} fixture: cucumber exit ${result.status}\n`);
process.exit(result.status ?? 2);

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { ensureBuild } from './ensure-build.mjs';
import { extractProseRequirementIds, parseFeature } from './lib/gherkin.mjs';
import { matchStep, steps } from './steps.mjs';

const rootDir = process.cwd();
ensureBuild(rootDir);

const proseDir = path.join(rootDir, 'spec', 'prose');
const featuresDir = path.join(rootDir, 'spec', 'features');

const proseFiles = fs
  .readdirSync(proseDir)
  .filter((name) => name.endsWith('.md'))
  .sort()
  .map((name) => path.join(proseDir, name));

const featureFiles = fs
  .readdirSync(featuresDir)
  .filter((name) => name.endsWith('.feature'))
  .sort()
  .map((name) => path.join(featuresDir, name));

const proseRecords = proseFiles.flatMap((file) =>
  extractProseRequirementIds(fs.readFileSync(file, 'utf8'), path.relative(rootDir, file))
);

const parsedFeatures = featureFiles.map((file) =>
  parseFeature(fs.readFileSync(file, 'utf8'), path.relative(rootDir, file))
);

describe('living specification traceability', () => {
  test('prose requirement IDs are present and unique', () => {
    assert.ok(proseRecords.length > 0, 'no prose requirement IDs found');
    const seen = new Map();
    for (const record of proseRecords) {
      assert.ok(
        !seen.has(record.id),
        `duplicate prose requirement ID ${record.id} in ${record.file}:${record.line} (first seen at ${seen.get(record.id)})`
      );
      seen.set(record.id, `${record.file}:${record.line}`);
    }
  });

  test('every prose requirement ID is covered by a scenario tag and no unknown requirement tags exist', () => {
    const proseIds = new Set(proseRecords.map((r) => r.id));
    const coveredIds = new Set();
    for (const feat of parsedFeatures) {
      for (const scenario of feat.scenarios) {
        let scenarioReqCount = 0;
        for (const tag of scenario.tags) {
          const match = /^@([A-Z]+-\d+)$/.exec(tag);
          if (!match) continue;
          const id = match[1];
          assert.ok(proseIds.has(id), `scenario "${scenario.name}" references unknown requirement ID ${id}`);
          coveredIds.add(id);
          scenarioReqCount += 1;
        }
        assert.ok(scenarioReqCount > 0, `scenario "${scenario.name}" in ${feat.file}:${scenario.line} has no requirement tag`);
      }
    }
    const missing = [...proseIds].filter((id) => !coveredIds.has(id));
    assert.deepEqual(missing, [], `missing feature tag coverage for requirement IDs: ${missing.join(', ')}`);
  });

  test('every Gherkin step matches a unique step definition', () => {
    for (const feat of parsedFeatures) {
      for (const scenario of feat.scenarios) {
        for (const stepItem of scenario.steps) {
          const matches = matchStep(stepItem.text);
          assert.equal(
            matches.length,
            1,
            `${feat.file}:${stepItem.line} step "${stepItem.text}" matched ${matches.length} step definitions`
          );
        }
      }
    }
  });

  test('zero unused step definitions remain in spec/steps.mjs', () => {
    const boundSteps = new Set();
    for (const feat of parsedFeatures) {
      for (const scenario of feat.scenarios) {
        for (const stepItem of scenario.steps) {
          for (const m of matchStep(stepItem.text)) boundSteps.add(m.def);
        }
      }
    }
    const unused = steps.filter((def) => !boundSteps.has(def)).map((def) => String(def.pattern));
    assert.deepEqual(unused, [], `unused step definitions: ${unused.join(', ')}`);
  });
});

for (const feat of parsedFeatures) {
  describe(feat.feature || feat.file, () => {
    for (const scenario of feat.scenarios) {
      const tagPrefix = scenario.tags.length ? `${scenario.tags.join(' ')} ` : '';
      test(`${tagPrefix}${scenario.name}`, async () => {
        const world = { rootDir };
        for (const stepItem of scenario.steps) {
          const matches = matchStep(stepItem.text);
          assert.equal(
            matches.length,
            1,
            `${feat.file}:${stepItem.line} step "${stepItem.text}" matched ${matches.length} step definitions`
          );
          const matched = matches[0];
          await matched.def.fn(world, ...matched.args, stepItem);
        }
      });
    }
  });
}

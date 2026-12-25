export function extractProseRequirementIds(text, file) {
  const found = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const match = /^#{1,6}\s+((?:SITE|DISC|AGNT)-\d+)\b/.exec(lines[i].trim());
    if (match) {
      found.push({ id: match[1], file, line: i + 1 });
    }
  }
  return found;
}

export function parseFeature(text, file) {
  const lines = text.split(/\r?\n/);
  let feature = '';
  let featureTags = [];
  let pendingTags = [];
  let current = null;
  let lastStep = null;
  const scenarios = [];
  let inDocString = false;
  let docStringLines = [];

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (inDocString) {
      if (trimmed.startsWith('"""')) {
        if (lastStep) lastStep.docString = docStringLines.join('\n');
        inDocString = false;
        docStringLines = [];
      } else {
        docStringLines.push(raw);
      }
      continue;
    }

    if (!trimmed || trimmed.startsWith('#')) continue;

    if (trimmed.startsWith('@')) {
      pendingTags.push(...trimmed.split(/\s+/).filter((t) => t.startsWith('@')));
      continue;
    }

    const featureMatch = /^Feature:\s*(.*)$/.exec(trimmed);
    if (featureMatch) {
      feature = featureMatch[1].trim();
      featureTags = pendingTags;
      pendingTags = [];
      continue;
    }

    const scenarioMatch = /^Scenario(?: Outline)?:\s*(.*)$/.exec(trimmed);
    if (scenarioMatch) {
      current = {
        name: scenarioMatch[1].trim(),
        tags: [...featureTags, ...pendingTags],
        line: i + 1,
        steps: [],
      };
      pendingTags = [];
      lastStep = null;
      scenarios.push(current);
      continue;
    }

    if (trimmed.startsWith('"""') && lastStep) {
      inDocString = true;
      docStringLines = [];
      continue;
    }

    if (trimmed.startsWith('|') && trimmed.endsWith('|') && lastStep) {
      const cells = trimmed
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim());
      if (!lastStep.table) lastStep.table = [];
      lastStep.table.push(cells);
      continue;
    }

    const stepMatch = /^(Given|When|Then|And|But)\s+(.+)$/.exec(trimmed);
    if (stepMatch && current) {
      lastStep = {
        keyword: stepMatch[1],
        text: stepMatch[2].trim(),
        line: i + 1,
        table: null,
        docString: null,
      };
      current.steps.push(lastStep);
    }
  }

  return { file, feature, tags: featureTags, scenarios };
}

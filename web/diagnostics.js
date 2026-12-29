// Only swap the two root lines of the bundled fixture. Never rewrite user YAML.
export function orderSources(example) {
  if (example.id !== 'pr15') return [];
  const [header, first, second, ...rest] = example.source.split('\n');
  return [example.source, [header, second, first, ...rest].join('\n')];
}

const checks = (step) => (step.queries || []).filter((q) => q.method === 'requirement_satisfied_by?');

// Compare the trial with the graph snapshot, not the already mutated stack.
export function exclusions(events, index) {
  const step = events[index];
  const trial = events[index - 1];
  if (step.kind !== 'activate' || trial?.kind !== 'try' || trial.name !== step.name) return [];
  const kept = step.graph.find((v) => v.name === step.name).versions;
  return trial.stack.at(-1).sets[0].filter((version) => !kept.includes(version));
}

// A later true answer is evidence about that check, not proof of a solution.
// Do not relate checks across branches that have been unwound.
export function changedChecks(events, index) {
  const step = events[index];
  if (step.kind !== 'conflict') return [];
  const passed = new Set(
    checks(step)
      .filter((q) => q.values[0] === 'true')
      .map((q) => q.argument),
  );
  for (let i = index - 1; i >= 0; i--) {
    const earlier = events[i];
    if (earlier.kind === 'rewind') break;
    if (earlier.name !== step.name || earlier.kind !== 'activate') continue;
    const removed = exclusions(events, i);
    return checks(earlier)
      .filter(
        (q) =>
          q.values[0] === 'false' &&
          passed.has(q.argument) &&
          removed.some((v) => q.argument === earlier.req + ' ← ' + v),
      )
      .map((q) => ({ argument: q.argument, index: i }));
  }
  return [];
}

export function orderSummary(data) {
  const steps = data.events;
  const initial = steps.findIndex((e) => e.name === 'b' && e.kind === 'activate');
  const explicit = steps.findIndex((e) => e.name === 'd' && e.kind === 'activate');
  const intersection = steps.findIndex((e) => e.name === 'b' && ['conflict', 'filter'].includes(e.kind));
  const beta = '2.0.0.beta';
  const version = data.order?.find((p) => p.name === 'b')?.version;
  return {
    roots: Object.keys(data.input.dependencies).join(' → '),
    outcome: version ? 'b ' + version : '解決失敗',
    steps: [
      { index: initial, label: exclusions(steps, initial).includes(beta) ? 'β を除外' : 'β を保持' },
      { index: explicit, label: 'd → b を追加' },
      { index: intersection, label: steps[intersection].kind === 'conflict' ? '衝突' : '絞り込み' },
    ].sort((a, b) => a.index - b.index),
  };
}

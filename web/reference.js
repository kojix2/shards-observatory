// Independent finite-catalog semantics. The search below does not consult
// Molinillo's ordering, graph, conflicts, or choices.
const letters = /[a-z]/i;
const numeric = (x) => /^\d+$/.test(x) && Number(x) <= 2147483647;
const cmp = (a, b) => (a > b) - (a < b);

function natural(a, b) {
  while (a || b) {
    const [, x, i, ax] = /^(\D*)(\d*)(.*)$/.exec(a);
    const [, y, j, by] = /^(\D*)(\d*)(.*)$/.exec(b);
    const diff = cmp(x, y) || (numeric(i) && numeric(j) ? cmp(+i, +j) : cmp(i, j));
    if (diff) return diff;
    a = ax;
    b = by;
  }
  return 0;
}

// Shards version segments are not SemVer: e.g. 1.0 == 1.0.0 and
// 1.0.0.rc2 < 1.0.rc10. Supported input syntax is bounded by Experiment.
export function compare(a, b) {
  const left = a.split(/[.-]/),
    right = b.split(/[.-]/);
  const tail = (parts, i) => parts.slice(i).find((p) => !/^0+$/.test(p));
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const x = left[i],
      y = right[i];
    if (!x || !y) {
      const rest = tail(x ? left : right, i);
      return !rest ? 0 : (x ? 1 : -1) * (letters.test(rest) ? -1 : 1);
    }
    if (numeric(x) !== numeric(y)) {
      const numberFirst = numeric(x);
      const rest = tail(numberFirst ? left : right, i);
      const word = numberFirst ? y : x;
      const diff = rest && letters.test(rest) ? natural(rest, word) : 1;
      return numberFirst ? diff : -diff;
    }
    const diff = natural(x, y);
    if (diff) return diff;
  }
  return 0;
}

export function matches(version, requirement) {
  return requirement.split(',').every((part) => {
    const rule = part.trim();
    if (rule === '*') return true;
    const [, op = '=', v] = /^(~>|>=|<=|!=|=|<|>)?\s*(\d.*)$/.exec(rule);
    const d = compare(version, v);
    switch (op) {
      case '=':
        return d === 0;
      case '!=':
        return d !== 0;
      case '>':
        return d > 0;
      case '<':
        return d < 0;
      case '>=':
        return d >= 0;
      case '<=':
        return d <= 0;
      case '~>': {
        const prefix = v.includes('.') ? v.slice(0, v.lastIndexOf('.')) : v;
        return d >= 0 && version.startsWith(prefix) && !/[a-z0-9]/i.test(version[prefix.length] ?? '');
      }
    }
  });
}

export function orderedEntries(input, section) {
  const names = input.rootOrder?.[section] ?? Object.keys(input[section]);
  return names.filter((n) => Object.hasOwn(input[section], n)).map((n) => [n, input[section][n]]);
}

export function roots(input, dev) {
  return [
    ...orderedEntries(input, 'dependencies'),
    ...(dev ? orderedEntries(input, 'development_dependencies') : []),
  ];
}

const effective = (input, name, req) =>
  Object.hasOwn(input.overrides, name) ? input.overrides[name] : req;

// install follows the reachable locked subgraph until a requirement no longer matches.
function locks(input, options) {
  const fixed = new Map();
  function visit([name, req]) {
    if (fixed.has(name) || !Object.hasOwn(input.lock, name)) return;
    const version = input.lock[name];
    if (!matches(version, effective(input, name, req))) return;
    fixed.set(name, version);
    Object.entries(input.catalog[name][version]).forEach(visit);
  }
  if (options.command === 'install') roots(input, options.dev).forEach(visit);
  return fixed;
}

function acyclic(input, chosen) {
  const seen = new Set(),
    path = new Set();
  function visit(name) {
    if (path.has(name)) return false;
    if (seen.has(name)) return true;
    path.add(name);
    if (!Object.keys(input.catalog[name][chosen.get(name)]).every(visit)) return false;
    path.delete(name);
    seen.add(name);
    return true;
  }
  return [...chosen.keys()].every(visit);
}

// Extend only the reachable closure. A later edge may opt in to a prerelease,
// so prerelease eligibility is checked only on complete assignments.
export function enumerate(input, options, { nodes = 100000, solutions = 10000 } = {}) {
  const fixed = locks(input, options);
  const chosen = new Map(),
    found = [];
  let visited = 0,
    limit = '';
  function search(needs) {
    if (limit) return;
    if (++visited > nodes) {
      limit = '探索状態の上限';
      return;
    }
    const required = new Map();
    for (const [name, raw] of needs) {
      const req = effective(input, name, raw);
      if (chosen.has(name) && !matches(chosen.get(name), req)) return;
      if (!required.has(name)) required.set(name, []);
      required.get(name).push(req);
    }
    for (const [name, reqs] of required) {
      if (chosen.has(name)) continue;
      for (const [version, deps] of Object.entries(input.catalog[name])) {
        if (fixed.has(name) && fixed.get(name) !== version) continue;
        if (!reqs.every((req) => matches(version, req))) continue;
        chosen.set(name, version);
        search(needs.concat(Object.entries(deps)));
        chosen.delete(name);
        if (limit) return;
      }
      return;
    }
    for (const [name, version] of chosen) {
      if (letters.test(version) && !required.get(name).some((r) => letters.test(r))) return;
    }
    if (!acyclic(input, chosen)) return;
    if (found.length >= solutions) {
      limit = '解の保存上限';
      return;
    }
    found.push(Object.fromEntries(chosen));
  }
  search(roots(input, options.dev));
  return { solutions: found, visited: Math.min(visited, nodes), limit };
}

export function verdict(reference, data) {
  if (!data?.events?.length || reference.limit) return 'unknown';
  const end = data.events.at(-1);
  if (data.error) {
    if (end.kind !== 'conflict' || end.target !== -1) return 'unknown';
    return reference.solutions.length ? 'missed' : 'unsat';
  }
  if (end.kind !== 'final' || !data.order) return 'unknown';
  const ok = reference.solutions.some(
    (s) =>
      Object.keys(s).length === data.order.length &&
      data.order.every(({ name, version }) => s[name] === version),
  );
  return ok && new Set(data.order.map((p) => p.name)).size === data.order.length ? 'valid' : 'invalid';
}

// A trial selects ONE branch. Compare its compatible solutions immediately
// before/after pruning, never sibling branches or the alternatives at finalization.
export function losses(reference, events) {
  if (reference.limit || !reference.solutions.length) return [];
  const out = [];
  for (let index = 1; index < events.length; index++) {
    const trial = events[index - 1],
      step = events[index];
    if (
      trial.kind !== 'try' ||
      step.name !== trial.name ||
      !['activate', 'filter', 'conflict'].includes(step.kind)
    )
      continue;
    const versions = trial.stack.at(-1)?.sets[0] ?? [];
    const name = trial.name;
    const before = reference.solutions.filter(
      (s) =>
        Object.hasOwn(s, name) &&
        (!versions.length || versions.includes(s[name])) &&
        trial.graph.every((v) => !v.versions.length || v.versions.includes(s[v.name])),
    );
    if (!before.length) continue;
    const kept = step.kind === 'conflict' ? [] : step.graph.find((v) => v.name === name).versions;
    const dropped = before.filter((s) => !kept.includes(s[name]));
    if (!dropped.length) continue;
    out.push({
      index,
      loop: step.loop,
      name,
      versions: [...new Set(dropped.map((s) => s[name]))],
      before: before.length,
      after: before.length - dropped.length,
      example: dropped[0],
      kind: versions.length ? step.kind : 'empty',
    });
  }
  return out;
}

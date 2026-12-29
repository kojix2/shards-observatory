import { enumerate, losses, roots, orderedEntries, verdict } from './reference.js';

const sections = ['dependencies', 'development_dependencies', 'lock', 'overrides'];
const factorial = (n) => (n < 2 ? 1n : BigInt(n) * factorial(n - 1));
const size = (input) =>
  Object.values(input.catalog).reduce(
    (sum, vs) => sum + 1 + Object.values(vs).reduce((n, deps) => n + 1 + Object.keys(deps).length, 0),
    0,
  ) + sections.reduce((n, k) => n + Object.keys(input[k]).length, 0);

// YAML is generated only for derived cases. The original text stays available.
export function yaml(input) {
  const quote = JSON.stringify;
  const key = (name) => (/^[a-zA-Z_][\w-]*$/.test(name) ? name : quote(name));
  const lines = [];
  function emit(group, indent) {
    for (const [name, req] of Object.entries(group)) lines.push(indent + key(name) + ': ' + quote(req));
  }
  for (const section of sections) {
    if (!Object.keys(input[section]).length) continue;
    lines.push(section + ':');
    for (const [name, req] of orderedEntries(input, section))
      lines.push('  ' + key(name) + ': ' + quote(req));
  }
  lines.push('catalog:' + (Object.keys(input.catalog).length ? '' : ' {}'));
  for (const [name, releases] of Object.entries(input.catalog)) {
    lines.push('  ' + key(name) + ':');
    for (const [version, deps] of Object.entries(releases)) {
      lines.push('    ' + quote(version) + ':' + (Object.keys(deps).length ? '' : ' {}'));
      emit(deps, '      ');
    }
  }
  return lines.join('\n') + '\n';
}

function* permute(items) {
  if (!items.length) {
    yield [];
    return;
  }
  for (let i = 0; i < items.length; i++) {
    const rest = items.slice();
    const [first] = rest.splice(i, 1);
    for (const tail of permute(rest)) yield [first, ...tail];
  }
}

// Preserve the Shards boundary between ordinary and development requirements.
// Probe the reverse order early, including when the iteration budget is small.
export function* variations(input, dev) {
  const a = orderedEntries(input, 'dependencies'),
    b = orderedEntries(input, 'development_dependencies');
  const seen = new Set();
  function* emit(x, y) {
    const key = JSON.stringify([x, y]);
    if (seen.has(key)) return;
    seen.add(key);
    yield {
      ...input,
      dependencies: Object.fromEntries(x),
      development_dependencies: Object.fromEntries(y),
      rootOrder: { dependencies: x.map((e) => e[0]), development_dependencies: y.map((e) => e[0]) },
    };
  }
  yield* emit(a, b);
  yield* emit([...a].reverse(), dev ? [...b].reverse() : b);
  for (const x of permute(a)) for (const y of dev ? permute(b) : [b]) yield* emit(x, y);
}

function trim(input) {
  const keep = new Set();
  function mark(name) {
    if (keep.has(name)) return;
    keep.add(name);
    for (const deps of Object.values(input.catalog[name])) Object.keys(deps).forEach(mark);
  }
  roots(input, true).forEach(([name]) => mark(name));
  for (const section of ['catalog', 'lock', 'overrides']) {
    for (const name of Object.keys(input[section])) if (!keep.has(name)) delete input[section][name];
  }
  return input;
}

function promote(input, section, name) {
  const releases = Object.values(input.catalog[name]);
  if (releases.length !== 1 || Object.keys(releases[0]).length !== 1) return;
  const [child] = Object.entries(releases[0]);
  if (Object.hasOwn(input[section], child[0])) return;
  const contracted = structuredClone(input);
  const promoted = orderedEntries(input, section).map((x) => (x[0] === name ? child : x));
  contracted[section] = Object.fromEntries(promoted);
  contracted.rootOrder[section] = promoted.map((x) => x[0]);
  return trim(contracted);
}

function* reductions(input) {
  // Contract a single-release wrapper, promoting its only child into the
  // same root slot. This makes the four-node example reducible to two.
  yield trim(structuredClone(input));
  // Shortening just one path can change the relative timing and mask the bug.
  // Also try removing a wrapper from all roots at once.
  let shorter = input;
  for (const section of sections.slice(0, 2)) {
    for (const name of Object.keys(input[section])) shorter = promote(shorter, section, name) ?? shorter;
  }
  if (shorter !== input) yield shorter;
  for (const section of sections) {
    for (const name of Object.keys(input[section])) {
      const next = structuredClone(input);
      delete next[section][name];
      yield trim(next);
      if (!['dependencies', 'development_dependencies'].includes(section)) continue;
      const contracted = promote(input, section, name);
      if (contracted) yield contracted;
    }
  }
  for (const [name, vs] of Object.entries(input.catalog)) {
    for (const [v, deps] of Object.entries(vs)) {
      if (Object.keys(vs).length > 1 && input.lock[name] !== v) {
        const next = structuredClone(input);
        delete next.catalog[name][v];
        yield trim(next);
      }
      for (const child of Object.keys(deps)) {
        const next = structuredClone(input);
        delete next.catalog[name][v][child];
        yield trim(next);
      }
    }
  }
}

const bug = (code) => code === 'missed' || code === 'invalid';
const success = (code) => code === 'valid' || code === 'invalid';
const nameList = (input, dev) => roots(input, dev).map(([name]) => name);
const sensitive = (rows) =>
  rows.some((r) => success(r.code)) && rows.some((r) => ['missed', 'unsat'].includes(r.code));

async function shrink(original, options, target, paired, run, progress, budget) {
  let best = size(original),
    attempts = 0,
    limited = false,
    partial = false,
    visited = 0;
  const seen = new Set();
  let replay, sameKind;
  // Traverse the reduction graph even through examples that pass. Failure
  // need not be monotone under deletion. Every edge strictly decreases size.
  const stack = [{ cost: best, children: reductions(original) }];
  outer: while (stack.length) {
    if (++visited > 5000) {
      limited = true;
      break;
    }
    const top = stack.at(-1);
    const { done, value: next } = top.children.next();
    if (done) {
      stack.pop();
      continue;
    }
    const cost = size(next);
    if (cost >= top.cost) continue;
    if (paired && roots(next, options.dev).length < 2) continue;
    const source = yaml(next);
    if (seen.has(source)) continue;
    seen.add(source);
    stack.push({ cost, children: reductions(next) });
    if (cost >= best) continue;
    const ref = enumerate(next, options);
    if (ref.limit) {
      partial = true;
      continue;
    }
    if (target === 'missed' && !ref.solutions.length) continue;
    let first;
    for (const variant of variations(next, options.dev)) {
      if (attempts >= budget) {
        limited = true;
        break outer;
      }
      const data = await run(yaml(variant));
      attempts++;
      progress('縮小', attempts, budget);
      const code = verdict(ref, data);
      if (code === 'unknown') partial = true;
      if (!first) {
        if (code !== target) break;
        first = data;
        if (paired) continue;
      } else if (code !== (target === 'missed' ? 'valid' : 'unsat')) continue;
      best = cost;
      replay = { source, losses: losses(ref, first.events), other: paired ? yaml(variant) : null };
      if (replay.losses.some((loss) => loss.kind === 'activate')) sameKind = replay;
      continue outer;
    }
  }
  return {
    attempts,
    limited: limited || partial,
    before: size(original),
    after: best,
    replay,
    sameKind: sameKind !== replay ? sameKind : null,
  };
}

export async function audit(data, options, run, progress = () => {}, limits = {}) {
  // Object.keys sorts integer-like names. Recover original root positions
  // from the requests that were actually handed to Molinillo.
  const names = data.events[0].requests.map((r) => r.split(' ')[0]);
  const split = Object.keys(data.input.dependencies).length;
  const input = {
    ...data.input,
    rootOrder: {
      dependencies: names.slice(0, split),
      development_dependencies: options.dev
        ? names.slice(split)
        : Object.keys(data.input.development_dependencies),
    },
  };
  const total = String(
    factorial(Object.keys(input.dependencies).length) *
      (options.dev ? factorial(Object.keys(input.development_dependencies).length) : 1n),
  );
  const reference = enumerate(input, options, limits);
  const rows = [];
  const maxOrders = limits.orders ?? 120;
  let witness;
  for (const variant of variations(input, options.dev)) {
    if (rows.length >= maxOrders) break;
    const source = rows.length ? yaml(variant) : null;
    const recording = source ? await run(source) : data;
    const code = verdict(reference, recording);
    const findings = code === 'unknown' ? [] : losses(reference, recording.events);
    if (!witness && bug(code)) witness = { variant, code };
    rows.push({
      names: nameList(variant, options.dev),
      code,
      source,
      losses: findings,
      reason: recording.invalid,
      chosen: recording.order,
    });
    progress('順序', rows.length, String(total));
    if (reference.limit) break;
  }
  const orderDependent = sensitive(rows);
  const minimal = witness
    ? await shrink(
        witness.variant,
        options,
        witness.code,
        orderDependent,
        run,
        progress,
        limits.runs ?? 160,
      )
    : null;
  return { reference, rows, total, orderDependent, minimal };
}

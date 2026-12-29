import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execute } from './web/engine.js';
import { audit, variations, yaml } from './web/audit.js';
import { auditFlow } from './web/component-flow.js';
import { diagram } from './web/uml-diagrams.js';
import { enumerate, losses, matches, verdict } from './web/reference.js';

const wasm = await WebAssembly.compile(readFileSync('web/engine.wasm'));
const examples = JSON.parse(readFileSync('web/examples.json'));
const options = { command: 'install', dev: true };
const run = (source) => execute(wasm, new TextEncoder().encode(JSON.stringify({ source, ...options })));
const verify = async (source, limits) => audit(await run(source), options, run, undefined, limits);
const fixture = examples.find((e) => e.id === 'pr15').source;
const report = await verify(fixture);
const flow = auditFlow(report);
assert.equal(flow[0].from, 'app');
assert.equal(flow.at(-1).to, 'app');
assert.ok(flow.some((f) => f.to === 'reference'));
assert.ok(flow.some((f) => f.alert && f.detail.includes('LOOP 3　解 1 → 0')));
assert.equal(flow.filter((f) => f.from === 'audit' && f.to === 'wasi').length, 2);
for (const f of flow) {
  for (const compact of [false, true]) {
    const view = diagram('components', null, f, compact);
    assert.equal(view.selected, f.to);
    assert.match(view.svg, /class="pulse (signal|warning)"/);
  }
}
assert.equal(report.orderDependent, true);
assert.deepEqual(
  report.rows.map((r) => r.code),
  ['missed', 'valid'],
);
assert.deepEqual(report.reference.solutions, [{ a: '1.0.0', b: '2.0.0.beta', c: '1.0.0', d: '1.0.0' }]);
const [loss] = report.rows[0].losses;
assert.equal(loss.loop, 3);
assert.equal(loss.before, 1);
assert.equal(loss.after, 0);
assert.equal(loss.kind, 'activate');
assert.deepEqual(loss.versions, ['2.0.0.beta']);
assert.deepEqual(report.rows[1].losses, []);
assert.equal(report.minimal.limited, false);
assert.equal(report.minimal.after, 7);
for (const key of ['sameKind', 'replay']) {
  const item = report.minimal[key];
  const first = await run(item.source);
  const second = await run(item.other);
  assert.equal(Object.keys(first.input.catalog).length, 2);
  assert.deepEqual(first.input, second.input);
  assert.equal(verdict(enumerate(first.input, options), first), 'missed');
  assert.equal(verdict(enumerate(second.input, options), second), 'valid');
  assert.equal(item.losses[0].kind, key === 'replay' ? 'conflict' : 'activate');
}
assert.equal((await verify(report.minimal.replay.source)).minimal.replay, undefined);
assert.equal((await verify(fixture, { runs: 0 })).minimal.limited, true);

// Renamed packages, redundant roots, an unreachable release, and six orders.
const custom = await run(fixture);
const renamed = JSON.parse(JSON.stringify(custom.input).replaceAll('"b"', '"core"'));
renamed.catalog.z = { 1: {}, 2: {} };
renamed.dependencies.z = '*';
renamed.catalog.dead = { 1: {} };
const expanded = await verify(yaml(renamed));
assert.equal(expanded.rows.length, 6);
assert.equal(expanded.reference.solutions.length, 2);
assert.ok(expanded.reference.solutions.every((s) => !Object.hasOwn(s, 'dead')));
assert.ok(expanded.rows.some((row) => row.losses.some((x) => x.name === 'core')));
assert.ok(expanded.orderDependent);
assert.ok(!expanded.minimal.replay.source.includes('dead'));
assert.equal((await verify(yaml(renamed), { orders: 2 })).rows.length, 2);
assert.equal((await verify(yaml(renamed), { solutions: 1 })).rows[0].code, 'unknown');
const partial = await verify(fixture, { nodes: 2 });
assert.ok(partial.reference.limit);
assert.equal(partial.rows[0].code, 'unknown');
assert.equal(partial.minimal, null);
assert.ok(!auditFlow(partial).some((f) => f.to === 'wasi'));
assert.equal(verdict(report.reference, { invalid: 'timeout' }), 'unknown');
assert.equal(verdict(report.reference, { events: [{ kind: 'final' }], order: [] }), 'invalid');
assert.equal((await verify('catalog: {}')).rows[0].code, 'valid');

for (const [i, example] of examples.entries()) {
  if (example.id === 'pr15') continue;
  for (const command of ['install', 'update'])
    for (const dev of [true, false]) {
      const opt = { command, dev };
      const data = await execute(
        wasm,
        new TextEncoder().encode(JSON.stringify({ ...opt, source: example.source })),
      );
      const ref = enumerate(data.input, opt);
      const expected = [2, 2, 1, command === 'install' ? 1 : 3, dev ? 0 : 1, 1, 1][i];
      assert.equal(ref.solutions.length, expected, example.title);
      assert.equal(verdict(ref, data), expected ? 'valid' : 'unsat');
      assert.deepEqual(losses(ref, data.events), [], example.title);
    }
}

const grouped = { dependencies: { c: '*', b: '*' }, development_dependencies: { x: '*', y: '*' } };
const numeric = await verify(
  'dependencies: {"2": "*", "1": "*"}\ncatalog: {"1":{"1":{}}, "2":{"1":{}}}',
);
assert.deepEqual(
  numeric.rows.map((r) => r.names),
  [
    ['2', '1'],
    ['1', '2'],
  ],
);
assert.deepEqual((await run(numeric.rows[1].source)).events[0].requests, ['1 (*)', '2 (*)']);
assert.equal([...variations(grouped, true)].length, 4);
assert.equal([...variations(grouped, false)].length, 2);
assert.ok(matches('1.2.3', '~> 1.2, != 1.3'));
assert.ok(!matches('1.20.3', '~> 1.2.0'));
assert.ok(matches('1.0', '1.0.0'));
assert.ok(matches('1.0.rc10', '> 1.0.0.rc2'));
assert.ok(!matches('1.0.0-beta', '>= 1.0.0'));

// Cross-check the finite 72-case domain used in the separate Lean experiment.
const stable = '1.0.0',
  beta = '2.0.0.beta';
const broad = '>= 1.0.0',
  s = '= 1.0.0',
  b = '= 2.0.0.beta';
let count = 0,
  misses = 0;
for (const order of ['ab', 'ba'])
  for (const versions of [[stable], [beta], [stable, beta]])
    for (const root of [broad, s, b])
      for (const edge of [null, broad, s, b]) {
        const spec = {
          dependencies: Object.fromEntries([...order].map((n) => [n, n === 'a' ? stable : root])),
          catalog: {
            a: { [stable]: edge ? { b: edge } : {} },
            b: Object.fromEntries(versions.map((v) => [v, {}])),
          },
        };
        const data = await run(JSON.stringify(spec));
        const ref = enumerate(data.input, options);
        const rules = [root, edge];
        const ok = versions.filter((v) =>
          v === stable ? !rules.includes(b) : rules.includes(b) && !rules.includes(s),
        );
        assert.deepEqual(
          ref.solutions.map((x) => x.b),
          ok,
        );
        const expected = order === 'ba' && root === broad && edge === b && versions.includes(beta);
        assert.equal(verdict(ref, data), expected ? 'missed' : ok.length ? 'valid' : 'unsat');
        if (expected) {
          misses++;
          assert.equal(losses(ref, data.events)[0].loop, 1);
        }
        count++;
      }
assert.equal(count, 72);
assert.equal(misses, 2);
console.log(
  'Reference search, order checks, minimization, trace diagnostics and 72 finite cases passed',
);

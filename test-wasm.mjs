import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { execute } from './web/engine.js';
import { changedChecks, exclusions, orderSources, orderSummary } from './web/diagnostics.js';

const wasm = await WebAssembly.compile(readFileSync(process.argv[2]));
const cases = JSON.parse(readFileSync('web/examples.json'));
const compare = process.argv.includes('--compare');
const encoder = new TextEncoder();

async function solve(source, command = 'install', dev = true) {
  const input = encoder.encode(JSON.stringify({ source, command, dev }));
  const data = await execute(wasm, input);
  if (compare) {
    const native = JSON.parse(execFileSync('.build/engine', { input }));
    assert.deepEqual(data, native);
  }
  return data;
}

assert.equal(cases.length, 8);
let count = 0;
for (const [index, example] of cases.entries()) {
  for (const command of ['install', 'update']) {
    for (const dev of [true, false]) {
      const data = await solve(example.source, command, dev);
      count++;
      assert.ok(!data.invalid, data.invalid);
      const last = data.events.at(-1);
      if (example.id === 'pr15') {
        // Pin the order-dependent bug in 0.2.2, including the observation that explains it.
        const [, swapped] = orderSources(example);
        const other = await solve(swapped, command, dev);
        count++;
        assert.deepEqual(data.input, other.input);
        const failed = orderSummary(data);
        const success = orderSummary(other);
        assert.equal(failed.roots, 'c → a');
        assert.equal(success.roots, 'a → c');
        assert.match(data.error, /b \(= 2\.0\.0\.beta\)/);
        assert.equal(last.kind, 'conflict');
        assert.equal(last.target, -1);
        assert.equal(last.loop, 5);
        const removedAt = failed.steps[0].index;
        assert.equal(data.events[removedAt].loop, 3);
        assert.deepEqual(exclusions(data.events, removedAt), ['2.0.0.beta']);
        assert.deepEqual(changedChecks(data.events, data.events.length - 1), [
          { argument: 'b (>= 1.0.0) ← 2.0.0.beta', index: removedAt },
        ]);
        const rewound = [...data.events.slice(0, -1), { kind: 'rewind' }, last];
        assert.deepEqual(changedChecks(rewound, rewound.length - 1), []);
        assert.deepEqual(
          failed.steps.map((s) => s.label),
          ['β を除外', 'd → b を追加', '衝突'],
        );
        assert.deepEqual(
          success.steps.map((s) => s.label),
          ['d → b を追加', 'β を保持', '絞り込み'],
        );
        assert.equal(other.events.at(-1).kind, 'final');
        assert.equal(other.order.find((p) => p.name === 'b').version, '2.0.0.beta');
        continue;
      }
      if (index === 4 && dev) {
        assert.match(data.error, /ast/);
        assert.equal(last.target, -1);
        continue;
      }
      assert.equal(last.kind, 'final');
      const chosen = Object.fromEntries(data.order.map((p) => [p.name, p.version]));
      assert.match(data.lockfile, /version: 2.0/);
      if (index === 0) {
        assert.equal(chosen.canvas, '1.0.0');
        assert.ok(data.events.some((e) => e.undo?.includes('AddEdge  canvas → font')));
      }
      if (index === 1) assert.equal(last.loop, 8);
      if (index === 2) assert.equal(chosen.json, '1.7.7');
      if (index === 3) assert.equal(chosen.http, command === 'install' ? '1.4.0' : '2.2.0');
      if (index === 5) assert.ok(data.events.some((e) => e.cycle));
      if (index === 6) assert.equal(chosen.net, '2.0.0');
    }
  }
}
assert.ok((await solve('catalog: [')).invalid);
assert.ok((await solve('dependencies: {missing: "*"}\ncatalog: {}')).invalid);
assert.deepEqual((await solve('catalog: {}')).order, []);
console.log(
  count + ' scenarios + invalid and empty inputs passed' + (compare ? ' (native trace parity)' : ''),
);

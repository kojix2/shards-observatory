import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { execute } from './web/engine.js';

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

assert.equal(cases.length, 7);
for (const [index, example] of cases.entries()) {
  for (const command of ['install', 'update']) {
    for (const dev of [true, false]) {
      const data = await solve(example.source, command, dev);
      assert.ok(!data.invalid, data.invalid);
      const last = data.events.at(-1);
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
  '28 scenarios + invalid and empty inputs passed' + (compare ? ' (native trace parity)' : ''),
);

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { execute } from './web/engine.js';
import { diagram, diagrams, dockDiagram } from './web/uml-diagrams.js';
import { solveFlow } from './web/component-flow.js';
import { internalFlow, classes } from './web/internal-flow.js';
import { timeline } from './web/steps.js';
import { changedChecks, exclusions, orderSources, orderSummary } from './web/diagnostics.js';

const wasm = await WebAssembly.compile(readFileSync(process.argv[2]));
const cases = JSON.parse(readFileSync('web/examples.json'));
const compare = process.argv.includes('--compare');
const encoder = new TextEncoder();
const methods = JSON.parse(readFileSync('web/methods.json'));

function checkInternalFlow(events) {
  for (const mode of ['graph', 'provider', 'inside']) {
    const line = timeline(events, mode);
    events.forEach((_, i) => assert.equal(line.frames[line.focus[i]].index, i));
    for (const frame of line.frames) assert.ok(methods[frame.method]?.code, frame.method);
    if (mode === 'provider') {
      assert.deepEqual(
        line.frames.flatMap((f) => f.query ?? []),
        events.flatMap((e) => e.queries ?? []),
      );
    }
  }

  for (const mode of ['overview', 'detail', 'conflicts']) {
    const frames = internalFlow(events, mode);
    const expected = events.flatMap((e, i) =>
      mode !== 'conflicts' || ['conflict', 'rewind'].includes(e.kind) ? [i] : [],
    );
    assert.deepEqual([...new Set(frames.map((f) => f.index))], expected);
    for (const f of frames) {
      assert.ok(classes[f.from] && classes[f.to]);
      const view = diagram('internals', events[f.index], f, mode === 'detail');
      assert.equal(view.selected, f.to);
      assert.ok(view.lookup(f.to));
      assert.match(view.svg, /class="pulse (signal|warning)"/);
      assert.doesNotMatch(view.svg, /NaN|undefined/);
    }
  }
  for (const e of events.slice(1)) {
    assert.equal(e.omitted, 0);
    assert.ok(e.interactions.length || (e.kind === 'final' && !e.graph.length));
    if (e.kind === 'try') {
      const ops = e.interactions.map(([op]) => op);
      assert.deepEqual(
        ops.filter((op) => ['pop', 'trial', 'push_p'].includes(op)),
        ['pop', 'trial', 'push_p'],
      );
    }
    if (e.kind === 'conflict') assert.deepEqual(e.interactions.at(-1), ['target', String(e.target)]);
    if (e.kind === 'rewind') {
      const swap = e.interactions.findIndex(([op]) => op === 'swap');
      const restored = e.interactions.slice(0, swap < 0 ? undefined : swap);
      assert.deepEqual(
        restored.filter(([op, arg]) => op === 'down' && arg !== 'Tag').map(([, arg]) => arg),
        e.undo,
      );
    }
  }
}

async function solve(source, command = 'install', dev = true) {
  const input = encoder.encode(JSON.stringify({ source, command, dev }));
  const data = await execute(wasm, input);
  if (data.events?.length) {
    checkInternalFlow(data.events);
    for (const detailed of [false, true]) {
      const frames = solveFlow(data, JSON.stringify({ source, command, dev }), detailed);
      assert.equal(frames[0].from, 'app');
      assert.equal(frames.at(-1).to, 'app');
      assert.equal(frames.at(-1).alert, Boolean(data.error));
      assert.deepEqual(
        [...new Set(frames.map((f) => f.index))],
        data.events.map((_, i) => i),
      );
      if (detailed) {
        assert.deepEqual(
          frames.filter((f) => f.transfer === '問合せ').map((f) => f.title),
          data.events.flatMap((e) => (e.queries ?? []).map((q) => q.method)),
        );
      }
      for (const f of frames) {
        const { svg, selected } = diagram('components', data.events[f.index], f, detailed);
        assert.equal(selected, f.to);
        assert.match(svg, /class="pulse (signal|warning)"/);
      }
    }
  }
  if (compare) {
    const native = JSON.parse(execFileSync('.build/engine', { input }));
    assert.deepEqual(data, native);
  }
  return data;
}

// Every selectable element must lead to an explanation and an implementation.
for (const id of Object.keys(diagrams)) {
  const view = diagram(id);
  for (const [, key] of view.svg.matchAll(/data-node="([^"]+)"/g)) {
    const [title, description, url] = view.lookup(key);
    assert.ok(title && description, key);
    assert.ok(url.startsWith('https://github.com/'), url);
  }
  assert.ok(view.lookup(view.selected));
}
function checkDiagrams(events) {
  const calls = timeline(events, 'provider'),
    ops = timeline(events, 'inside');
  for (const [i, f] of calls.frames.entries()) {
    const view = dockDiagram('sequence', events[f.index], { steps: calls, cursor: i });
    assert.equal(view.selected, 'q' + i);
    assert.ok(view.svg.includes('data-node="' + view.selected + '"'));
    if (f.query) {
      const [method, detail] = view.lookup(view.selected);
      assert.equal(method, f.query.method);
      assert.ok(detail.includes(f.query.argument));
      assert.ok(detail.includes(f.query.values.join(' · ') || '∅'));
    }
  }
  for (const [i, event] of events.entries()) {
    for (const id of ['activity', 'objects', 'internals', 'components']) {
      const frame =
        id === 'internals'
          ? ops.frames[ops.focus[i]]
          : { from: 'resolution', to: 'resolution', title: 'test', detail: '' };
      const view = dockDiagram(id, event, { frame });
      assert.ok(view.lookup(view.selected));
      assert.doesNotMatch(view.svg, /url\(#uml-|id="uml-|NaN|undefined/);
      if (id === 'activity') assert.equal(view.selected, event.kind);
      if (id === 'internals') assert.equal(view.selected, frame.to);
    }
    const activity = diagram('activity', event);
    assert.equal(activity.selected, event.kind);
    assert.ok(activity.svg.includes('data-node="' + event.kind + '"'));
    const objects = diagram('objects', event);
    assert.ok(objects.lookup(objects.selected));
    assert.equal(objects.svg.match(/data-node=/g)?.length ?? 0, event.graph?.length ?? 0);
    for (const [i, vertex] of (event.graph ?? []).entries()) {
      const [title, detail] = objects.lookup('v' + i);
      assert.equal(title, vertex.name + ' : Vertex');
      for (const version of vertex.versions) assert.ok(detail.includes(version));
      if (event.kind === 'final') assert.match(detail, /payload = Spec/);
    }
  }
}
const hostile = { name: '"><script>', versions: ['<iframe>'], edges: [], root: true };
assert.doesNotMatch(diagram('objects', { graph: [hostile] }).svg, /<script>|<iframe>/);
const malicious = { method: 'search_for', argument: hostile.name, values: hostile.versions };
const queries = timeline([{ kind: 'start', queries: [malicious] }], 'provider');
assert.doesNotMatch(
  dockDiagram('sequence', null, { steps: queries, cursor: 0 }).svg,
  /<script>|<iframe>/,
);
assert.doesNotMatch(
  diagram('components', null, {
    from: 'app',
    to: 'worker',
    title: hostile.name,
    detail: hostile.versions[0],
  }).svg,
  /<script>|<iframe>/,
);
assert.equal(cases.length, 8);
let count = 0;
for (const [index, example] of cases.entries()) {
  for (const command of ['install', 'update']) {
    for (const dev of [true, false]) {
      const data = await solve(example.source, command, dev);
      count++;
      assert.ok(!data.invalid, data.invalid);
      checkDiagrams(data.events);
      const last = data.events.at(-1);
      if (example.id === 'pr15') {
        const conflictFrames = internalFlow(data.events, 'conflicts');
        assert.ok(
          conflictFrames.some((f) => f.title === 'tag(:swap)' && f.detail.includes('2.0.0.beta')),
        );
        assert.match(conflictFrames.at(-1).detail, /復元先なし.*false から true/);
        assert.ok(!conflictFrames.some((f) => f.title === 'states.delete_at'));
        // Pin the order-dependent bug in 0.2.2, including the observation that explains it.
        const [, swapped] = orderSources(example);
        const other = await solve(swapped, command, dev);
        checkDiagrams(other.events);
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
        const queries = timeline(data.events, 'provider');
        const before = queries.focus[removedAt],
          after = queries.focus.at(-1);
        assert.equal(queries.frames[before].query.values[0], 'false');
        assert.equal(queries.frames[after].query.values[0], 'true');
        assert.equal(queries.pairs.get(before), after);
        assert.equal(queries.pairs.get(after), before);
        assert.equal(timeline(rewound, 'provider').pairs.size, 0);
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
const empty = await solve('catalog: {}');
assert.deepEqual(empty.order, []);
checkDiagrams(empty.events);
console.log(
  count + ' scenarios + invalid and empty inputs passed' + (compare ? ' (native trace parity)' : ''),
);

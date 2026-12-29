import { classes } from './internal-flow.js';
import { kinds } from './events.js';
import { timeline } from './steps.js';

const $ = (id) => document.getElementById(id);
const esc = (x) =>
  String(x)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const queries = {
  search_for: ['候補の検索', '条件を満たす版の候補を Shards から取得します。'],
  dependencies_for: ['子依存の取得', 'この版が要求する子依存を取り出します。'],
  'requirement_satisfied_by?': [
    '版の適合判定',
    '現在のグラフの要求を考慮して、この版を使えるか判定します。',
  ],
  sort_dependencies: ['要求の並べ替え', '次に調べる依存要求の順序を決めます。'],
};
const display = (q) => q.values.join(' · ') || '∅';
const stepTitle = (f) => f.query?.method ?? f.title ?? '問い合わせなし';
const stepDetail = (f) => (f.query ? f.query.argument + ' → ' + display(f.query) : f.detail);
const stepsFor = (steps, indices, cursor) =>
  indices
    .map((i) => {
      const f = steps.frames[i];
      return `<div class="lab-row"><button data-seek="${i}" aria-pressed="${i === cursor}"><small>#${f.index + 1}</small><span><b>${esc(stepTitle(f))}</b><span>${esc(stepDetail(f) ?? 'この区間には問い合わせがありません。')}</span></span></button>${codeButton(f.method, true)}</div>`;
    })
    .join('');
const codeButton = (method, small = false) =>
  `<button class="read-code" data-method="${esc(method)}" title="${esc(method)} の定義" aria-label="${esc(method)} の定義"><span>&lt;/&gt;</span>${small ? '' : esc(method)}</button>`;

// Project-local copies of the upstream definitions, before inserting observation hooks.
let definitions;
function highlight(s) {
  return s
    .split(
      /(#.*$|"(?:[^"\\]|\\.)*"|\b(?:private|def|return|end|unless|if|else|elsif|do|break|next|true|false|nil|while|ensure|yield|class|in|case|when|raise|rescue)\b|@[a-z_]+|\b[A-Z]\w*)/g,
    )
    .map((part, i) =>
      i % 2
        ? `<span class="tok-${part[0] === '#' ? 'comment' : part[0] === '"' ? 'string' : /^[A-Z@]/.test(part) ? 'name' : 'keyword'}">${esc(part)}</span>`
        : esc(part),
    )
    .join('');
}
async function showCode(name) {
  const reader = $('reader'),
    panel = $('reader-body');
  $('reader-title').textContent = name;
  panel.textContent = 'コードを読み込み中…';
  if (!reader.open) reader.showModal();
  try {
    definitions ??= fetch('./methods.json').then((r) => {
      if (!r.ok) throw Error();
      return r.json();
    });
    const bundle = await definitions;
    if ($('reader-title').textContent !== name) return;
    const { project, file, line, code, revision } = bundle[name];
    const shards = project === 'shards';
    const projectPath = (shards ? 'shards' : 'crystal-molinillo') + '/blob/' + revision;
    const lines = code.split('\n');
    const href =
      'https://github.com/crystal-lang/' +
      projectPath +
      '/' +
      file +
      '#L' +
      line +
      '-L' +
      (line + lines.length - 1);
    const indent = lines[0].search(/\S/);
    panel.innerHTML = `<div class="reader-meta"><span>${shards ? 'Shards 7db0af7' : 'Molinillo 0.2.2'} · ${esc(file)}</span><a href="${href}" target="_blank" rel="noopener">GitHub ↗</a></div><pre class="crystal"><code>${lines.map((s, i) => '<span class="src-row"><small>' + (i + line) + '</small>' + highlight(s.slice(indent)) + '</span>').join('')}</code></pre>`;
    panel.scrollTop = 0;
  } catch {
    definitions = undefined;
    panel.textContent = '定義を読み込めません。ネットワークと配信ファイルを確認してください。';
  }
}
const layers = `<svg viewBox="0 0 130 118" aria-hidden="true">
  <g stroke-linejoin="round" stroke-width="1.4" stroke="#5641ba">
  ${[58, 32, 6].map((y, i) => `<g transform="translate(0 ${y})"><path fill="#765de0" d="M10 24v9l55 25 55-25v-9L65 48z"/><path fill="#5034b1" d="M65 48v10l55-25v-9z"/><path fill="${['#987fee', '#a697fa', '#8973ec'][i]}" d="M10 24 65 1 120 24 65 49Z"/></g>`).join('')}
  </g><g stroke="#f4ebff" stroke-width="3" fill="#fff"><path d="M44 29 65 20 87 30 65 40 44 29" fill="none"/><circle cx="44" cy="29" r="3"/><circle cx="65" cy="20" r="3"/><circle cx="87" cy="30" r="3"/><circle cx="65" cy="40" r="3"/></g></svg>`;
const crystal = `<svg viewBox="0 0 130 118" aria-hidden="true"><path d="M6 84 64 58 124 84 65 113Z" fill="#bdeee4" stroke="#6dcab6"/>
<g transform="translate(14 -1)"><path d="M4 33 46 6 91 19 99 63 62 98 14 81Z" fill="#12ab93"/><path d="M4 33 48 50 62 98 14 81Z" fill="#006e6b"/><path d="M4 33 46 6 69 27 48 50Z" fill="#58dec1"/><path d="M46 6 91 19 69 27Z" fill="#9ff8e2"/><path d="M48 50 69 27 91 19 62 98Z" fill="#00c8a7"/><path d="M91 19 99 63 62 98Z" fill="#00937d"/><path d="M4 33 48 50 69 27 91 19M48 50 62 98M69 27 46 6" fill="none" stroke="#fff" opacity=".5"/></g></svg>`;
function exchange(steps, cursor, events) {
  const f = steps.frames[cursor],
    event = events[f.index];
  const target = steps.pairs.get(cursor),
    other = steps.frames[target];
  const q = f.query;
  const inbound = event.kind === 'input';
  const back = q ? display(q) : inbound ? 'resolve(deps, base)' : 'この区間は問い合わせなし';
  const argument = q?.argument ?? (inbound ? event.requests.join('、') : '');
  return `<div class="exchange"><button data-switch="inside">${layers}<b>Molinillo</b><small>内部を見る →</small></button>
    <div class="lanes ${inbound ? 'entry-lanes' : !q ? 'quiet-lanes' : ''}">
    <strong>${esc(q?.method ?? kinds[event.kind][2])}</strong>
    <div class="lane ask" title="${esc(argument)}"><code>${esc(argument)}</code><i></i></div>
    <div class="lane reply ${back === 'false' ? 'negative' : ''}" title="${esc(back)}"><i></i><code>${esc(back)}</code></div>
    ${other ? `<button class="compare-check" data-seek="${target}">LOOP ${events[other.index].loop} の ${esc(display(other.query))} を見る ↗</button>` : ''}
    </div><button data-part="shards">${crystal}<b>Shards</b><small>問い合わせ履歴 →</small></button></div>`;
}
const icons = {
  resolution: 'M12 3 21 8v9l-9 5-9-5V8zM3 8l9 5 9-5M12 13v9',
  dependency: 'M4 6h16M4 12h16M4 18h10',
  trial: 'M7 4v16l13-8Z',
  state: 'M3 8l9-5 9 5-9 5-9-5M3 13l9 5 9-5M3 17l9 5 9-5',
  set: 'M9 4H5v16h4m6 0h4V4h-4M10 12h4',
  issue: 'M12 3 2 21h20ZM12 10v4m0 3v1',
  unwind: 'M9 5l-6 6 6 6M3 11h11q7 0 7 8',
  graph: 'M9 2h6v6H9zM2 16h6v6H2zm14 0h6v6h-6zM12 8v4M5 16v-4h14v4',
  vertex: 'M12 3a9 9 0 1 0 .01 0M12 9a3 3 0 1 0 .01 0',
  edge: 'M4 19 20 4H9M20 4v11',
  action: 'M14 2 4 14h7l-1 8L20 9h-7z',
  log: 'M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h3',
};
const order = [
  'dependency',
  'trial',
  'set',
  'vertex',
  'state',
  'resolution',
  'graph',
  'edge',
  'unwind',
  'issue',
  'log',
  'action',
];
function classMap(steps, f) {
  return `<div class="class-map"><svg id="routes" aria-hidden="true"></svg>${order
    .map((key) => {
      const [name, role] = classes[key],
        hits = steps.hits.get(key)?.length ?? 0;
      return `<button data-part="${key}" class="${key === f.to ? (f.alert ? 'destination bad' : 'destination') : key === f.from ? 'origin' : ''}" title="${name} · ${hits} ステップ"><svg viewBox="0 0 24 24"><path d="${icons[key]}"/></svg><span><b>${name}</b><small>${role}</small></span><em>${hits}</em></button>`;
    })
    .join('')}</div>`;
}
function route(steps, f) {
  const svg = $('routes');
  if (!svg) return;
  const coords = {};
  for (const el of svg.parentElement.querySelectorAll('button')) {
    coords[el.dataset.part] = {
      x: el.offsetLeft + el.offsetWidth / 2,
      y: el.offsetTop + el.offsetHeight / 2,
      w: el.offsetWidth / 2,
      h: el.offsetHeight / 2,
    };
  }
  // Use the actual gaps between grid cells so links clear intermediate nodes on narrow screens.
  const first = coords[order[0]],
    second = coords[order[1]];
  const gap = (second.x - first.x) / 2;
  const row = Object.values(coords).find((c) => c.y > first.y + first.h);
  const pitch = row.y - first.y;
  function path(a, b) {
    const { x, y, w, h } = coords[a],
      { x: u, y: v, w: tw, h: th } = coords[b];
    const dy = Math.sign(v - y),
      dx = Math.sign(u - x);
    if (Math.abs(v - y) < pitch / 2) {
      if (Math.abs(x - u) < gap * 3) return `M${x + w * dx} ${y}H${u - tw * dx}`;
      const side = y < svg.clientHeight / 2 ? 1 : -1;
      return `M${x} ${y + h * side}V${y + (pitch * side) / 2}H${u}V${v + th * side}`;
    }
    if (Math.abs(v - y) < pitch * 1.5) return `M${x} ${y + h * dy}V${(v + y) / 2}H${u}V${v - th * dy}`;
    const side = Math.abs(x - u) < gap ? (u < svg.clientWidth / 2 ? -1 : 1) : dx;
    return `M${x} ${y + h * dy}V${y + (pitch * dy) / 2}H${u - gap * side}V${v}H${u - tw * side}`;
  }
  const lines = [];
  for (const [a, b] of steps.links) lines.push(`<path d="${path(a, b)}" class="observed"/>`);
  if (f.from !== f.to) {
    const d = path(f.from, f.to);
    lines.push(
      `<defs><marker id="arrow-lab" viewBox="0 0 10 10" refX="9" refY="5" orient="auto" markerWidth="5" markerHeight="5"><path d="M0 0L10 5 0 10Z" fill="currentColor"/></marker></defs><path d="${d}" class="active-path" marker-end="url(#arrow-lab)"/><path class="message-dot" pathLength="100" d="${d}"/>`,
    );
  }
  svg.innerHTML = lines.join('');
  svg.classList.toggle('bad', !!f.alert);
}

export function setupLab({ events, go, stop, recording, body }) {
  let steps = timeline([], 'graph'),
    cursor = 0;
  const current = () => steps.frames[cursor];
  const reader = $('reader');
  const map = $('flow-map');
  const timelines = new Map(),
    positions = new Map();
  function getTimeline(mode) {
    if (!timelines.has(mode)) timelines.set(mode, timeline(events(), mode));
    return timelines.get(mode);
  }
  function reset() {
    timelines.clear();
    positions.clear();
    steps = getTimeline(steps.mode);
    cursor = 0;
    $('download-trace').disabled = !events().length;
  }
  function change(mode, index) {
    if (!events().length) return;
    steps = getTimeline(mode);
    const saved = positions.get(mode);
    go(index, steps.frames[saved]?.index === index ? saved : undefined);
  }
  function render(index, position) {
    cursor = position ?? steps.focus[index];
    positions.set(steps.mode, cursor);
    const graph = steps.mode === 'graph';
    $('workspace').dataset.mode = steps.mode;
    map.hidden = graph;
    const f = current();
    if (!graph)
      map.innerHTML = steps.mode === 'inside' ? classMap(steps, f) : exchange(steps, cursor, events());
    if (!graph) route(steps, f);
    for (const b of $('lenses').querySelectorAll('button'))
      b.setAttribute('aria-pressed', b.dataset.lens === steps.mode);
    return graph;
  }
  new ResizeObserver(() => {
    if (steps.mode === 'inside' && current()) route(steps, current());
  }).observe(map);
  function annotation() {
    const f = current();
    if (f.title)
      return {
        heading: classes[f.from][0] + (f.from === f.to ? '' : ' → ' + classes[f.to][0]),
        detail: f.title + '　' + f.detail,
        alert: f.alert,
      };
    if (f.query) {
      const [heading, description] = queries[f.query.method] ?? [f.query.method, ''];
      return {
        heading,
        detail: description + '　' + stepDetail(f),
        alert: f.query.values[0] === 'false',
      };
    }
  }
  function operations() {
    const rows =
      steps.mode === 'graph'
        ? timelineForEvent()
        : stepsFor(steps, steps.groups[current().index], cursor);
    return '<div class="ops">' + rows + '</div>';
  }
  function timelineForEvent() {
    const index = current().index;
    const inner = getTimeline('inside');
    return '<div data-mode="inside">' + stepsFor(inner, inner.groups[index], -1) + '</div>';
  }
  function history(part) {
    stop();
    const provider = part === 'shards';
    const indices = provider
      ? steps.frames.flatMap((s, i) => (s.query ? [i] : []))
      : (steps.hits.get(part) ?? []);
    const [name, role] = provider ? ['Shards', '記録された問い合わせ'] : classes[part];
    $('reader-title').textContent = name + ' · ' + role;
    $('reader-body').innerHTML =
      `<div class="reader-meta">${indices.length} 件　選ぶとこの処理に移動します。</div>` +
      stepsFor(steps, indices, cursor);
    reader.showModal();
    $('reader-body').scrollTop = 0;
    $('reader-body').querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
  }
  function click(e) {
    const el = e.target.closest('button');
    if (!el) return;
    const { method, part, seek } = el.dataset;
    const mode = el.dataset.lens || el.dataset.switch;
    if (method) {
      stop();
      showCode(method);
      return;
    }
    if (!current()) return;
    if (mode) return change(mode, current().index);
    if (part) return history(part);
    if (seek !== undefined) {
      if (reader.open) reader.close();
      const target = Number(seek);
      if (el.closest('.ops [data-mode="inside"]')) steps = getTimeline('inside');
      go(steps.frames[target].index, target);
    }
  }
  for (const id of ['lenses', 'flow-map', 'explain', 'inspector', 'reader-body'])
    $(id).addEventListener('click', click);
  $('reader-close').onclick = () => reader.close();
  $('download-trace').onclick = () => {
    const contents = JSON.stringify(
      {
        versions: { shards: '7db0af7', molinillo: '0.2.2' },
        experiment: JSON.parse(body()),
        recording: recording(),
      },
      null,
      2,
    );
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
    a.download = 'shards-trace.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  function expand() {
    const on = $('workspace').classList.toggle('expanded');
    document.body.classList.toggle('zoomed', on);
    $('expand').title = on ? '元の大きさに戻す' : '図を拡大';
    $('expand').setAttribute('aria-label', $('expand').title);
    $('expand').setAttribute('aria-pressed', on);
    for (const id of ['inputs', 'dock', 'readings', 'history']) $(id).inert = on;
    document.querySelector('header').inert = on;
  }
  $('expand').onclick = expand;
  document.addEventListener('keydown', (e) => {
    if (
      e.key === 'Escape' &&
      !document.querySelector('dialog[open]') &&
      $('workspace').classList.contains('expanded')
    )
      expand();
  });
  return {
    getTimeline,
    seek(mode, position) {
      steps = getTimeline(mode);
      go(steps.frames[position].index, position);
    },
    reset,
    render,
    annotation,
    operations,
    code: () => codeButton(current().method),
    get position() {
      return cursor;
    },
    get length() {
      return steps.frames.length;
    },
    get mode() {
      return steps.mode;
    },
    indexAt: (n) => steps.frames[n].index,
  };
}

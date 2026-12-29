import { setupLab } from './lab.js';
import { kinds } from './events.js';
import { draw } from './graph.js';
import { solve } from './solver.js';
import { setupAudit } from './audit-view.js';
import { setupUml } from './uml.js';
import { setupDock } from './dock.js';
import { changedChecks, exclusions, orderSources, orderSummary } from './diagnostics.js';

const $ = (id) => document.getElementById(id);
const escape = (value) =>
  String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const paths = {
  split: 'M3 4h18v16H3zM11 4v16M6 8h2M6 12h2',
  transfer: 'M3 7h18l-5-5m5 15H3l5 5',
  expand: 'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
  save: 'M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6',
  cpu: 'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
  code: 'M7 6l-6 6 6 6m10-12 6 6-6 6M14 3l-4 18',
  trace: 'M3 5h3m4 0h11M3 12h3m4 0h11M3 19h3m4 0h11',
  graph: 'M9 2h6v6H9zM2 16h6v6H2zm14 0h6v6h-6zM12 8v4M5 16v-4h14v4',
  first: 'M5 5v14M18 5l-9 7 9 7z',
  last: 'M19 5v14M6 5l9 7-9 7z',
  prev: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  play: 'M6 3l14 9-14 9z',
  run: 'M6 3l14 9-14 9z',
  pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
};
function icon(name) {
  const fill = ['play', 'pause', 'run'].includes(name) ? 'currentColor' : 'none';
  return (
    '<svg class="icon" viewBox="0 0 24 24" fill="' +
    fill +
    '" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="' +
    paths[name] +
    '"/></svg>'
  );
}
document.querySelectorAll('[data-icon]').forEach((el) => (el.outerHTML = icon(el.dataset.icon)));

const sets = (values) => (values?.length ? '{ ' + values.join(', ') + ' }' : '∅');
const groups = (frame) => frame?.sets.map(sets).join(' → ') || '∅';
const candidate = (e) => e.stack?.at(-1)?.sets[0] ?? [];
const vertices = (e) => e?.graph ?? [];
const current = (e, name) => vertices(e).find((v) => v.name === name)?.versions ?? [];
const label = (e) =>
  ({ input: 'Shards', start: 'Molinillo', final: 'DependencyGraph' })[e.kind] || e.name;
const destination = (e) => e.stack[e.target]?.req;
let examples,
  result,
  orders,
  previousResult,
  timer,
  requestId = 0;
let index = 0,
  command = 'install',
  view = 'details',
  selected = null,
  lastInput;
let auditBackup,
  branchLosses = [];
const events = () => result?.events ?? [];
const event = () => events()[index];
const lab = setupLab({ events, go, stop, recording: () => result, body: () => lastInput });
function describe(e) {
  const item = e.req;
  switch (e.kind) {
    case 'input':
      return (
        '直接の要求は ' +
        (e.requests.join('、') || 'なし') +
        '。適用するロックは ' +
        (e.locks.join('、') || 'なし') +
        '。'
      );
    case 'start':
      return item
        ? '最初の要求は ' + item + '。子依存の配列が同じ連続した版を一束にします。'
        : '要求が空なので直ちに確定へ進みます。';
    case 'try':
      return (
        item +
        ' に対し、' +
        (candidate(e).length
          ? sets(candidate(e)) + ' を試します。残りの束は一つ下のスタックに保持します。'
          : '候補がありません。衝突を記録します。')
      );
    case 'activate': {
      const removed = exclusions(events(), index);
      const children = vertices(e)
        .find((v) => v.name === e.name)
        .edges.map((edge) => edge.to + ' ' + edge.req);
      return (
        (removed.length ? sets(removed) + ' を適合判定で除外。' : '') +
        e.name +
        ' に ' +
        sets(current(e, e.name)) +
        ' を仮採用。' +
        (children.length
          ? '子の要求 ' + children.join('、') + ' を追加します。'
          : '子依存はありません。')
      );
    }
    case 'filter':
      return (
        item + ' との照合後、' + sets(current(e, e.name)) + ' が残りました。このまま次の要求に進みます。'
      );
    case 'conflict': {
      const [changed] = changedChecks(events(), index);
      if (changed) {
        return (
          changed.argument +
          ' の判定は LOOP ' +
          events()[changed.index].loop +
          ' で false、衝突の調査時は true。除外した版は仮採用の集合に戻っていません。'
        );
      }
      const reason = e.cycle
        ? '辺の追加で循環が生じます。'
        : !candidate(e).length
          ? item + ' の候補がありません。'
          : current(e, e.name).length
            ? e.name + ' の仮採用と今回の候補に共通の版がありません。'
            : item + ' の候補が適合判定に通りません。';
      return (
        reason +
        (e.target < 0
          ? ' 戻れる状態がなく、解決に失敗します。'
          : ' ' + destination(e) + ' の選択まで戻り、別の束を試します。')
      );
    }
    case 'rewind':
      return (
        'グラフの変更を ' +
        e.undo.length +
        ' 件取り消しました。' +
        e.req +
        ' の残りの候補束は ' +
        groups(e.stack.at(-1)) +
        ' です。'
      );
    case 'final':
      return '各頂点の候補を末尾から調べ、全条件を満たす版を選びました。Shards が依存先から順に並べます。';
  }
}
function table(headers, rows, target = -1) {
  return (
    '<table><thead><tr>' +
    headers.map((h) => '<th>' + escape(h) + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows
      .map(
        (row, i) =>
          '<tr class="' +
          (i === target ? 'target' : '') +
          '">' +
          row.map((v) => '<td>' + escape(v) + '</td>').join('') +
          '</tr>',
      )
      .join('') +
    '</tbody></table>'
  );
}
const text = (s) => '<p>' + escape(s) + '</p>';
const block = (s) => '<pre>' + escape(s) + '</pre>';
const prefix = () => events().slice(0, index + 1);
function orderView() {
  const rows = orders.map(({ data }) => orderSummary(data));
  const headers = rows[0].steps.map(({ index }) => 'LOOP ' + orders[0].data.events[index].loop);
  const body = rows.map((row, i) => {
    const data = orders[i].data;
    const active = data === result;
    const cell = (at, label, step = false) => {
      const pressed = active && at === index && (step || data.events[at].kind === 'final');
      return `<td><button data-order="${i}" data-at="${at}" aria-pressed="${pressed}"
        aria-label="${escape(row.roots + ' ' + label)}">${escape(label)}</button></td>`;
    };
    return `<tr class="${active ? 'active' : ''} ${data.error ? 'failed' : ''}">
      ${cell(row.steps[0].index, row.roots)}
      ${row.steps.map((s) => cell(s.index, s.label, true)).join('')}
      ${cell(data.events.length - 1, row.outcome)}
    </tr>`;
  });
  return `<div class="order-title"><strong>b 2.0.0.beta</strong>直接依存の順だけを変更
    <a target="_blank" rel="noopener" href="https://github.com/crystal-lang/crystal-molinillo/pull/15">PR #15 ↗</a>
    </div>
    <div class="order-scroll"><table id="order-table"><thead><tr>
      ${['記述順', ...headers, '結果'].map((label) => '<th>' + label + '</th>').join('')}
    </tr></thead><tbody>${body.join('')}</tbody></table></div>
    <p>Shards は d が β を明示すると <a target="_blank" rel="noopener"
      href="https://github.com/crystal-lang/shards/blob/7db0af7a0b098f3da62c3b180ebf03a9be293d12/src/molinillo_solver.cr#L234-L243">β を許可</a>します。先に b を仮採用すると、Molinillo の
      <a target="_blank" rel="noopener"
      href="https://github.com/crystal-lang/crystal-molinillo/blob/v0.2.2/src/molinillo/resolution.cr#L689-L694">select!</a>
      が β を除外し、後から要求が加わっても候補に戻りません。</p>`;
}

function details(e) {
  const name = selected || e.name;
  const input = events()[0];
  if (!name)
    return (
      text('直接要求') +
      block(input.requests.join('\n') || 'なし') +
      text('適用されたロック') +
      block(input.locks.join('\n') || 'なし')
    );
  const versions = current(e, name);
  const previous = current(events()[index - 1], name);
  const edges = vertices(e).flatMap((v) =>
    v.edges.filter((edge) => edge.to === name).map((edge) => v.name + ' → ' + name + ' ' + edge.req),
  );
  const roots = input.requests.filter((req) => req.startsWith(name + ' '));
  const locks = input.locks.filter((req) => req.startsWith(name + ' ')).map((req) => 'lock → ' + req);
  let html = '';
  if (name === e.name) {
    const removed = exclusions(events(), index);
    if (removed.length) {
      html += '<p class="diagnosis">仮採用時に除外　' + escape(sets(removed)) + '</p>';
    }
    for (const change of changedChecks(events(), index)) {
      html +=
        '<p class="diagnosis">' +
        escape(change.argument) +
        '　<button data-at="' +
        change.index +
        '">LOOP ' +
        events()[change.index].loop +
        ' で除外 ↖</button>　false → true（衝突の調査時）</p>';
    }
  }
  if (name === e.name && e.cycle) html += block(e.cycle);
  else if (name === e.name && previous.length && ['filter', 'conflict'].includes(e.kind)) {
    html +=
      '<pre class="formula">' +
      escape(
        sets(previous) +
          ' ∩ ' +
          sets(candidate(e)) +
          ' = ' +
          sets(previous.filter((v) => candidate(e).includes(v))),
      ) +
      '</pre>';
  } else if (name === e.name && e.stack?.length && e.kind !== 'final') {
    const top = e.stack.at(-1);
    html += text((top.type === 'D' ? '試行順' : '試行中') + '　' + groups(top));
  }
  html += text([...roots, ...edges, ...locks].join('　／　') || name);
  html += table(
    ['公開版 · ' + name, '子依存（上書き前）', '頂点の状態'],
    Object.entries(result.input.catalog[name]).map(([version, deps]) => [
      version,
      Object.entries(deps)
        .map(([n, r]) => n + ' ' + r)
        .join(', ') || 'なし',
      versions.includes(version) ? (e.kind === 'final' ? '確定' : '仮採用') : '—',
    ]),
  );
  return html;
}
function comparison() {
  if (!previousResult) return '';
  if (previousResult.error || result.error) {
    const status = (data) => (data.error ? '解決失敗' : '解決成功');
    return text('前回との比較　' + status(previousResult) + ' → ' + status(result));
  }
  const versions = (data) => new Map(data.order.map((p) => [p.name, p.version]));
  const before = versions(previousResult);
  const after = versions(result);
  const names = [...new Set([...before.keys(), ...after.keys()])];
  const changed = names.filter((name) => before.get(name) !== after.get(name));
  if (!changed.length) return text('前回と同じパッケージ・版です。');
  return table(
    ['変更された依存', '前回', '今回'],
    changed.map((name) => [name, before.get(name) || '—', after.get(name) || '—']),
  );
}
function inspectView(e) {
  if (view === 'steps') return lab.operations();
  if (view === 'raw') return block(JSON.stringify(e, null, 2));
  if (view === 'orders') return orderView();
  if (view === 'details') return details(e);
  if (view === 'result') {
    if (result.error) return comparison() + text('解決失敗') + block(result.error);
    return (
      comparison() +
      text('インストール順（プレビュー）') +
      block(result.order.map((p) => p.name + ' ' + p.version).join(' → ') || 'なし') +
      text('shard.lock（仮想カタログ）') +
      block(result.lockfile)
    );
  }
  if (view === 'stack')
    return (
      text('D = 未試行の束を保持　P = 今回の試行　↓ 末尾が現在地') +
      table(
        ['位置', '型', '要求', '候補束（試行順）'],
        (e.stack ?? []).map((s, i) => [
          i + (e.target === i ? ' ↶' : ''),
          s.type,
          s.req || '完了',
          groups(s),
        ]),
        e.target,
      ) +
      text('未処理（次の選択前）　' + (e.pending?.join('、') || 'なし'))
    );
  if (view === 'calls') {
    const rows = prefix().flatMap((step, i) =>
      (step.queries || []).map((q) => [i + 1, q.method, q.argument, q.values.join(' → ') || '∅']),
    );
    return (
      text('Molinillo → Shards　新しい呼び出しから表示。番号は呼び出し直後の記録です。') +
      text('ロック　' + (events()[0].locks.join('、') || 'なし') + '　／　search_for の末尾を優先') +
      table(['記録', 'メソッド', '引数', '返り値'], rows.reverse())
    );
  }
  const conflict = prefix().findLast((step) => step.kind === 'conflict');
  if (!conflict) return text('この位置までに衝突はありません。');
  const rewind = prefix().findLast((step) => step.kind === 'rewind' && step.loop === conflict.loop);
  return (
    text('直近の衝突　' + conflict.reasons.join(' ／ ')) +
    block(conflict.paths.map((path) => path.join(' → ')).join('\n')) +
    text(
      conflict.target < 0 ? '戻り先なし' : '戻り先　#' + conflict.target + ' ' + destination(conflict),
    ) +
    (rewind
      ? text('Log#pop! の取り消し順（タグを除く）') + block(rewind.undo.join('\n') || 'グラフの変更なし')
      : '')
  );
}
function inspect() {
  if (!event()) return;
  document
    .querySelectorAll('[data-view]')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === view));
  $('inspector').innerHTML = inspectView(event());
  syncOrderButtons();
  $('inspector').scrollTop = 0;
  const active = $('inspector').querySelector('.ops button[aria-pressed=true]');
  if (active)
    $('inspector').scrollTop =
      active.getBoundingClientRect().top - $('inspector').getBoundingClientRect().top - 12;
}
function inspectVertex(name) {
  selected = name;
  view = 'details';
  stop();
  inspect();
  graph();
}
function graph() {
  draw(event(), selected, inspectVertex);
}
function renderTrace() {
  const filter = $('filter-trace').value;
  let visible = 0;
  $('trace').innerHTML =
    events()
      .map((e, i) => {
        const show =
          !filter ||
          filter === e.kind ||
          (filter === 'changes' && ['conflict', 'rewind'].includes(e.kind)) ||
          (filter === 'queries' && e.queries?.length);
        if (!show) return '';
        visible++;
        let summary = e.req || '—';
        if (e.kind === 'input') summary = e.requests.join(' · ');
        if (e.kind === 'start' || e.kind === 'final') summary = e.graph.length + ' 頂点';
        if (e.kind === 'rewind') summary = e.undo.length + ' 件を復元';
        if (e.kind === 'activate' || e.kind === 'filter')
          summary = current(e, e.name).join(' · ') || '∅';
        return (
          '<button class="' +
          e.kind +
          '" data-index="' +
          i +
          '"><small>' +
          String(i + 1).padStart(2, '0') +
          '</small><small>' +
          (e.loop || '—') +
          '</small><b>' +
          kinds[e.kind][0] +
          '</b><span>' +
          escape(label(e)) +
          '</span><span class="trace-detail">' +
          escape(summary) +
          '</span>' +
          (branchLosses.some((l) => l.index === i) ? '<em>解を除外</em>' : '') +
          '</button>'
        );
      })
      .join('') || '<p class="no-data">該当する記録はありません。</p>';
  $('trace-total').textContent = filter ? visible + '/' + events().length : visible;
  $('jump').disabled = !events().some((e) => e.kind === 'conflict');
}
$('filter-trace').onchange = () => {
  stop();
  renderTrace();
  if (result) seek(index, lab.position);
};
function followTrace() {
  const trace = $('trace'),
    row = trace.querySelector('[aria-current]');
  if (!row) return;
  const top = row.getBoundingClientRect().top - trace.getBoundingClientRect().top;
  if (top < 0 || top > trace.clientHeight - row.offsetHeight)
    trace.scrollTop += top - trace.clientHeight / 2;
}
new ResizeObserver(followTrace).observe($('trace'));
function seek(i, position) {
  if (!result) return;
  selected = null;
  index = Math.min(events().length - 1, Math.max(0, i));
  const e = event();
  $('legend').firstElementChild.textContent = e.kind === 'final' ? '確定' : '仮採用';
  const graphMode = lab.render(index, position);
  dock.render(index);
  $('scrub').max = lab.length - 1;
  $('scrub').value = lab.position;
  $('counter').textContent = lab.position + 1 + ' / ' + lab.length;
  $('prev').disabled = $('first').disabled = lab.position === 0;
  $('next').disabled = $('last').disabled = lab.position === lab.length - 1;
  const trace = $('trace');
  trace.querySelector('[aria-current]')?.removeAttribute('aria-current');
  const row = trace.querySelector('[data-index="' + index + '"]');
  if (row) {
    row.setAttribute('aria-current', 'true');
    followTrace();
  }
  const frame = lab.annotation();
  const heading =
    e.kind === 'conflict' && e.target < 0
      ? orders
        ? 'この順序では解決に失敗'
        : '解決に失敗'
      : kinds[e.kind][1];
  $('explain').className = (frame ? frame.alert : e.kind === 'conflict') ? 'warn' : '';
  const remaining = e.kind === 'input' ? e.requests : e.pending;
  $('explain').innerHTML =
    '<h3><small>' +
    (e.loop ? 'LOOP ' + e.loop : 'START') +
    '</small>' +
    escape(frame?.heading ?? heading) +
    lab.code() +
    '</h3>' +
    text(frame?.detail ?? describe(e)) +
    '<p class="pending-list">' +
    escape('未処理　' + (remaining.join('　·　') || 'なし')) +
    '</p>';
  const loss = branchLosses.find((l) => l.index === index);
  if (loss) {
    $('explain').className = 'warn';
    $('explain')
      .querySelector('p')
      .insertAdjacentHTML(
        'beforebegin',
        '<p class="branch-loss">全探索　' +
          escape(loss.name + ' ' + loss.versions.join(', ')) +
          ' を含む解を除外。試行中の枝で ' +
          loss.before +
          ' → ' +
          loss.after +
          ' 件</p>',
      );
  }
  $('explain').scrollTop = 0;
  if (graphMode) graph();
  inspect();
  if ($('next').disabled) stop();
}
function stop() {
  clearInterval(timer);
  timer = null;
  $('play').innerHTML = icon('play');
  $('play').setAttribute('aria-label', '再生');
}
function play() {
  if (!result) return;
  if (timer) return stop();
  if ($('next').disabled) stepTo(0);
  $('play').innerHTML = icon('pause');
  $('play').setAttribute('aria-label', '停止');
  timer = setInterval(() => stepTo(lab.position + 1), 1400 / parseFloat($('speed').value));
}
function stepTo(n, manual = false) {
  if (!result) return;
  if (manual) stop();
  n = Math.max(0, Math.min(lab.length - 1, n));
  seek(lab.indexAt(n), n);
}
function go(i, position) {
  stop();
  seek(i, position);
}
function syncEditor() {
  $('highlight').style.transform =
    'translate(' + -$('source').scrollLeft + 'px,' + -$('source').scrollTop + 'px)';
  $('numbers').style.transform = 'translateY(' + -$('source').scrollTop + 'px)';
}
function payload() {
  return JSON.stringify({ source: $('source').value, command, dev: $('dev').checked });
}
function edit() {
  const lines = $('source').value.split('\n');
  $('numbers').textContent = lines.map((_, i) => i + 1).join('\n');
  $('highlight').innerHTML = lines
    .map((line) =>
      escape(line).replace(/("[^"]*"|^[\w_-]+:|\b\d+\.\d+(?:\.\d+)?)/g, (token) => {
        const tag = token.startsWith('"') ? 'em' : token.endsWith(':') ? 'b' : 'span';
        return '<' + tag + '>' + token + '</' + tag + '>';
      }),
    )
    .join('\n');
  syncEditor();
  $('dirty').textContent = payload() === lastInput ? '' : '未反映';
  $('restore-audit').disabled = payload() !== lastInput;
  syncOrderButtons();
}
function syncOrderButtons() {
  if (view !== 'orders') return;
  const dirty = payload() !== lastInput;
  $('inspector')
    .querySelectorAll('[data-order]')
    .forEach((button) => {
      button.disabled = dirty && orders[button.dataset.order].data !== result;
      button.title = button.disabled
        ? '編集内容を保持するため、別の順序への切り替えを停止しています。'
        : '';
    });
}

function showRecording(data, body, at, findings = []) {
  branchLosses = findings;
  result = data;
  lab.reset();
  $('filter-trace').value = '';
  lastInput = body;
  document.querySelector('[data-view="orders"]').hidden = !orders;
  renderTrace();
  seek(at);
  $('fit').click();
  uml.refresh();
}

async function run(fresh = false, replay) {
  if (!examples) return;
  stop();
  const id = ++requestId;
  const body = payload();
  const variants = orderSources(examples[$('example').selectedIndex]);
  const variant = variants.indexOf($('source').value);
  $('error').hidden = true;
  $('run').disabled = true;
  $('verify').disabled = true;
  edit();
  try {
    $('runtime').textContent = '実行中…';
    $('dirty').textContent = 'Wasm 実行中…';
    const data = await solve(body);
    if (id !== requestId) return;
    if (data.invalid) throw Error(data.invalid);
    if (!data.events?.length) throw Error('記録がありません。');
    let pair;
    if (variant >= 0) {
      const otherBody = JSON.stringify({ ...JSON.parse(body), source: variants[1 - variant] });
      const other = await solve(otherBody);
      if (id !== requestId) return;
      if (!other.events?.length) throw Error(other.invalid || '比較の記録がありません。');
      pair = [];
      pair[variant] = { data, body };
      pair[1 - variant] = { data: other, body: otherBody };
    }
    orders = pair;
    const example = examples[$('example').selectedIndex];
    $('hint').textContent = replay
      ? '検証結果の入力を再生中です。「検証前の入力へ」で元の YAML と設定を復元できます。'
      : example.id === 'pr15' && !orders
        ? '編集中の YAML だけを実行しました。「元に戻す」で元の2通りの順序を比較できます。'
        : example.hint;
    previousResult = fresh === true ? null : result;
    view = orders ? 'orders' : previousResult ? 'result' : 'details';
    let at = data.events.findIndex((e) => e.kind === 'conflict');
    if (at < 0) at = data.events.findIndex((e) => e.kind === 'filter');
    if (replay) view = replay.at === undefined ? 'result' : 'details';
    const last = replay || (previousResult && !orders) || at < 0;
    showRecording(data, body, replay?.at ?? (last ? data.events.length - 1 : at), replay?.findings);
    return true;
  } catch (err) {
    if (id === requestId) {
      $('error').textContent = (result ? '前回の記録を表示中。' : '') + err.message;
      $('error').hidden = false;
      if (dock.visible()) dock.show(null);
    }
  } finally {
    if (id === requestId) {
      $('run').disabled = false;
      $('verify').disabled = false;
      $('runtime').textContent = $('error').hidden ? 'Wasm 準備完了' : '入力を確認';
      edit();
    }
  }
}
function setCommand(cmd) {
  command = cmd;
  document
    .querySelectorAll('[data-cmd]')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.cmd === cmd));
}
function loadExample() {
  auditBackup = null;
  $('restore-audit').hidden = true;
  const example = examples[$('example').selectedIndex];
  if (location.hash === '#pr15' || (!location.hash && example.id === 'pr15')) {
    history.replaceState(
      null,
      '',
      location.pathname + location.search + (example.id === 'pr15' ? '#pr15' : ''),
    );
  }
  $('source').value = example.source;
  $('source').scrollTop = $('source').scrollLeft = 0;
  $('hint').textContent = example.hint;
  $('dev').checked = true;
  setCommand('install');
  return run(true);
}
const dock = setupDock({ lab, events, stop, go, inspectVertex, position: () => index });
const uml = setupUml({
  dock,
  events,
  position: () => index,
  stop,
  go,
  recording: () => result,
  body: () => lastInput,
  showReport: () => openAudit(result, lastInput),
});
const openAudit = setupAudit(async (source, at, findings) => {
  stop();
  if (!source) {
    branchLosses = findings;
    view = at === undefined ? 'result' : 'details';
    renderTrace();
    return go(at ?? events().length - 1);
  }
  auditBackup ??= lastInput;
  $('restore-audit').hidden = false;
  $('source').value = source;
  $('source').scrollTop = $('source').scrollLeft = 0;
  await run(true, { at, findings });
});
$('verify').onclick = async () => {
  stop();
  if (payload() !== lastInput && !(await run())) return;
  if (payload() === lastInput && result) openAudit(result, lastInput);
};
$('restore-audit').onclick = () => {
  if (!auditBackup || payload() !== lastInput) return;
  const saved = JSON.parse(auditBackup);
  $('source').value = saved.source;
  $('dev').checked = saved.dev;
  setCommand(saved.command);
  $('restore-audit').hidden = true;
  auditBackup = null;
  run(true);
};
$('inspector').onclick = (evt) => {
  const button = evt.target.closest('button[data-at]');
  if (!button) return;
  const at = Number(button.dataset.at);
  const recording = orders?.[button.dataset.order];
  if (!recording) return go(at);
  const row = button.closest('tr').rowIndex;
  const col = button.closest('td').cellIndex;
  const refocus = () =>
    $('order-table').rows[row].cells[col].firstElementChild.focus({ preventScroll: true });
  if (recording.data === result) {
    go(at);
    return refocus();
  }
  if (payload() !== lastInput || $('run').disabled) return;
  stop();
  previousResult = result;
  $('source').value = JSON.parse(recording.body).source;
  $('source').scrollTop = $('source').scrollLeft = 0;
  showRecording(recording.data, recording.body, at);
  edit();
  refocus();
};
$('tabs').onclick = (evt) => {
  const button = evt.target.closest('button');
  if (!button) return;
  view = button.dataset.view;
  inspect();
};
$('trace').onclick = (evt) => {
  const button = evt.target.closest('button');
  if (button) go(Number(button.dataset.index));
};
$('commands').onclick = (evt) => {
  if (evt.target.dataset.cmd) {
    setCommand(evt.target.dataset.cmd);
    run();
  }
};
$('dev').onchange = () => run();
$('source').oninput = edit;
$('source').onscroll = syncEditor;
$('run').onclick = () => run();
$('reset').onclick = loadExample;
$('example').onchange = loadExample;
$('help').onclick = () => $('guide').showModal();
$('first').onclick = () => stepTo(0, true);
$('prev').onclick = () => stepTo(lab.position - 1, true);
$('next').onclick = () => stepTo(lab.position + 1, true);
$('last').onclick = () => stepTo(lab.length - 1, true);
$('play').onclick = play;
$('scrub').oninput = () => stepTo(Number($('scrub').value), true);
$('speed').onchange = () => {
  if (timer) {
    stop();
    play();
  }
};
$('jump').onclick = () => {
  const ids = events().flatMap((e, i) => (e.kind === 'conflict' ? [i] : []));
  go(ids.find((i) => i > index) ?? ids[0]);
};
document.onkeydown = (evt) => {
  if (document.querySelector('dialog[open]')) return;
  if ((evt.ctrlKey || evt.metaKey) && evt.key === 'Enter') {
    evt.preventDefault();
    return run();
  }
  if (evt.target.matches('input,textarea,select')) return;
  if (evt.key === '?') $('guide').showModal();
  if (evt.key === ' ' && !evt.target.matches('button')) {
    evt.preventDefault();
    play();
  }
  if (!['ArrowLeft', 'ArrowRight'].includes(evt.key)) return;
  evt.preventDefault();
  const delta = evt.key === 'ArrowLeft' ? -1 : 1;
  if (!evt.shiftKey) return stepTo(lab.position + delta, true);
  let i = index + delta;
  while (events()[i] && events()[i].kind !== 'try') i += delta;
  go(i);
};
try {
  examples = await (await fetch('./examples.json')).json();
  examples.forEach((ex) => $('example').add(new Option(ex.title)));
  const requested = examples.findIndex((ex) => ex.id && location.hash === '#' + ex.id);
  if (requested >= 0) $('example').selectedIndex = requested;
  await loadExample();
} catch {
  $('error').textContent = '実験例を読み込めません。ページを再読み込みしてください。';
  if (dock.visible()) dock.show(null);
  $('error').hidden = false;
}
uml.openLink();
window.addEventListener('hashchange', uml.openLink);

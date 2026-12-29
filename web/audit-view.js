const $ = (id) => document.getElementById(id);
const esc = (x) => String(x).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const format = (s) =>
  Object.entries(s)
    .map(([n, v]) => n + ' ' + v)
    .join(' · ') || '空の解';
const status = {
  valid: '有効な解',
  unsat: '解なし・一致',
  missed: '解を見落とし',
  invalid: '解が不正',
  unknown: '判定不能',
};
const labels = {
  activate: '仮採用で除外',
  filter: '絞り込みで除外',
  conflict: '候補の束を却下',
  empty: '候補が空',
};
const dialog = $('audit'),
  content = $('audit-content');
const capacity = 25;

function solutionPage(solutions, page) {
  const start = page * capacity;
  const pages = Math.ceil(solutions.length / capacity);
  return (
    '<ol start="' +
    (start + 1) +
    '">' +
    solutions
      .slice(start, start + capacity)
      .map((s) => '<li>' + esc(format(s)) + '</li>')
      .join('') +
    '</ol>' +
    (pages > 1
      ? '<div class="pages"><button data-page="' +
        (page - 1) +
        '" ' +
        (page ? '' : 'disabled') +
        '>前へ</button>' +
        (page + 1) +
        ' / ' +
        pages +
        '<button data-page="' +
        (page + 1) +
        '" ' +
        (page + 1 < pages ? '' : 'disabled') +
        '>次へ</button></div>'
      : '')
  );
}

function minimized(m) {
  if (!m) return '';
  const intro =
    '<h3>反例の自動縮小</h3><p>要素数 <b>' +
    m.before +
    ' → ' +
    m.after +
    '</b>　' +
    m.attempts +
    ' 回の再実行。' +
    (m.limited
      ? '上限到達または判定不能のため、最小性は未確認です。'
      : '削除・短縮規則の範囲で最小です。') +
    '</p>';
  const sample = (key, label) => {
    const item = m[key];
    if (!item) return '';
    return (
      '<section class="repro"><strong>' +
      label +
      '</strong>' +
      (item.losses.length
        ? '<div class="repro-hint">LOOP ' +
          item.losses[0].loop +
          '　' +
          labels[item.losses[0].kind] +
          '</div>'
        : '') +
      '<div><button data-repro="' +
      key +
      '">縮小例を再生</button>' +
      (item.other ? '<button data-other="' + key + '">別の順序を再生</button>' : '') +
      '<button data-copy="' +
      key +
      '">YAML をコピー</button></div>' +
      '<pre tabindex="0">' +
      esc(item.source) +
      '</pre></section>'
    );
  };
  return (
    intro +
    '<div class="samples">' +
    sample('sameKind', '仮採用時の除外を残した例') +
    sample('replay', '最も小さくなった例') +
    '</div>'
  );
}

function render(report) {
  const { reference: ref, rows, total, orderDependent, minimal } = report;
  const bad = rows.filter((r) => ['missed', 'invalid'].includes(r.code));
  const incomplete = rows.some((r) => r.code === 'unknown') || String(rows.length) !== total;
  const headline = orderDependent
    ? '記述順で解決の成否が変わります'
    : bad.length
      ? '全探索と異なる結果があります'
      : incomplete
        ? '検証は一部未完了です'
        : '検証したすべての順序で一致しました';
  const issues = rows.flatMap((r, i) =>
    r.losses.map(
      (loss) =>
        '<div class="loss"><button data-row="' +
        i +
        '" data-step="' +
        loss.index +
        '">LOOP ' +
        loss.loop +
        ' へ ↗</button>' +
        '<div><b>' +
        esc(loss.name + ' ' + loss.versions.join(', ')) +
        '</b>　' +
        labels[loss.kind] +
        '　<span>枝の解 ' +
        loss.before +
        ' → ' +
        loss.after +
        '</span>' +
        '<small>' +
        esc(r.names.join(' → ')) +
        '　／　失った解の例　' +
        esc(format(loss.example)) +
        '</small></div></div>',
    ),
  );
  const summary =
    '<div class="audit-status ' +
    (bad.length ? 'bad' : incomplete ? 'limited' : '') +
    '"><h3>' +
    headline +
    '</h3>' +
    '<p>全探索の解 <b>' +
    ref.solutions.length +
    (ref.limit ? ' 以上' : '') +
    '</b>　検査した順序 <b>' +
    rows.filter((r) => r.code !== 'unknown').length +
    ' / ' +
    total +
    '</b>　不一致 <b>' +
    bad.length +
    '</b></p></div>';
  const limitations =
    (ref.limit
      ? '<p class="note">' + ref.limit + 'に達しました。解は一部のみで、照合と縮小は行いません。</p>'
      : '') +
    (String(rows.length) !== total && !ref.limit
      ? '<p class="note">順序は先頭と逆順を含む120通りまでです。残りは未検査です。</p>'
      : '');
  const solutions = ref.solutions.length
    ? '<details class="solutions"><summary>全探索で見つけた解を表示</summary>' +
      '<div id="solutions">' +
      solutionPage(ref.solutions, 0) +
      '</div></details>'
    : '';
  const list = rows
    .map(
      (r, i) =>
        '<tr><td>' +
        esc(r.names.join(' → ') || '直接依存なし') +
        '</td><td class="' +
        r.code +
        '">' +
        status[r.code] +
        '</td><td>' +
        esc(
          r.chosen
            ? format(Object.fromEntries(r.chosen.map((p) => [p.name, p.version])))
            : r.reason || '—',
        ) +
        '</td><td><button data-row="' +
        i +
        '" ' +
        (r.reason ? 'disabled' : '') +
        '>再生</button></td></tr>',
    )
    .join('');
  return (
    summary +
    limitations +
    (issues.length
      ? '<h3>解を失った試行</h3><div class="loss-list">' + issues.join('') + '</div>'
      : '') +
    '<h3>直接依存の順序</h3><div class="order-list"><table><thead><tr><th>記述順</th><th>照合</th><th>Shards の選択</th><th></th></tr></thead><tbody>' +
    list +
    '</tbody></table></div>' +
    solutions +
    minimized(minimal) +
    '<p class="audit-note">到達可能な依存だけを列挙し、循環を除外。β などのプレリリースは完成時の要求で判定します。' +
    '通常依存・開発依存の各グループ内で順序を変更します。上限は10万探索状態、1万解、120順序、縮小時の再実行160回です。</p>'
  );
}

export function setupAudit(replay) {
  let worker, timer, report, savedBody;
  function stop() {
    clearTimeout(timer);
    worker?.terminate();
    worker = null;
  }
  function error(message) {
    stop();
    content.textContent = '判定不能　' + message;
  }
  $('close-audit').onclick = () => dialog.close();
  dialog.onclose = stop;
  function open(recording, body) {
    dialog.showModal();
    if (report && body === savedBody) {
      content.innerHTML = render(report);
      return;
    }
    report = null;
    savedBody = body;
    const { command, dev } = JSON.parse(body);
    content.innerHTML =
      '<div class="working"><span role="status">全解を列挙中…</span><button>中止</button></div>';
    content.querySelector('button').onclick = () => dialog.close();
    worker = new Worker(new URL('./audit-worker.js', import.meta.url), { type: 'module' });
    timer = setTimeout(() => error('検証時間が30秒を超えました。入力を小さくしてください。'), 30000);
    worker.onerror = (e) => error(e.message || 'ワーカーを起動できません。');
    worker.onmessage = ({ data }) => {
      if (data.error) return error(data.error);
      if (data.progress) {
        content.querySelector('[role=status]').textContent = data.progress;
        return;
      }
      stop();
      report = data.report;
      content.innerHTML = render(report);
    };
    worker.postMessage({ recording, options: { command, dev } });
  }
  content.onclick = async (evt) => {
    const button = evt.target.closest('button');
    if (!button || !report) return;
    const { row, step, repro, other, copy, page } = button.dataset;
    if (page !== undefined) {
      $('solutions').innerHTML = solutionPage(report.reference.solutions, Number(page));
      $('solutions').scrollTop = 0;
      return;
    }
    if (copy) {
      try {
        await navigator.clipboard.writeText(report.minimal[copy].source);
        button.textContent = 'コピー済み';
      } catch {
        const selection = window.getSelection();
        selection.selectAllChildren(button.closest('.repro').querySelector('pre'));
        button.textContent = '選択中・手動でコピー';
      }
      return;
    }
    dialog.close();
    if (row !== undefined) {
      const chosen = report.rows[row];
      return replay(
        chosen.source,
        step !== undefined ? Number(step) : chosen.losses[0]?.index,
        chosen.losses,
      );
    }
    const item = report.minimal[repro || other];
    if (other) return replay(item.other, undefined, []);
    replay(item.source, item.losses[0]?.index, item.losses);
  };
  return open;
}

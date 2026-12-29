import { internalFlow } from './internal-flow.js';
import { kinds } from './events.js';
import { solveFlow, auditFlow } from './component-flow.js';
import { requestAudit } from './audit-client.js';
import { diagram, diagrams } from './uml-diagrams.js';
import { exclusions, changedChecks } from './diagnostics.js';

const $ = (id) => document.getElementById('uml-' + id);
const dialog = document.getElementById('uml');

export function setupUml({ events, position, stop, go, recording, body, showReport, dock }) {
  const canvas = $('canvas'),
    time = $('time'),
    menu = $('menu');
  let id = 'classes',
    trace = [],
    at = 0,
    drawing,
    zoom,
    scale;
  const buttons = new Map();
  for (const [key, { name, live }] of Object.entries(diagrams)) {
    const button = document.createElement('button');
    button.textContent = name;
    if (live) {
      button.className = 'recorded';
      button.title = '実行記録と連動';
    }
    button.onclick = () => show(key);
    menu.append(button);
    buttons.set(key, button);
  }
  function observation(event) {
    const removed = exclusions(trace, at);
    const [changed] = changedChecks(trace, at);
    if (removed.length) return event.name + ' から ' + removed.join(', ') + ' を除外。';
    if (changed)
      return changed.argument + ' は LOOP ' + trace[changed.index].loop + ' の false から true に変化。';
    if (event.kind === 'conflict' && event.target === -1) return '復元先なし。';
    return event.req ? event.req + '　' : '';
  }
  function select(key, inspect = false) {
    const [name, description, url] = drawing.lookup(key);
    $('name').textContent = name;
    const event = trace[at];
    const current = id === 'activity' && event && key === event.kind;
    const detail = current ? observation(event) : '';
    const frame = animated() ? frames[cursor] : undefined;
    let explanation = detail + description;
    if (frame && key === frame.to && !inspect) {
      explanation = frame.title + '　' + frame.detail;
      if (id === 'internals') explanation = frame.detail + '　' + description;
      if (components() && frame.from === 'resolution' && frame.to === 'resolution')
        explanation = observation(event) + kinds[event.kind][1] + '。';
    }
    const nextUse = $('next-use');
    nextUse.hidden = true;
    if (inspect && frame && id === 'internals') {
      const involved = (f) => f.from === key || f.to === key;
      const next = frames.findIndex((f, i) => i > cursor && involved(f));
      const target = next < 0 ? frames.findIndex(involved) : next;
      nextUse.hidden = target < 0 || target === cursor;
      nextUse.textContent = next < 0 ? '最初の登場へ' : '次の登場へ';
      nextUse.onclick = () => {
        move(target);
        select(key, true);
      };
    }
    $('description').textContent = explanation;
    $('note').scrollTop = 0;
    $('source').href = url;
    canvas
      .querySelectorAll('[data-node]')
      .forEach((g) => g.setAttribute('aria-pressed', g.dataset.node === key));
  }
  function resize() {
    if (!dialog.open || !drawing) return;
    const { w, h } = drawing;
    const fit = Math.min((canvas.clientWidth - 10) / w, (canvas.clientHeight - 10) / h, 1.5);
    const minScale = animated()
      ? Math.min(id === 'internals' ? 0.58 : 0.68, (canvas.clientWidth - 10) / w)
      : 0.82;
    scale = zoom === 0 ? fit : (zoom ?? Math.max(minScale, fit));
    const svg = canvas.firstElementChild;
    svg.style.width = w * scale + 'px';
    svg.style.height = h * scale + 'px';
    $('minus').disabled = scale <= 0.24;
    $('plus').disabled = scale >= 3;
  }
  const portrait = matchMedia('(max-width: 660px)');
  portrait.addEventListener('change', () => {
    if (dialog.open && animated()) render();
  });
  new ResizeObserver(resize).observe(canvas);
  function magnify(factor) {
    const x = (canvas.scrollLeft + canvas.clientWidth / 2) / scale;
    const y = (canvas.scrollTop + canvas.clientHeight / 2) / scale;
    zoom = factor ? Math.max(0.24, Math.min(3, scale * factor)) : 0;
    resize();
    canvas.scrollTo(x * scale - canvas.clientWidth / 2, y * scale - canvas.clientHeight / 2);
  }
  $('minus').onclick = () => magnify(1 / 1.25);
  $('plus').onclick = () => magnify(1.25);
  $('fit').onclick = () => magnify(0);
  const mode = $('mode');
  const play = $('play');
  const speed = $('speed');
  let frames = [],
    cursor = 0,
    timer,
    cancelAudit;
  const components = () => id === 'components';
  const animated = () => components() || id === 'internals';
  const checking = () => components() && mode.value === 'audit';
  const length = () => (animated() ? frames.length : trace.length);
  const currentStep = () => (animated() ? cursor : at);

  function pause() {
    clearInterval(timer);
    timer = undefined;
    play.textContent = '▶';
    play.setAttribute('aria-label', '再生');
    canvas.classList.remove('playing');
  }
  function seek(n) {
    if (n < 0 || n >= length()) return;
    if (animated()) {
      cursor = n;
      at = frames[n].index ?? at;
    } else at = n;
    render();
    if (n === length() - 1) pause();
  }
  function start() {
    pause();
    if (length() < 2) return;
    if (currentStep() === length() - 1) seek(0);
    const delay = 1350 / Number(speed.value);
    canvas.style.setProperty('--travel', delay * 0.77 + 'ms');
    canvas.classList.add('playing');
    play.textContent = 'Ⅱ';
    play.setAttribute('aria-label', '一時停止');
    timer = setInterval(() => seek(currentStep() + 1), delay);
  }
  function render() {
    const event = trace[at];
    const frame = animated() ? frames[cursor] : undefined;
    const live = diagrams[id].live && length() > 0;
    $('steps').hidden = !live;
    if (live) {
      const n = currentStep();
      time.max = length() - 1;
      time.value = n;
      const loop = event.loop ? 'LOOP ' + event.loop : 'START';
      const phase = checking()
        ? '全探索'
        : components()
          ? cursor < 4
            ? '入力'
            : cursor >= length() - 4
              ? '出力'
              : loop
          : loop + ' · ' + kinds[event.kind][0];
      $('counter').textContent = `${n + 1}/${length()} · ${phase}`;
      $('back').disabled = n === 0;
      $('forward').disabled = n === length() - 1;
      $('jump').textContent = checking() ? '検証結果へ ↗' : '記録へ移動 ↗';
    }
    drawing = diagram(id, event, frame, portrait.matches);
    canvas.innerHTML = drawing.svg;
    select(drawing.selected);
    resize();
    if (live) {
      const current = canvas.querySelector('[aria-pressed=true]');
      if (current) current.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }
  function cancel() {
    pause();
    cancelAudit?.();
    cancelAudit = undefined;
  }
  function begin(framesToShow) {
    frames = framesToShow;
    seek(0);
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) start();
  }
  function loadFlow() {
    cancel();
    frames = [];
    if (!trace.length) return render();
    if (id === 'internals') {
      if (mode.value === 'static') return render();
      const steps = internalFlow(trace, mode.value);
      if (!steps.length) return render();
      return begin(steps);
    }
    if (!checking()) {
      begin(solveFlow(recording(), body(), mode.value === 'calls'));
      return;
    }
    render();
    const status = (message) => {
      $('name').textContent = '全探索で検証';
      $('description').textContent = message;
    };
    status('全解を列挙中…　別の図に切り替えると中止します。');
    cancelAudit = requestAudit(recording(), body(), {
      done: (report) => begin(auditFlow(report)),
      progress: status,
      error: (message) => status('判定不能　' + message),
    });
  }
  mode.onchange = loadFlow;
  function show(key, fromDock = false) {
    cancel();
    id = key;
    mode.hidden = !animated();
    if (animated()) {
      mode.setAttribute('aria-label', diagrams[id].name + 'の再生内容');
      for (const option of mode.options) {
        option.hidden = components() !== ['solve', 'calls', 'audit'].includes(option.value);
        option.disabled =
          option.hidden || (option.value === 'conflicts' && !trace.some((e) => e.kind === 'conflict'));
      }
      mode.value = components() ? 'solve' : 'overview';
    }
    frames = [];
    zoom = undefined;
    for (const [name, button] of buttons) button.setAttribute('aria-pressed', name === id);
    buttons.get(id).scrollIntoView({ block: 'nearest', inline: 'nearest' });
    $('topic').textContent = diagrams[id].topic;
    canvas.scrollTo(0, 0);
    if (fromDock && animated() && trace.length) {
      if (id === 'internals') {
        mode.value = 'detail';
        frames = internalFlow(trace, 'detail');
        seek(dock.focus);
      } else {
        frames = solveFlow(recording(), body());
        seek(frames.findIndex((f) => f.index === at && f.to === 'resolution'));
      }
    } else if (animated()) loadFlow();
    else render();
    // A scenario fragment such as #pr15 must survive opening the atlas.
    if (!location.hash || location.hash.startsWith('#uml')) history.replaceState(null, '', '#uml/' + id);
  }
  function open(key, fromDock = false) {
    stop();
    trace = events();
    at = position();
    if (!dialog.open) dialog.showModal();
    show(key, fromDock);
  }
  function openLink() {
    const match = location.hash.match(/^#uml(?:\/([a-z]+))?$/);
    if (match) open(buttons.has(match[1]) ? match[1] : 'classes');
  }
  document.getElementById('open-uml').onclick = () => open(dock.kind(), true);
  $('close').onclick = () => dialog.close();
  dialog.onclose = () => {
    cancel();
    frames = [];
    mode.value = 'solve';
    if (location.hash.startsWith('#uml/'))
      history.replaceState(null, '', location.pathname + location.search);
    trace = [];
  };
  canvas.onclick = (e) => {
    const node = e.target.closest('[data-node]');
    if (node) {
      pause();
      select(node.dataset.node, true);
    }
  };
  canvas.onkeydown = (e) => {
    if (e.target.dataset.node && ['Enter', ' '].includes(e.key)) {
      e.preventDefault();
      pause();
      select(e.target.dataset.node, true);
    }
  };
  play.onclick = () => (timer ? pause() : start());
  speed.onchange = () => {
    if (timer) start();
  };
  const move = (n) => {
    pause();
    seek(n);
  };
  $('back').onclick = () => move(currentStep() - 1);
  $('forward').onclick = () => move(currentStep() + 1);
  time.oninput = () => move(Number(time.value));
  time.onpointerdown = pause;
  canvas.onfocusin = pause;
  dialog.onkeydown = (e) => {
    if ($('steps').hidden || e.target.matches('select,input') || e.altKey || e.metaKey || e.ctrlKey)
      return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      move(currentStep() + (e.key === 'ArrowLeft' ? -1 : 1));
    }
  };
  $('jump').onclick = () => {
    pause();
    dialog.close();
    if (trace !== events()) return;
    if (checking()) return showReport();
    if (dock.visible() && diagrams[id].live) {
      dock.show(id);
      if (id === 'internals' && mode.value === 'detail') return dock.seekInside(cursor);
    }
    go(at);
  };
  return {
    openLink,
    // A run started before opening the dialog can finish while it is visible.
    refresh() {
      if (!dialog.open) return;
      trace = events();
      at = position();
      if (animated()) show(id);
      else if (diagrams[id].live) render();
    },
  };
}

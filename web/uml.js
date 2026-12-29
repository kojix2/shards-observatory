import { diagram, diagrams } from './uml-diagrams.js';
import { exclusions, changedChecks } from './diagnostics.js';

const $ = (id) => document.getElementById('uml-' + id);
const dialog = document.getElementById('uml');

export function setupUml({ events, position, stop, go, kinds }) {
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
  function select(key) {
    const [name, description, url] = drawing.lookup(key);
    $('name').textContent = name;
    const event = trace[at];
    const current = id === 'activity' && event && key === event.kind;
    const detail = current ? observation(event) : '';
    $('description').textContent = detail + description;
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
    scale = zoom === 0 ? fit : (zoom ?? Math.max(0.82, fit));
    const svg = canvas.firstElementChild;
    svg.style.width = w * scale + 'px';
    svg.style.height = h * scale + 'px';
    $('minus').disabled = scale <= 0.24;
    $('plus').disabled = scale >= 3;
  }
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
  function render() {
    const event = trace[at];
    const live = diagrams[id].live && event;
    $('steps').hidden = !live;
    if (live) {
      time.max = trace.length - 1;
      time.value = at;
      $('counter').textContent =
        `${at + 1}/${trace.length} · ${event.loop ? 'LOOP ' + event.loop : 'START'} · ${kinds[event.kind][0]}`;
      $('back').disabled = at === 0;
      $('forward').disabled = at === trace.length - 1;
    }
    drawing = diagram(id, event);
    canvas.innerHTML = drawing.svg;
    select(drawing.selected);
    resize();
    if (live) {
      const current = canvas.querySelector('[aria-pressed=true]');
      if (current) current.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }
  function show(key) {
    id = key;
    zoom = undefined;
    for (const [name, button] of buttons) button.setAttribute('aria-pressed', name === id);
    buttons.get(id).scrollIntoView({ block: 'nearest', inline: 'nearest' });
    $('topic').textContent = diagrams[id].topic;
    canvas.scrollTo(0, 0);
    render();
    // A scenario fragment such as #pr15 must survive opening the atlas.
    if (!location.hash || location.hash.startsWith('#uml')) history.replaceState(null, '', '#uml/' + id);
  }
  function open(key) {
    stop();
    trace = events();
    at = position();
    if (!dialog.open) dialog.showModal();
    show(key);
  }
  function openLink() {
    const match = location.hash.match(/^#uml(?:\/([a-z]+))?$/);
    if (match) open(buttons.has(match[1]) ? match[1] : 'classes');
  }
  document.getElementById('open-uml').onclick = () => open(id);
  $('close').onclick = () => dialog.close();
  dialog.onclose = () => {
    if (location.hash.startsWith('#uml/'))
      history.replaceState(null, '', location.pathname + location.search);
    trace = [];
  };
  canvas.onclick = (e) => {
    const node = e.target.closest('[data-node]');
    if (node) select(node.dataset.node);
  };
  canvas.onkeydown = (e) => {
    if (e.target.dataset.node && ['Enter', ' '].includes(e.key)) {
      e.preventDefault();
      select(e.target.dataset.node);
    }
  };
  $('back').onclick = () => {
    at--;
    render();
  };
  $('forward').onclick = () => {
    at++;
    render();
  };
  time.oninput = () => {
    at = Number(time.value);
    render();
  };
  $('jump').onclick = () => {
    dialog.close();
    if (trace === events()) go(at);
  };
  return {
    openLink,
    // A run started before opening the dialog can finish while it is visible.
    refresh() {
      if (!dialog.open) return;
      trace = events();
      at = position();
      if (diagrams[id].live) render();
    },
  };
}

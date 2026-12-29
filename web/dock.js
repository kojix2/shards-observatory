import { dockDiagram } from './uml-diagrams.js';
import { kinds } from './events.js';

const $ = (id) => document.getElementById(id);

function component(event, step) {
  if (event.kind === 'input')
    return {
      from: 'solver',
      to: 'resolution',
      title: 'resolve(deps, base)',
      detail: event.requests.join('、'),
    };
  if (step?.query) {
    const { method, argument, values } = step.query;
    return {
      from: 'solver',
      to: 'resolution',
      title: method,
      transfer: '応答',
      detail: argument + ' → ' + (values.join(' · ') || '∅'),
      alert: values[0] === 'false',
    };
  }
  return {
    from: 'resolution',
    to: 'resolution',
    title: kinds[event.kind][1],
    detail: event.req || kinds[event.kind][2],
    alert: event.kind === 'conflict',
  };
}

export function setupDock({ lab, events, position, stop, go, inspectVertex }) {
  const pane = $('dock'),
    toggle = $('toggle-uml'),
    menu = $('dock-kind'),
    canvas = $('dock-canvas');
  let drawing, zoom, scale, focus;
  const kind = () => menu.value;
  const visible = () => !pane.hidden;
  const desktop = matchMedia('(min-width:751px)');
  const settings = document.querySelector('#inputs .settings');
  function arrangeControls() {
    if (visible() && desktop.matches) $('runtime').before(settings);
    else document.querySelector('#inputs .codebar').before(settings);
  }
  desktop.addEventListener('change', arrangeControls);
  function resize(follow = false) {
    if (!drawing || !visible() || !canvas.clientWidth) return;
    const { w, h } = drawing;
    const width = (canvas.clientWidth - 10) / w;
    const fit = Math.min(width, (canvas.clientHeight - 8) / h, 1.6);
    const auto = ['activity', 'sequence'].includes(kind())
      ? fit
      : kind() === 'objects'
        ? Math.max(fit, 0.77)
        : Math.max(fit, Math.min(0.8, width));
    scale = zoom === 0 ? fit : (zoom ?? auto);
    const svg = canvas.firstElementChild;
    svg.style.width = w * scale + 'px';
    svg.style.height = h * scale + 'px';
    $('dock-minus').disabled = scale <= 0.2;
    $('dock-plus').disabled = scale >= 3;
    // Scroll just this diagram. The page and the trace player stay where the user put them.
    if (follow) {
      const target = canvas.querySelector('[aria-pressed=true]');
      if (!target) return;
      const a = target.getBoundingClientRect(),
        b = canvas.getBoundingClientRect();
      if (a.left < b.left || a.right > b.right)
        canvas.scrollLeft += (a.left + a.right - b.left - b.right) / 2;
      if (a.top < b.top || a.bottom > b.bottom)
        canvas.scrollTop += (a.top + a.bottom - b.top - b.bottom) / 2;
    }
  }
  new ResizeObserver(() => resize(true)).observe(canvas);
  for (const [id, factor] of [
    ['minus', 0.8],
    ['fit', 0],
    ['plus', 1.25],
  ]) {
    $('dock-' + id).onclick = () => {
      if (!drawing) return;
      zoom = factor ? Math.max(0.2, Math.min(3, scale * factor)) : 0;
      resize(true);
    };
  }
  function select(key, inspection = false) {
    const [name, detail, url] = drawing.lookup(key);
    const i = position(),
      event = events()[i];
    $('dock-step').textContent = `#${i + 1} · ${event.loop ? 'LOOP ' + event.loop : 'START'}`;
    $('dock-title').textContent = name;
    $('dock-source').href = url;
    $('dock-detail').textContent = detail;
    if (kind() === 'activity' && !inspection) {
      const next = events()[i + 1];
      const action = next
        ? kinds[next.kind][0] + (next.name ? '　' + next.name : '')
        : event.kind === 'conflict'
          ? '解決失敗'
          : '終了';
      $('dock-detail').textContent = `${kinds[event.kind][0]}　${event.req || ''}　→　${action}`;
    }
    $('dock-source').hidden = kind() === 'sequence';
    $('dock-note').scrollTop = 0;
    canvas
      .querySelectorAll('[data-node]')
      .forEach((g) => g.setAttribute('aria-pressed', g.dataset.node === key));
  }
  function render(i) {
    if (!visible() || !events().length) return;
    const id = kind(),
      event = events()[i];
    const mode = id === 'internals' ? 'inside' : 'provider';
    const steps = ['internals', 'sequence', 'components'].includes(id) ? lab.getTimeline(mode) : null;
    focus = lab.mode === mode ? lab.position : steps?.focus[i];
    const frame =
      id === 'internals'
        ? steps.frames[focus]
        : id === 'components'
          ? component(event, steps.frames[focus])
          : null;
    canvas.classList.toggle('playing', !!frame);
    drawing = dockDiagram(id, event, { steps, cursor: focus, frame });
    canvas.innerHTML = drawing.svg;
    select(drawing.selected);
    if (frame) $('dock-detail').textContent = frame.title + '　' + frame.detail;
    resize(true);
  }
  function inspect(node) {
    stop();
    const key = node.dataset.node;
    if (kind() === 'sequence') return lab.seek('provider', Number(key.slice(1)));
    if (kind() === 'objects') {
      if (lab.mode !== 'graph') lab.seek('graph', position());
      inspectVertex(events()[position()].graph[Number(key.slice(1))].name);
    }
    if (kind() === 'activity') {
      const hits = events().flatMap((e, i) =>
        key === e.kind || (key === 'fail' && e.kind === 'conflict' && e.target === -1) ? [i] : [],
      );
      const next = hits.find((i) => i > position()) ?? hits[0];
      if (next !== undefined) return go(next);
      $('dock-detail').textContent = '今回の記録には登場しません。' + drawing.lookup(key)[1];
      return;
    }
    if (kind() === 'internals') {
      const hits = lab.getTimeline('inside').hits.get(key);
      if (hits?.length) return lab.seek('inside', hits.find((i) => i > focus) ?? hits[0]);
    }
    select(key, true);
  }
  canvas.onclick = (e) => {
    const node = e.target.closest('[data-node]');
    if (node) inspect(node);
  };
  canvas.onkeydown = (e) => {
    if (!['Enter', ' '].includes(e.key) || !e.target.dataset.node) return;
    e.preventDefault();
    e.stopPropagation();
    inspect(e.target);
    (canvas.querySelector('[aria-pressed=true]') ?? canvas).focus({ preventScroll: true });
  };
  function show(id) {
    const on = Boolean(id);
    pane.hidden = !on;
    arrangeControls();
    toggle.setAttribute('aria-pressed', on);
    toggle.querySelector('span').textContent = on ? 'を閉じる' : 'を並べる';
    toggle.title = on ? '実験設定に戻る' : '実行画面に UML を並べる';
    const url = new URL(location.href);
    if (on) {
      menu.value = id;
      zoom = undefined;
      render(position());
      url.searchParams.set('uml', id);
    } else url.searchParams.delete('uml');
    history.replaceState(null, '', url);
  }
  toggle.onclick = () => show(visible() ? null : kind());
  $('dock-close').onclick = () => {
    show(null);
    toggle.focus({ preventScroll: true });
  };
  menu.onchange = () => {
    show(kind());
    // Let the player handle arrow keys after a diagram has been picked.
    canvas.focus({ preventScroll: true });
  };
  const requested = new URL(location.href).searchParams.get('uml');
  if (Array.from(menu.options).some((o) => o.value === requested)) show(requested);
  return {
    render,
    show,
    kind,
    visible,
    get focus() {
      return focus;
    },
    seekInside: (n) => lab.seek('inside', n),
  };
}

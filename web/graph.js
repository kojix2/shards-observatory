const panel = document.querySelector('#graph');
let zoom = 1;
let scene;
let scale;
const svgNS = 'http://www.w3.org/2000/svg';

function svgElement(tag, attributes) {
  const shape = document.createElementNS(svgNS, tag);
  for (const [key, value] of Object.entries(attributes)) shape.setAttribute(key, value);
  return shape;
}

// Longest-path ranks ensure that a direct requirement can also be a child.
function layout(nodes) {
  const ranks = new Map(nodes.map((node) => [node.name, 0]));
  for (let i = 0; i < nodes.length; i++) {
    let changed = false;
    for (const node of nodes) {
      for (const { to } of node.edges) {
        if (ranks.get(to) <= ranks.get(node.name)) {
          ranks.set(to, ranks.get(node.name) + 1);
          changed = true;
        }
      }
    }
    if (!changed) break;
  }
  const rows = [];
  for (const node of nodes) (rows[ranks.get(node.name)] ??= []).push(node);
  const width = Math.max(...rows.map((row) => row.length), 1) * 188;
  const pos = new Map();
  rows.forEach((row, rank) => {
    row.forEach((node, col) => {
      let x = (width * (col + 0.5)) / row.length;
      // Keep a short side branch clear of edges that skip this rank.
      if (rank > 0 && rank < rows.length - 1 && row.length === 1) {
        const parents = rows[rank - 1].filter((p) => p.edges.some((e) => e.to === node.name));
        if (parents.length === 1) x = pos.get(parents[0].name).x;
      }
      pos.set(node.name, { x, y: rank * 147 + 52 });
    });
  });
  return { width, height: rows.length * 147 - 43, pos };
}

function resize() {
  if (!scene) return;
  const { width, height, canvas, box } = scene;
  const auto = Math.min(1.16, (panel.clientWidth - 12) / width, (panel.clientHeight - 20) / height);
  scale = zoom === 1 ? auto : Math.max(0.35, Math.min(2, zoom));
  box.style.width = width * scale + 'px';
  box.style.height = height * scale + 'px';
  canvas.style.transform = 'scale(' + scale + ')';
}

new ResizeObserver(resize).observe(panel);
for (const [id, factor] of [
  ['plus', 1.18],
  ['minus', 1 / 1.18],
  ['fit', 0],
]) {
  document.getElementById(id).onclick = () => {
    zoom = factor ? scale * factor : 1;
    resize();
    if (!factor) panel.scrollTo(0, 0);
  };
}

export function draw(event, selected, inspect) {
  const nodes =
    event.graph ??
    event.requests.map((req) => ({
      name: req.split(' ')[0],
      edges: [],
      versions: [],
      root: true,
    }));
  panel.replaceChildren();
  scene = null;
  if (!nodes.length) {
    panel.textContent = '依存要求なし';
    return;
  }
  const { width, height, pos } = layout(nodes);
  const box = document.createElement('div');
  box.className = 'box';
  const canvas = document.createElement('div');
  canvas.className = 'canvas';
  canvas.style.width = width + 'px';
  canvas.style.height = height + 'px';
  const lines = svgElement('svg', { width, height, 'aria-hidden': true });
  canvas.append(lines);
  const labels = [];
  for (const node of nodes) {
    const { x, y } = pos.get(node.name);
    const active = node.name === event.name;
    const conflict = event.kind === 'conflict';
    const button = document.createElement('button');
    button.className = 'node';
    button.classList.toggle('pending', !node.versions.length);
    button.classList.toggle('focused', active);
    button.classList.toggle('bad', active && conflict);
    button.classList.toggle('chosen', selected === node.name);
    button.style.left = x + 'px';
    button.style.top = y + 'px';
    const title = document.createElement('strong');
    title.textContent = node.name;
    const version = document.createElement('span');
    version.textContent = node.versions.join(' · ') || '未処理';
    button.append(title, version);
    button.title = node.name + '  ' + version.textContent;
    button.onclick = () => inspect(node.name);
    canvas.append(button);
    for (const edge of node.edges) {
      const dest = pos.get(edge.to);
      const hot = edge.to === event.name && conflict;
      const related = !selected || selected === node.name || selected === edge.to;
      const color = hot ? 'var(--red)' : '#829599';
      const start = y + 33;
      const end = dest.y - 37;
      const mid = (start + end) / 2;
      const offset = Math.sign(x - dest.x) * 22;
      const dx = dest.x + offset;
      lines.append(
        svgElement('path', {
          d: 'M' + x + ' ' + start + ' C' + x + ' ' + mid + ' ' + dx + ' ' + mid + ' ' + dx + ' ' + end,
          fill: 'none',
          stroke: color,
          'stroke-width': hot ? 2 : 1.5,
          opacity: related ? 1 : 0.24,
        }),
      );
      lines.append(
        svgElement('path', {
          d: 'M' + (dx - 4) + ' ' + (end - 5) + 'l4 7 4-7z',
          fill: color,
        }),
      );
      const label = document.createElement('span');
      label.className = 'constraint' + (hot ? ' hot' : '');
      label.style.left = (x + dx) / 2 + 'px';
      label.style.top = mid + 'px';
      label.textContent = edge.req;
      label.title = node.name + ' → ' + edge.to + ' ' + edge.req;
      if (related) labels.push(label);
    }
  }
  canvas.append(...labels);
  box.append(canvas);
  panel.append(box);
  scene = { width, height, canvas, box };
  resize();
}

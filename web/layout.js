// Longest-path ranks ensure that a direct requirement can also be a child.
export function layout(nodes) {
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

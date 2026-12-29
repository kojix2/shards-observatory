import { kinds } from './events.js';
import { internalFlow } from './internal-flow.js';
import { changedChecks } from './diagnostics.js';

const methods = {
  'resolve(requested, base)': 'resolve',
  'DependencyState.new': 'push_state_for_requirements',
  'PossibilityState.new': 'pop_possibility_state',
  'states.push(D)': 'handle_missing_or_push_dependency_state',
  'states.push(P)': 'resolve',
  'possibilities.select!': 'attempt_to_activate',
  'tag(:swap)': 'possibility_satisfies_requirements?',
  'rewind_to(:swap) 完了': 'possibility_satisfies_requirements?',
  'states.delete_at': 'unwind_for_conflict',
  'rewind_to(graph, tag)': 'rewind_to',
  'resolve_activated_specs 完了': 'resolve_activated_specs',
};
function method(frame, event) {
  const title = frame.title;
  if (methods[title]) return methods[title];
  if (title.endsWith(' を適用')) return title.split(' ')[0] + '.up';
  if (title.endsWith(' を取り消す')) return title.split(' ')[0] + '.down';
  return title === '記録上限' || title === '内部記録なし' ? kinds[event.kind][2] : title;
}

// Each view has its own step unit and a stable index back to a solver snapshot.
export function timeline(events, mode) {
  const frames =
    mode === 'inside'
      ? internalFlow(events, 'detail')
      : events.flatMap((event, index) =>
          mode === 'provider' && event.queries?.length
            ? event.queries.map((query) => ({ index, query, method: query.method }))
            : [{ index, method: kinds[event.kind][2] }],
        );
  const groups = events.map(() => []),
    hits = new Map();
  frames.forEach((frame, i) => {
    groups[frame.index].push(i);
    if (frame.title) frame.method = method(frame, events[frame.index]);
    for (const node of new Set([frame.from, frame.to])) {
      if (!node) continue;
      if (!hits.has(node)) hits.set(node, []);
      hits.get(node).push(i);
    }
  });
  // Connect an excluded version to its later successful check on the same branch.
  const pairs = new Map();
  if (mode === 'provider') {
    function checkAt(index, argument, answer) {
      return groups[index].find((i) => {
        const q = frames[i].query;
        return (
          q?.method === 'requirement_satisfied_by?' && q.argument === argument && q.values[0] === answer
        );
      });
    }
    events.forEach((_, index) => {
      for (const change of changedChecks(events, index)) {
        const before = checkAt(change.index, change.argument, 'false');
        const after = checkAt(index, change.argument, 'true');
        pairs.set(before, after);
        pairs.set(after, before);
      }
    });
  }
  const focus = groups.map((indices, index) => {
    const e = events[index];
    const target = {
      try: 'PossibilityState.new',
      activate: 'possibilities.select!',
      filter: 'filtered_possibility_set',
      conflict: 'create_conflict',
      rewind: 'states.delete_at',
      final: 'resolve_activated_specs',
    }[e.kind];
    return (
      indices.find((i) => pairs.has(i) || (target && frames[i].title === target)) ??
      indices.find((i) => frames[i].query?.values[0] === 'false') ??
      indices[0]
    );
  });
  const links = new Map();
  for (const { from, to } of frames)
    if (from && from !== to) links.set([from, to].sort().join('/'), [from, to]);
  return { mode, frames, groups, hits, focus, pairs, links: [...links.values()] };
}

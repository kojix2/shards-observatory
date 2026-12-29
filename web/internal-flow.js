import { exclusions, changedChecks } from './diagnostics.js';

export const classes = {
  resolution: ['Resolution', '探索の制御'],
  state: ['ResolutionState', 'スタックの要素'],
  dependency: ['DependencyState', '未試行の候補束'],
  trial: ['PossibilityState', '今回の試行'],
  set: ['PossibilitySet', '候補の版'],
  issue: ['Conflict', '衝突の原因'],
  unwind: ['UnwindDetails', '復元先'],
  graph: ['DependencyGraph', '作業中のグラフ'],
  vertex: ['Vertex', 'パッケージ'],
  edge: ['Edge', '依存条件'],
  log: ['Log', '操作履歴'],
  action: ['Action', '変更と取り消し'],
};
const versions = (items) => (items?.length ? '{ ' + items.join(', ') + ' }' : '∅');
const vertex = (event, name) => event?.graph?.find((v) => v.name === name)?.versions ?? [];

// Events are snapshots. Within each event, retain the order of the hooks in
// the Crystal engine. One operation can show both a call and its data target.
export function internalFlow(events, mode = 'overview') {
  const frames = [];
  const detailed = mode !== 'overview';
  for (const [index, e] of events.entries()) {
    if (mode === 'conflicts' && !['conflict', 'rewind'].includes(e.kind)) continue;
    const prev = events[index - 1];
    const trial = e.stack?.at(-1)?.sets[0] ?? [];
    const add = (from, to, title, detail, alert = false) =>
      frames.push({ from, to, title, detail, alert, index });
    if (e.kind === 'input') {
      add(
        'resolution',
        'resolution',
        'resolve(requested, base)',
        e.requests.join('、') || '直接依存なし',
      );
      continue;
    }
    const operations = e.interactions ?? [];
    let temp = false,
      logged = false;
    for (const [op, arg] of operations) {
      switch (op) {
        case 'begin':
          add(
            'resolution',
            'graph',
            'push_initial_state',
            '直接要求の頂点を登録し、最初のタグを付けます。',
          );
          break;
        case 'sets': {
          const [req, count] = arg.split('  ');
          if (detailed)
            add('resolution', 'set', 'possibilities_for_requirement', `${req}　候補束 ${count} 個`);
          break;
        }
        case 'push_d':
          if (detailed || e.kind === 'start')
            add('resolution', 'dependency', 'DependencyState.new', arg || '未処理の要求なし');
          if (detailed) add('resolution', 'state', 'states.push(D)', arg || '終了判定用の状態');
          break;
        case 'pop':
          add('resolution', 'dependency', 'pop_possibility_state', arg);
          break;
        case 'trial':
          add(
            'dependency',
            'trial',
            'PossibilityState.new',
            `${arg}　試行する束 ${versions(trial)}`,
            !trial.length,
          );
          break;
        case 'push_p':
          if (detailed) add('resolution', 'state', 'states.push(P)', `${arg}　深さ ${e.stack.length}`);
          break;
        case 'select': {
          const removed = exclusions(events, index);
          const before = prev?.stack?.at(-1)?.sets[0];
          const after = e.kind === 'activate' ? vertex(e, arg) : null;
          const detail = after
            ? `${arg}　${versions(before)} → ${versions(after)}`
            : `${arg}　${versions(before)} の適合を判定`;
          add(
            'resolution',
            'set',
            'possibilities.select!',
            detail + (removed.length ? '　除外 ' + removed.join(', ') : ''),
            !!removed.length,
          );
          break;
        }
        case 'intersect': {
          const existing = vertex(prev, arg);
          const common = existing.filter((v) => trial.includes(v));
          add(
            'resolution',
            'set',
            'filtered_possibility_set',
            `${arg}　${versions(existing)} ∩ ${versions(trial)} = ${versions(common)}`,
            !common.length,
          );
          break;
        }
        case 'conflict':
          add(
            'resolution',
            'issue',
            'create_conflict',
            e.cycle || arg + '　' + (e.reasons ?? []).join('、'),
            true,
          );
          break;
        case 'inspect':
          if (detailed)
            add(
              'resolution',
              'issue',
              'binding_requirements_for_conflict',
              e.paths?.map((p) => p.join(' → ')).join(' / ') || arg,
              true,
            );
          break;
        case 'swap':
          temp = true;
          if (detailed) add('resolution', 'graph', 'tag(:swap)', arg + ' を一時的に置いて条件を検査');
          break;
        case 'unswap':
          temp = false;
          if (detailed)
            add('graph', 'log', 'rewind_to(:swap) 完了', arg + ' の一時的な変更を取り消しました。');
          break;
        case 'target': {
          const target = e.stack[e.target]?.req;
          const change = changedChecks(events, index)[0];
          const detail = target ? `states[${arg}]　${target} に戻る` : '復元先なし　探索を終了';
          add(
            'resolution',
            'unwind',
            'build_details_for_unwind',
            detail +
              (change
                ? `　${change.argument} は LOOP ${events[change.index].loop} の false から true に変化`
                : ''),
            !target,
          );
          break;
        }
        case 'cut':
          add(
            'resolution',
            'state',
            'states.delete_at',
            `スタック ${arg} → ${e.stack.length} 段　${e.req ?? ''}`,
          );
          break;
        case 'restore':
          add(
            'resolution',
            'graph',
            'rewind_to',
            `${e.req ?? ''} まで戻り、タグ以降の操作を逆順に取り消します。`,
          );
          add(
            'graph',
            'log',
            'rewind_to(graph, tag)',
            `変更 ${e.undo.length} 件を取り消す（タグを除く）`,
          );
          break;
        case 'pick':
          add('resolution', 'vertex', 'resolve_activated_specs', arg + ' を選択');
          break;
        case 'up':
        case 'down': {
          if (temp && !detailed) break;
          const [type, name] = arg.split('  ');
          const down = op === 'down';
          if (
            !detailed &&
            (type === 'Tag' ||
              (!down && type === 'AddVertex' && e.kind !== 'start') ||
              e.kind === 'final')
          )
            break;
          const action = type === 'AddEdge' ? 'AddEdgeNoCircular' : type;
          const detail = (temp ? '一時検査　' : '') + (name || '復元用の目印');
          if (!down && (detailed || !logged)) {
            add('graph', 'log', 'push_action', action + '　' + detail);
            logged = true;
          }
          if (detailed || down || type === 'SetPayload') add('log', 'action', action + '.' + op, detail);
          if (type === 'Tag') break;
          const target = type === 'AddEdge' ? 'edge' : 'vertex';
          if (!down || detailed) {
            const value =
              type === 'SetPayload' && !temp && !down ? '　' + versions(vertex(e, name)) : '';
            add('action', target, action + (down ? ' を取り消す' : ' を適用'), detail + value);
          }
          break;
        }
      }
    }
    if (e.omitted)
      add(
        'resolution',
        'resolution',
        '記録上限',
        `このイベントの末尾 ${e.omitted} 操作は省略しました。`,
        true,
      );
    if (!e.interactions)
      add('resolution', 'resolution', '内部記録なし', '最新のエンジンで再実行してください。', true);
    if (e.kind === 'rewind')
      add(
        'resolution',
        'state',
        'filter_possibilities_after_unwind',
        `${e.req}　残りの束 ${e.stack.at(-1).sets.length} 個`,
      );
    if (e.kind === 'final')
      add(
        'resolution',
        'graph',
        'resolve_activated_specs 完了',
        `${e.graph.length} 頂点の依存グラフを返します。`,
      );
  }
  return frames;
}

export const kinds = {
  input: ['入力', 'Shards が要求とロックを準備', 'solve', 97],
  start: ['開始', '直接依存をグラフに登録', 'push_initial_state', 295],
  try: ['試行', '候補の束を一つ取り出す', 'pop_possibility_state', 39],
  activate: ['仮採用', '候補束を頂点に置く', 'activate_new_spec', 740],
  filter: ['絞込', '二つの要求の共通部分を保持', 'filtered_possibility_set', 724],
  conflict: ['衝突', '衝突の原因をたどる', 'build_details_for_unwind', 337],
  rewind: ['復元', '選択を巻き戻す', 'unwind_for_conflict', 309],
  final: ['確定', 'すべての要求を満たす版を確定', 'resolve_activated_specs', 229],
};

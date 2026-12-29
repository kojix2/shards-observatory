import { kinds } from './events.js';

// The order of transfers comes from the worker protocol. Counts and payloads
// come from the selected recording. Frames are logical steps, never timings.
export const parts = {
  app: ['画面', 'app.js'],
  worker: ['依存解決 Worker', 'worker.js'],
  wasi: ['WASI', 'engine.js'],
  solver: ['Shards', 'MolinilloSolver'],
  resolution: ['Molinillo', 'Resolution'],
  audit: ['検証 Worker', 'audit-worker.js'],
  reference: ['全探索', 'reference.js'],
};

const summary = (rows) => rows.join('  ·  ') || 'なし';
const stats = (event) =>
  `頂点 ${event.graph.length}　スタック ${event.stack.length}　未処理 ${event.pending.length}`;
const answer = (data) => data.error || summary(data.order.map((p) => p.name + ' ' + p.version));
const step = (from, to, title, detail, index, alert = false, transfer) => ({
  from,
  to,
  title,
  detail,
  index,
  alert,
  transfer,
});

// A query is recorded with the first snapshot following its return.
export function solveFlow(data, body, verbose = false) {
  const { events } = data;
  const { command, dev } = JSON.parse(body);
  const frames = [
    step(
      'app',
      'worker',
      '入力を送信',
      `${command}　開発依存 ${dev ? 'あり' : 'なし'}　${new TextEncoder().encode(body).length} bytes`,
      0,
    ),
    step(
      'worker',
      'wasi',
      'execute() を呼び出す',
      'コンパイル済みの Wasm モジュールと入力を渡します。',
      0,
    ),
    step(
      'wasi',
      'solver',
      'engine.wasm を起動',
      '新しいインスタンスを作り、標準入力から実験用 YAML を読み込みます。',
      0,
    ),
  ];
  for (const [index, event] of events.entries()) {
    if (event.kind === 'input') {
      frames.push(
        step(
          'solver',
          'resolution',
          'resolve(deps, base)',
          `要求　${summary(event.requests)}　固定　${summary(event.locks)}`,
          index,
        ),
      );
      continue;
    }
    const queries = event.queries || [];
    if (verbose) {
      for (const q of queries) {
        frames.push(
          step('resolution', 'solver', q.method, q.argument || '引数なし', index, false, '問合せ'),
          step(
            'solver',
            'resolution',
            q.method + ' の応答',
            q.method === 'requirement_satisfied_by?'
              ? q.argument + ' → ' + summary(q.values)
              : summary(q.values),
            index,
            q.method === 'requirement_satisfied_by?' && q.values[0] === 'false',
            '応答',
          ),
        );
      }
    } else if (queries.length) {
      const names = [...new Set(queries.map((q) => q.method))];
      const rejected = queries.filter(
        (q) => q.method === 'requirement_satisfied_by?' && q.values[0] === 'false',
      );
      frames.push(
        step(
          'resolution',
          'solver',
          `Shards に問い合わせ　${queries.length} 回`,
          names.join('  /  '),
          index,
          false,
          '問合せ',
        ),
      );
      const sample = rejected[0] ?? queries.at(-1);
      frames.push(
        step(
          'solver',
          'resolution',
          rejected.length ? `適合判定 false　${rejected.length} 件` : '問い合わせの結果を返す',
          `${sample.argument} → ${summary(sample.values)}`,
          index,
          !!rejected.length,
          '応答',
        ),
      );
    }
    const [label, description] = kinds[event.kind];
    frames.push(
      step(
        'resolution',
        'resolution',
        label + '　' + (event.req || description),
        stats(event),
        index,
        event.kind === 'conflict',
      ),
    );
  }
  const last = events.length - 1;
  frames.push(
    step(
      'resolution',
      'solver',
      data.error ? '解決失敗' : '依存グラフを返す',
      answer(data),
      last,
      !!data.error,
    ),
    step(
      'solver',
      'wasi',
      '実行記録を JSON で出力',
      `イベント ${events.length} 件　${data.error ? 'エラーあり' : 'パッケージ ' + data.order.length + ' 件'}`,
      last,
    ),
    step('wasi', 'worker', '標準出力を読み取る', 'JSON を解析して Worker に結果を返します。', last),
    step('worker', 'app', 'グラフと実行記録を表示', answer(data), last, !!data.error),
  );
  return frames;
}

const verdicts = {
  valid: '有効な解',
  unsat: '解なし・一致',
  missed: '解を見落とし',
  invalid: '不正な解',
  unknown: '判定不能',
};
export function auditFlow(report) {
  const { reference, rows, total, minimal } = report;
  const frames = [
    step('app', 'audit', '検証を依頼', '直近の実行記録とコマンド・開発依存の設定を渡します。'),
    step(
      'audit',
      'reference',
      '独立に解を列挙',
      '到達可能な版の組み合わせを探索し、完成したグラフ上で条件を検査します。',
    ),
    step(
      'reference',
      'audit',
      reference.limit ? '列挙を打ち切り' : '正解集合を返す',
      `探索 ${reference.visited} 状態　解 ${reference.solutions.length} 件　${reference.limit || ''}`,
      undefined,
      !!reference.limit,
    ),
  ];
  function replay(title, detail) {
    frames.push(
      step('audit', 'wasi', title, detail),
      step('wasi', 'solver', '新しいインスタンスで実行', detail),
      step('solver', 'resolution', '依存関係を再計算', detail),
      step('resolution', 'solver', '探索の結果を返す', detail),
      step('solver', 'wasi', '実行記録を出力', detail),
      step('wasi', 'audit', '再実行の結果を受信', detail),
    );
  }
  for (const [i, row] of rows.entries()) {
    const order = `順序 ${i + 1}/${total}　${row.names.join(' → ') || '直接依存なし'}`;
    if (!i) frames.push(step('audit', 'audit', '最初の順序は元の記録を利用', order));
    else if (!row.reason) replay('順序を変えて再実行', order);
    const first = row.losses[0];
    const loss = first ? `　LOOP ${first.loop}　解 ${first.before} → ${first.after}` : '';
    frames.push(
      step(
        'audit',
        'audit',
        verdicts[row.code],
        order + loss + (row.reason || ''),
        undefined,
        !['valid', 'unsat'].includes(row.code),
      ),
    );
  }
  if (minimal) {
    const info = `要素数 ${minimal.before} → ${minimal.after}　試行 ${minimal.attempts} 回`;
    frames.push(
      step(
        'audit',
        'reference',
        '縮小候補ごとに解を再列挙',
        '削除や置き換えを試し、不一致を保つ入力を探します。',
      ),
    );
    frames.push(step('reference', 'audit', '縮小候補の検証を要約', info));
    if (minimal.attempts) replay('縮小時の再実行をまとめて表示', info);
    frames.push(
      step(
        'audit',
        'audit',
        minimal.limited ? '縮小を打ち切り' : '縮小終了',
        info,
        undefined,
        minimal.limited,
      ),
    );
  }
  frames.push(
    step(
      'audit',
      'app',
      '検証結果を表示',
      `検査した順序 ${rows.length}/${total}　不一致 ${rows.filter((r) => ['missed', 'invalid'].includes(r.code)).length} 件　判定不能 ${rows.filter((r) => r.code === 'unknown').length} 件`,
    ),
  );
  return frames;
}

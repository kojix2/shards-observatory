import { classes as internalClasses } from './internal-flow.js';
import { parts } from './component-flow.js';
import { layout } from './layout.js';

// SVG notation shared by the two class views and the behavioural diagrams.
// Escape all trace values in labels and accessible names. Node ids are generated locally.
const shards =
  'https://github.com/crystal-lang/shards/blob/7db0af7a0b098f3da62c3b180ebf03a9be293d12/src/';
const mol = 'https://github.com/crystal-lang/crystal-molinillo/blob/v0.2.2/src/molinillo/';
const obs = 'https://github.com/kojix2/shards-observatory/blob/main/';
const resolution = mol + 'resolution.cr#L';
const notes = {
  solver: [
    'Shards::MolinilloSolver',
    'solve で自分自身を SpecificationProvider と UI の両方として渡します。探索が終わると、依存先から順に Package を作ります。',
    shards + 'molinillo_solver.cr#L97',
  ],
  spec: [
    'Shards::Spec ＝ S',
    'ある版の仕様です。dependencies_for に渡すと、上書きを反映した子の要求が得られます。',
    shards + 'spec.cr#L8',
  ],
  dep: [
    'Shards::Dependency ＝ R',
    '名前・取得先・版の条件を持つ要求です。1 つの Spec に対して複数の親から異なる要求が届くことがあります。',
    shards + 'dependency.cr#L6',
  ],
  source: [
    'Shards::Resolver',
    '取得先ごとに版を列挙し、指定した版の Spec を読みます。Observatory では CatalogResolver が実験用 YAML を参照します。',
    shards + 'resolvers/resolver.cr#L8',
  ],
  package: [
    'Shards::Package',
    '解決した名前・取得先・版を保持します。Observatory ではインストール順と lock のプレビューに使います。',
    shards + 'package.cr#L5',
  ],
  resolver: [
    'Molinillo::Resolver(R, S)',
    'resolve を呼ぶたびに Resolution を作ります。要求と候補の型 R・S は呼び出し側の Shards が指定します。',
    mol + 'resolver.cr#L32',
  ],
  provider: [
    'Molinillo::SpecificationProvider(R, S)',
    '候補の検索、子依存の取得、版の適合判定を Shards に問い合わせるためのモジュールです。',
    mol + 'modules/specification_provider.cr',
  ],
  ui: [
    'Molinillo::UI',
    '探索開始・進捗・終了を呼び出し側に通知するための Crystal モジュールです。',
    mol + 'modules/ui.cr',
  ],
  resolution: [
    'Molinillo::Resolver::Resolution',
    '1 回の探索を管理します。スタックの先頭で候補を試し、衝突すれば過去の選択まで戻ります。',
    resolution + 185,
  ],
  state: [
    'Molinillo::ResolutionState',
    '各フレームは未処理の要求や候補束を保持します。activated は複数のフレームが共有する作業中のグラフです。',
    mol + 'state.cr#L11',
  ],
  dependency: [
    'DependencyState  /  D',
    '未試行の束を末尾から 1 つ取り出し、同じグラフを参照する PossibilityState を作ります。',
    mol + 'state.cr#L35',
  ],
  trial: [
    'PossibilityState  /  P',
    '現在試している束を保持します。取り出せる束がない場合は空の状態を作り、衝突を処理します。',
    mol + 'state.cr#L62',
  ],
  set: [
    'Resolution::PossibilitySet',
    '子依存が等しく、候補列で連続する版をまとめた束です。採用した束は頂点の payload にも入ります。',
    resolution + 43,
  ],
  issue: [
    'Resolution::Conflict',
    '衝突した要求、原因となる要求の経路、現在の候補束や循環エラーを記録します。',
    resolution + 20,
  ],
  unwind: [
    'Resolution::UnwindDetails',
    'スタック上の復元先と衝突の原因を保持します。state_index が −1 の場合は戻れる状態がありません。',
    resolution + 74,
  ],
  graph: [
    'Molinillo::DependencyGraph(P, R)',
    '名前から頂点を引き、依存関係を有向辺で表します。P は頂点の内容、R は辺の要求の型です。',
    mol + 'dependency_graph.cr#L7',
  ],
  vertex: [
    'DependencyGraph::Vertex',
    '直接要求と入辺から条件を集めます。payload は未採用時の nil、仮採用中の候補束、確定後の Spec のいずれかです。',
    mol + 'dependency_graph/vertex.cr',
  ],
  edge: [
    'DependencyGraph::Edge',
    '親の origin から子の destination へ向かい、子への要求を requirement に持ちます。',
    mol + 'dependency_graph.cr#L22',
  ],
  log: [
    'DependencyGraph::Log',
    'グラフの変更を順に記録します。rewind_to は指定したタグまで操作を逆順に取り消します。',
    mol + 'dependency_graph/log.cr',
  ],
  action: [
    'DependencyGraph::Action',
    'up が変更を適用し、down が取り消します。SetPayload や AddVertex などの具象操作があります。',
    mol + 'dependency_graph/action.cr',
  ],
  input: [
    'solve',
    '直接依存・開発依存と上書きを整理し、install の場合は適用可能なロックを base に入れます。',
    shards + 'molinillo_solver.cr#L97',
  ],
  start: [
    'push_initial_state',
    '直接要求の頂点を作り、最初の DependencyState を積みます。',
    resolution + 295,
  ],
  try: [
    'pop_possibility_state',
    '要求に対して次の束を取り出します。試行ごとに LOOP が 1 増えます。',
    mol + 'state.cr#L39',
  ],
  activate: [
    'activate_new_spec',
    '適合判定を通過した候補を頂点に置き、子依存を追加します。直前の select! が不適合と判定した版は、この束から外れます。',
    resolution + 683,
  ],
  filter: [
    'filtered_possibility_set',
    'すでに置いた束と今回の束の共通部分を取ります。共通部分が空なら衝突します。',
    resolution + 724,
  ],
  conflict: [
    'build_details_for_unwind',
    '候補枯渇や条件の不一致、循環などを記録し、要求の経路をたどって再試行できる位置を探します。',
    resolution + 337,
  ],
  rewind: [
    'unwind_for_conflict',
    'スタックを復元先まで縮め、グラフの変更を逆順に取り消し、再試行の候補を絞ります。',
    resolution + 309,
  ],
  fail: [
    'raise_error_unless_state',
    '戻れる状態が残っていなければ VersionConflict や原因となった例外を送出します。',
    resolution + 329,
  ],
  final: [
    'resolve_activated_specs',
    '各頂点で候補を末尾から調べ、全要求を満たす版を選んで payload を Spec に置き換えます。',
    resolution + 229,
  ],
  app: [
    'Shards Observatory',
    'YAML を受け取り、記録を再生します。図鑑も同じ実行記録を参照します。',
    obs + 'web/app.js',
  ],
  worker: [
    '解決用 Web Worker',
    'solver.js から受けた入力を Wasm に渡し、実行記録をメインスレッドへ返します。',
    obs + 'web/worker.js',
  ],
  audit: [
    '検証用 Web Worker',
    '直接依存の順序を入れ替えて Wasm を再実行し、全探索の結果と比較します。不一致があれば入力の縮小を試します。',
    obs + 'web/audit-worker.js',
  ],
  reference: [
    '全探索ソルバー',
    'JavaScript で版の組み合わせを独立に列挙します。プレリリースの可否は完成したグラフで判定します。',
    obs + 'web/reference.js',
  ],
  wasm: [
    'engine.wasm',
    'Crystal 製の実行ファイルです。CatalogResolver で入力を読み、Shards と Molinillo を動かして観測結果を JSON にします。',
    obs + 'engine.cr',
  ],
  wasi: [
    'WASI',
    '各 Worker はコンパイルしたモジュールを再利用し、実行ごとにインスタンスと標準入出力を作り直します。',
    obs + 'web/engine.js',
  ],
  pages: [
    'GitHub Pages',
    'main の更新時にテストを実行し、web/ 以下の静的ファイルを配信します。',
    obs + '.github/workflows/pages.yml',
  ],
  order: [
    '順序比較',
    'PR #15 の例では、直接要求の順序だけを変えた 2 つの実行をループごとに比較できます。',
    obs + 'web/diagnostics.js',
  ],
  shrink: [
    '反例の自動縮小',
    '同じ種類の不一致を保てるか再実行しながら、要求や版、辺などを削ります。',
    obs + 'web/audit.js',
  ],
};
const esc = (value) =>
  String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const txt = (x, y, value, cls = '', anchor = 'middle') =>
  `<text x="${x}" y="${y}" text-anchor="${anchor}" class="${cls}">${esc(value)}</text>`;
const box = (x, y, w, h, cls = 'face', r = 5) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" class="${cls}"/>`;
const line = (d, cls = 'rule') => `<path d="${d}" class="${cls}"/>`;
const arrow = (d, kind = 'open', dash = false) =>
  `<path d="${d}" class="wire${dash ? ' dash' : ''}" marker-end="url(#uml-${kind})"/>`;
const label = (x, y, s) => txt(x, y, s, 'caption');
const group = (id, content, tone = '', title = notes[id][0]) =>
  `<g role="button" tabindex="0" aria-label="${esc(title).replaceAll('"', '&quot;')}" data-node="${id}" class="item ${tone}"><title>${esc(title)}</title>${content}</g>`;
const defs = `<defs>${['signal', 'warning'].map((name) => `<marker id="uml-${name}" markerWidth="12" markerHeight="12" refX="10" refY="6" orient="auto" markerUnits="userSpaceOnUse"><path class="${name}" d="M0 0L11 6L0 12Z"/></marker>`).join('')}${['open', 'triangle', 'solid'].map((k) => `<marker id="uml-${k}" markerWidth="12" markerHeight="12" refX="10" refY="6" orient="auto" markerUnits="userSpaceOnUse"><path d="M1 1L10 6L1 11${k === 'open' ? '' : 'Z'}" stroke="#536d78" stroke-width="1.5" fill="${k === 'triangle' ? 'white' : k === 'solid' ? '#536d78' : 'none'}"/></marker>`).join('')}</defs>`;
function type(id, x, y, w, name, fields = [], methods = [], tone = '', stereo = '') {
  const head = stereo ? 52 : 34;
  const h =
    head +
    (fields.length ? fields.length * 20 + 12 : 0) +
    (methods.length ? methods.length * 20 + 12 : 0);
  let parts = box(x, y, w, h);
  if (stereo) parts += txt(x + w / 2, y + 18, '«' + stereo + '»', 'small');
  parts += txt(x + w / 2, y + head - 11, name, 'code bold');
  let top = y + head;
  for (const rows of [fields, methods]) {
    if (!rows.length) continue;
    parts += line(`M${x} ${top}h${w}`);
    rows.forEach((v, i) => (parts += txt(x + 12, top + 21 + 20 * i, v, 'member', 'start')));
    top += rows.length * 20 + 12;
  }
  return group(id, parts, tone);
}
function classes() {
  return [
    box(12, 12, 457, 478, 'zone mint'),
    box(531, 12, 457, 478, 'zone blue'),
    txt(32, 40, 'Shards', 'heading', 'start'),
    txt(451, 40, 'R = Dependency   /   S = Spec', 'member', 'end'),
    txt(550, 40, 'Molinillo', 'heading', 'start'),
    txt(969, 40, 'Resolver(R, S)', 'member', 'end'),
    type('spec', 30, 62, 178, 'Spec', ['version : Version', 'dependencies : R[]'], [], 'mint'),
    type('dep', 30, 201, 178, 'Dependency', ['requirement', 'resolver'], ['matches?(version)'], 'mint'),
    type(
      'source',
      30,
      370,
      178,
      'Resolver',
      [],
      ['versions_for(req)', 'spec(version)'],
      'mint',
      'abstract',
    ),
    type(
      'solver',
      247,
      62,
      204,
      'MolinilloSolver',
      ['spec : Spec'],
      ['solve() : Package[]', 'search_for(R)', 'dependencies_for(S)'],
      'mint',
    ),
    type('package', 247, 370, 204, 'Package', ['version : Version', 'resolver : Resolver'], [], 'mint'),
    type('resolver', 558, 62, 182, 'Resolver(R, S)', [], ['resolve(deps, base)'], 'blue'),
    type('resolution', 783, 62, 183, 'Resolution(R, S)', ['states', 'base'], ['resolve()'], 'blue'),
    type(
      'provider',
      558,
      235,
      408,
      'SpecificationProvider(R, S)',
      [],
      ['search_for(R) : S[]', 'dependencies_for(S) : R[]', 'requirement_satisfied_by?(R, graph, S)'],
      'blue',
      'module',
    ),
    type(
      'ui',
      558,
      396,
      408,
      'UI',
      [],
      ['before_resolution()  /  after_resolution()'],
      'blue',
      'module',
    ),
    arrow('M119 148V201'),
    label(144, 179, '0..*'),
    arrow('M119 319V370'),
    label(135, 348, '1'),
    arrow('M247 101H208'),
    arrow('M247 422H208'),
    arrow('M349 200V370', 'open', true),
    label(349, 336, '«create»'),
    arrow('M451 94H558', 'open', true),
    label(504, 83, '«create»'),
    arrow('M740 95H783', 'open', true),
    arrow('M649 128V235'),
    label(649, 185, 'provider'),
    arrow('M874 180V235'),
    label(874, 212, '参照'),
    arrow('M451 166H485V282H558', 'triangle', true),
    label(507, 269, 'include'),
    arrow('M451 185H469V443H558', 'triangle', true),
    label(510, 431, 'include'),
    txt(
      500,
      508,
      '実線 → 参照　　破線 → 依存・生成　　破線 ▷ モジュールの実装　　T[] は Array(T)',
      'small',
    ),
  ].join('');
}

function signalPath(d, active) {
  return `<path class="link ${active}" d="${d}" marker-end="url(#uml-${active})"/><path d="${d}" pathLength="100" class="pulse ${active}"/>`;
}
// Route along the clear lanes between class boxes.
function classPath([x, y], [u, v], pitch, half, height) {
  const dx = Math.sign(u - x),
    dy = Math.sign(v - y);
  if (!dx && !dy) return `M${x - half} ${y + 15}h-15v-30h15`;
  if (!dy && Math.abs(x - u) === 250) return `M${x + dx * half} ${y}H${u - dx * half}`;
  const lane = y + ((dy || -1) * pitch) / 2;
  const start = `M${x} ${y + (dy || -1) * height}V${lane}`;
  if (Math.abs(y - v) <= pitch) return start + `H${u}V${v - (dy || 1) * height}`;
  const side = dx || (u === 125 ? -1 : 1);
  return start + `H${u - side * 125}V${v}H${u - side * half}`;
}

function internalReplay(event, frame, compact) {
  const { from, to, title, detail, alert } = frame;
  const cols = compact ? 2 : 4,
    pitch = compact ? 90 : 119,
    half = 104,
    height = compact ? 31 : 39;
  const grid = compact
    ? [
        'resolution',
        'state',
        'dependency',
        'trial',
        'set',
        'graph',
        'issue',
        'unwind',
        'log',
        'action',
        'vertex',
        'edge',
      ]
    : [
        'dependency',
        'trial',
        'set',
        'vertex',
        'state',
        'resolution',
        'graph',
        'edge',
        'unwind',
        'issue',
        'log',
        'action',
      ];
  const centers = {},
    pieces = [];
  for (const [i, key] of grid.entries()) {
    const x = ((i % cols) + 0.5) * 250,
      y = (Math.floor(i / cols) + 0.5) * pitch;
    centers[key] = [x, y];
    const [name, role] = internalClasses[key];
    const active = key === to;
    const tone = active ? (alert ? 'coral' : 'mint') : key === from ? 'blue' : 'idle';
    const caption = active ? '●  ' + role : key === from ? '実行元' : role;
    pieces.push(
      group(
        key,
        box(x - half, y - height, 2 * half, 2 * height, 'face', 8) +
          txt(x, y - 4, name, 'code bold') +
          txt(x, y + 18, caption, 'small'),
        tone + ' participant',
      ),
    );
  }
  pieces.push(
    signalPath(classPath(centers[from], centers[to], pitch, half, height), alert ? 'warning' : 'signal'),
  );
  const y = (pitch * grid.length) / cols,
    w = cols * 250;
  const route =
    from === to ? internalClasses[to][0] : internalClasses[from][0] + ' → ' + internalClasses[to][0];
  pieces.push(
    box(15, y, w - 30, 145, 'readout', 10),
    txt(34, y + 27, route, 'readout-route', 'start'),
    txt(w - 34, y + 27, compact ? '模式再生' : '内部操作の記録  /  時間は模式的', 'readout-time', 'end'),
    txt(34, y + 58, title, 'readout-title', 'start'),
    txt(34, y + 85, short(detail, compact ? 29 : 63), 'readout-text', 'start'),
  );
  const stack = event.stack ?? [],
    n = compact ? 7 : 20;
  const count = event.graph?.length ?? 0;
  pieces.push(
    txt(34, y + 121, `記録時　頂点 ${count}　スタック ${stack.length} 段`, 'readout-time', 'start'),
  );
  if (stack.length > n) pieces.push(txt(259, y + 122, '…', 'readout-text'));
  stack.slice(-n).forEach((s, i) => {
    const x = 275 + 27 * i;
    pieces.push(
      box(x, y + 104, 22, 24, s.type === 'D' ? 'stack-d' : 'stack-p', 4),
      txt(x + 11, y + 121, s.type, 'code bold'),
    );
  });
  if (!compact) pieces.push(txt(w - 34, y + 121, 'D  要求    P  試行', 'readout-time', 'end'));
  return { body: pieces.join(''), w, h: y + 160, selected: to };
}
function internals() {
  return [
    type(
      'resolution',
      20,
      25,
      253,
      'Resolution(R, S)',
      ['states : ResolutionState[]'],
      ['resolve()'],
      'blue',
    ),
    type(
      'state',
      372,
      25,
      256,
      'ResolutionState(R, S)',
      ['requirement : R?', 'possibilities : Set[]', 'activated : Graph'],
      [],
      'blue',
    ),
    type(
      'graph',
      727,
      25,
      253,
      'DependencyGraph(P, R)',
      ['vertices', 'log'],
      ['tag()   rewind_to()'],
      'mint',
    ),
    type(
      'dependency',
      20,
      218,
      253,
      'DependencyState',
      ['possibilities : 0..*'],
      ['pop_possibility_state()'],
      'blue',
    ),
    type('trial', 372, 218, 256, 'PossibilityState', ['possibilities : 0..1'], [], 'blue'),
    type(
      'set',
      372,
      374,
      256,
      'PossibilitySet(R, S)',
      ['dependencies : R[]', 'possibilities : S[]'],
      [],
      'blue',
    ),
    type('log', 20, 374, 146, 'Log', ['current_action'], ['rewind_to()'], 'mint'),
    type('action', 205, 374, 124, 'Action', ['previous'], ['up()  down()'], 'mint'),
    type(
      'vertex',
      727,
      218,
      253,
      'Vertex(P, R)',
      ['payload : P', 'incoming_edges', 'outgoing_edges'],
      [],
      'mint',
    ),
    type('edge', 727, 374, 253, 'Edge(P, R)', ['origin / destination', 'requirement : R'], [], 'mint'),
    arrow('M273 68H372'),
    label(322, 57, 'states *'),
    arrow('M628 68H727'),
    label(677, 57, 'activated'),
    arrow('M500 218V131', 'triangle'),
    arrow('M146 218V172H442V131', 'triangle'),
    arrow('M273 251H372', 'open', true),
    label(322, 239, '«create»'),
    arrow('M500 284V374'),
    label(533, 336, '0..1'),
    arrow('M273 294H350V417H372'),
    label(314, 313, '0..*'),
    arrow('M854 143V218'),
    label(899, 186, 'vertices *'),
    arrow('M811 324V374'),
    label(852, 354, '0..*'),
    arrow('M911 374V324'),
    arrow('M854 25V8H9V345H90V374'),
    label(60, 359, 'log'),
    arrow('M166 426H205'),
    txt(
      500,
      509,
      '△ 継承　　Set = PossibilitySet　　Graph = DependencyGraph　　P = PossibilitySet | S | Nil',
      'small',
    ),
  ].join('');
}
function sequence() {
  const parts = [];
  const actors = [
    [108, 'wasm', 'engine.cr'],
    [354, 'solver', ':MolinilloSolver'],
    [627, 'resolver', ':Resolver'],
    [883, 'resolution', ':Resolution'],
  ];
  parts.push(
    box(143, 147, 818, 264, 'frame', 0),
    txt(155, 168, 'loop  [各要求の処理]', 'bold', 'start'),
  );
  for (const [x, id, s] of actors) {
    parts.push(
      line(`M${x} 64V504`, 'lifeline'),
      group(id, box(x - 93, 20, 186, 44) + txt(x, 47, s, 'code bold'), x < 500 ? 'mint' : 'blue'),
    );
  }
  for (const [x, y, h] of [
    [108, 83, 410],
    [354, 91, 391],
    [627, 114, 341],
    [883, 136, 296],
    [354, 199, 27],
    [354, 261, 27],
    [354, 350, 29],
  ]) {
    parts.push(box(x - 5, y, 10, h, 'barline', 0));
  }
  function msg(a, b, y, s, reply = false) {
    const dx = Math.sign(b - a) * 5;
    parts.push(
      arrow(`M${a + dx} ${y}H${b - dx}`, reply ? 'open' : 'solid', reply),
      txt((a + b) / 2, y - 7, s, 'message'),
    );
  }
  msg(108, 354, 91, 'solve()');
  msg(354, 627, 114, 'resolve(deps, base)');
  msg(627, 883, 136, 'resolve()');
  msg(883, 354, 199, 'search_for(dependency)');
  msg(354, 883, 228, '候補の一覧  :  Array(Spec)', true);
  msg(883, 354, 261, 'dependencies_for(spec)');
  msg(354, 883, 290, '子の要求  :  Array(Dependency)', true);
  parts.push(
    box(154, 309, 795, 89, 'fragment', 0),
    txt(168, 330, 'opt [未採用の頂点]', 'small', 'start'),
  );
  msg(883, 354, 350, 'requirement_satisfied_by?(dep, graph, spec)');
  msg(354, 883, 381, 'true / false', true);
  msg(883, 627, 435, 'DependencyGraph', true);
  msg(627, 354, 458, 'DependencyGraph', true);
  msg(354, 108, 485, 'Array(Package)', true);
  return parts.join('');
}
const action = (id, x, y, w, caption, sub = '', tone = '') =>
  group(
    id,
    box(x, y, w, sub ? 58 : 44, 'face', 13) +
      txt(x + w / 2, y + (sub ? 24 : 28), caption, 'bold') +
      (sub ? txt(x + w / 2, y + 44, sub, 'member') : ''),
    tone,
  );
const dot = (x, y, end = false) =>
  `<circle cx="${x}" cy="${y}" r="8" fill="#254851"/>` +
  (end ? `<circle cx="${x}" cy="${y}" r="13" stroke="#254851" fill="none" stroke-width="2"/>` : '');
const diamond = (x, y) => line(`M${x} ${y - 17}l20 17-20 17-20-17Z`, 'choice');
// The dock shares one document with the atlas. Each SVG needs its own markers.
function dockView(view) {
  return {
    ...view,
    svg: view.svg
      .replaceAll('<marker id="uml-', '<marker id="dock-')
      .replaceAll('marker-end="url(#uml-', 'marker-end="url(#dock-'),
  };
}

function smallActivity(event) {
  const step = (key, x, y, w, s, tone = 'blue') =>
    group(key, box(x - w / 2, y - 16, w, 32, 'face', 12) + txt(x, y + 5, s, 'bold'), tone);
  const flow = (d) => arrow(d, 'solid');
  const test = (x, y) => line(`M${x} ${y - 11}l15 11-15 11-15-11Z`, 'choice');
  const body = [
    dot(20, 28),
    flow('M28 28H46'),
    step('input', 107, 28, 122, '要求を準備', 'mint'),
    flow('M168 28H196'),
    step('start', 260, 28, 128, '初期化'),
    flow('M260 44V68'),
    test(260, 79),
    flow('M275 79H363'),
    label(319, 69, '要求なし'),
    step('final', 419, 79, 112, '版を確定', 'mint'),
    flow('M475 79H493'),
    dot(506, 79, true),
    flow('M260 90V118'),
    label(300, 108, '要求あり'),
    step('try', 260, 134, 146, '候補束を試す'),
    flow('M260 150V172'),
    test(260, 183),
    flow('M245 183H103V212'),
    label(158, 173, '新規・適合'),
    flow('M260 194V212'),
    flow('M275 183H425V212'),
    label(375, 173, '共通版なし・循環等'),
    step('activate', 103, 228, 126, '仮採用', 'mint'),
    step('filter', 260, 228, 136, '共通版に絞る', 'mint'),
    step('conflict', 425, 228, 150, '衝突・復元先探索', 'coral'),
    flow('M425 244V259'),
    test(425, 270),
    flow('M410 270H260V293'),
    label(338, 261, '戻れる'),
    flow('M425 281V293'),
    label(468, 287, 'なし'),
    step('rewind', 260, 309, 136, '巻き戻す', 'amber'),
    step('fail', 425, 309, 106, '解決失敗', 'coral'),
    flow('M478 309H493'),
    dot(506, 309, true),
    flow('M192 309H19V79H245'),
    label(119, 69, '次の LOOP'),
    flow('M103 244V281H19'),
    flow('M260 244V254H19'),
  ].join('');
  return { body, w: 530, h: 342, selected: event.kind };
}

// Each row is one recorded request and its reply, with the surrounding steps for context.
function exchanges(steps, cursor) {
  const first = Math.max(0, Math.min(cursor - 1, steps.frames.length - 3));
  const details = {},
    end = steps.frames.slice(first, first + 3);
  const parts = [
    box(10, 7, 130, 29),
    txt(75, 27, 'Molinillo', 'code bold'),
    box(354, 7, 130, 29),
    txt(419, 27, 'Shards', 'code bold'),
    line('M75 36V314M419 36V314', 'lifeline'),
  ];
  end.forEach(({ query: q, index, method }, i) => {
    const y = 47 + 89 * i,
      key = 'q' + (first + i);
    const arg = q?.argument || '引数なし',
      answer = q?.values.join(' · ') || '∅';
    const description = q
      ? arg + ' → ' + answer
      : index === 0
        ? 'Shards が要求を渡します。'
        : 'この区間には問い合わせがありません。';
    const title = q?.method ?? (index === 0 ? 'resolve(deps, base)' : method);
    details[key] = [
      title,
      description,
      q?.method === 'sort_dependencies' ? notes.provider[2] : notes.solver[2],
    ];
    let row =
      box(7, y, 480, 81, 'face', 8) +
      line(`M75 ${y}v81M419 ${y}v81`, 'lifeline') +
      txt(38, y + 44, '#' + (index + 1), 'member');
    if (q) {
      row +=
        txt(247, y + 16, title, 'code bold') +
        txt(247, y + 33, short(arg, 38), 'member') +
        arrow(`M75 ${y + 40}H419`, 'solid') +
        box(414, y + 40, 10, 29, 'barline', 0) +
        txt(247, y + 62, short(answer, 38), 'member') +
        arrow(`M414 ${y + 69}H75`, 'open', true);
    } else {
      row +=
        txt(247, y + 32, title, 'code bold') +
        (index === 0 ? arrow(`M419 ${y + 42}H75`, 'solid') : '') +
        txt(247, y + 62, description, 'small');
    }
    parts.push(group(key, row, q?.values[0] === 'false' ? 'coral' : 'mint', title + '　' + description));
  });
  return { body: parts.join(''), w: 494, h: 318, selected: 'q' + cursor, details };
}

export function dockDiagram(id, event, { steps, cursor, frame } = {}) {
  if (id !== 'activity' && id !== 'sequence') return dockView(diagram(id, event, frame, true));
  const {
    w,
    h,
    body,
    selected,
    details = {},
  } = id === 'activity' ? smallActivity(event) : exchanges(steps, cursor);
  return dockView({
    w,
    h,
    selected,
    lookup: (key) => details[key] ?? notes[key],
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" aria-label="${diagrams[id].name}">${defs}${body}</svg>`,
  });
}

function activity() {
  const flow = (d) => arrow(d, 'solid');
  return [
    dot(37, 53),
    flow('M45 53H90'),
    action('input', 90, 31, 200, '要求・ロックを準備', '', 'mint'),
    flow('M290 53H365'),
    action('start', 365, 31, 226, '最初の状態を積む', '', 'blue'),
    flow('M478 75V113'),
    diamond(478, 130),
    flow('M498 130H731'),
    label(615, 119, '[残りの要求なし]'),
    action('final', 731, 108, 210, '版を確定する', '', 'mint'),
    flow('M941 130H961'),
    dot(974, 130, true),
    flow('M478 147V192'),
    label(533, 173, '[要求あり]'),
    action('try', 362, 192, 232, '次の候補束を試す', 'process_topmost_state', 'blue'),
    flow('M478 250V287'),
    diamond(478, 304),
    flow('M458 304H279'),
    label(366, 291, '[新規・適合]'),
    action('activate', 38, 275, 241, '候補と子依存を追加', 'activate_new_spec', 'mint'),
    flow('M478 321V386'),
    label(548, 361, '[既存・共通版あり]'),
    action('filter', 352, 386, 252, '共通の版に絞り込む', 'filtered_possibility_set', 'mint'),
    flow('M498 304H727'),
    label(615, 291, '[空集合・循環など]'),
    action('conflict', 727, 275, 226, '復元先を探索', 'build_details_for_unwind', 'coral'),
    flow('M840 333V367'),
    diamond(840, 384),
    flow('M860 384H916V432'),
    label(925, 372, '[なし]'),
    action('fail', 857, 432, 118, '解決失敗', '', 'coral'),
    flow('M916 476V489'),
    dot(916, 502, true),
    flow('M820 384H724V432'),
    label(768, 371, '[あり]'),
    action('rewind', 619, 432, 210, '変更を取り消す', '', 'amber'),
    flow('M159 275V130H458'),
    label(282, 119, '次の LOOP'),
    flow('M352 415H22V130H159'),
    flow('M724 476V499H22V415'),
  ].join('');
}
function states() {
  return [
    txt(32, 39, 'DependencyGraph::Vertex', 'heading', 'start'),
    txt(968, 39, '頂点 1 つの生存期間', 'small', 'end'),
    dot(40, 144),
    arrow('M48 144H124', 'solid'),
    label(86, 129, '追加'),
    action('vertex', 124, 115, 206, '未採用', 'payload = nil', 'blue'),
    arrow('M330 144H614', 'solid'),
    label(472, 130, 'activate_new_spec'),
    action('set', 614, 115, 305, '仮採用', 'payload : PossibilitySet', 'mint'),
    arrow('M837 115V70H695V115', 'solid'),
    label(765, 60, '絞り込み / 共通部分を設定'),
    arrow('M614 163H535V228H227V173', 'solid'),
    label(380, 216, '巻き戻し / 仮採用を取り消す'),
    arrow('M919 144H964V262H855V173', 'solid'),
    label(855, 282, '巻き戻し / 前の束を復元'),
    arrow('M700 173V377', 'solid'),
    label(700, 338, 'resolve_activated_specs'),
    action('final', 560, 377, 280, '確定', 'payload : Spec', 'mint'),
    arrow('M840 406H919', 'solid'),
    dot(932, 406, true),
    label(880, 394, '完了'),
    arrow('M167 173V377', 'solid'),
    label(167, 310, '巻き戻し / 頂点の追加を取り消す'),
    action('log', 57, 377, 220, 'グラフから除去', '', 'amber'),
    arrow('M277 399H341', 'solid'),
    dot(354, 399, true),
    txt(
      500,
      494,
      '衝突した時点では頂点はまだ残ります。復元先のタグ以降に行った操作だけを取り消します。',
      'small',
    ),
  ].join('');
}

function usecases() {
  const oval = (id, x, y, name, tone) =>
    group(
      id,
      `<ellipse cx="${x}" cy="${y}" rx="136" ry="39" class="face"/>` + txt(x, y + 5, name, 'bold'),
      tone,
    );
  return [
    box(185, 18, 792, 482, 'zone'),
    txt(210, 53, 'Shards Observatory', 'heading', 'start'),
    '<circle cx="85" cy="211" r="16" class="choice"/>',
    line('M85 227V281M47 247H123M85 281L56 317M85 281L114 317', 'actor'),
    txt(85, 348, '開発者', 'bold'),
    line('M123 247L241 125M123 247H241M123 247L241 397', 'wire'),
    oval('solver', 377, 125, '依存関係を解決する', 'mint'),
    oval('app', 377, 247, '実行記録を調べる', 'mint'),
    oval('audit', 377, 397, '全探索で検証する', 'mint'),
    oval('order', 801, 191, '2 通りの順序を比較する', 'blue'),
    oval('reference', 801, 340, '正解集合を列挙する', 'blue'),
    oval('shrink', 801, 453, '反例を縮小する', 'amber'),
    arrow('M671 204L506 234', 'open', true),
    label(585, 205, '«extend»'),
    label(585, 246, '[PR #15 の例]'),
    arrow('M505 384L671 353', 'open', true),
    label(584, 354, '«include»'),
    arrow('M671 440L505 410', 'open', true),
    label(585, 417, '«extend»'),
    label(585, 452, '[不一致あり]'),
  ].join('');
}
// Routes are lists of points so a reply can travel the same route backwards.
const wide = {
  half: 125,
  centers: {
    app: [155, 72],
    worker: [500, 72],
    wasi: [845, 72],
    audit: [155, 265],
    resolution: [500, 265],
    solver: [845, 265],
    reference: [155, 454],
  },
  channels: [
    ['app', 'worker', '280 72,375 72', '入力', 327, 56],
    ['worker', 'wasi', '625 72,720 72', 'execute', 672, 56],
    ['app', 'audit', '155 122,155 215', '検証', 123, 175],
    ['audit', 'reference', '155 315,155 404', '列挙', 122, 365],
    ['audit', 'wasi', '246 215,246 168,764 168,764 122', '再実行', 500, 154],
    ['wasi', 'solver', '845 122,845 215', 'Wasm', 894, 175],
    ['solver', 'resolution', '720 265,625 265', 'resolve', 672, 249],
  ],
};
const narrow = {
  half: 93,
  centers: {
    app: [119, 62],
    worker: [360, 62],
    wasi: [360, 207],
    audit: [119, 207],
    reference: [119, 352],
    solver: [360, 352],
    resolution: [360, 502],
  },
  channels: [
    ['app', 'worker', '212 62,267 62', '入力', 239, 49],
    ['worker', 'wasi', '360 112,360 157', 'execute', 406, 140],
    ['app', 'audit', '119 112,119 157', '検証', 153, 140],
    ['audit', 'reference', '119 257,119 302', '列挙', 153, 285],
    ['audit', 'wasi', '212 207,267 207', '再実行', 239, 195],
    ['wasi', 'solver', '360 257,360 302', 'Wasm', 400, 285],
    ['solver', 'resolution', '360 402,360 452', 'resolve', 409, 431],
  ],
};
function components(frame, compact) {
  const { centers, channels, half } = compact ? narrow : wide;
  const { from, to, alert } = frame ?? {};
  const active = alert ? 'warning' : 'signal';
  const pieces = compact
    ? [
        box(239, 291, 229, 274, 'zone mint', 12),
        txt(119, 489, 'engine.wasm', 'code bold'),
        txt(119, 514, 'Crystal', 'small'),
        arrow('M177 501H239', 'open', true),
      ]
    : [
        box(338, 187, 657, 170, 'zone mint', 12),
        txt(362, 342, 'engine.wasm', 'member', 'start'),
        txt(972, 342, 'Crystal', 'small', 'end'),
      ];
  const connection = (d) => signalPath(d, active);
  for (const [a, b, route, name, x, y] of channels) {
    const forward = from === a && to === b;
    const backward = from === b && to === a;
    const points = route.split(',');
    const path = 'M' + (backward ? points.reverse() : points).join('L');
    const operation =
      (forward || backward) && frame.transfer ? frame.transfer : backward ? '応答' : name;
    pieces.push(
      forward || backward ? connection(path) : arrow(path, 'open', true),
      label(x, y, operation),
    );
  }
  for (const [key, [x, y]] of Object.entries(centers)) {
    const [name, file] = parts[key];
    const receiving = key === to;
    const tone = receiving ? (alert ? 'coral' : 'mint') : key === from ? 'blue' : 'idle';
    let status = '«component»';
    if (receiving) status = from === to ? '処理中' : '受信';
    else if (key === from) status = '送信';
    pieces.push(
      group(
        key,
        box(x - half, y - 50, half * 2, 100, 'face', 9) +
          txt(x, y - 25, status, 'small') +
          txt(x, y + 3, name, 'heading bold') +
          txt(x, y + 30, file, 'member'),
        tone,
      ),
    );
  }
  if (from && from === to) {
    const [x, y] = centers[to];
    pieces.push(connection(`M${x - half} ${y + 22}h-19v-44h19`));
  }
  const route = from === to ? parts[to]?.[0] : parts[from][0] + '  →  ' + parts[to][0];
  pieces.push(
    compact ? '<g transform="translate(-324 184)">' : '<g>',
    box(338, 395, compact ? 448 : 640, 116, 'readout', 9),
    txt(361, 423, route || 'コンポーネント間の通信', 'readout-route', 'start'),
    txt(
      compact ? 765 : 952,
      423,
      compact ? '模式再生' : '記録の再生  /  時間は模式的',
      'readout-time',
      'end',
    ),
    txt(
      361,
      456,
      short(frame?.title || '依存解決・全探索の流れ', compact ? 22 : 30),
      'readout-title',
      'start',
    ),
    txt(
      361,
      486,
      short(
        frame?.detail || '実行記録を読み込むと、送信元と受信先が順番に点灯します。',
        compact ? 27 : 40,
      ),
      'readout-text',
      'start',
    ),
  );
  return {
    body: pieces.join('') + '</g>',
    w: compact ? 474 : 1000,
    h: compact ? 708 : 525,
    selected: to,
  };
}
function deployment() {
  const node = (x, y, w, h, s) =>
    box(x, y, w, h, 'zone', 0) +
    line(`M${x} ${y}l14 -12h${w}v${h}l-14 12M${x + w} ${y}l14 -12`, 'wire') +
    txt(x + 20, y + 33, s, 'bold', 'start');
  const file = (id, x, y, w, s, tone) =>
    group(
      id,
      box(x, y, w, 64) +
        txt(x + w / 2, y + 23, '«artifact»', 'small') +
        txt(x + w / 2, y + 46, s, 'code bold'),
      tone,
    );
  return [
    node(25, 156, 240, 209, '«node»  GitHub Pages'),
    file('pages', 45, 233, 200, 'web/', 'blue'),
    line('M279 263H414', 'wire'),
    label(347, 249, 'HTTPS'),
    label(347, 288, '静的配信'),
    node(414, 35, 545, 457, '«device»  利用者の端末'),
    node(439, 105, 484, 351, '«executionEnvironment»  ブラウザ'),
    file('app', 459, 158, 442, 'index.html  /  app.js  /  uml.js', 'mint'),
    file('worker', 459, 280, 209, 'worker.js', 'blue'),
    file('audit', 692, 280, 209, 'audit-worker.js', 'blue'),
    file('wasm', 459, 370, 442, 'engine.wasm', 'mint'),
    line('M564 222V280M796 222V280M564 344V370M796 344V370', 'wire'),
    label(680, 257, 'postMessage'),
    txt(144, 411, 'YAML と実行記録は', 'small'),
    txt(144, 435, 'ブラウザ内で処理', 'bold'),
  ].join('');
}
const short = (s, n) =>
  Array.from(s).length > n
    ? Array.from(s)
        .slice(0, n - 1)
        .join('') + '…'
    : s;
function objects(event) {
  const nodes = event?.graph ?? [];
  const details = {};
  if (!nodes.length) {
    const input = event?.kind === 'input';
    const s = input
      ? '要求を準備中です。次のイベントで頂点が作られます。'
      : '表示できる頂点がありません。';
    return {
      body:
        txt(500, 246, s, 'bold') + txt(500, 283, short(event?.requests?.join('   ') || '', 65), 'code'),
      selected: input ? 'input' : 'graph',
    };
  }
  const { width, height, pos } = layout(nodes);
  const w = Math.max(1000, width * 1.4),
    h = Math.max(525, height * 1.4 + 50);
  const at = (name) => ({
    x: (w - width * 1.4) / 2 + pos.get(name).x * 1.4,
    y: (h - height * 1.4) / 2 + pos.get(name).y * 1.4,
  });
  const edges = [],
    items = [];
  let selected = 'v0';
  nodes.forEach((v, i) => {
    const { x, y } = at(v.name);
    const key = 'v' + i;
    const active = v.name === event.name;
    if (active) selected = key;
    const payload = !v.versions.length ? 'nil' : event.kind === 'final' ? 'Spec' : 'PossibilitySet';
    const versions = v.versions.join(', ');
    const title = v.name + ' : Vertex';
    const links = v.edges.map((e) => e.to + ' ' + e.req).join('、');
    details[key] = [
      title,
      `root = ${v.root}　payload = ${payload} ${versions}　依存先：${links || 'なし'}`,
      notes.vertex[2],
    ];
    items.push(
      group(
        key,
        box(x - 116, y - 61, 232, 122) +
          txt(x, y - 37, short(v.name, 15) + ' : Vertex', 'code bold under') +
          line(`M${x - 116} ${y - 25}h232`) +
          txt(x - 104, y - 4, 'root = ' + v.root, 'member', 'start') +
          txt(x - 104, y + 19, 'payload = ' + payload, 'member', 'start') +
          txt(x - 104, y + 42, short(versions || '—', 24), 'member', 'start'),
        active && event.kind === 'conflict' ? 'coral' : v.versions.length ? 'mint' : 'blue',
        title,
      ),
    );
    v.edges.forEach((e) => {
      const end = at(e.to);
      const mid = (y + end.y) / 2;
      const dx = end.x + Math.sign(x - end.x) * 37;
      edges.push(
        arrow(`M${x} ${y + 61}C${x} ${mid} ${dx} ${mid} ${dx} ${end.y - 61}`),
        label((x + dx) / 2, mid + 4, short(e.req, 18)),
      );
    });
  });
  return { body: edges.join('') + items.join(''), w, h, details, selected };
}
export const diagrams = {
  classes: { name: 'クラス図', topic: 'Shards と Molinillo の接点', render: classes, initial: 'solver' },
  internals: {
    name: 'クラス図・内部',
    live: true,
    topic: '探索スタックと依存グラフ',
    render: internals,
    initial: 'state',
  },
  objects: {
    name: 'オブジェクト図',
    topic: '実行中の頂点と依存条件',
    render: objects,
    initial: null,
    live: true,
  },
  sequence: {
    name: 'シーケンス図',
    topic: '解決に成功するまでの主な呼び出し',
    render: sequence,
    initial: 'provider',
  },
  activity: {
    name: 'アクティビティ図',
    topic: '候補を試し、衝突したら戻る',
    render: activity,
    initial: 'resolution',
    live: true,
  },
  states: {
    name: '状態マシン図',
    topic: '頂点の payload はどう変わるか',
    render: states,
    initial: 'vertex',
  },
  usecases: { name: 'ユースケース図', topic: '開発者ができること', render: usecases, initial: 'order' },
  components: {
    name: 'コンポーネント図',
    topic: '処理の流れ',
    live: true,
    render: components,
    initial: 'worker',
  },
  deployment: {
    name: '配置図',
    topic: 'GitHub Pages とブラウザの境界',
    render: deployment,
    initial: 'pages',
  },
};
export function diagram(id, event, frame, compact = false) {
  const { topic, render, initial } = diagrams[id];
  const {
    body,
    w = 1000,
    h = 525,
    details = {},
    selected = initial,
  } = id === 'objects'
    ? render(event)
    : id === 'internals' && frame
      ? internalReplay(event, frame, compact)
      : id === 'components'
        ? render(frame, compact)
        : { body: render(), selected: id === 'activity' ? event?.kind : initial };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" aria-label="${topic}">${defs}${body}</svg>`;
  return { svg, w, h, selected, lookup: (key) => details[key] ?? notes[key] };
}

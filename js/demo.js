// プレビュー用のサンプルデータ（?demo を付けたときだけ使用。保存はされない）
import { defaultState, businessDay, ymd } from './store.js';

export function demoState() {
  const s = defaultState();
  const today = businessDay();
  const dayAgo = (n) => {
    const [y, m, d] = today.split('-').map(Number);
    return ymd(new Date(y, m - 1, d - n, 12));
  };
  const r = { sb: 100, bb: 200, ante: 0 };
  s.affiliations = [
    { id: 'a1', name: 'Club Ace' },
    { id: 'a2', name: 'Room K' },
    { id: 'a3', name: 'オンライン' },
  ];
  s.tags = [
    { id: 't1', name: 'アグレ' },
    { id: 't2', name: 'コーラー' },
    { id: 't3', name: 'ブラフ多め' },
    { id: 't4', name: 'タイト' },
  ];
  const now = Date.now();
  const P = (o) => ({ traits: ['', '', ''], appearance: '', memo: '', seatedDay: null, rfi: [], coldcall: [], threebet: [], hh: [], tagIds: [], createdAt: now, updatedAt: now, ...o });
  s.players = [
    P({
      id: 'p1', name: 'たけし', affiliationIds: ['a1'], tagIds: ['t1', 't3'], seatedDay: today, updatedAt: now - 1000,
      traits: ['BTNからのopenが広い', 'リバーで大きく打つときはブラフ寄り', '3betに対してfoldが多い'],
      memo: 'ターンでチェックレイズしてきたら強い\n2回目以降のバレルは少ない',
      rfi: [
        { id: 'r1', position: 'BTN', amount: 500, cards: ['As', 'Ks'], rate: r },
        { id: 'r2', position: 'CO', amount: 500, cards: ['Qh', 'Qd'], rate: r },
        { id: 'r3', position: 'EP', amount: 600, cards: ['Jc', 'Tc'], rate: r },
      ],
      appearance: '黒のパーカー、銀縁メガネ\nいつもエナジードリンクを持っている',
      hh: [
        { id: 'h1', situation: 'SRP', multiway: false, heroPos: 'LJ', pfAction: 'o', villainPos: ['BTN'], board: ['Kh', '7d', '2c', '9s', 'Jh'], cards: ['Ah', 'Qh'], action: 'xb33c-xx-b75c', note: 'R/mt', at: now - 3600000 },
        { id: 'h2', situation: '3BP', multiway: true, heroPos: 'CO', pfAction: 'c', villainPos: ['BTN', 'BB'], board: ['Ts', '9s', '4d'], cards: [], action: 'b25c', note: 'F', at: now - 7200000 },
      ],
      coldcall: [
        { id: 'c1', position: 'BTN', villainPos: 'HJ', amount: 500, cards: ['Js', 'Th'], rate: r },
        { id: 'c4', position: 'BTN', villainPos: 'HJ', amount: 500, cards: ['8s', '8c'], rate: r },
        { id: 'c5', position: 'BTN', villainPos: 'LJ', amount: 500, cards: ['As', 'Qd'], rate: r },
        { id: 'c2', position: 'BB', villainPos: 'CO', amount: 600, cards: ['5d', '5c'], rate: r },
        { id: 'c6', position: 'CO', villainPos: 'EP', amount: 600, cards: [], rate: r },
        { id: 'c7', position: 'SB', villainPos: 'BTN', amount: 500, cards: ['Td', '9d'], rate: r },
        { id: 'c8', position: 'BB', villainPos: 'BTN', amount: 700, cards: ['Kc', '4c'], rate: r },
        { id: 'c3', position: 'BTN', villainPos: 'CO', amount: 1800, three: true, cards: ['Qs', 'Qc'], rate: r },
      ],
      threebet: [
        { id: 'b1', position: 'BTN', villainPos: 'CO', openAmount: 500, amount: 1500, cc: 0, cards: ['Ad', 'Ac'], rate: r },
        { id: 'b3', position: 'BB', villainPos: 'HJ', openAmount: 500, amount: 1500, cc: 1, cards: ['Kh', 'Kc'], rate: r },
      ],
    }),
    P({
      id: 'p2', name: 'Mike', affiliationIds: ['a1', 'a2'], tagIds: ['t2'], seatedDay: today, updatedAt: now - 5000,
      traits: ['ほぼ全部コールする'], memo: 'ヘッズアップだとブラフが増える',
      rfi: [{ id: 'r4', position: 'MP', amount: 460, cards: ['8h', '8d'], rate: r }],
      threebet: [{ id: 'b2', position: 'SB', villainPos: 'BTN', openAmount: 500, amount: 2200, cards: [], rate: r }],
    }),
    P({ id: 'p3', name: 'Ken', affiliationIds: ['a2'], tagIds: ['t4'], traits: ['プレミアムしかopenしない', ''], updatedAt: now - 9000,
      rfi: [{ id: 'r5', position: 'EP', amount: 600, cards: ['Kd', 'Ks'], rate: r }] }),
    P({ id: 'p4', name: 'サトウ', affiliationIds: ['a3'], tagIds: ['t1'], memo: 'オンラインのハンドル：sato_77', updatedAt: now - 2000 }),
    P({ id: 'p5', name: 'ゆうこ', affiliationIds: ['a1'], tagIds: [], traits: ['リンプが多い'], updatedAt: now - 20000,
      rfi: [{ id: 'r6', position: 'SB', amount: 700, cards: ['3c', '3s'], rate: r }] }),
  ];
  s.history = [
    { day: today, playerId: 'p1', at: now - 100 },
    { day: today, playerId: 'p2', at: now - 50 },
    { day: dayAgo(1), playerId: 'p3', at: now - 86400000 },
    { day: dayAgo(1), playerId: 'p1', at: now - 86400000 + 10 },
    { day: dayAgo(4), playerId: 'p5', at: now - 4 * 86400000 },
  ];
  return s;
}

require('./engine.js');
const { Chess, chooseMove, uci } = globalThis.XQ;
let fail = 0;
const ok = (name, got, exp) => { const r = got === exp; if (!r) fail++; console.log(r ? 'ok ' : 'FALHOU', name, got, r ? '' : 'esperado ' + exp); };
const perft = (g, d) => { if (!d) return 1; let n = 0; for (const m of g.pseudo()) if (g.make(m)) { n += perft(g, d - 1); g.undo(); } return n; };
ok('perft inicial 4', perft(new Chess(), 4), 197281);
ok('perft kiwipete 3', perft(new Chess('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1'), 3), 97862);
ok('perft pos3 5', perft(new Chess('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'), 5), 674624);
ok('perft pos4 4', perft(new Chess('r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1'), 4), 422333);
ok('perft pos5 3', perft(new Chess('rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8'), 3), 62379);
const g = new Chess('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
const strong = { depth: 6, time: 1500, noise: 0, blunder: 0, w: {} };
ok('mate em 1', uci(chooseMove(g, strong).move), 'd1d8');
const h = new Chess('r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4');
ok('mate pastor', h.san(chooseMove(h, strong).move), 'Dxf7#');
ok('afogado', new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').status(), 'afogado');
ok('material', new Chess('7k/8/6K1/8/8/8/8/2B5 b - - 0 1').status(), 'material');
const r = new Chess(); for (const u of 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8'.split(' ')) r.make(r.find(u));
ok('repetição', r.status(), 'repeticao');
// partida forte x fraco: o forte deve vencer
const weak = { depth: 1, time: 100, noise: 250, blunder: 0.35, w: {} };
const m = new Chess(); let plies = 0;
while (!m.status() && plies < 240) { const c = chooseMove(m, m.turn > 0 ? { depth: 20, time: 250, noise: 0, blunder: 0, w: {} } : weak); m.make(c.move); plies++; }
ok('forte vence fraco', m.status() === 'mate' && m.turn === -1, true);
const t = new Chess(); const s = chooseMove(t, { depth: 40, time: 2500, noise: 0, blunder: 0, w: {} });
console.log('profundidade em 2.5s:', s.depth, uci(s.move));
process.exit(fail ? 1 : 0);

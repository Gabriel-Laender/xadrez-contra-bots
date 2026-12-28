'use strict';
const { Chess, chooseMove, uci, mFrom, mTo, mPromo, mFlags, EP, MATE } = XQ;
const $ = id => document.getElementById(id);

/* ---------- peças (desenho próprio) ---------- */
const FORMAS = {
  1: '<circle cx="22.5" cy="13" r="6"/><path d="M17 20h11l-2 3c0 6 3 8 6 11H13c3-3 6-5 6-11z"/><path d="M11 34h23v5H11z"/>',
  2: '<path d="M13 34c0-7 8-10 9-15-3 2-6 5-9 4l-3-4 9-9 2-5 4 4c8 2 11 11 10 25z"/><path d="M11 34h23v5H11z"/><circle class="d" cx="20" cy="13" r="1.6"/>',
  3: '<circle cx="22.5" cy="7" r="3"/><path d="M22.5 10c6 4 10 9 8 15-1 3-3 4-3 6l3 3H15l3-3c0-2-2-3-3-6-2-6 2-11 7.500-15z"/><path d="M11 34h23v5H11z"/><path class="d" d="M21.300 15h2.400v4h4v2.400h-4v4h-2.400v-4h-4V19h4z"/>',
  4: '<path d="M11 8h5v4h4V8h5v4h4V8h5v9l-4 3v11l3 3H12l3-3V20l-4-3z"/><path d="M10 34h25v5H10z"/>',
  5: '<path d="M8 13l7 9 2-13 5.5 12L28 9l2 13 7-9-5 21H13z"/><circle cx="8" cy="11" r="2.800"/><circle cx="17" cy="7" r="2.800"/><circle cx="28" cy="7" r="2.800"/><circle cx="37" cy="11" r="2.800"/><path d="M11 34h23v5H11z"/>',
  6: '<path d="M20.500 3h4v4h4v4h-4v5h-4v-5h-4V7h4z"/><path d="M22.500 16c4-5 15-4 14 4-1 6-6 8-6 14H15c0-6-5-8-6-14-1-8 10-9 13.500-4z"/><path d="M11 34h23v5H11z"/>'
};
const peca = p => {
  const w = p > 0;
  return `<svg class="${w ? 'pw' : 'pb'}" viewBox="0 0 45 45" aria-hidden="true" style="--d:${w ? '#2a211b' : '#f3eedd'}"><g fill="${w ? '#fbf7ea' : '#2b2420'}" stroke="${w ? '#2a211b' : '#0e0b09'}" stroke-width="1.5" stroke-linejoin="round">${FORMAS[Math.abs(p)].replace(/class="d"/g, `style="fill:${w ? '#2a211b' : '#f3eedd'};stroke:none"`)}</g></svg>`;
};
const NOMES = ['', 'peão', 'cavalo', 'bispo', 'torre', 'dama', 'rei'];

/* ---------- bots ---------- */
const BOTS = [
  { id: 'pipoca', nome: 'Pipoca', nivel: 'Iniciante', elo: 300, av: 1, cor: '#e3a21a',
    desc: 'Aprendeu as regras ontem. Adora empurrar peão e deixa peças soltas.',
    hab: [1, 1, 1, 3, 1], p: { depth: 1, time: 150, noise: 180, blunder: .4, gosto: { pawn: 40, capture: 60 } },
    f: { oi: 'Oi! O cavalo anda em L, né?', cap: 'Peguei! Peguei!', perde: 'Ué, cadê minha peça?', xeque: 'Xeque! Eu acho!', ganha: 'Eu ganhei?! Mãe!', derrota: 'De novo, de novo!' } },
  { id: 'zeze', nome: 'Dona Zezé', nivel: 'Fácil', elo: 700, av: 4, cor: '#8a6bb0',
    desc: 'Joga na praça há anos. Protege o rei e não tem pressa.',
    hab: [3, 2, 2, 1, 6], p: { depth: 2, time: 300, noise: 70, blunder: .15, book: 4, w: { defesa: 3, ataque: .4 } },
    f: { oi: 'Senta aí, meu bem. Vamos devagar.', cap: 'Essa vai para a minha bolsa.', perde: 'Ai, essa doeu.', xeque: 'Cuidado com o rei.', ganha: 'Volte amanhã que tem revanche.', derrota: 'Muito bem! Jogou bonito.' } },
  { id: 'tonho', nome: 'Tonho Trovão', nivel: 'Médio', elo: 1100, av: 2, cor: '#c2452d',
    desc: 'Ataca o seu rei a qualquer custo. Às vezes se expõe demais.',
    hab: [6, 3, 2, 9, 2], p: { depth: 3, time: 700, noise: 45, blunder: .07, book: 4, w: { ataque: 4, mobil: 1.6, defesa: .3 }, gosto: { check: 45, capture: 15 } },
    f: { oi: 'Lá vem trovoada!', cap: 'BOOM!', perde: 'Era sacrifício. Juro.', xeque: 'Corre, rei!', ganha: 'O trovão nunca falha!', derrota: 'Me empolguei...' } },
  { id: 'lia', nome: 'Professora Lia', nivel: 'Difícil', elo: 1400, av: 3, cor: '#2f7d77',
    desc: 'Conhece aberturas e valoriza peças ativas e boa estrutura.',
    hab: [6, 8, 6, 4, 7], p: { depth: 4, time: 1200, noise: 18, blunder: .02, book: 10, w: { mobil: 1.5, defesa: 1.4 } },
    f: { oi: 'Desenvolva as peças e conversamos.', cap: 'Anote essa.', perde: 'Boa observação.', xeque: 'Xeque. Pense com calma.', ganha: 'Vamos revisar a partida depois.', derrota: 'Nota dez.' } },
  { id: 'viana', nome: 'Capitão Viana', nivel: 'Muito difícil', elo: 1700, av: 6, cor: '#35578c',
    desc: 'Troca peças sem medo. No final, seus peões passados viram problema.',
    hab: [8, 6, 10, 4, 7], p: { depth: 6, time: 2000, noise: 0, blunder: 0, book: 8, w: { final: 1.8 } },
    f: { oi: 'Firme no leme.', cap: 'Menos um a bordo.', perde: 'Baixa registrada.', xeque: 'Xeque, marujo.', ganha: 'Porto seguro.', derrota: 'Você comandou melhor.' } },
  { id: 'iris', nome: 'Mestra Íris', nivel: 'Máximo', elo: 1900, av: 5, cor: '#222a26',
    desc: 'Usa toda a força do motor. Calcula muito e não perdoa distração.',
    hab: [10, 9, 9, 7, 9], p: { depth: 40, time: 4000, noise: 0, blunder: 0, book: 10 },
    f: { oi: 'Boa partida.', cap: 'Obrigada.', perde: 'Interessante.', xeque: 'Xeque.', ganha: 'Bem disputado.', derrota: 'Excelente. Parabéns.' } },
  { id: 'custom', nome: 'Seu bot', nivel: 'Personalizado', av: 2, cor: '#6d6a5c',
    desc: 'Monte o adversário: força, agressividade e distração.',
    f: { oi: 'Configurado. Pode vir.', cap: 'Capturado.', perde: 'Ajuste meus controles...', xeque: 'Xeque.', ganha: 'Você me fez bem demais.', derrota: 'Aumente a força, se tiver coragem.' } }
];

/* ---------- estado ---------- */
let S = { bot: 'zeze', cor: 'w', humano: 1, moves: [], fim: null, virado: false, som: true, custom: [5, 5, 3], placar: {}, contado: false, modo: 'bot', tela: 'mesa', salvos: {}, sala: null };
let girando = null;
let g = new Chess(), sel = null, dica = null, pensando = false, buscandoDica = false, worker = null, pedido = 0, pendente = null, sans = [], fala = '', focoSq = 12, chegou = -1;

const botAtual = () => BOTS.find(b => b.id === S.bot);
const local2 = () => S.modo === 'local';
const online = () => S.modo === 'online';
const humanos = () => local2() || online();
const COR = c => c > 0 ? 'Brancas' : 'Pretas';
function ficha(b) {
  if (b.id !== 'custom') return { p: b.p, hab: b.hab, elo: b.elo };
  const [f, a, e] = S.custom;
  return {
    elo: Math.max(200, 250 + f * 165 - e * 40),
    hab: [f, Math.round(f * .8), Math.round(f * .8), a, Math.max(1, 10 - a)],
    p: { depth: [1, 1, 2, 2, 3, 3, 4, 5, 7, 40][f - 1], time: [100, 150, 250, 350, 600, 800, 1200, 1800, 2500, 4000][f - 1],
      noise: e * 16, blunder: e * .035, book: f >= 6 ? 8 : 0,
      w: { ataque: a * .7, defesa: (10 - a) / 4 }, gosto: a > 6 ? { check: a * 5, capture: a * 2 } : null }
  };
}

function salvar() { try { localStorage.setItem('xadrez-bots-v1', JSON.stringify(S)); } catch (e) {} }
function carregar(d) { // d também é o próprio S ao trocar de modo
  let x = d && d.moves ? d : null;
  if (!x) try { x = JSON.parse(localStorage.getItem('xadrez-bots-v1')); } catch (e) {}
  if (x) S = Object.assign(S, x);
  g = new Chess(); sans = [];
  const ms = S.moves; S.moves = [];
  for (const u of ms) { const m = g.find(u); if (!m) break; sans.push(g.san(m)); g.make(m); S.moves.push(u); }
}

/* ---------- motor em segundo plano ---------- */
function novoWorker() {
  if (worker) worker.terminate();
  worker = null;
  try {
    worker = new Worker('engine.js');
    worker.onmessage = e => { if (pendente && e.data.id === pendente.id) { const p = pendente; pendente = null; p.ok(e.data); } };
    worker.onerror = () => { worker = null; const p = pendente; pendente = null; if (p) local(p); };
  } catch (e) { worker = null; }
}
function local(p) {
  setTimeout(() => {
    if (p.id !== pedido) return;
    const t = new Chess(); for (const u of p.moves) t.make(t.find(u));
    const r = chooseMove(t, p.bot, p.moves);
    p.ok({ uci: r && uci(r.move), score: r && r.score });
  }, 60);
}
function pensar(bot, ok) {
  pendente = { id: ++pedido, moves: S.moves.slice(), bot, ok };
  if (worker) worker.postMessage({ id: pendente.id, moves: pendente.moves, bot }); else local(pendente);
}
function cancelar() { clearTimeout(girando); girando = null; pedido++; pendente = null; if (pensando || buscandoDica) novoWorker(); pensando = buscandoDica = false; }

/* ---------- som ---------- */
let ac;
function toque(tipo) {
  if (!S.som) return;
  try {
    ac = ac || new AudioContext(); if (ac.state === 'suspended') ac.resume();
    const notas = { lance: [220], captura: [150, 110], xeque: [520, 660], fim: [392, 494, 588] }[tipo];
    notas.forEach((f, i) => {
      const o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime + i * .09;
      o.type = 'triangle'; o.frequency.value = f;
      v.gain.setValueAtTime(.18, t); v.gain.exponentialRampToValueAtTime(.001, t + .12);
      o.connect(v).connect(ac.destination); o.start(t); o.stop(t + .13);
    });
  } catch (e) {}
}

/* ---------- partida ---------- */
function jogar(m) {
  const meu = g.turn === S.humano, eraBot = !humanos() && g.turn !== S.humano, cap = !!g.b[mTo(m)] || !!(mFlags(m) & EP);
  sans.push(g.san(m)); g.make(m); S.moves.push(uci(m));
  sel = null; dica = null; chegou = mTo(m);
  const xq = g.inCheck(), f = botAtual().f;
  if (eraBot) { if (xq) fala = f.xeque; else if (cap) fala = f.cap; }
  else if (cap && !humanos()) fala = f.perde;
  toque(xq ? 'xeque' : cap ? 'captura' : 'lance');
  const st = g.status();
  if (st) terminar(st !== 'mate' ? 'empate' : humanos() ? (g.turn > 0 ? 'pretas' : 'brancas') : g.turn === S.humano ? 'derrota' : 'vitoria', st);
  // passando o celular: mostra o lance um instante antes de virar o tabuleiro
  if (!st && local2() && S.tela === 'girar') girando = setTimeout(() => { girando = null; desenhar(); }, 700);
  if (online()) Online.aposLance(S.moves[S.moves.length - 1], meu);
  salvar(); desenhar(); chegou = -1;
  vezDoBot();
}
function terminar(res, motivo) {
  cancelar();
  S.fim = { res, motivo, fechado: false };
  if (!S.contado) {
    const id = humanos() ? S.modo : S.bot, p = S.placar[id] = S.placar[id] || [0, 0, 0];
    p[res === 'empate' ? 1 : res === 'vitoria' || (res === 'brancas' && (local2() || S.humano > 0)) || (res === 'pretas' && online() && S.humano < 0) ? 0 : 2]++;
    S.contado = true;
  }
  const f = botAtual().f;
  fala = humanos() ? '' : res === 'vitoria' ? f.derrota : res === 'derrota' ? f.ganha : 'Empate. Vamos de novo?';
  toque('fim');
}
function vezDoBot() {
  if (humanos() || S.fim || g.turn === S.humano || pensando) return;
  pensando = true; desenharEstado();
  const t0 = Date.now();
  pensar(ficha(botAtual()).p, r => {
    const id = pedido;
    setTimeout(() => {
      if (id !== pedido || S.fim) return;
      pensando = false; const m = g.find(r.uci); if (m) jogar(m);
    }, Math.max(0, 450 - (Date.now() - t0)));
  });
}
function novaPartida() {
  cancelar();
  if (online()) return; // online usa a revanche, combinada entre os dois
  if (local2()) {
    S.moves = []; S.fim = null; S.contado = false; S.virado = false;
    g = new Chess(); sans = []; sel = dica = null; fala = '';
    salvar(); desenhar(); return;
  }
  S.cor = document.querySelector('input[name=cor]:checked').value;
  S.humano = S.cor === 'r' ? (Math.random() < .5 ? 1 : -1) : S.cor === 'w' ? 1 : -1;
  S.moves = []; S.fim = null; S.contado = false; S.virado = false;
  g = new Chess(); sans = []; sel = dica = null; fala = botAtual().f.oi;
  salvar(); desenhar(); vezDoBot();
}
function desfazer() {
  if (!S.moves.length) return;
  cancelar();
  // volta até ser a vez do jogador, antes do último lance dele
  do { g.undo(); S.moves.pop(); sans.pop(); } while (!local2() && S.moves.length && g.turn !== S.humano);
  S.fim = null; sel = dica = null; fala = local2() ? '' : 'Tudo bem, pode refazer.';
  salvar(); desenhar(); vezDoBot();
}

/* ---------- interação ---------- */
const podeMexer = () => !S.fim && !pensando && !girando && (local2() || g.turn === S.humano) && (!online() || Online.ligado());
const alvos = () => sel === null ? [] : g.legal().filter(m => mFrom(m) === sel);
function tocar(s) {
  focoSq = s;
  if (!podeMexer()) return;
  const ms = alvos().filter(m => mTo(m) === s);
  if (ms.length > 1) return promover(ms);
  if (ms.length) return jogar(ms[0]);
  sel = g.b[s] * g.turn > 0 && sel !== s ? s : null;
  desenhar();
}
function promover(ms) {
  const d = $('promo');
  d.innerHTML = '<div class="caixa"><p>Promover o peão a</p><div class="pecas"></div><button id="p-x">Cancelar</button></div>';
  for (const m of ms) {
    const b = document.createElement('button');
    b.innerHTML = peca(mPromo(m) * g.turn); b.setAttribute('aria-label', NOMES[mPromo(m)]);
    b.onclick = () => { d.hidden = true; jogar(m); };
    d.querySelector('.pecas').append(b);
  }
  d.querySelector('.caixa').classList.toggle('ponta', face() && g.turn === topo());
  d.hidden = false; d.querySelector('.pecas button').focus();
  $('p-x').onclick = () => { d.hidden = true; sel = null; desenhar(); };
}

const casas = [];
const invertido = () => (local2() ? S.tela === 'girar' && (girando ? -g.turn : g.turn) < 0 : S.humano < 0) !== S.virado;
const face = () => local2() && S.tela === 'mesa';
const topo = () => invertido() ? 1 : -1; // cor do lado de cima
function montar() {
  const t = $('tabuleiro'); t.innerHTML = ''; casas.length = 0;
  for (let i = 0; i < 64; i++) {
    const b = document.createElement('button'); b.type = 'button';
    b.onclick = () => tocar(+b.dataset.s);
    b.onpointerdown = e => { // arrastar com o mouse
      const s = +b.dataset.s;
      if (e.pointerType !== 'mouse' || !podeMexer() || g.b[s] * g.turn <= 0) return;
      const soltar = ev => {
        const alvo = document.elementFromPoint(ev.clientX, ev.clientY);
        if (alvo && alvo.classList.contains('casa') && +alvo.dataset.s !== s) { sel = s; tocar(+alvo.dataset.s); }
      };
      addEventListener('pointerup', soltar, { once: true });
    };
    casas.push(b); t.append(b);
  }
  t.onkeydown = e => {
    const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[e.key];
    if (!d) return;
    const i = casas.indexOf(document.activeElement), n = i + d;
    if (i < 0 || n < 0 || n > 63 || (Math.abs(d) === 1 && (n >> 3) !== (i >> 3))) return;
    e.preventDefault(); focoSq = +casas[n].dataset.s;
    casas.forEach(c => c.tabIndex = -1); casas[n].tabIndex = 0; casas[n].focus();
  };
}

/* ---------- desenho ---------- */
function desenharTabuleiro() {
  const inv = invertido(), al = alvos().map(mTo), ult = g.stack.length ? g.stack[g.stack.length - 1][0] : null;
  const rei = g.inCheck() ? g.kings[g.turn > 0 ? 0 : 1] : -1;
  $('tabuleiro').className = face() ? (topo() > 0 ? 'gira-w' : 'gira-b') : '';
  casas.forEach((b, i) => {
    const r = inv ? (i >> 3) : 7 - (i >> 3), f = inv ? 7 - (i & 7) : i & 7, s = r * 16 + f, p = g.b[s];
    b.dataset.s = s;
    let c = 'casa' + ((r + f) % 2 ? '' : ' e');
    if (ult !== null && (mFrom(ult) === s || mTo(ult) === s)) c += ' ultimo';
    if (sel === s) c += ' sel';
    if (rei === s) c += ' xeque';
    if (dica !== null && (mFrom(dica) === s || mTo(dica) === s)) c += ' dica';
    if (al.includes(s)) c += ' alvo' + (p ? ' ocupada' : '');
    if (chegou === s) c += ' chegou';
    b.className = c;
    b.innerHTML = (p ? peca(p) : '') + ((i & 7) === 0 ? `<span class="coord l">${r + 1}</span>` : '') + (i >= 56 ? `<span class="coord c">${'abcdefgh'[f]}</span>` : '');
    b.tabIndex = s === focoSq ? 0 : -1;
    b.setAttribute('aria-label', XQ.sqName(s) + (p ? `, ${NOMES[Math.abs(p)]} ${p > 0 ? 'branco' : 'preto'}` : ', vazia') + (al.includes(s) ? ', lance possível' : ''));
  });
}
function capturadas(cor) { // peças do adversário capturadas por "cor"
  const ini = [0, 8, 2, 2, 2, 1], val = [0, 1, 3, 3, 5, 9], cont = [0, 0, 0, 0, 0, 0];
  let saldo = 0;
  for (let s = 0; s < 120; s++) { if (s & 0x88) continue; const p = g.b[s], t = Math.abs(p); if (!p || t === 6) continue; saldo += (p * cor > 0 ? 1 : -1) * val[t]; if (p * cor < 0) cont[t]++; }
  let h = '';
  for (let t = 1; t <= 5; t++) for (let i = cont[t]; i < ini[t]; i++) h += peca(-cor * t);
  return h + (saldo > 0 ? `<span>+${saldo}</span>` : '');
}
const avatar = b => `<span class="avatar" style="background:${b.cor}">${peca(b.av)}</span>`;
function desenharJogadores() {
  const b = botAtual(), inv = invertido(), corBaixo = inv ? -1 : 1;
  $('j-cima').classList.toggle('ponta', face());
  for (const [el, cor] of [[$('j-baixo'), corBaixo], [$('j-cima'), -corBaixo]]) {
    el.classList.toggle('vez', humanos() && !S.fim && g.turn === cor);
    if (humanos()) {
      el.innerHTML = `<span class="avatar" style="background:var(--casa-e)">${peca(6 * cor)}</span><div><b>${COR(cor)}${online() ? (cor === S.humano ? ' (você)' : ' (adversário)') : ''}</b><div class="capturas">${capturadas(cor)}</div></div>` +
        (!S.fim && g.turn === cor && (!online() || Online.ligado()) ? `<div class="fala">${g.inCheck() ? 'Xeque! ' : ''}${online() && cor !== S.humano ? 'Jogando' : 'Sua vez'}</div>` : '');
      continue;
    }
    const eu = cor === S.humano;
    el.innerHTML = (eu ? `<span class="avatar" style="background:var(--casa-e)">${peca(6 * cor)}</span>` : avatar(b)) +
      `<div><b>${eu ? 'Você' : b.nome}</b><div class="capturas">${capturadas(cor)}</div></div>` +
      (!eu && fala ? `<div class="fala">${fala}</div>` : '');
  }
}
const MOTIVOS = { mate: 'por xeque-mate', afogado: 'por afogamento', 50: 'pela regra dos 50 lances', repeticao: 'por tripla repetição', material: 'por falta de material', desistencia: 'por desistência', acordo: 'por acordo' };
function desenharEstado() {
  let t;
  if (online() && !S.fim && !Online.ligado()) t = S.sala ? 'Esperando o adversário.' : 'Crie uma sala ou entre com um código.';
  else if (S.fim && humanos()) t = { brancas: 'Brancas venceram ', pretas: 'Pretas venceram ', empate: 'Empate ' }[S.fim.res] + MOTIVOS[S.fim.motivo] + '.';
  else if (online()) t = (g.inCheck() ? 'Xeque! ' : '') + (g.turn === S.humano ? 'Sua vez.' : 'Vez do adversário.');
  else if (local2()) t = (g.inCheck() ? 'Xeque! ' : '') + `Vez das ${COR(g.turn).toLowerCase()}.`;
  else if (S.fim) t = { vitoria: 'Você venceu ', derrota: botAtual().nome + ' venceu ', empate: 'Empate ' }[S.fim.res] + MOTIVOS[S.fim.motivo] + '.';
  else if (buscandoDica) t = 'Procurando uma boa ideia...';
  else if (g.turn === S.humano) t = (g.inCheck() ? 'Xeque! ' : '') + `Sua vez, com as ${S.humano > 0 ? 'brancas' : 'pretas'}.` + (dica !== null ? ` Dica: ${g.san(dica)}.` : '');
  else t = botAtual().nome + ' está pensando...';
  const oferta = online() && Online.oferta();
  if (oferta) t += ` O adversário pediu ${oferta}.`;
  $('estado').textContent = t;
  $('b-dica').disabled = !podeMexer() || buscandoDica;
  $('b-desfazer').disabled = !S.moves.some((_, i) => local2() || (i % 2 === 0) === (S.humano > 0));
  $('b-desistir').disabled = $('b-empate').disabled = !!S.fim || !S.moves.length || (online() && !Online.ligado());
}
function desenharFim() {
  const d = $('fim');
  if (!S.fim || S.fim.fechado) { d.hidden = true; return; }
  const tit = { vitoria: 'Vitória!', derrota: 'Derrota', empate: 'Empate', brancas: 'Brancas vencem', pretas: 'Pretas vencem' }[S.fim.res];
  d.innerHTML = `<div class="caixa"><h3>${tit}</h3><p>${MOTIVOS[S.fim.motivo].replace(/^./, c => c.toUpperCase())}</p><button id="f-novo" class="principal">Revanche</button><button id="f-ver">Ver o tabuleiro</button></div>`;
  d.hidden = false;
  $('f-novo').onclick = online() ? () => { S.fim.fechado = true; Online.pedir('revanche'); desenharFim(); } : novaPartida;
  $('f-ver').onclick = () => { S.fim.fechado = true; salvar(); desenharFim(); };
}
function desenharRivais() {
  const l = $('lista');
  if (!l.children.length) for (const b of BOTS) {
    const x = document.createElement('button'); x.type = 'button'; x.className = 'rival'; x.dataset.id = b.id;
    x.onclick = () => {
      if (b.id === S.bot) return;
      const emJogo = !S.fim && S.moves.length > 1;
      if (emJogo && x.dataset.confirma !== '1') { x.dataset.confirma = '1'; x.querySelector('small').textContent = 'Toque de novo para abandonar a partida atual'; setTimeout(() => { x.dataset.confirma = ''; desenharRivais(); }, 3500); return; }
      x.dataset.confirma = ''; S.bot = b.id; novaPartida();
    };
    l.append(x);
  }
  for (const x of l.children) {
    const b = BOTS.find(b => b.id === x.dataset.id);
    x.setAttribute('aria-pressed', b.id === S.bot);
    if (x.dataset.confirma !== '1') x.innerHTML = `${avatar(b)}<span><b>${b.nome}</b><small>${b.nivel}</small></span><span class="elo">${b.id === 'custom' ? '' : '~' + b.elo}</span>`;
  }
  const b = botAtual(), f = ficha(b), p = S.placar[b.id] || [0, 0, 0];
  $('custom').hidden = b.id !== 'custom';
  ['forca', 'ataque', 'erro'].forEach((n, i) => { $('c-' + n).value = S.custom[i]; $('o-' + n).textContent = S.custom[i]; });
  $('ficha').innerHTML = `<p>${b.desc}</p>` + ['Tática', 'Abertura', 'Final', 'Ataque', 'Defesa'].map((n, i) => `<div class="barra" title="${f.hab[i]} de 10"><span>${n}</span><i style="--v:${f.hab[i] * 10}%" role="img" aria-label="${f.hab[i]} de 10"></i></div>`).join('') +
    `<div class="placar">Seu placar: ${p[0]} V · ${p[1]} E · ${p[2]} D</div>`;
}
function desenharModo() {
  const l = local2(), o = online(), dois = l || o;
  for (const m of ['bot', 'local', 'online']) $('m-' + m).setAttribute('aria-pressed', S.modo === m);
  document.querySelector('.rivais').hidden = dois;
  $('f-cor').hidden = $('b-dica').hidden = dois;
  $('f-local').hidden = !l; $('b-empate').hidden = !dois;
  $('b-desfazer').hidden = $('b-virar').hidden = o;
  $('b-novo').hidden = false; $('b-empate').textContent = 'Empate';
  document.querySelector('main').classList.toggle('dois', dois);
  $('tela-' + S.tela).checked = true;
  const p = S.placar.local || [0, 0, 0];
  $('sub').textContent = l ? `Duas pessoas, um celular. Brancas ${p[0]} · Empates ${p[1]} · Pretas ${p[2]}` : 'Escolha um adversário e faça seu lance.';
  Online.desenharPainel();
}
function desenharPlanilha() {
  let h = '';
  for (let i = 0; i < sans.length; i += 2) h += `<li><span>${i / 2 + 1}.</span><span>${sans[i]}</span><span>${sans[i + 1] || ''}</span></li>`;
  $('lances').innerHTML = h || '<li class="vazio">Os lances aparecem aqui.</li>';
  const c = $('lances').parentElement; c.scrollTop = c.scrollHeight;
}
function desenhar() {
  const foco = casas.includes(document.activeElement);
  desenharTabuleiro(); desenharJogadores(); desenharEstado(); desenharPlanilha(); desenharRivais(); desenharModo(); desenharFim();
  $('b-som').textContent = S.som ? 'Som ligado' : 'Som desligado';
  $('b-som').setAttribute('aria-pressed', S.som);
  $('cor-' + S.cor).checked = true;
  if (foco) { const c = casas.find(c => +c.dataset.s === focoSq); if (c) c.focus(); }
}

/* ---------- tela cheia ---------- */
// a classe faz o trabalho (o iPhone não tem tela cheia do navegador); onde houver, esconde também as barras
function telaCheia(on) {
  document.body.classList.toggle('cheia', on);
  $('b-cheia').textContent = on ? 'Sair da tela cheia' : 'Tela cheia';
  $('b-cheia').setAttribute('aria-pressed', on);
  const d = document, el = d.documentElement;
  try {
    const p = on ? el.requestFullscreen && el.requestFullscreen() : d.fullscreenElement && d.exitFullscreen();
    if (p) p.catch(() => {});
  } catch (e) {}
}
$('b-cheia').onclick = () => telaCheia(!document.body.classList.contains('cheia'));
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) telaCheia(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('cheia')) telaCheia(false); });

/* ---------- botões ---------- */
$('b-novo').onclick = novaPartida;
$('b-desfazer').onclick = desfazer;
$('b-virar').onclick = () => { S.virado = !S.virado; salvar(); desenhar(); };
$('b-som').onclick = () => { S.som = !S.som; salvar(); desenhar(); };
function confirmar(id, rotulo, acao) {
  $(id).onclick = e => {
    const b = e.currentTarget;
    if (b.dataset.c !== '1') { b.dataset.c = '1'; b.textContent = 'Confirmar?'; b.t = setTimeout(() => { b.dataset.c = ''; b.textContent = rotulo; }, 3000); return; }
    clearTimeout(b.t); b.dataset.c = ''; b.textContent = rotulo;
    acao(); salvar(); desenhar();
  };
}
// no modo local, desiste quem está na vez
confirmar('b-desistir', 'Desistir', () => online() ? Online.desistir() : terminar(!local2() ? 'derrota' : g.turn > 0 ? 'pretas' : 'brancas', 'desistencia'));
confirmar('b-empate', 'Empate', () => terminar('empate', 'acordo'));
const empateLocal = $('b-empate').onclick;
$('b-empate').onclick = e => online() ? Online.pedir('empate') : empateLocal(e);
function trocarModo(modo) {
  if (modo === S.modo) return;
  cancelar();
  // cada modo guarda a própria partida
  if (online()) Online.fechar();
  S.salvos[S.modo] = { moves: S.moves, fim: S.fim, contado: S.contado, virado: S.virado, humano: S.humano };
  Object.assign(S, { moves: [], fim: null, contado: false, virado: false }, S.salvos[modo], { modo });
  sel = dica = null; $('promo').hidden = true;
  carregar(S); fala = humanos() ? '' : botAtual().f.oi;
  salvar(); desenhar(); vezDoBot();
  if (online()) Online.abrir();
}
$('m-bot').onclick = () => trocarModo('bot');
$('m-local').onclick = () => trocarModo('local');
$('m-online').onclick = () => trocarModo('online');
for (const r of document.getElementsByName('tela')) r.onchange = () => { S.tela = r.value; S.virado = false; cancelar(); salvar(); desenhar(); };
$('b-dica').onclick = () => {
  if (!podeMexer() || buscandoDica) return;
  buscandoDica = true; desenharEstado();
  pensar({ depth: 30, time: 1500, noise: 0, blunder: 0 }, r => {
    buscandoDica = false; dica = g.find(r.uci) || null; if (dica !== null) sel = null; desenhar();
  });
};
$('b-copiar').onclick = async e => {
  const b = e.currentTarget, nome = botAtual().nome, res = !S.fim ? '*' : S.fim.res === 'empate' ? '1/2-1/2' : (humanos() ? S.fim.res === 'brancas' : (S.fim.res === 'vitoria') === (S.humano > 0)) ? '1-0' : '0-1';
  const nomes = humanos() ? ['Brancas', 'Pretas'] : S.humano > 0 ? ['Você', nome] : [nome, 'Você'];
  const en = { C: 'N', B: 'B', T: 'R', D: 'Q', R: 'K' };
  const pgn = `[White "${nomes[0]}"]\n[Black "${nomes[1]}"]\n[Result "${res}"]\n\n` +
    sans.map((s, i) => (i % 2 ? '' : i / 2 + 1 + '. ') + s.replace(/[CBTDR]/g, c => en[c])).join(' ') + ' ' + res;
  try { await navigator.clipboard.writeText(pgn); b.textContent = 'Copiado'; } catch (err) { b.textContent = 'Não deu para copiar'; }
  setTimeout(() => b.textContent = 'Copiar PGN', 2000);
};
['forca', 'ataque', 'erro'].forEach((n, i) => $('c-' + n).oninput = e => { S.custom[i] = +e.target.value; salvar(); desenharRivais(); });

function iniciar(d) {
  carregar(d); montar(); novoWorker();
  fala = humanos() ? '' : botAtual().f.oi;
  desenhar(); vezDoBot(); Online.iniciar();
}
const hot = window.claude && window.claude.hot;
if (hot && hot.snapshot) hot.snapshot(() => S);
if (hot && hot.ready) hot.ready(iniciar); else iniciar((hot && hot.data) || null);

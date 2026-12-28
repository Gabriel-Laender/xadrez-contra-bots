'use strict';
/* Jogo pela internet: ligação direta entre os dois celulares (PeerJS/WebRTC).
   Quem cria a sala é o "dono" do estado; o convidado envia pedidos e recebe o estado de volta. */
const Online = (() => {
  const PREFIXO = 'xadrezbots-v1-', LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let peer = null, conn = null, ultimo = 0, relogio = null, volta = null, aviso = '', minha = null, dele = null;

  const sala = () => S.sala;
  const dono = () => sala() && sala().papel === 'dono';
  const ligado = () => !!(conn && conn.open && ultimo);
  const sorteio = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), v => LETRAS[v % LETRAS.length]).join('');
  const enviar = m => { if (conn && conn.open) conn.send(Object.assign({ partida: sala().partida }, m)); };
  const atualizar = () => { salvar(); desenhar(); };

  function fechar() {
    clearInterval(relogio); clearTimeout(volta); volta = null;
    const p = peer; peer = null; conn = null; ultimo = 0; minha = dele = null;
    if (p) p.destroy();
  }
  function tentarDeNovo(ms) {
    if (volta) return;
    volta = setTimeout(() => { volta = null; abrir(); }, ms);
  }
  function abrir() {
    fechar();
    if (!sala() || S.modo !== 'online') return;
    const opts = window.PEER_OPTS || {};
    const p = peer = dono() ? new Peer(PREFIXO + sala().codigo, opts) : new Peer(opts);
    p.on('open', () => { if (p === peer && !dono()) usar(p.connect(PREFIXO + sala().codigo, { reliable: true, serialization: 'json' })); });
    p.on('connection', c => { if (p === peer && dono()) receber(c); });
    p.on('disconnected', () => { if (p === peer && !p.destroyed) setTimeout(() => { if (p === peer && !p.destroyed && p.disconnected) p.reconnect(); }, 1500); });
    p.on('error', e => {
      if (p !== peer) return;
      if (e.type === 'peer-unavailable') aviso = 'Sala não encontrada. O criador precisa estar com o jogo aberto. Tentando de novo...';
      else if (e.type === 'browser-incompatible') { aviso = 'Este navegador não permite o jogo online. Abra o link no Chrome ou no Safari.'; return desenhar(); }
      else if (e.type !== 'unavailable-id') aviso = 'Sem conexão. Tentando de novo...';
      if (!ligado()) tentarDeNovo(2500);
      desenhar();
    });
    relogio = setInterval(vigiar, 2500);
  }
  function vigiar() {
    if (!conn) { if (!dono() && peer && !volta) tentarDeNovo(4000); return; }
    if (ultimo && Date.now() - ultimo > 9000) return perder();
    enviar({ t: 'ping' });
  }
  function perder() {
    aviso = 'A conexão caiu. Reconectando...';
    const c = conn; conn = null; ultimo = 0; minha = dele = null;
    if (c) c.close();
    if (!dono()) tentarDeNovo(1000);
    desenhar();
  }
  // dono: só aceita a primeira pessoa (e a mesma pessoa quando ela reconecta)
  function receber(c) {
    c.on('data', m => {
      if (c === conn) return tratar(m);
      if (!m || m.t !== 'ola' || typeof m.token !== 'string') return;
      if (sala().convidado && sala().convidado !== m.token) { c.send({ t: 'cheia' }); return; }
      sala().convidado = m.token;
      const velho = conn; conn = c; ultimo = Date.now(); aviso = '';
      if (velho) velho.close();
      sincronizar(); atualizar();
    });
    c.on('close', () => { if (c === conn) perder(); });
  }
  function usar(c) {
    conn = c;
    c.on('open', () => { if (c === conn) c.send({ t: 'ola', token: sala().token }); });
    c.on('data', m => { if (c === conn) tratar(m); });
    c.on('close', () => { if (c === conn) perder(); });
  }
  function sincronizar() {
    if (dono()) enviar({ t: 'estado', moves: S.moves, fim: S.fim && { res: S.fim.res, motivo: S.fim.motivo }, cor: -S.humano });
  }
  function zerar() {
    S.moves = []; S.fim = null; S.contado = false; S.virado = false;
    g = new Chess(); sans = []; sel = dica = null; fala = ''; minha = dele = null;
  }
  function cumprir(o) { // só o dono
    if (o === 'empate' && !S.fim) terminar('empate', 'acordo');
    if (o === 'revanche' && S.fim) { sala().partida++; const cor = -S.humano; zerar(); S.humano = cor; }
    minha = dele = null; sincronizar(); atualizar();
  }
  function tratar(m) {
    if (!m || typeof m !== 'object') return;
    const primeira = !ultimo; ultimo = Date.now();
    if (m.t === 'ping') return;
    if (m.t === 'cheia') { aviso = 'Essa sala já tem dois jogadores.'; fechar(); return desenhar(); }
    if (m.t === 'estado') {
      if (dono() || !Array.isArray(m.moves)) return;
      aviso = '';
      if (m.partida !== sala().partida) { sala().partida = m.partida; zerar(); }
      S.humano = m.cor === 1 ? 1 : -1;
      const n = S.moves.length, segue = m.moves.length === n + 1 && S.moves.every((u, i) => m.moves[i] === u);
      if (segue) { const x = g.find(m.moves[n]); if (x) { dele = minha = null; jogar(x); } }
      else if (m.moves.join() !== S.moves.join()) { S.moves = m.moves.slice(); sel = null; carregar(S); }
      if (!m.fim) S.fim = null;
      else if (!S.fim) terminar(m.fim.res, m.fim.motivo);
      if (primeira) minha = dele = null;
      return atualizar();
    }
    if (m.partida !== sala().partida) return sincronizar();
    if (m.t === 'lance' && dono()) {
      const x = !S.fim && g.turn === -S.humano && m.n === S.moves.length && g.find(m.u);
      if (x) jogar(x); else sincronizar();
    } else if (m.t === 'desistir' && dono() && !S.fim) {
      terminar(S.humano > 0 ? 'brancas' : 'pretas', 'desistencia'); sincronizar(); atualizar();
    } else if (m.t === 'pedido' && (m.o === 'empate' || m.o === 'revanche')) {
      if (minha === m.o && dono()) return cumprir(m.o);
      dele = m.o; desenhar();
    } else if (m.t === 'aceito' && dono() && minha === m.o) cumprir(m.o);
  }
  function pedir(o) {
    if (!ligado()) return;
    if (dele === o) { if (dono()) return cumprir(o); enviar({ t: 'aceito', o }); }
    else { minha = o; enviar({ t: 'pedido', o }); }
    desenhar();
  }

  /* ---------- tela ---------- */
  function desenharPainel() {
    const on = S.modo === 'online', s = sala();
    $('f-online').hidden = !on;
    if (!on) return;
    $('sem-sala').hidden = !!s; $('com-sala').hidden = !s;
    $('f-cor').hidden = !!s; $('b-novo').hidden = true;
    $('codigo-sala').textContent = s ? s.codigo : '';
    $('b-convite').hidden = !dono();
    $('rede').textContent = !s ? aviso : ligado() ? 'Adversário conectado.' : aviso || (dono() ? 'Envie o convite e deixe o jogo aberto.' : 'Conectando...');
    $('rede').classList.toggle('ok', ligado());
    $('b-empate').textContent = dele === 'empate' ? 'Aceitar empate' : minha === 'empate' ? 'Empate pedido' : 'Empate';
    $('b-revanche').hidden = !s || !S.fim;
    $('b-revanche').textContent = dele === 'revanche' ? 'Aceitar revanche' : minha === 'revanche' ? 'Revanche pedida' : 'Revanche';
    const p = S.placar.online || [0, 0, 0];
    $('sub').textContent = `Cada um no seu celular. Vitórias ${p[0]} · Empates ${p[1]} · Derrotas ${p[2]}`;
  }
  function entrar(codigo) {
    codigo = String(codigo).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (codigo.length !== 5) { aviso = 'O código tem 5 letras ou números.'; return desenhar(); }
    zerar(); aviso = '';
    S.sala = { codigo, papel: 'convidado', token: sorteio(16), partida: 0 };
    abrir(); atualizar();
  }
  function criar() {
    const c = document.querySelector('input[name=cor]:checked').value;
    zerar(); aviso = '';
    S.cor = c; S.humano = c === 'r' ? (Math.random() < .5 ? 1 : -1) : c === 'w' ? 1 : -1;
    S.sala = { codigo: sorteio(5), papel: 'dono', partida: 1, convidado: null };
    abrir(); atualizar();
  }
  function sair() { fechar(); zerar(); S.sala = null; aviso = ''; atualizar(); }

  function iniciar() {
    $('b-criar').onclick = criar;
    $('b-entrar').onclick = () => entrar($('codigo').value);
    $('codigo').onkeydown = e => { if (e.key === 'Enter') entrar(e.target.value); };
    $('b-sair').onclick = sair;
    $('b-revanche').onclick = () => pedir('revanche');
    $('b-convite').onclick = async e => {
      const b = e.currentTarget, url = location.origin + location.pathname + '?sala=' + sala().codigo;
      try {
        if (navigator.share) await navigator.share({ title: 'Xadrez', text: 'Vamos jogar? Sala ' + sala().codigo, url });
        else { await navigator.clipboard.writeText(url); b.textContent = 'Link copiado'; setTimeout(() => b.textContent = 'Enviar convite', 2000); }
      } catch (err) { if (err.name !== 'AbortError') aviso = 'Não deu para enviar. Passe o código ' + sala().codigo + '.'; desenhar(); }
    };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || S.modo !== 'online' || !sala()) return;
      if (!peer || peer.destroyed || (ultimo && Date.now() - ultimo > 9000)) abrir();
      else if (peer.disconnected) peer.reconnect();
    });
    const convite = new URLSearchParams(location.search).get('sala');
    if (convite) {
      history.replaceState(null, '', location.pathname);
      if (S.modo !== 'online') trocarModo('online');
      if (!sala() || sala().codigo !== convite.toUpperCase()) return entrar(convite);
    }
    if (S.modo === 'online' && sala()) abrir();
  }
  return {
    iniciar, desenharPainel, pedir, abrir, fechar, ligado,
    oferta: () => dele,
    aposLance(u, meu) { minha = dele = null; if (dono()) sincronizar(); else if (meu) enviar({ t: 'lance', u, n: S.moves.length - 1 }); },
    desistir() { if (dono()) { terminar(S.humano > 0 ? 'pretas' : 'brancas', 'desistencia'); sincronizar(); } else enviar({ t: 'desistir' }); }
  };
})();

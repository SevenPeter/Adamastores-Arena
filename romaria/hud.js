// HUD e menus, desenhados num canvas 2D por cima do jogo. Coordenadas virtuais com 270 de altura.

((R) => {
  'use strict';
  const { clamp } = R; let cv; let c; let W = 480; const H = 270; let s = 1; const HUD = R.hud = {}; const G = R.G; let btns = []; let sel = 0; let lastScene = ''; let taps = [];
  const GOLD = '#e0b04a'; const BONE = '#ead9ae'; const RED = '#b3161c'; const DIM = '#9a7f5e';

  HUD.init = (el) => { cv = el; c = cv.getContext('2d'); };
  const text = (t, x, y, size, col, al = 'left', font = 'Jersey', sh = true) => { c.font = `${size}px ${font}, serif`; c.textAlign = al; c.textBaseline = 'alphabetic'; if (sh) { c.fillStyle = 'rgba(8,2,4,.9)'; c.fillText(t, x + size / 16, y + size / 14); } c.fillStyle = col; c.fillText(t, x, y); };
  const wide = (t, x, y, size, col) => { const f = text; f(t, x, y, size, col, 'center', 'Jacquard'); };
  const frame = (x, y, w, h, hot) => { c.fillStyle = hot ? 'rgba(74,10,14,.92)' : 'rgba(14,6,9,.84)'; c.fillRect(x, y, w, h); c.fillStyle = hot ? GOLD : '#6b4a22'; c.fillRect(x, y, w, 1); c.fillRect(x, y + h - 1, w, 1); c.fillRect(x, y, 1, h); c.fillRect(x + w - 1, y, 1, h); for (const [a, b] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) { c.save(); c.translate(a, b); c.rotate(Math.PI / 4); c.fillRect(-2, -2, 4, 4); c.restore(); } };

  // ==================================================================== menus
  const lvl = (i) => R.LEVELS[i].name.toUpperCase();
  function menu() {
    const M = []; const cx = W / 2;
    if (G.scene === 'title') {
      const y = 148; if (G.reached > 0) M.push({ t: `CONTINUAR: ${lvl(G.reached)}`, a: () => G.play(G.reached) }); M.push({ t: G.reached > 0 ? 'COMEÇAR DO INÍCIO' : 'COMEÇAR', a: () => G.play(0) }); M.push({ t: `DIFICULDADE: ${R.DIFFS[G.diff].name}`, a: (d) => { G.diff = (G.diff + (d || 1) + 3) % 3; R.store.set('diff', G.diff); }, side: 1 });
      if (G.dev) { for (let i = 0; i < 3; i++) M.push({ t: `DEV: ${lvl(i)}`, a: () => G.play(i) }); M.push({ t: `DEV: FALHA A CADA ${G.fast ? '15 S' : '2 MIN'}`, a: () => { G.fast = !G.fast; }, side: 1 }); M.push({ t: `DEV: INVENCÍVEL ${G.god ? 'SIM' : 'NÃO'}`, a: () => { G.god = !G.god; }, side: 1 }); } M.push({ t: 'VOLTAR À GRUTA', a: () => { location.href = '../gruta/index.html'; } });
      const h = M.length > 6 ? 13 : 19; const y0 = M.length > 6 ? 126 : y; M.forEach((b, i) => { b.x = cx - 88; b.y = y0 + i * (h + 3); b.w = 176; b.h = h; });
    } else if (G.scene === 'play' && G.paused) { M.push({ t: 'CONTINUAR', a: G.resume }, { t: 'RECOMEÇAR O NÍVEL', a: () => { G.paused = false; G.retry(); } }, { t: `VELOCIDADE DA MIRA: ${R.input.sens.toFixed(1)}`, a: (d) => { R.input.sens = Math.round((R.input.sens + (d || 1) * 0.2) * 10) / 10; if (R.input.sens > 2.4) R.input.sens = 0.4; if (R.input.sens < 0.4) R.input.sens = 2.4; R.store.set('sens', R.input.sens); }, side: 1 }, { t: 'SAIR', a: G.toTitle }); M.forEach((b, i) => { b.x = cx - 88; b.y = 104 + i * 23; b.w = 176; b.h = 19; }); } else if (G.scene === 'dead' && G.sceneT > 0.7) { M.push({ t: 'LEVANTA-TE', a: G.retry }, { t: 'DESISTIR', a: G.toTitle }); M.forEach((b, i) => { b.x = cx - 88; b.y = 176 + i * 23; b.w = 176; b.h = 19; }); } else if (G.scene === 'clear' && G.sceneT > 0.7) { M.push({ t: 'SEGUIR CAMINHO', a: G.advance }); Object.assign(M[0], { x: cx - 88, y: 212, w: 176, h: 19 }); } else if (G.scene === 'end' && G.sceneT > 4.6) { M.push({ t: 'VOLTAR AO INÍCIO', a: G.toTitle }); Object.assign(M[0], { x: cx - 88, y: 226, w: 176, h: 19 }); }
    return M;
  }
  HUD.update = (I) => {
    s = innerHeight / H; W = innerWidth / s; const key = G.scene + G.paused; if (key !== lastScene) { lastScene = key; sel = 0; } btns = menu();
    if (G.scene === 'title') { if (/dev$/.test(R.input.typed)) { R.input.typed = ''; G.dev = !G.dev; R.audio.sfx('sino'); } for (const [, y] of I.clicks) if (y / s < 100) { taps.push(G.time); taps = taps.filter((t) => G.time - t < 3); if (taps.length >= 5) { taps = []; G.dev = !G.dev; R.audio.sfx('sino'); } } }
    if (!btns.length) return; const M = btns; sel = clamp(sel, 0, M.length - 1); const go = (b, d) => { R.audio.sfx('menu'); b.a(d); };
    if (R.input.hover && R.input.device === 'keys') { const [x, y] = [R.input.hover[0] / s, R.input.hover[1] / s]; M.forEach((b, i) => { if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) { if (sel !== i) R.audio.sfx('menu'); sel = i; } }); R.input.hover = null; }
    for (const p of I.clicks) for (const b of M) if (p[0] / s > b.x && p[0] / s < b.x + b.w && p[1] / s > b.y && p[1] / s < b.y + b.h) { go(b); return; }
    if (I.up) { sel = (sel + M.length - 1) % M.length; R.audio.sfx('menu'); } if (I.down) { sel = (sel + 1) % M.length; R.audio.sfx('menu'); } if ((I.left || I.right) && M[sel].side) { go(M[sel], I.left ? -1 : 1); return; } if (I.ok) go(M[sel]); else if (I.back && G.scene === 'play' && G.paused) G.resume();
  };
  const drawBtns = () => btns.forEach((b, i) => { frame(b.x, b.y, b.w, b.h, i === sel); text(b.t, b.x + b.w / 2, b.y + b.h / 2 + 4.5 - (b.h < 16 ? 1 : 0), b.h < 16 ? 11 : 14, i === sel ? '#fff0c0' : BONE, 'center'); });

  // ==================================================================== jogo
  function bloodOnScreen() { if (!G.decalCv) return; for (const b of G.blood) { const q = b.q; c.globalAlpha = clamp(b.t / 1.2, 0, 1) * 0.85; c.drawImage(G.decalCv, (q % 4) * 64, (q >> 2) * 64, 64, 64, b.x * W - b.s / 2, b.y * H - b.s / 2 + (3 - Math.min(3, b.t)) * 5, b.s, b.s); } c.globalAlpha = 1; }
  const liquid = (x, y, w, h, k, col, top) => { frame(x, y, w, h); const n = Math.max(0, Math.round((h - 4) * clamp(k, 0, 1))); c.fillStyle = col; c.fillRect(x + 2, y + h - 2 - n, w - 4, n); c.fillStyle = top; for (let i = 0; i < w - 4; i++) c.fillRect(x + 2 + i, y + h - 2 - n + Math.sin(G.time * 5 + i * 0.6) * 0.8, 1, 1.4); c.fillStyle = 'rgba(255,230,190,.16)'; c.fillRect(x + 3, y + 2, 2, h - 4); };
  function gameHud() {
    const P = G.P; const w = R.WEAPONS[P.w]; const by = H - 8; bloodOnScreen();
    // mira
    const sp = 4 + P.kick * 7 + (P.bobA || 0) * 1.5; c.fillStyle = 'rgba(240,215,160,.92)'; for (const [x, y, a, b] of [[-0.5, -sp - 4, 1, 4], [-0.5, sp, 1, 4], [-sp - 4, -0.5, 4, 1], [sp, -0.5, 4, 1]]) c.fillRect(W / 2 + x, H / 2 + y, a, b); c.fillRect(W / 2 - 0.5, H / 2 - 0.5, 1, 1);
    if (P.hitDir) { c.save(); c.translate(W / 2, H / 2); c.rotate(-P.hitDir.a); c.globalAlpha = clamp(P.hitDir.t * 1.5, 0, 0.9); c.fillStyle = RED; c.beginPath(); c.moveTo(-13, -50); c.quadraticCurveTo(0, -60, 13, -50); c.lineTo(0, -53); c.fill(); c.restore(); c.globalAlpha = 1; }
    // máscara
    const lv = clamp(4 - Math.floor(P.hp / 21), 0, 4); const m = G.masks[`${P.dead ? 4 : lv}|${P.mood ? 0 : Math.abs(P.look) > 0.4 ? Math.sign(P.look) : Math.sin(G.time * 0.9) > 0.86 ? 1 : Math.sin(G.time * 0.7) < -0.88 ? -1 : 0}|${P.mood}`]; const mx = 10; frame(mx, by - 52, 47, 52); c.save(); c.beginPath(); c.rect(mx + 1, by - 51, 45, 50); c.clip(); if (m) c.drawImage(m, mx - 2, by - 53); c.restore();
    liquid(mx + 51, by - 52, 13, 52, P.hp / 100, '#8a0c14', '#e0523a'); text(Math.ceil(P.hp), mx + 70, by - 20, 32, P.hp < 30 && Math.sin(G.time * 9) > 0 ? '#ff6a4a' : BONE, 'left', 'Jacquard'); text('SANGUE', mx + 70, by - 9, 11, DIM); if (P.habit > 0) { text(`HÁBITO ${Math.ceil(P.habit)}`, mx + 70, by, 11, '#9aa0a8'); }
    // munição e armas
    const a = w.ammo; const rx = W - 10; text(a ? P.ammo[a] : '∞', rx, by - 20, a ? 32 : 26, a && P.ammo[a] < 5 ? '#ff6a4a' : BONE, 'right', a ? 'Jacquard' : 'Jersey'); text(w.name.toUpperCase(), rx, by - 9, 11, DIM, 'right'); R.WEAPONS.forEach((q, i) => { const x = rx - 55 + i * 14; frame(x, by - 5, 12, 8, i === P.w); text(i + 1, x + 6, by + 1.6, 9, P.weapons[i] ? i === P.w ? '#fff0c0' : GOLD : '#3a2a20', 'center', 'Jersey', false); });
    let kx = mx + 118; for (const [k, id] of [['R', 'keyr'], ['G', 'keyg']]) if (P.keys[k]) { const i = G.atlas.g[id].cv; c.drawImage(i, kx, by - 34, i.width * 0.55, i.height * 0.55); kx += 22; }
    text(`${G.souls} ALMAS`, W - 10 - (R.input.touch ? 34 : 0), 14, 12, BONE, 'right'); text(G.L.def.name.toUpperCase(), 10, 14, 12, DIM);
    if (P.dashCd > 0) { c.fillStyle = 'rgba(14,6,9,.7)'; c.fillRect(W / 2 - 12, H / 2 + 20, 24, 2); c.fillStyle = GOLD; c.fillRect(W / 2 - 12, H / 2 + 20, 24 * (1 - P.dashCd / 0.95), 2); }
    if (G.boss && G.boss.hp > 0) { const b = G.boss; const bw = Math.min(300, W - 120); wide('O Prior Esfolado', W / 2, 24, 18, BONE); frame(W / 2 - bw / 2, 29, bw, 8); c.fillStyle = '#8a0c14'; c.fillRect(W / 2 - bw / 2 + 2, 31, (bw - 4) * clamp(b.hp / b.max, 0, 1), 4); c.fillStyle = GOLD; for (const k of [0.33, 0.66]) c.fillRect(W / 2 - bw / 2 + bw * k, 28, 1, 10); }
    if (G.msg) { c.globalAlpha = clamp(G.msg.s * 2.5, 0, 1); text(G.msg.t, W / 2, 74, 16, GOLD, 'center'); c.globalAlpha = 1; }
    // comandos no início do primeiro nível
    if (G.levelN === 0 && G.levelT < 9 && !P.dead) { c.globalAlpha = clamp(9 - G.levelT, 0, 1) * clamp(G.levelT, 0, 1); const d = R.input.device; text(d === 'pad' ? 'ANALÓGICOS: ANDAR E OLHAR · RT: DISPARAR · LT: ESQUIVA · Y: TROCAR DE ARMA' : d === 'touch' ? 'DEDO ESQUERDO ANDA · DEDO DIREITO OLHA' : 'WASD: ANDAR · RATO: OLHAR E DISPARAR · SHIFT: ESQUIVA · 1-4: ARMAS', W / 2, 196, 13, BONE, 'center'); c.globalAlpha = 1; }
    if (R.input.touch) touchUi(); else R.input.rects = {};
  }
  function touchUi() { const r = {}; const put = (k, x, y, q, label, hot) => { r[k] = [x * s, y * s, q * 1.15 * s]; c.globalAlpha = 0.72; c.beginPath(); c.arc(x, y, q, 0, 7); c.fillStyle = hot ? 'rgba(120,12,18,.6)' : 'rgba(20,8,11,.55)'; c.fill(); c.strokeStyle = GOLD; c.lineWidth = 1.2; c.stroke(); text(label, x, y + 4, 12, BONE, 'center'); c.globalAlpha = 1; }; put('fire', W - 56, H - 86, 25, 'FOGO', true); put('dash', W - 108, H - 62, 16, 'ESQ.'); put('swap', W - 104, H - 108, 14, 'ARMA'); put('pause', W - 18, 16, 10, 'II'); R.input.rects = r; const st = R.input.stick(); if (st) { c.globalAlpha = 0.5; c.strokeStyle = GOLD; c.lineWidth = 1.5; c.beginPath(); c.arc(st.x0 / s, st.y0 / s, 32, 0, 7); c.stroke(); const dx = (st.x - st.x0) / s; const dy = (st.y - st.y0) / s; const l = Math.max(1, Math.hypot(dx, dy) / 32); c.fillStyle = GOLD; c.beginPath(); c.arc(st.x0 / s + dx / l, st.y0 / s + dy / l, 12, 0, 7); c.fill(); c.globalAlpha = 1; } }

  const shade = (a) => { c.fillStyle = `rgba(6,1,3,${a})`; c.fillRect(0, 0, W, H); };
  const title = (t, y, size) => { const g = c.createLinearGradient(0, y - size * 0.7, 0, y); g.addColorStop(0, '#fff0b8'); g.addColorStop(0.5, '#d49a34'); g.addColorStop(1, '#7a2414'); c.font = `${size}px Jacquard, serif`; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = '#0a0204'; for (const [x, q] of [[-1.5, 0], [1.5, 0], [0, 1.5], [0, -1.5], [2, 3]]) c.fillText(t, W / 2 + x, y + q); c.fillStyle = g; c.fillText(t, W / 2, y); };
  const time = (t) => `${(t / 60) | 0}:${String((t % 60) | 0).padStart(2, '0')}`;

  HUD.draw = () => {
    s = innerHeight / H; W = innerWidth / s; const dpr = Math.min(2, devicePixelRatio || 1); const pw = Math.round(innerWidth * dpr); const ph = Math.round(innerHeight * dpr); if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; } c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, pw, ph); const g = G.glitch || { seq: -1 };
    if (g.seq >= 0 && g.phase === 'real') { if (G.scene === 'end') { c.setTransform(s * dpr, 0, 0, s * dpr, 0, 0); endScene(true); } return; } // na realidade não há HUD
    c.setTransform(s * dpr, 0, 0, s * dpr, 0, 0); c.imageSmoothingEnabled = false; if (g.seq >= 0) c.translate(Math.sin(g.seed * 31) * 14 * g.amt, Math.sin(g.seed * 17) * 5 * g.amt);
    if (G.scene === 'nogl') { shade(1); text('ESTE BROWSER NÃO TEM WEBGL2', W / 2, 130, 18, BONE, 'center'); return; }
    if (G.scene === 'load') { shade(1); title('Romaria', 128, 64); frame(W / 2 - 90, 150, 180, 9); c.fillStyle = '#8a0c14'; c.fillRect(W / 2 - 88, 152, 176 * G.load, 5); text('A ACENDER AS VELAS', W / 2, 176, 12, DIM, 'center'); return; }
    if (G.scene === 'title') { const v = c.createLinearGradient(0, 0, 0, H); v.addColorStop(0, 'rgba(6,1,3,.5)'); v.addColorStop(0.45, 'rgba(6,1,3,.12)'); v.addColorStop(1, 'rgba(6,1,3,.8)'); c.fillStyle = v; c.fillRect(0, 0, W, H); title('Romaria', 92, 84); text('NEM TODOS OS SANTOS SÃO DE PEDRA', W / 2, 112, 13, BONE, 'center'); drawBtns(); const b = +R.store.get('best', 0); if (b) text(`RECORDE ${b}`, 10, 14, 12, DIM); if (innerWidth < innerHeight) text('RODA O TELEMÓVEL PARA A HORIZONTAL', W / 2, 262, 10, GOLD, 'center'); return; }
    if (G.scene === 'intro') { const t = G.sceneT; shade(clamp(2.7 - t, 0, 1)); c.globalAlpha = clamp(t * 2, 0, 1) * clamp((2.6 - t) * 2, 0, 1); title(G.L.def.name, 134, 58); text(G.L.def.sub.toUpperCase(), W / 2, 158, 14, BONE, 'center'); c.globalAlpha = 1; return; }
    if (G.scene === 'play') { gameHud(); if (G.paused) { shade(0.72); title('Pausa', 82, 46); drawBtns(); text(R.input.device === 'pad' ? 'RT DISPARA · LT OU A ESQUIVA · X/Y TROCA DE ARMA · ☰ PAUSA' : R.input.touch ? 'DEDO ESQUERDO ANDA · DEDO DIREITO OLHA · FOGO, ESQUIVA E ARMA À DIREITA' : 'WASD ANDA · RATO OLHA E DISPARA · SHIFT ESQUIVA · RODA OU 1-4 ARMAS · M SOM', W / 2, 226, 12, DIM, 'center'); } return; }
    if (G.scene === 'dead') { bloodOnScreen(); shade(clamp(G.sceneT, 0, 0.72)); title('Tombaste', 118, 66); text(`${G.souls} ALMAS CONTIGO`, W / 2, 144, 14, BONE, 'center'); drawBtns(); return; }
    if (G.scene === 'clear') { shade(clamp(G.sceneT * 1.5, 0, 0.8)); title(G.L.def.name, 92, 52); [['ALMAS', `${G.kills} / ${G.total}`], ['TEMPO', time(G.levelT)], ['PONTOS', G.score]].forEach(([a, b], i) => { if (G.sceneT < 0.4 + i * 0.3) return; text(a, W / 2 - 80, 132 + i * 24, 16, DIM); text(b, W / 2 + 80, 134 + i * 24, 24, BONE, 'right', 'Jacquard'); }); drawBtns(); return; }
    if (G.scene === 'end') { shade(clamp(G.sceneT * 1.2, 0, 0.9)); endScene(false); }
  };
  /** Fim: a contagem falha uma vez e, por um instante, a palavra é outra. */
  function endScene() { const t = G.sceneT; const slip = t > 3.1 && t < 3.6; if (slip) { c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#f2f2ef'; c.fillRect(0, 0, cv.width, cv.height); const k = cv.height / H; c.setTransform(k, 0, 0, k, 0, 0); c.fillStyle = '#222'; c.font = '400 20px Arial, Helvetica, sans-serif'; c.textAlign = 'center'; c.fillText(`${G.souls} pessoas`, W / 2, 140); if (!G.slipped) { G.slipped = true; R.audio.sfx('falha'); } return; } if (t < 3) G.slipped = false; title('Fim da Romaria', 96, 58); text(`${G.souls} ALMAS`, W / 2, 142, 30, BONE, 'center', 'Jacquard'); text(`${G.score} PONTOS · ${time(G.runT)}`, W / 2, 168, 14, DIM, 'center'); drawBtns(); }
  R.input.sens = clamp(+R.store.get('sens', 1) || 1, 0.4, 2.4);
})(window.ROMARIA);

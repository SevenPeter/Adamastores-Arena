// Comandos: rato e teclado, comando Xbox (Gamepad API) e ecrã tátil.
// poll(dt) devolve sempre o mesmo formato, venha de onde vier.

((R) => {
  'use strict';
  const { clamp } = R;
  const I = R.input = { device: 'keys', touch: false, clicks: [], sens: 1, rects: {}, typed: '' };
  const keys = {}; let tapped = new Set(); let mdx = 0; let mdy = 0; let mouseDown = false; let wheel = 0; let canvas; let prevPad = {}; const T = { move: null, look: null, dx: 0, dy: 0, held: new Set(), taps: new Set() };

  I.init = (cv) => {
    canvas = cv;
    addEventListener('keydown', (e) => { R.audio.unlock(); if (!e.repeat) tapped.add(e.code); keys[e.code] = true; I.device = 'keys'; if (e.key.length === 1) I.typed = (I.typed + e.key.toLowerCase()).slice(-8); if (/^(Arrow|Space|Tab|F1$)/.test(e.code)) e.preventDefault(); });
    addEventListener('keyup', (e) => { keys[e.code] = false; });
    addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouseDown = false; });
    addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas) { mdx += clamp(e.movementX, -300, 300); mdy += clamp(e.movementY, -300, 300); } else I.hover = [e.clientX, e.clientY]; if (Math.abs(e.movementX) > 1 && !I.touch) I.device = 'keys'; });
    canvas.addEventListener('mousedown', (e) => { R.audio.unlock(); if (I.touch) return; I.device = 'keys'; if (e.button === 0) { mouseDown = true; I.clicks.push([e.clientX, e.clientY]); } if (e.button === 2) tapped.add('Mouse2'); });
    addEventListener('mouseup', () => { mouseDown = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => { wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== canvas) { mouseDown = false; if (I.locked) I.lostLock = true; } I.locked = document.pointerLockElement === canvas; });
    const pt = (t) => [t.clientX, t.clientY]; const inside = (p, r) => r && Math.hypot(p[0] - r[0], p[1] - r[1]) < r[2];
    const start = (e) => { e.preventDefault(); R.audio.unlock(); I.touch = true; I.device = 'touch'; for (const t of e.changedTouches) { const p = pt(t); I.clicks.push(p); if (!I.playing) continue; let b = null; for (const k in I.rects) if (inside(p, I.rects[k])) b = k; if (b) { T.taps.add(b); if (b === 'fire') { T.held.add('fire'); T.look = { id: t.identifier, x: p[0], y: p[1], fire: true }; } } else if (p[0] < innerWidth * 0.45) { if (!T.move) T.move = { id: t.identifier, x0: p[0], y0: p[1], x: p[0], y: p[1] }; } else if (!T.look) T.look = { id: t.identifier, x: p[0], y: p[1] }; } };
    const move = (e) => { e.preventDefault(); for (const t of e.changedTouches) { const p = pt(t); if (T.move && T.move.id === t.identifier) { T.move.x = p[0]; T.move.y = p[1]; } if (T.look && T.look.id === t.identifier) { T.dx += p[0] - T.look.x; T.dy += p[1] - T.look.y; T.look.x = p[0]; T.look.y = p[1]; } } };
    const end = (e) => { e.preventDefault(); for (const t of e.changedTouches) { if (T.move && T.move.id === t.identifier) T.move = null; if (T.look && T.look.id === t.identifier) { if (T.look.fire) T.held.delete('fire'); T.look = null; } } };
    canvas.addEventListener('touchstart', start, { passive: false }); canvas.addEventListener('touchmove', move, { passive: false }); canvas.addEventListener('touchend', end, { passive: false }); canvas.addEventListener('touchcancel', end, { passive: false });
  };
  I.lock = () => { if (!I.touch && I.device === 'keys') { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* sem bloqueio do rato */ } } };
  I.unlock = () => { I.locked = false; if (document.pointerLockElement) document.exitPointerLock(); };
  I.stick = () => T.move;
  I.rumble = (m, ms) => { if (I.device !== 'pad') return; for (const g of navigator.getGamepads ? navigator.getGamepads() : []) try { g?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: m, weakMagnitude: m * 0.7 }); } catch (e) { /* sem vibração */ } };

  I.poll = (dt) => {
    const o = { mx: 0, mz: 0, yaw: 0, pitch: 0, fire: false, firePress: false, dash: false, next: 0, slot: 0, pause: false, ok: false, back: false, up: false, down: false, left: false, right: false, glitch: false, clicks: I.clicks };
    const t = tapped; tapped = new Set(); I.clicks = []; const k = (...c) => c.some((q) => keys[q] || t.has(q)); const p = (...c) => c.some((q) => t.has(q));
    o.mx = (k('KeyD') ? 1 : 0) - (k('KeyA') ? 1 : 0); o.mz = (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0);
    o.yaw = -mdx * 0.0023 * I.sens + ((k('ArrowLeft') ? 1 : 0) - (k('ArrowRight') ? 1 : 0)) * dt * 2.6; o.pitch = -mdy * 0.0021 * I.sens; mdx = mdy = 0;
    o.fire = mouseDown && I.locked || k('ControlLeft', 'ControlRight', 'KeyF'); o.dash = p('ShiftLeft', 'ShiftRight', 'Space', 'Mouse2'); o.next = wheel || (p('KeyE') ? 1 : 0) - (p('KeyQ') ? 1 : 0); wheel = 0;
    for (let i = 1; i < 5; i++) if (p('Digit' + i)) o.slot = i; o.pause = p('Escape', 'KeyP'); o.ok = p('Enter', 'NumpadEnter', 'Space'); o.back = p('Escape', 'Backspace'); o.up = p('ArrowUp', 'KeyW'); o.down = p('ArrowDown', 'KeyS'); o.left = p('ArrowLeft', 'KeyA'); o.right = p('ArrowRight', 'KeyD'); o.glitch = p('KeyG'); o.mute = p('KeyM');
    // comando Xbox: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 9 Menu, 12-15 cruz
    const now = {}; const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const g of pads) {
      if (!g || !g.connected) continue; const b = (i) => !!g.buttons[i] && (g.buttons[i].pressed || g.buttons[i].value > 0.4); const dz = (v) => (Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82); const ax = g.axes.map((v) => dz(v || 0));
      for (let i = 0; i < 16; i++) if (b(i)) now[i] = 1; if (Object.keys(now).length || ax.some((v) => Math.abs(v) > 0.25)) I.device = 'pad'; const ed = (i) => now[i] && !prevPad[i];
      o.mx += ax[0] || 0; o.mz -= ax[1] || 0; const c = (v) => Math.sign(v) * Math.abs(v) ** 1.7; o.yaw -= c(ax[2] || 0) * dt * 3.7 * (I.slow || 1) * I.sens; o.pitch -= c(ax[3] || 0) * dt * 2.2 * (I.slow || 1) * I.sens;
      o.fire = o.fire || b(7) || b(5); o.dash = o.dash || ed(6) || ed(4) || ed(0); if (ed(3) || ed(15)) o.next = 1; if (ed(2) || ed(14)) o.next = -1; o.pause = o.pause || ed(9); o.ok = o.ok || ed(0) || ed(9); o.back = o.back || ed(1); o.up = o.up || ed(12); o.down = o.down || ed(13); o.left = o.left || ed(14); o.right = o.right || ed(15);
      const ay = ax[1] || 0; if (ay < -0.5) now.su = 1; if (ay > 0.5) now.sd = 1; const xx = ax[0] || 0; if (xx < -0.5) now.sl = 1; if (xx > 0.5) now.sr = 1; o.up = o.up || ed('su'); o.down = o.down || ed('sd'); o.left = o.left || ed('sl'); o.right = o.right || ed('sr');
      if (Object.keys(now).length) R.audio.unlock();
    }
    prevPad = now;
    if (I.touch) {
      if (T.move) { const R0 = Math.min(innerWidth, innerHeight) * 0.13; let x = (T.move.x - T.move.x0) / R0; let y = (T.move.y - T.move.y0) / R0; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; if (l > 1.6) { T.move.x0 = T.move.x - x * R0 * 1.6; T.move.y0 = T.move.y - y * R0 * 1.6; } } o.mx += x; o.mz -= y; }
      const s = 3.3 / innerHeight; o.yaw -= T.dx * s * (I.slow || 1) * I.sens; o.pitch -= T.dy * s * 0.7 * I.sens; T.dx = T.dy = 0; o.fire = o.fire || T.held.has('fire') || T.taps.has('fire'); o.dash = o.dash || T.taps.has('dash'); if (T.taps.has('swap')) o.next = 1; o.pause = o.pause || T.taps.has('pause'); T.taps.clear();
    }
    const l = Math.hypot(o.mx, o.mz); if (l > 1) { o.mx /= l; o.mz /= l; } return o;
  };
})(window.ROMARIA);

/* Pemutar Scratch 3 mini: menjalankan blok proyek "Kuis Tata Surya" persis seperti aslinya. */
(() => {
'use strict';
const P = window.PROJECT, W = 480, H = 360, K = 2;
const cv = document.getElementById('stage'), ctx = cv.getContext('2d');
cv.width = W * K; cv.height = H * K;
const overlay = document.getElementById('overlay'), ovText = document.getElementById('ovText');

/* ---------- util ---------- */
const N = v => { const n = Number(v); return isNaN(n) ? 0 : n; };
const B = v => typeof v === 'string' ? !(v === '' || v === '0' || v.toLowerCase() === 'false') : !!v;
const cmp = (a, b) => {
  const x = Number(a), y = Number(b);
  if (a === '' || b === '' || isNaN(x) || isNaN(y)) { const s = String(a).toLowerCase(), t = String(b).toLowerCase(); return s < t ? -1 : s > t ? 1 : 0; }
  return x - y;
};
const MENUS = new Set(['looks_costume', 'looks_backdrops', 'sound_sounds_menu', 'sensing_touchingobjectmenu', 'control_create_clone_of_menu']);

/* ---------- aset ---------- */
const imgs = {}, loads = [];
P.targets.forEach(d => d.costumes.forEach(c => {
  if (imgs[c.md5ext]) return;
  const im = new Image(); imgs[c.md5ext] = im;
  loads.push(new Promise(r => { im.onload = im.onerror = r; }));
  im.src = 'assets/' + c.md5ext;
}));
const hitCache = {};
function alphaAt(c, px, py) {
  const im = imgs[c.md5ext];
  if (px < 0 || py < 0 || px >= im.width || py >= im.height) return false;
  try {
    let h = hitCache[c.md5ext];
    if (!h) {
      const cc = document.createElement('canvas'); cc.width = im.width; cc.height = im.height;
      const x = cc.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
      h = hitCache[c.md5ext] = x.getImageData(0, 0, im.width, im.height);
    }
    return h.data[((py | 0) * im.width + (px | 0)) * 4 + 3] > 0;
  } catch (e) { return true; } // file:// -> pakai kotak pembatas
}

/* ---------- target (stage / sprite / clone) ---------- */
const targets = []; let stage;
function mk(d) {
  const t = { d, name: d.name, isStage: d.isStage, blocks: d.blocks, x: d.x || 0, y: d.y || 0, size: d.size ?? 100,
    dir: d.direction ?? 90, visible: d.isStage ? true : d.visible, cos: d.currentCostume, ghost: 0, bright: 0, pitch: 0,
    say: null, rot: d.rotationStyle || 'all around', vars: {}, lists: {}, snd: {}, clone: false };
  for (const id in d.variables) t.vars[id] = d.variables[id][1];
  for (const id in d.lists) t.lists[id] = d.lists[id][1].slice();
  t.hats = [];
  for (const id in d.blocks) { const b = d.blocks[id]; if (b && b.topLevel && b.opcode.startsWith('event_when') || b && b.opcode === 'control_start_as_clone') t.hats.push(id); }
  return t;
}
const order = P.targets.slice().sort((a, b) => a.layerOrder - b.layerOrder);
order.forEach(d => { const t = mk(d); targets.push(t); if (d.isStage) stage = t; });
const nameOf = {}; P.targets.forEach(d => d.variables && Object.entries(d.variables).forEach(([id, v]) => nameOf[id] = v[0]));
const mons = {}; P.monitors.forEach(m => { mons[m.id] = m; m.visible = false; });

const hv = (t, id) => (id in t.vars) ? t.vars : stage.vars;
const hl = (t, id) => (id in t.lists) ? t.lists : stage.lists;

/* ---------- evaluasi reporter ---------- */
function evi(t, i) {
  let v = i[1];
  if (v == null && i[2]) v = i[2];
  if (Array.isArray(v)) {
    if (v[0] === 12) return hv(t, v[2])[v[2]];
    if (v[0] === 13) return hl(t, v[2])[v[2]].join(' ');
    return v[1];
  }
  if (v == null) return '';
  return rep(t, t.blocks[v]);
}
const ev = (t, b, n) => b.inputs[n] ? evi(t, b.inputs[n]) : '';
const fld = (b, n) => b.fields[n][0];
function rep(t, b) {
  const o = b.opcode;
  if (MENUS.has(o)) return Object.values(b.fields)[0][0];
  const a = n => ev(t, b, n);
  switch (o) {
    case 'data_variable': return hv(t, b.fields.VARIABLE[1])[b.fields.VARIABLE[1]];
    case 'data_itemoflist': {
      const L = hl(t, b.fields.LIST[1])[b.fields.LIST[1]], i = a('INDEX');
      const k = i === 'last' ? L.length : Math.floor(N(i));
      return k >= 1 && k <= L.length ? L[k - 1] : '';
    }
    case 'data_lengthoflist': return hl(t, b.fields.LIST[1])[b.fields.LIST[1]].length;
    case 'operator_add': return N(a('NUM1')) + N(a('NUM2'));
    case 'operator_subtract': return N(a('NUM1')) - N(a('NUM2'));
    case 'operator_multiply': return N(a('NUM1')) * N(a('NUM2'));
    case 'operator_divide': return N(a('NUM1')) / N(a('NUM2'));
    case 'operator_join': return String(a('STRING1')) + String(a('STRING2'));
    case 'operator_equals': return cmp(a('OPERAND1'), a('OPERAND2')) === 0;
    case 'operator_gt': return cmp(a('OPERAND1'), a('OPERAND2')) > 0;
    case 'operator_lt': return cmp(a('OPERAND1'), a('OPERAND2')) < 0;
    case 'operator_and': return B(a('OPERAND1')) && B(a('OPERAND2'));
    case 'operator_or': return B(a('OPERAND1')) || B(a('OPERAND2'));
    case 'operator_not': return !B(a('OPERAND'));
    case 'operator_random': {
      let f = N(a('FROM')), s = N(a('TO')); if (f > s) [f, s] = [s, f];
      const fl = String(a('FROM')).includes('.') || String(a('TO')).includes('.');
      return fl ? f + Math.random() * (s - f) : f + Math.floor(Math.random() * (s - f + 1));
    }
    case 'operator_mathop': {
      const x = N(a('NUM')), r = Math.PI / 180;
      return ({ abs: Math.abs(x), floor: Math.floor(x), ceiling: Math.ceil(x), sqrt: Math.sqrt(x), sin: Math.sin(x * r), cos: Math.cos(x * r),
        tan: Math.tan(x * r), round: Math.round(x) })[fld(b, 'OPERATOR')] ?? x;
    }
    case 'motion_xposition': return t.x;
    case 'motion_yposition': return t.y;
    case 'sensing_mousedown': return mouse.down;
    case 'sensing_mousex': return Math.round(mouse.x);
    case 'sensing_mousey': return Math.round(mouse.y);
    case 'sensing_touchingobject': return a('TOUCHINGOBJECTMENU') === '_mouse_' && touching(t, mouse.x, mouse.y);
    case 'looks_costumenumbername': return t.cos + 1;
  }
  console.warn('reporter belum didukung:', o); return '';
}

/* ---------- geometri ---------- */
function xf(t) {
  const c = t.d.costumes[t.cos], res = c.bitmapResolution || 1, s = t.size / 100 / res;
  let ang = 0, flip = 1;
  if (t.rot === 'all around') ang = (t.dir - 90) * Math.PI / 180; else if (t.rot === 'left-right' && t.dir < 0) flip = -1;
  return { c, s, ang, flip };
}
function touching(t, mx, my) {
  if (!t.visible || t.isStage) return false;
  const { c, s, ang, flip } = xf(t), dx = mx - t.x, py = -(my - t.y);
  const lx = (dx * Math.cos(ang) + py * Math.sin(ang)) * flip, ly = -dx * Math.sin(ang) + py * Math.cos(ang);
  return alphaAt(c, c.rotationCenterX + lx / s, c.rotationCenterY + ly / s);
}

/* ---------- audio ---------- */
const playing = new Set();
function playSound(t, name) {
  const s = t.d.sounds.find(x => x.name === name); if (!s) return null;
  if (t.snd[name]) { try { t.snd[name].pause(); } catch (e) {} playing.delete(t.snd[name]); }
  const a = new Audio('assets/' + s.md5ext);
  a.playbackRate = Math.pow(2, t.pitch / 120); a.preservesPitch = false; a.mozPreservesPitch = false;
  t.snd[name] = a; playing.add(a);
  a.addEventListener('ended', () => playing.delete(a));
  a.play().catch(() => { a._fail = true; });
  return a;
}
const stopSounds = () => { playing.forEach(a => { try { a.pause(); } catch (e) {} }); playing.clear(); };

/* ---------- thread & eksekusi blok ---------- */
let threads = [], redraw = false, clones = 0;
const sleep = ms => { const e = performance.now() + ms; return () => performance.now() < e; };
function startThread(t, id) {
  threads.forEach(th => { if (th.t === t && th.hat === id) th.dead = true; });
  const th = { t, hat: id, dead: false };
  th.gen = stack(t, t.blocks[id].next, th); threads.push(th);
}
function fire(pred) { targets.slice().forEach(t => t.hats.forEach(id => { if (pred(t.blocks[id], t)) startThread(t, id); })); }
const broadcast = name => fire(b => b.opcode === 'event_whenbroadcastreceived' && String(fld(b, 'BROADCAST_OPTION')).toLowerCase() === String(name).toLowerCase());
const removeTarget = t => { const i = targets.indexOf(t); if (i >= 0) targets.splice(i, 1); threads.forEach(th => { if (th.t === t) th.dead = true; }); if (t.clone) clones--; };
function cloneOf(t) {
  if (clones >= 300 || t.isStage) return;
  const c = Object.assign({}, t, { vars: Object.assign({}, t.vars), lists: {}, snd: {}, clone: true, say: null });
  for (const k in t.lists) c.lists[k] = t.lists[k].slice();
  clones++; targets.splice(Math.max(1, targets.indexOf(t)), 0, c);
  c.hats.forEach(id => { if (c.blocks[id].opcode === 'control_start_as_clone') startThread(c, id); });
}

function* stack(t, id, th) {
  while (id) {
    if (th.dead) return 'x';
    const b = t.blocks[id], o = b.opcode, a = n => ev(t, b, n);
    switch (o) {
      /* kontrol */
      case 'control_wait': { const ok = sleep(N(a('DURATION')) * 1000); yield; while (ok()) yield; break; }
      case 'control_repeat': {
        const n = Math.round(N(a('TIMES'))), s = b.inputs.SUBSTACK && b.inputs.SUBSTACK[1];
        for (let i = 0; i < n; i++) { if (th.dead) return 'x'; const r = yield* stack(t, s, th); if (r) return r; if (redraw) yield; }
        break;
      }
      case 'control_forever': {
        const s = b.inputs.SUBSTACK && b.inputs.SUBSTACK[1];
        for (;;) { if (th.dead) return 'x'; const r = yield* stack(t, s, th); if (r) return r; yield; }
      }
      case 'control_repeat_until': {
        const s = b.inputs.SUBSTACK && b.inputs.SUBSTACK[1];
        while (!B(a('CONDITION'))) { if (th.dead) return 'x'; const r = yield* stack(t, s, th); if (r) return r; yield; }
        break;
      }
      case 'control_if': if (B(a('CONDITION'))) { const s = b.inputs.SUBSTACK; if (s) { const r = yield* stack(t, s[1], th); if (r) return r; } } break;
      case 'control_if_else': {
        const s = B(a('CONDITION')) ? b.inputs.SUBSTACK : b.inputs.SUBSTACK2;
        if (s) { const r = yield* stack(t, s[1], th); if (r) return r; } break;
      }
      case 'control_stop': {
        const m = fld(b, 'STOP_OPTION');
        if (m === 'all') { stopAll(); return 'x'; }
        if (m === 'this script') return 'x';
        threads.forEach(x => { if (x.t === t && x !== th) x.dead = true; }); break;
      }
      case 'control_create_clone_of': { const w = a('CLONE_OPTION'); cloneOf(w === '_myself_' ? t : targets.find(x => x.name === w && !x.clone)); break; }
      case 'control_delete_this_clone': if (t.clone) { removeTarget(t); return 'x'; } break;
      /* event */
      case 'event_broadcast': broadcast(a('BROADCAST_INPUT')); break;
      /* data */
      case 'data_setvariableto': { const i = b.fields.VARIABLE[1]; hv(t, i)[i] = a('VALUE'); break; }
      case 'data_changevariableby': { const i = b.fields.VARIABLE[1], h = hv(t, i); h[i] = N(h[i]) + N(a('VALUE')); break; }
      case 'data_showvariable': case 'data_hidevariable': { const m = mons[b.fields.VARIABLE[1]]; if (m) m.visible = o === 'data_showvariable'; break; }
      case 'data_addtolist': { const i = b.fields.LIST[1]; hl(t, i)[i].push(a('ITEM')); break; }
      case 'data_deletealloflist': { const i = b.fields.LIST[1]; hl(t, i)[i].length = 0; break; }
      case 'data_replaceitemoflist': { const i = b.fields.LIST[1], L = hl(t, i)[i], k = Math.floor(N(a('INDEX'))); if (k >= 1 && k <= L.length) L[k - 1] = a('ITEM'); break; }
      /* gerak */
      case 'motion_gotoxy': t.x = N(a('X')); t.y = N(a('Y')); redraw = true; break;
      case 'motion_changexby': t.x += N(a('DX')); redraw = true; break;
      case 'motion_changeyby': t.y += N(a('DY')); redraw = true; break;
      case 'motion_movesteps': { const r = (90 - t.dir) * Math.PI / 180, s = N(a('STEPS')); t.x += s * Math.cos(r); t.y += s * Math.sin(r); redraw = true; break; }
      case 'motion_pointindirection': t.dir = N(a('DIRECTION')); redraw = true; break;
      case 'motion_turnright': t.dir += N(a('DEGREES')); redraw = true; break;
      case 'motion_glidesecstoxy': {
        const T = N(a('SECS')) * 1000, x0 = t.x, y0 = t.y, x1 = N(a('X')), y1 = N(a('Y')), s0 = performance.now();
        for (;;) { const f = T <= 0 ? 1 : Math.min(1, (performance.now() - s0) / T); t.x = x0 + (x1 - x0) * f; t.y = y0 + (y1 - y0) * f; redraw = true; if (f >= 1) break; yield; if (th.dead) return 'x'; }
        break;
      }
      /* tampilan */
      case 'looks_show': t.visible = true; redraw = true; break;
      case 'looks_hide': t.visible = false; redraw = true; break;
      case 'looks_setsizeto': t.size = Math.max(0, N(a('SIZE'))); redraw = true; break;
      case 'looks_changesizeby': t.size = Math.max(0, t.size + N(a('CHANGE'))); redraw = true; break;
      case 'looks_gotofrontback': { const i = targets.indexOf(t); if (i > 0) { targets.splice(i, 1); targets.push(t); } break; }
      case 'looks_switchcostumeto': {
        const w = a('COSTUME'), i = t.d.costumes.findIndex(c => c.name === String(w));
        t.cos = i >= 0 ? i : ((Math.round(N(w)) - 1) % t.d.costumes.length + t.d.costumes.length) % t.d.costumes.length; redraw = true; break;
      }
      case 'looks_switchbackdropto': {
        const w = a('BACKDROP'), i = stage.d.costumes.findIndex(c => c.name === String(w));
        if (i >= 0) stage.cos = i; redraw = true; break;
      }
      case 'looks_seteffectto': case 'looks_changeeffectby': {
        const e = fld(b, 'EFFECT').toLowerCase(), v = N(a(o === 'looks_seteffectto' ? 'VALUE' : 'CHANGE'));
        if (e === 'ghost') t.ghost = o === 'looks_seteffectto' ? v : t.ghost + v;
        else if (e === 'brightness') t.bright = o === 'looks_seteffectto' ? v : t.bright + v;
        redraw = true; break;
      }
      case 'looks_cleargraphiceffects': t.ghost = 0; t.bright = 0; redraw = true; break;
      case 'looks_say': t.say = String(a('MESSAGE')) || null; redraw = true; break;
      case 'looks_sayforsecs': {
        const m = String(a('MESSAGE')); t.say = m || null; redraw = true;
        const ok = sleep(N(a('SECS')) * 1000); yield; while (ok()) yield;
        if (t.say === m) t.say = null; redraw = true; break;
      }
      /* suara */
      case 'sound_play': playSound(t, a('SOUND_MENU')); break;
      case 'sound_playuntildone': {
        const x = playSound(t, a('SOUND_MENU'));
        if (x) { let d = false; x.addEventListener('ended', () => d = true); yield; while (!d && !x._fail && !th.dead && !x.paused) yield; if (!d && !x._fail && x.paused && !th.dead) { while (!d && !th.dead && x.paused && !x._fail) { if (!playing.has(x)) break; yield; } } }
        break;
      }
      case 'sound_seteffectto': if (fld(b, 'EFFECT') === 'PITCH') t.pitch = N(a('VALUE')); break;
      case 'sound_cleareffects': t.pitch = 0; break;
      default: console.warn('blok belum didukung:', o);
    }
    id = b.next;
  }
}

/* ---------- input ---------- */
const mouse = { x: 0, y: 0, down: false };
function setMouse(e) { const r = cv.getBoundingClientRect(); mouse.x = (e.clientX - r.left) / r.width * W - W / 2; mouse.y = H / 2 - (e.clientY - r.top) / r.height * H; }
cv.addEventListener('pointermove', setMouse);
cv.addEventListener('pointerdown', e => {
  setMouse(e); mouse.down = true;
  for (let i = targets.length - 1; i > 0; i--) {
    const t = targets[i];
    if (t.ghost < 100 && touching(t, mouse.x, mouse.y)) { t.hats.forEach(id => { if (t.blocks[id].opcode === 'event_whenthisspriteclicked') startThread(t, id); }); break; }
  }
});
addEventListener('pointerup', () => mouse.down = false);

/* ---------- gambar ---------- */
function wrap(text, max) {
  const out = []; let line = '';
  text.split(' ').forEach(w => { const t = line ? line + ' ' + w : w; if (line && ctx.measureText(t).width > max) { out.push(line); line = w; } else line = t; });
  out.push(line); return out;
}
function bubble(t) {
  const { c, s } = xf(t), im = imgs[c.md5ext];
  const right = t.x + (im.width - c.rotationCenterX) * s, left = t.x - c.rotationCenterX * s, top = t.y + c.rotationCenterY * s;
  ctx.font = '14px "Helvetica Neue",Helvetica,Arial,sans-serif';
  const lines = wrap(t.say, 170), w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 20, h = lines.length * 18 + 14;
  let bx = right - 6; if (bx + w > W / 2) bx = Math.max(-W / 2, left - w + 6);
  let by = Math.min(H / 2 - 2, Math.max(top + h + 12, h + 2 - H / 2));
  const X = W / 2 + bx, Y = H / 2 - by;
  ctx.save(); ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,.2)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(X, Y, w, h, 14); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#575e75'; ctx.textBaseline = 'top'; lines.forEach((l, i) => ctx.fillText(l, X + 10, Y + 8 + i * 18)); ctx.restore();
}
function monitor(m) {
  const val = String(hv(stage, m.id)[m.id]), name = nameOf[m.id];
  ctx.save(); ctx.font = 'bold 11px sans-serif'; ctx.textBaseline = 'middle';
  const nw = ctx.measureText(name).width, vw = Math.max(40, ctx.measureText(val).width + 12);
  ctx.fillStyle = '#e6f0ff'; ctx.strokeStyle = 'rgba(0,0,0,.15)'; ctx.beginPath(); ctx.roundRect(m.x, m.y, nw + vw + 24, 22, 4); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#575e75'; ctx.fillText(name, m.x + 8, m.y + 11);
  ctx.fillStyle = '#ff8c1a'; ctx.beginPath(); ctx.roundRect(m.x + nw + 16, m.y + 3, vw, 16, 3); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(val, m.x + nw + 16 + vw / 2, m.y + 11); ctx.restore();
}
function draw() {
  ctx.setTransform(K, 0, 0, K, 0, 0); ctx.clearRect(0, 0, W, H);
  const bg = imgs[stage.d.costumes[stage.cos].md5ext]; ctx.drawImage(bg, 0, 0, W, H);
  for (const t of targets) {
    if (t.isStage || !t.visible) continue;
    const { c, s, ang, flip } = xf(t);
    ctx.save(); ctx.translate(W / 2 + t.x, H / 2 - t.y); ctx.rotate(ang); ctx.scale(s * flip, s);
    ctx.globalAlpha = Math.max(0, Math.min(1, 1 - t.ghost / 100));
    if (t.bright) ctx.filter = 'brightness(' + Math.max(0, 100 + t.bright) + '%)';
    ctx.drawImage(imgs[c.md5ext], -c.rotationCenterX, -c.rotationCenterY); ctx.restore();
  }
  for (const id in mons) if (mons[id].visible) monitor(mons[id]);
  for (const t of targets) if (t.say && t.visible && !t.isStage) bubble(t);
}

/* ---------- siklus ---------- */
function step() {
  redraw = false;
  for (let i = 0; i < threads.length; i++) { const th = threads[i]; if (th.dead) continue; if (th.gen.next().done) th.dead = true; }
  threads = threads.filter(t => !t.dead); draw();
}
function stopAll() { threads.forEach(t => t.dead = true); stopSounds(); targets.filter(t => t.clone).forEach(removeTarget); targets.forEach(t => t.say = null); }
function flag() { stopAll(); fire(b => b.opcode === 'event_whenflagclicked'); }
setInterval(step, 1000 / 30);

document.getElementById('btnFlag').onclick = flag;
document.getElementById('btnStop').onclick = stopAll;
document.getElementById('btnFull').onclick = () => { const w = document.getElementById('wrap'); document.fullscreenElement ? document.exitFullscreen() : w.requestFullscreen && w.requestFullscreen(); };
overlay.classList.add('loading');
Promise.all(loads).then(() => {
  draw(); overlay.classList.remove('loading'); ovText.textContent = '▶ Klik untuk mulai';
  overlay.onclick = () => { overlay.classList.add('hide'); flag(); };
});
})();

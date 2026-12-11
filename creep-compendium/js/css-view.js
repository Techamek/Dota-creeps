// Top-down map view, always north-up like the game: pan and zoom, with smooth camera flights between camps.
export async function createView(ctx) {
  const { stage, mapURL, onStart, onGroundClick } = ctx;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const PW = 2000, PH = Math.round(2000 * 7563 / 8000), PERSP = 1100;
  stage.innerHTML = `<div class="flat"><div class="plane"><img alt="" draggable="false"></div></div>`;
  const flat = stage.firstChild, plane = flat.firstChild, img = plane.firstChild;
  await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('map image failed')); img.src = mapURL; });

  // the page can load while its frame is still 0×0 (e.g. a hidden preview), so never let the base scale hit 0
  const base = () => Math.max(320, Math.min(flat.clientWidth || innerWidth, flat.clientHeight || innerHeight)) / PW * 0.95;
  const st = { tx: PW / 2, ty: PH / 2, s: base() * .5, tilt: 0, az: 0 };
  const lim = () => { st.s = clamp(st.s, base() * .5, base() * 9); st.tilt = 0; st.tx = clamp(st.tx, 0, PW); st.ty = clamp(st.ty, 0, PH); };
  const deg = r => r * 180 / Math.PI;

  function matrix() {
    const P = new DOMMatrix(); P.m34 = -1 / PERSP;
    return new DOMMatrix().translate(flat.clientWidth / 2, flat.clientHeight / 2).multiply(P)
      .rotateAxisAngle(1, 0, 0, deg(st.tilt)).rotateAxisAngle(0, 0, 1, deg(st.az)).scale(st.s, st.s, 1).translate(-st.tx, -st.ty);
  }
  function pick(cx, cy) {
    const r = flat.getBoundingClientRect(), u = cx - r.left, v = cy - r.top, m = matrix();
    const a = m.m11 - u * m.m14, b = m.m21 - u * m.m24, c = u * m.m44 - m.m41;
    const d = m.m12 - v * m.m14, e = m.m22 - v * m.m24, f = v * m.m44 - m.m42;
    const det = a * e - b * d;
    if (Math.abs(det) < 1e-9) return null;
    return [(c * e - b * f) / det, (a * f - c * d) / det];
  }

  // flights
  let anim = null;
  function fly(to, dur = 1500) {
    const from = { ...st };
    to = { ...st, ...to };
    to.az = from.az + (((to.az - from.az + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI);
    const dist = Math.hypot(to.tx - from.tx, to.ty - from.ty) / PW;
    anim = { from, to, t0: performance.now(), dur, lift: Math.min(dist * 2.2, 1.6) };
  }
  function stepAnim(now) {
    const { from, to, t0, dur, lift } = anim, k = Math.min(1, (now - t0) / dur);
    const e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    for (const key of ['tx', 'ty', 'tilt', 'az']) st[key] = from[key] + (to[key] - from[key]) * e;
    st.s = Math.exp(Math.log(from.s) + (Math.log(to.s) - Math.log(from.s)) * e) / (1 + lift * Math.sin(Math.PI * k));
    if (k >= 1) anim = null;
  }

  // pointer controls: any drag pans, wheel or pinch zooms (no rotation)
  const ptrs = new Map();
  let gesture = null, moved = 0;
  const begin = () => { anim = null; onStart(); };
  const box = document.createElement('div');
  box.className = 'selbox'; flat.appendChild(box);
  function drawBox() {
    const g = gesture, r = flat.getBoundingClientRect();
    Object.assign(box.style, { left: Math.min(g.x0, g.x1) - r.left + 'px', top: Math.min(g.y0, g.y1) - r.top + 'px', width: Math.abs(g.x1 - g.x0) + 'px', height: Math.abs(g.y1 - g.y0) + 'px' });
  }
  const stopZoom = () => { zoomGoal = null; };
  flat.addEventListener('contextmenu', e => e.preventDefault());
  flat.addEventListener('pointerdown', e => {
    const boxing = e.shiftKey || (ctx.selectMode && ctx.selectMode());
    if (e.target.closest('.pin') && !boxing) return;
    flat.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    begin(); stopZoom(); moved = 0;
    if (ptrs.size === 1 && boxing) {
      gesture = { type: 'box', x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY };
      box.style.display = 'block'; drawBox();
    } else if (ptrs.size === 1) gesture = { type: 'pan', anchor: pick(e.clientX, e.clientY) };
    else gesture = { type: 'pinch', last: [...ptrs.values()] };
    flat.classList.add('grabbing');
  });
  flat.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId) || !gesture) return;
    const prev = ptrs.get(e.pointerId);
    moved += Math.hypot(e.clientX - prev[0], e.clientY - prev[1]);
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (gesture.type === 'box') { gesture.x1 = e.clientX; gesture.y1 = e.clientY; drawBox(); return; }
    if (gesture.type === 'pan' && gesture.anchor) {
      const p = pick(e.clientX, e.clientY);
      if (p) { st.tx += gesture.anchor[0] - p[0]; st.ty += gesture.anchor[1] - p[1]; }
    } else if (false) {
    } else if (gesture.type === 'pinch' && ptrs.size >= 2) {
      const [a, b] = [...ptrs.values()], [a0, b0] = gesture.last;
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]), d0 = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]);
      if (d0 > 0) st.s *= d / d0;
      gesture.last = [a, b];
    }
    lim();
  });
  const end = e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (gesture?.type === 'box') {
      box.style.display = 'none';
      const g = gesture; gesture = null;
      if (!ptrs.size) flat.classList.remove('grabbing');
      if (e.type !== 'pointerup') return;
      if (Math.abs(g.x1 - g.x0) < 6 && Math.abs(g.y1 - g.y0) < 6) {
        const pin = document.elementsFromPoint(e.clientX, e.clientY).find(el => el.closest && el.closest('.pin'));
        if (pin) { pin.closest('.pin').click(); return; }
        const p = pick(e.clientX, e.clientY); if (p) onGroundClick(p[0] / PW, p[1] / PH); return;
      }
      ctx.suppressPinClickUntil = performance.now() + 400;
      const r = flat.getBoundingClientRect(), m = matrix();
      const xa = Math.min(g.x0, g.x1), xb = Math.max(g.x0, g.x1), ya = Math.min(g.y0, g.y1), yb = Math.max(g.y0, g.y1);
      const ids = ctx.camps.filter(c => { const p = m.transformPoint(new DOMPoint(c.x * PW, c.y * PH, 0, 1)); const sx = p.x / p.w + r.left, sy = p.y / p.w + r.top; return sx >= xa && sx <= xb && sy >= ya && sy <= yb; }).map(c => c.id);
      ctx.onSelectBox && ctx.onSelectBox(ids);
      return;
    }
    if (gesture?.type === 'pan' && moved < 6 && e.type === 'pointerup') { const p = pick(e.clientX, e.clientY); if (p) onGroundClick(p[0] / PW, p[1] / PH); }
    gesture = ptrs.size === 1 ? { type: 'pan', anchor: pick(...[...ptrs.values()][0]) } : null;
    if (!ptrs.size) flat.classList.remove('grabbing');
  };
  flat.addEventListener('pointerup', end);
  flat.addEventListener('pointercancel', end);
  // smooth wheel zoom: the wheel sets a target zoom, and each frame eases toward it while
  // keeping the point under the cursor fixed
  let zoomGoal = null;
  flat.addEventListener('wheel', e => {
    e.preventDefault(); begin();
    const dy = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 800 : 1);
    const from = zoomGoal ? zoomGoal.s : st.s;
    zoomGoal = { s: clamp(from * Math.exp(-dy * .0018), base() * .5, base() * 9), x: e.clientX, y: e.clientY };
  }, { passive: false });
  function stepZoom() {
    if (!zoomGoal) return;
    const before = pick(zoomGoal.x, zoomGoal.y);
    const ls = Math.log(st.s), lg = Math.log(zoomGoal.s), d = lg - ls;
    st.s = Math.abs(d) < .002 ? zoomGoal.s : Math.exp(ls + d * .22);
    const after = pick(zoomGoal.x, zoomGoal.y);
    if (before && after) { st.tx += before[0] - after[0]; st.ty += before[1] - after[1]; }
    lim();
    if (st.s === zoomGoal.s) zoomGoal = null;
  }

  const rings = new Map();
  for (const c of ctx.camps) {
    const r = document.createElement('div');
    r.className = 'gicon'; r.innerHTML = ctx.campIcon(c.tier); r.style.left = c.x * PW + 'px'; r.style.top = c.y * PH + 'px';
    rings.set(c.id, r); // ground icons are drawn by the clickable pins now
  }
  return {
    kind: 'css',
    mountPins(pins) {
      for (const [id, b] of pins) {
        const c = ctx.camps.find(x => x.id === id);
        b.classList.add('in3d'); b.style.left = c.x * PW + 'px'; b.style.top = c.y * PH + 'px';
        plane.appendChild(b);
      }
    },
    setRings(state) {
      for (const s of state) { const r = rings.get(s.id); if (!r) continue; r.style.display = s.visible ? '' : 'none'; r.classList.toggle('focus', !!s.focus); }
    },
    flyTo(c, kind) { fly({ tx: c.x * PW, ty: c.y * PH, s: base() * (kind === 'tour' ? 3 : 3.4), tilt: 0 }); },
    home(shiftPx = 0) { const s = base() * (innerWidth < 820 ? .95 : .86); fly({ tx: PW / 2 - shiftPx / s, ty: PH / 2 - 30 / s, s, tilt: 0, az: 0 }); },
    north() { fly({ az: 0 }, 700); },
    zoom(k) { fly({ s: clamp(st.s * k, base() * .5, base() * 9) }, 450); },
    azimuth: () => st.az,
    frame(now) {
      if (anim) { zoomGoal = null; stepAnim(now); } else stepZoom();
      // repair any bad state (NaN/Infinity/zero scale) instead of freezing the map
      if (!(st.s > 0) || !isFinite(st.s)) { st.s = base(); anim = null; }
      if (!isFinite(st.tx)) st.tx = PW / 2;
      if (!isFinite(st.ty)) st.ty = PH / 2;
      st.az = 0;
      if (!isFinite(st.tilt)) st.tilt = 0;
      plane.style.transform = `rotateX(${st.tilt}rad) rotateZ(${st.az}rad) scale(${st.s}) translate(${-st.tx}px,${-st.ty}px)`;
      plane.style.setProperty('--bb', `scale(${(1 / st.s).toFixed(4)}) rotateZ(${-st.az}rad) rotateX(${-st.tilt}rad)`);
    }
  };
}

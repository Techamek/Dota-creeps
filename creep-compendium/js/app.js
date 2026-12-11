
/* ---------- Game data (patch 7.42) ---------- */
const POOL = {
  radiant: {
    S: [['Kobold camp', '2 Kobolds (down from 3 in 7.42)'], ['Hill Troll Berserker + Kobold camp', ''], ['Hill Troll camp', '']],
    M: [['Wolf camp', ''], ['Ogre camp', ''], ['Radigull camp', 'New in 7.42 — 2 Radigulls']],
    L: [['Centaur camp', 'Large Centaur only; medium Centaur removed'], ['Wildwing camp', ''], ['Eimermole camp', 'New in 7.42 — Eimermole Foreman + Eimermole']]
  },
  dire: {
    S: [['Vhoul camp', ''], ['Ghost camp', ''], ['Harpy camp', '']],
    M: [['Satyr camp', ''], ['Golem camp', ''], ['Odobenus camp', 'New in 7.42 — Frostmage + 2 Footmen']],
    L: [['Large Satyr camp', 'Banisher replaced by a 2nd Mindstealer'], ['Hellbear camp', ''], ['Dark Troll camp', 'Hill Troll renamed Dark Troll Trapper']]
  },
  A: [['Black Dragon camp', ''], ['Ancient Golem camp', ''], ['Frostbitten camp', ''], ['Prowler camp', ''], ['Ancient Ogre Seal camp', 'New in 7.42 — Ogre Seal + 2 Pups']]
};
const AMPH = {
  FS: [['Small amphibian camp', '']],
  FM: [['Medium amphibian camp', '']],
  FL: [['Large amphibian camp', '']],
  FA: [['Ancient amphibian camp', '']]
};
const TIERN = { S: 'Small', M: 'Medium', L: 'Large', A: 'Ancient', FS: 'Flooded small', FM: 'Flooded medium', FL: 'Flooded large', FA: 'Flooded ancient' };
const isF = c => c.tier[0] === 'F';
// A camp can list "pool" in data/camps.json to allow only some of its side/size pool (e.g. a pull camp).
const basePool = c => isF(c) ? AMPH[c.tier] : c.tier === 'A' ? POOL.A : POOL[c.side][c.tier];
const poolOf = c => { const p = basePool(c); return Array.isArray(c.pool) && !isF(c) ? p.filter(x => c.pool.includes(x[0])) : p; };
const sideName = s => s === 'radiant' ? 'Radiant' : 'Dire';
const kind = c => isF(c) ? 'amph' : c.side;
const letter = c => c.tier.slice(-1);

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch (e) { return d } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch (e) { } };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const KS = 'camp-earth-stats-v1';

let camps = [], stats = load(KS, { ok: 0, n: 0, best: 0, streak: 0, miss: {} });
let creepSel = new Set(), multiSel = new Set(), selectMode = false;
const ctx0 = {};
let mode = 'explore', sel = null, q = null, filt = { side: 'all', tier: 'all' }, query = '', tour = null;

/* ---------- loading ---------- */
const stage = $('#stage');
let view = null;
async function fetchBlob(url, onp) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('Could not load ' + url);
  if (!r.body) return r.blob();
  const total = +r.headers.get('Content-Length') || 0, reader = r.body.getReader(), chunks = [];
  let got = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(value); got += value.length; onp && onp(got, total); }
  return new Blob(chunks);
}
function progress(got, total) {
  const mb = (got / 1048576).toFixed(1);
  $('#ltext').textContent = total ? `Map texture ${mb} of ${(total / 1048576).toFixed(1)} MB` : `Map texture ${mb} MB`;
  $('#lbar').style.width = (total ? got / total * 100 : Math.min(95, got / 35000)) + '%';
}
// Dota-style camp icons: triangle (small), + one bar (medium), + two bars (large), hollow triangle with inner triangle (ancient).
// Orange for land camps, blue for flooded camps.
function campIcon(tier) {
  const flooded = tier[0] === 'F', t = tier.slice(-1), col = flooded ? '#3aa0ff' : '#ff9a1f';
  const shapes = {
    S: '<polygon points="20,6 34,31 6,31"/>',
    M: '<polygon points="20,5 32,25 8,25"/><rect x="8" y="26.8" width="24" height="6.5" rx="1"/>',
    L: '<polygon points="20,2.5 31,19 9,19"/><rect x="9" y="20.7" width="22" height="6.2" rx="1"/><rect x="9" y="28.6" width="22" height="6.2" rx="1"/>',
    A: '<polygon points="20,4.5 35.5,32 4.5,32" fill="none" stroke="#000" stroke-width="7.5" stroke-linejoin="round"/><polygon points="20,4.5 35.5,32 4.5,32" fill="none" stroke="' + col + '" stroke-width="4" stroke-linejoin="round"/><polygon points="20,14.5 27,26.5 13,26.5" stroke="#000" stroke-width="1.8" stroke-linejoin="round"/>'
  };
  const body = t === 'A' ? shapes.A : shapes[t].replace(/\/>/g, ' stroke="#000" stroke-width="1.8" stroke-linejoin="round"/>');
  return `<svg viewBox="-1 -1 42 38" aria-hidden="true"><g fill="${col}">${body}</g></svg>`;
}
const COLORS = { radiant: '#4fbf62', dire: '#e5533d', amph: '#2fb3c6', focus: '#c9b6ff' };
const wide = () => innerWidth >= 820;
const home = () => view.home(wide() && !$('#side').classList.contains('closed') ? 170 : 0);
function onStart() { stopTour(); $('#hint').style.opacity = 0; }

async function build() {
  const [mb, data] = await Promise.all([fetchBlob('assets/map.jpg', progress), fetch('data/camps.json').then(r => { if (!r.ok) throw new Error('Could not load camp data'); return r.json(); })]);
  camps = data;
  initFish();
  const ctx = ctx0; Object.assign(ctx, { stage, camps, campIcon, mapURL: URL.createObjectURL(mb), onStart, selectMode: () => selectMode, onSelectBox: ids => setMulti(ids), onGroundClick: (fx, fy) => { if (mode === 'find') findClick(fx, fy); else if (multiSel.size) setMulti([]); } });
  view = await (await import('./css-view.js')).createView(ctx);
  
}

/* ---------- HTML pins ---------- */
const pins = new Map();
function makePins() {
  for (const c of camps) {
    const b = document.createElement('button');
    b.className = 'pin'; b.dataset.id = c.id; b.setAttribute('aria-label', c.name);
    b.innerHTML = `<span class="head">${campIcon(c.tier)}</span><span class="lab"></span>`;
    b.querySelector('.lab').textContent = c.name;
    b.addEventListener('click', e => { e.stopPropagation(); pinClick(c); });
    pins.set(c.id, b);
  }
  view.mountPins(pins);
  stylePins();
}
function matches(c) {
  const t = filt.tier === 'all' || filt.tier === c.tier || (filt.tier === 'F' && isF(c));
  const s = filt.side === 'all' || filt.side === c.side;
  const qq = query.trim().toLowerCase();
  const txt = (c.name + ' ' + sideName(c.side) + ' ' + TIERN[c.tier] + ' ' + poolOf(c).map(p => p[0]).join(' ')).toLowerCase();
  return t && s && (!qq || qq.split(/\s+/).every(w => txt.includes(w)));
}
function stylePins() {
  const rs = [];
  for (const c of camps) {
    const b = pins.get(c.id);
    if (!b) continue;
    let cls = 'pin ' + kind(c), show = true;
    let hl = false;
    if (mode === 'explore') { show = matches(c); if (sel === c.id) cls += ' on'; if (multiSel.size) { hl = multiSel.has(c.id); cls += hl ? ' hl' : ' dim'; } else if (creepSel.size) { hl = creepHit(c); cls += hl ? ' hl' : ' dim'; } }
    if (mode === 'find') { cls = 'pin dot'; show = !!q?.dots; if (q?.done && c.side === q.c.side && c.tier === q.c.tier) { cls = 'pin ok ' + kind(c); show = true; } if (q?.done && q.wrong === c.id) { cls = 'pin no ' + kind(c); show = true; } }
    if (mode === 'spawn') { cls = 'pin dot'; show = q?.c.id === c.id; if (show) cls = q.done ? 'pin on ' + kind(c) : 'pin target'; }
    b.className = cls + (show ? '' : ' hide') + (b.classList.contains('in3d') ? ' in3d' : '');
    b.tabIndex = mode === 'explore' ? 0 : -1;
    const focus = c.id === sel || hl || (mode === 'spawn' && q?.c.id === c.id);
    rs.push({ id: c.id, visible: show && (mode === 'explore' || mode === 'spawn' || !!q?.done) && !(mode === 'explore' && creepSel.size && !hl), color: mode === 'spawn' && !q?.done ? COLORS.focus : COLORS[kind(c)], focus });
  }
  view && view.setRings(rs);
}

/* ---------- sidebar ---------- */
function renderFilters() {}
function renderList() {}
$('#q').addEventListener('input', e => { creepQuery = e.target.value; renderCreeps(); });
function refreshExplore() { renderFilters(); renderList(); stylePins(); }
/* ---------- hideable panels ---------- */
const UIK = 'camp-earth-ui-v1';
const ui = load(UIK, { side: true, legend: true, hint: true });
function syncTabs() {
  const sideOpen = !$('#side').classList.contains('closed'), legOpen = !$('#legend').classList.contains('closed');
  $('#sideTab').hidden = sideOpen; $('#legTab').hidden = legOpen;
  document.body.classList.toggle('side-hidden', !sideOpen);
  document.body.classList.toggle('has-tabs', !sideOpen);
  $('#menuBtn').setAttribute('aria-expanded', sideOpen);
}
function setSide(open, remember = true) {
  $('#side').classList.toggle('closed', !open);
  if (remember) { ui.side = open; save(UIK, ui); }
  syncTabs();
}
function setLegend(open) { $('#legend').classList.toggle('closed', !open); ui.legend = open; save(UIK, ui); syncTabs(); }
$('#menuBtn').addEventListener('click', () => setSide($('#side').classList.contains('closed')));
$('#sideHide').addEventListener('click', () => setSide(false));
$('#sideTab').addEventListener('click', () => setSide(true));
$('#legHide').addEventListener('click', () => setLegend(false));
$('#legTab').addEventListener('click', () => setLegend(true));
function setTop(open) {
  document.body.classList.toggle('top-hidden', !open);
  $('#topTab').hidden = open;
  ui.top = open; save(UIK, ui);
}
$('#topHide').addEventListener('click', () => setTop(false));
$('#topTab').addEventListener('click', () => setTop(true));
setTop(ui.top !== false);
$('#hintHide').addEventListener('click', () => { $('#hint').classList.add('gone'); ui.hint = false; save(UIK, ui); });
if (!ui.hint) $('#hint').classList.add('gone');
setLegend(ui.legend !== false);

/* ---------- creeps tab ---------- */
// Units in each camp (7.42). Edit here if a camp's lineup changes.
const UNITS = {
  'Kobold camp': ['Kobold', 'Kobold Soldier', 'Kobold Foreman'],
  'Hill Troll Berserker + Kobold camp': ['Hill Troll Berserker', 'Kobold Foreman'],
  'Hill Troll camp': ['Hill Troll Berserker', 'Hill Troll Priest'],
  'Wolf camp': ['Giant Wolf', 'Alpha Wolf'],
  'Ogre camp': ['Ogre Bruiser', 'Ogre Frostmage'],
  'Radigull camp': ['Radigull'],
  'Centaur camp': ['Centaur Courser', 'Centaur Conqueror'],
  'Wildwing camp': ['Wildwing', 'Wildwing Ripper'],
  'Eimermole camp': ['Eimermole Foreman', 'Eimermole'],
  'Vhoul camp': ['Vhoul Assassin'],
  'Ghost camp': ['Fell Spirit', 'Ghost'],
  'Harpy camp': ['Harpy Scout', 'Harpy Stormcrafter'],
  'Satyr camp': ['Satyr Banisher', 'Satyr Mindstealer'],
  'Golem camp': ['Mud Golem'],
  'Odobenus camp': ['Odobenus Frostmage', 'Odobenus Footman'],
  'Large Satyr camp': ['Satyr Tormenter', 'Satyr Mindstealer'],
  'Hellbear camp': ['Hellbear Smasher', 'Hellbear'],
  'Dark Troll camp': ['Dark Troll Summoner', 'Dark Troll Trapper'],
  'Black Dragon camp': ['Black Dragon', 'Black Drake'],
  'Ancient Golem camp': ['Granite Golem', 'Rock Golem'],
  'Frostbitten camp': ['Ice Shaman', 'Frostbitten Golem'],
  'Prowler camp': ['Prowler Shaman', 'Prowler Acolyte'],
  'Ancient Ogre Seal camp': ['Ancient Ogre Seal', 'Ancient Ogre Seal Pup'],
  // flooded camps: their creeps change with game time, see FISH_LINES below
  'Small amphibian camp': [], 'Medium amphibian camp': [], 'Large amphibian camp': [], 'Ancient amphibian camp': []
};
const unitsOf = campType => UNITS[campType] || [];
// Creep portraits: put transparent PNGs in assets/creeps/, named after the creep in lowercase with
// underscores, e.g. "Alpha Wolf" -> assets/creeps/alpha_wolf.png. Missing images are simply not shown.
const creepImg = name => 'assets/creeps/' + name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') + '.png';
const TORD = { S: 0, M: 1, L: 2, A: 3, FS: 4, FM: 5, FL: 6, FA: 7 };
// Unit levels (decide what Holy Persuasion can take). New 7.42 creeps from the patch notes; others from community wikis.
const LEVELS = {
  'Kobold': 1, 'Kobold Soldier': 1, 'Kobold Foreman': 2, 'Hill Troll Berserker': 2, 'Hill Troll Priest': 2,
  'Vhoul Assassin': 2, 'Fell Spirit': 2, 'Ghost': 3, 'Harpy Scout': 2, 'Harpy Stormcrafter': 3,
  'Giant Wolf': 3, 'Alpha Wolf': 5, 'Ogre Bruiser': 2, 'Ogre Frostmage': 3, 'Radigull': 4,
  'Satyr Banisher': 2, 'Satyr Mindstealer': 4, 'Mud Golem': 4, 'Odobenus Footman': 3, 'Odobenus Frostmage': 5,
  'Centaur Courser': 2, 'Centaur Conqueror': 5, 'Wildwing': 1, 'Wildwing Ripper': 5, 'Eimermole': 4, 'Eimermole Foreman': 5,
  'Satyr Tormenter': 6, 'Hellbear': 4, 'Hellbear Smasher': 5, 'Dark Troll Summoner': 6, 'Dark Troll Trapper': 3,
  'Black Drake': 3, 'Black Dragon': 6, 'Rock Golem': 5, 'Granite Golem': 6, 'Ice Shaman': 6, 'Frostbitten Golem': 5,
  'Prowler Acolyte': 5, 'Prowler Shaman': 6, 'Pollywog': 2, 'Boglet': 4, 'Marshmage Apprentice': 4, 'Croaker': 4, 'Ancient Ogre Seal': 6, 'Ancient Ogre Seal Pup': 5
};
// Holy Persuasion levels 1–4 persuade creeps up to level 3/4/5/6; ancients need Aghanim's Shard + Hand of God.
const HP_MAX = [3, 4, 5, 6];
const isAncientUnit = u => u === 'Ancient Croaker' || u === 'Ancient Marshmage' || POOL.A.some(p => unitsOf(p[0]).includes(u));
function hpNeeded(u) {
  if (isAncientUnit(u)) return 'shard';
  const l = LEVELS[u];
  if (!l) return null;
  const i = HP_MAX.findIndex(m => l <= m);
  return i < 0 ? null : i + 1;
}
let creepHP = 'all', creepAb = 'all';
// Creep abilities (7.42). a = active spell, u = aura, p = passive. A creep with both an active and an aura shows in both filters.
const ABIL = {
  'Kobold': [['Prospecting Aura', 'u']], 'Kobold Soldier': [['Steal Weapon', 'a']], 'Kobold Foreman': [['Speed Aura', 'u']],
  'Hill Troll Berserker': [], 'Hill Troll Priest': [['Heal', 'a'], ['Heal Amplification Aura', 'u']],
  'Vhoul Assassin': [['Envenomed Weapon', 'p']], 'Fell Spirit': [['Vex', 'p']], 'Ghost': [['Frost Attack', 'p']],
  'Harpy Scout': [['Take Off', 'a']], 'Harpy Stormcrafter': [['Chain Lightning', 'a'], ['Take Off', 'a']],
  'Giant Wolf': [['Intimidate', 'a']], 'Alpha Wolf': [['Critical Strike', 'p'], ["Packleader's Aura", 'u']],
  'Ogre Bruiser': [['Ogre Smash!', 'a']], 'Ogre Frostmage': [['Ice Armor', 'a']], 'Radigull': [['Eggstremism', 'a']],
  'Satyr Banisher': [['Purge', 'a']], 'Satyr Mindstealer': [['Mana Burn', 'a']], 'Mud Golem': [['Hurl Big Boulder', 'a']],
  'Odobenus Footman': [['Odobenus Blight', 'p']], 'Odobenus Frostmage': [['Snowball Shot', 'a']],
  'Centaur Courser': [['Cloak Aura', 'u']], 'Centaur Conqueror': [['War Stomp', 'a']],
  'Wildwing': [['Tornado', 'a']], 'Wildwing Ripper': [['Hurricane', 'a'], ['Toughness Aura', 'u']],
  'Eimermole': [["Miner's Aura", 'u']], 'Eimermole Foreman': [["Miner's Slam", 'a']],
  'Satyr Tormenter': [['Shockwave', 'a'], ['Unholy Aura', 'u']],
  'Hellbear': [['Swiftness Aura', 'u']], 'Hellbear Smasher': [['Thunder Clap', 'a'], ['Death Throe: Power', 'p']],
  'Dark Troll Summoner': [['Raise Dead', 'a']], 'Dark Troll Trapper': [['Ensnare', 'a']],
  'Black Drake': [['Magic Amplification Aura', 'u']], 'Black Dragon': [['Searing Swoop', 'a']],
  'Rock Golem': [], 'Granite Golem': [['Granite Aura', 'u']],
  'Ice Shaman': [['Icefire Bomb', 'a']], 'Frostbitten Golem': [['Time Warp Aura', 'u']],
  'Prowler Acolyte': [['Prowler Aura', 'u']], 'Prowler Shaman': [['Desecrate', 'a'], ['Petrify', 'a']],
  'Ancient Ogre Seal': [['Seal Flop', 'a']], 'Ancient Ogre Seal Pup': [['Seal of Disapproval', 'u']],
  'Pollywog': [], 'Boglet': [['Arm of the Deep', 'a'], ['Riverborn Aura', 'u']],
  'Marshmage Apprentice': [['Water Bubble (Small)', 'a'], ['Riverborn Aura', 'u']], 'Marshmage': [['Water Bubble (Medium)', 'a'], ['Riverborn Aura', 'u']],
  'Croaker': [['Riverborn Aura', 'u']], 'Ancient Croaker': [['Riverborn Aura', 'u']],
  'Ancient Marshmage': [['Water Bubble (Large)', 'a'], ['Congregations of the Deep', 'u'], ['Riverborn Aura', 'u']]
};
const hasAb = (u, k) => (ABIL[u] || []).some(x => x[1] === k);
// flooded camps match on the creeps they hold at the current clock time
const creepHit = c => isF(c) ? !!c.fish && c.fish.units.some(u => creepSel.has(u)) : poolOf(c).some(p => unitsOf(p[0]).some(u => creepSel.has(u)));
let tab = 'creeps', creepQuery = '';
function creepIndex() {
  const out = new Map();
  for (const c of camps) for (const [ct] of poolOf(c)) for (const u of unitsOf(ct)) {
    if (!out.has(u)) out.set(u, { name: u, campTypes: new Set(), tiers: new Set(), camps: new Set(), side: c.tier === 'A' ? 'any' : isF(c) ? 'amph' : c.side });
    const e = out.get(u); e.campTypes.add(ct); e.tiers.add(c.tier); e.camps.add(c.id);
  }
  // fish creeps: list every creep a flooded camp can ever hold; count the camps that hold it right now
  for (const c of camps) if (isF(c) && c.fish) {
    const ever = new Set();
    for (let t = 0; t <= 1800; t += 300) fishStage(c, t).units.forEach(u => ever.add(u));
    for (const u of ever) {
      if (!out.has(u)) out.set(u, { name: u, fish: true, campTypes: new Set(['Flooded camps']), tiers: new Set(), camps: new Set(), now: new Set(), side: 'amph' });
      const e = out.get(u); e.camps.add(c.id);
      if (c.fish.units.includes(u)) { e.now.add(c.id); e.tiers.add(c.tier); }
    }
  }
  return [...out.values()];
}
function fishWhen(e) {
  if (e.now.size) return `Flooded camps · in ${e.now.size} ${e.now.size === 1 ? 'camp' : 'camps'} now`;
  let first = null;
  for (let t = 0; t <= 1800 && first === null; t += 300) if (camps.some(c => isF(c) && fishStage(c, t).units.includes(e.name))) first = t;
  const last = (() => { let l = null; for (let t = 0; t <= 1800; t += 300) if (camps.some(c => isF(c) && fishStage(c, t).units.includes(e.name))) l = t; return l; })();
  return first !== null && first > gameTime ? `Flooded camps · appears at ${fmt(first)}` : `Flooded camps · gone by ${fmt(last + 300)}`;
}
function abTags(u) {
  const ab = ABIL[u] || [];
  if (!ab.length) return '';
  return '<span class="abs">' + ab.map(([n, k]) => `<i class="ab ${k}" title="${k === 'a' ? 'Active spell' : k === 'u' ? 'Aura' : 'Passive'}">${esc(n)}</i>`).join('') + '</span>';
}
function renderCreeps() {
  const qq = creepQuery.trim().toLowerCase();
  const all = creepIndex().filter(e => (!qq || e.name.toLowerCase().includes(qq))
    && (creepAb === 'all' || hasAb(e.name, creepAb))
    && (creepHP === 'all' || (creepHP === 'shard' ? hpNeeded(e.name) === 'shard' : hpNeeded(e.name) === +creepHP)));
  lastShown = all.map(e => e.name);
  const chip = (k, v, l, cur) => `<button class="chip" data-${k}="${v}" aria-pressed="${cur === String(v)}">${l}</button>`;
  $('#abChips').innerHTML = chip('ab', 'a', 'Active spells', creepAb) + chip('ab', 'u', 'Auras', creepAb);
  $('#hpChips').innerHTML = [1, 2, 3, 4].map(n => chip('hp', n, String(n), creepHP)).join('') + chip('hp', 'shard', 'Shard', creepHP);
  $('#lightAll').disabled = !all.length;
  const groups = [['Radiant jungle', 'radiant', COLORS.radiant], ['Dire jungle', 'dire', COLORS.dire], ['Ancients (either side)', 'any', '#d8b45a'], ['Flooded camps', 'amph', COLORS.amph]];
  $('#creepList').innerHTML = groups.map(([h, side, col]) => {
    const g = all.filter(e => e.side === side).sort((a, b) => a.name.localeCompare(b.name));
    return g.length ? `<h3>${h}</h3>` + g.map(e => { const l = LEVELS[e.name], hp = hpNeeded(e.name); return `<button class="creep" data-c="${esc(e.name)}" aria-pressed="${creepSel.has(e.name)}"><img class="cimg" src="${creepImg(e.name)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"><span class="ctier">${[...e.tiers].sort((a, b) => TORD[a] - TORD[b]).map(t => campIcon(t)).join('')}</span><span>${esc(e.name)}<small>${abTags(e.name)}${e.fish ? fishWhen(e) : [...e.campTypes].map(esc).join(', ') + ' · ' + e.camps.size + (e.camps.size === 1 ? ' camp' : ' camps')}</small></span><span class="lv${hp === 'shard' ? ' shard' : ''}">${l ? 'Lv ' + l : 'Lv ?'}<small>${hp === 'shard' ? 'Shard + HoG' : hp ? 'Holy P. ' + hp : 'Level unknown'}</small></span></button>`; }).join('') : '';
  }).join('') || '<p class="mute" style="padding:8px">No creep matches that name.</p>';
  $('#creepClear').hidden = !creepSel.size;
  if (tab === 'creeps') $('#count').textContent = creepSel.size ? `${camps.filter(creepHit).length} camps lit` : '';
}
function setTab() { renderCreeps(); }
let lastShown = [];
$('#pCreeps').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.hp) { creepHP = creepHP === b.dataset.hp ? 'all' : b.dataset.hp; renderCreeps(); }
  else if (b.dataset.ab) { creepAb = creepAb === b.dataset.ab ? 'all' : b.dataset.ab; renderCreeps(); }
  else if (b.id === 'lightAll') { lastShown.forEach(n => creepSel.add(n)); if (mode !== 'explore') setMode('explore'); stopTour(); renderCreeps(); stylePins(); showCard(); }
});
$('#creepClear').addEventListener('click', () => { creepSel.clear(); renderCreeps(); stylePins(); showCard(); });
$('#creepList').addEventListener('click', e => {
  const b = e.target.closest('.creep'); if (!b) return;
  const n = b.dataset.c;
  creepSel.has(n) ? creepSel.delete(n) : creepSel.add(n);
  if (mode !== 'explore') setMode('explore');
  stopTour(); renderCreeps(); stylePins(); showCard();
});

/* ---------- tour ---------- */
function startTour() {
  if (mode !== 'explore') setMode('explore');
  const list = camps.filter(c => matches(c) && (!creepSel.size || creepHit(c)));
  if (!list.length) return;
  let i = Math.max(0, list.findIndex(c => c.id === sel));
  const go = () => { select(list[i % list.length], true); i++; };
  go(); tour = setInterval(go, 5000);
  $('#tourBtn').textContent = '■ Stop tour';
}
function stopTour() { if (!tour) return; clearInterval(tour); tour = null; $('#tourBtn').textContent = '▶ Start tour'; }
$('#tourBtn').addEventListener('click', () => tour ? stopTour() : startTour());

/* ---------- card ---------- */
const card = $('#card');
const tagHTML = c => `<span class="tag" style="background:var(--${isF(c) ? 'amph' : c.side === 'radiant' ? 'rad' : 'dire'})">${sideName(c.side)} · ${TIERN[c.tier]}</span>`;
function select(c, fromTour) {
  if (!fromTour) stopTour();
  multiSel.clear();
  sel = c ? c.id : null;
  if (c) { view.flyTo(c, fromTour ? 'tour' : 'focus'); try { history.replaceState(null, '', '#camp-' + c.id) } catch (e) { } }
  else try { history.replaceState(null, '', '#explore') } catch (e) { }
  renderList(); stylePins(); showCard();
}
function showCard() {
  if (multiSel.size) return multiCard();
  const c = camps.find(x => x.id === sel);
  if (!c) { card.hidden = true; return; }
  card.hidden = false;
  const rule = c.tier === 'A' ? 'Ancient camps ignore the home-jungle rule: any ancient type can appear on either side.'
    : isF(c) ? 'Amphibians ignore the home-jungle rule. Every 5 minutes one creep evolves a stage; each creep evolves at most twice, so the last evolution is at 30:00.'
    : `Home jungle: only ${sideName(c.side)} ${TIERN[c.tier].toLowerCase()} camps spawn on this side of the river.`;
  card.innerHTML = `<button class="x" id="cx" aria-label="Close">✕</button><h2>${esc(c.name)}</h2>${tagHTML(c)}${isF(c) ? fishHTML(c) : ''}<h3>${isF(c) ? 'Camp size now' : 'Can spawn here'}</h3><ul class="pool">${poolOf(c).map(([n, u]) => `<li><b>${n}</b>${isF(c) ? '' : unitPics(unitsOf(n))}${u ? `<span>${u}</span>` : ''}</li>`).join('')}</ul><p class="note">${rule} A camp never spawns the same set twice in a row.</p>`;
}
/* ---------- box selection ---------- */
function setMulti(ids) {
  stopTour();
  multiSel = new Set(ids);
  if (multiSel.size) sel = null;
  stylePins(); showCard();
}
function setSelectMode(on) {
  selectMode = on;
  $('#selBtn').setAttribute('aria-pressed', on);
  const f = document.querySelector('.flat'); if (f) f.classList.toggle('selecting', on);
}
$('#selBtn').addEventListener('click', () => setSelectMode(!selectMode));
addEventListener('keydown', e => { if (e.key === 'Shift') { const f = document.querySelector('.flat'); if (f) f.classList.add('selecting'); } });
addEventListener('keyup', e => { if (e.key === 'Shift' && !selectMode) { const f = document.querySelector('.flat'); if (f) f.classList.remove('selecting'); } });
function multiCard() {
  const cs = camps.filter(c => multiSel.has(c.id));
  card.hidden = false;
  const types = new Map();
  for (const c of cs) for (const [ct] of poolOf(c)) {
    if (!types.has(ct)) types.set(ct, { tier: c.tier, n: 0, units: isF(c) ? null : unitsOf(ct) });
    const t = types.get(ct); t.n++;
    if (isF(c)) t.fish = (t.fish || []).concat(c.fish.units);
  }
  const list = [...types.entries()].sort((a, b) => TORD[a[1].tier] - TORD[b[1].tier] || a[0].localeCompare(b[0]));
  const creeps = new Set();
  const rows = list.map(([ct, t]) => {
    const units = t.fish ? [...new Set(t.fish)] : t.units;
    units.forEach(u => creeps.add(u));
    return `<li><span class="ic">${campIcon(t.tier)}</span><span><b>${esc(ct)}</b>${unitPics(units)}</span><span class="cnt">${t.n} of ${cs.length}</span></li>`;
  }).join('');
  const sides = [...new Set(cs.map(c => sideName(c.side)))].join(' + ');
  card.innerHTML = `<button class="x" id="cx" aria-label="Close">✕</button><h2>${cs.length} ${cs.length === 1 ? 'camp' : 'camps'} selected</h2><p class="mute" style="margin:0">${sides} · ${types.size} camp types · ${creeps.size} different creeps${cs.some(isF) ? ` · flooded camps shown at ${fmt(gameTime)}` : ''}</p><h3>Possible spawns</h3><ul class="pool msel">${rows}</ul><div class="cardbtns"><button class="chip" id="mLight">Show these creeps in the Creeps panel</button><button class="chip" id="mClear">Clear selection</button></div>`;
}
card.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'mClear') setMulti([]);
  if (b.id === 'mLight') {
    const names = new Set();
    camps.filter(c => multiSel.has(c.id)).forEach(c => isF(c) ? c.fish.units.forEach(u => names.add(u)) : poolOf(c).forEach(([ct]) => unitsOf(ct).forEach(u => names.add(u))));
    creepSel = names; multiSel.clear(); renderCreeps(); stylePins(); showCard();
    if ($('#side').classList.contains('closed')) setSide(true);
  }
});

function pinClick(c) { if (performance.now() < (ctx0.suppressPinClickUntil || 0)) return; if (mode === 'explore') select(sel === c.id ? null : c); }

/* ---------- quizzes ---------- */
function pick(list) {
  const w = list.map(c => 1 + 2 * (stats.miss[c.id] || 0));
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i]; }
  return list[0];
}
function tally(ok, id) { stats.n++; if (ok) { stats.ok++; stats.streak++; stats.best = Math.max(stats.best, stats.streak); } else { stats.streak = 0; stats.miss[id] = (stats.miss[id] || 0) + 1; } save(KS, stats); }
const scoreHTML = () => `<div class="score"><span><b>${stats.ok}/${stats.n}</b>correct</span><span><b>${stats.streak}</b>streak</span><span><b>${stats.best}</b>best</span><button class="chip" id="rs">Reset</button></div>`;

function newFind() { q = { c: pick(camps), dots: q?.dots ?? false, done: false }; stylePins(); findCard(''); }
function findCard(fb) {
  card.hidden = false;
  card.innerHTML = `<h2>Find the camp</h2><p class="mute">Click the ground where it sits. Any camp of that side and size counts.</p><div class="prompt">Find a ${sideName(q.c.side)}-side ${TIERN[q.c.tier].toLowerCase()} camp</div><div class="fb">${fb}</div><div class="row"><button class="pbtn" id="nx">${q.done ? 'Next' : 'Skip'}</button><button class="chip" id="dots" aria-pressed="${q.dots}">Show camp dots</button></div>${scoreHTML()}`;
}
function findClick(fx, fy) {
  if (!q || q.done) return;
  let best = null, bd = 1e9;
  for (const c of camps) { const d = Math.hypot(c.x - fx, (c.y - fy) * 7563 / 8000); if (d < bd) { bd = d; best = c; } }
  const near = bd < .04, ok = near && best.side === q.c.side && best.tier === q.c.tier;
  q.done = true; q.wrong = near && !ok ? best.id : null; tally(ok, q.c.id); stylePins();
  findCard(ok ? `Correct — ${esc(best.name)}.` : near ? `That's ${esc(best.name)} (${sideName(best.side)} ${TIERN[best.tier].toLowerCase()}). Right answers are in green.` : 'No camp there. Right answers are in green.');
}
function newSpawn() {
  q = { c: pick(camps), step: 1, done: false };
  view.flyTo(q.c, 'quiz'); stylePins(); spawnCard('');
}
function spawnCard(fb) {
  const c = q.c; let body = '';
  card.hidden = false;
  if (q.step === 1) body = `<div class="prompt">What size is the glowing camp?</div><div class="row">${Object.keys(TIERN).map(t => `<button class="chip" data-t="${t}">${TIERN[t]}</button>`).join('')}</div>`;
  else if (q.step === 3) body = tagHTML(c);
  else {
    if (!q.opts) {
      const right = poolOf(c).map(p => p[0]); let wrong;
      if (c.tier === 'A') wrong = [...POOL.radiant.L, ...POOL.dire.L].map(p => p[0]);
      else { const other = c.side === 'radiant' ? 'dire' : 'radiant'; wrong = [...POOL[other][c.tier], POOL[c.side][c.tier === 'L' ? 'M' : 'L'][0]].map(p => p[0]); }
      wrong = wrong.sort(() => Math.random() - .5).slice(0, c.tier === 'A' ? 3 : 4);
      q.right = right; q.opts = [...right, ...wrong].sort(() => Math.random() - .5); q.pick = new Set();
    }
    body = `${tagHTML(c)}<div class="prompt">Which camps can spawn here?</div><p class="mute">Select all that apply.</p><div class="row">${q.opts.map(o => {
      let cl = 'chip';
      if (q.done) { const r = q.right.includes(o), p = q.pick.has(o); cl += r && p ? ' ok' : !r && p ? ' no' : r ? ' miss' : ''; }
      return `<button class="${cl}" data-o="${esc(o)}" aria-pressed="${q.pick.has(o)}">${esc(o)}</button>`;
    }).join('')}</div>${q.done ? '' : '<button class="pbtn" id="chk">Check</button>'}`;
  }
  card.innerHTML = `<h2>Name the spawns</h2><div class="fb">${fb}</div>${body}<div class="row">${q.done ? '<button class="pbtn" id="nx">Next camp</button>' : '<button class="chip" id="nx">Skip</button>'}</div>${scoreHTML()}`;
}
card.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'cx') return select(null);
  if (b.id === 'rs') { stats = { ok: 0, n: 0, best: 0, streak: 0, miss: {} }; save(KS, stats); return mode === 'find' ? findCard('') : spawnCard(''); }
  if (mode === 'find') { if (b.id === 'nx') newFind(); if (b.id === 'dots') { q.dots = !q.dots; stylePins(); findCard(''); } }
  if (mode !== 'spawn') return;
  if (b.id === 'nx') return newSpawn();
  if (b.dataset.t && !q.done) {
    const ok = b.dataset.t === q.c.tier;
    if (!ok) { tally(false, q.c.id); q.done = true; q.step = 3; stylePins(); return spawnCard(`It's a ${TIERN[q.c.tier].toLowerCase()} camp — ${esc(q.c.name)}.`); }
    if (isF(q.c)) { tally(true, q.c.id); q.done = true; q.step = 3; stylePins(); return spawnCard('Correct — amphibians ignore home jungles and evolve every 5 minutes.'); }
    q.step = 2; return spawnCard('Right size.');
  }
  if (b.dataset.o !== undefined && !q.done) { const o = b.dataset.o; q.pick.has(o) ? q.pick.delete(o) : q.pick.add(o); b.setAttribute('aria-pressed', q.pick.has(o)); }
  if (b.id === 'chk') { const ok = q.right.length === q.pick.size && q.right.every(r => q.pick.has(r)); tally(ok, q.c.id); q.done = true; stylePins(); spawnCard(ok ? `Correct — ${esc(q.c.name)}.` : 'Not quite. Green = should be picked, dashed = missed.'); }
});

/* ---------- modes ---------- */
function setMode(m, silent) {
  stopTour(); mode = m; q = null;
  document.querySelectorAll('.modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m));
  if (m !== 'explore' && innerWidth < 820) setSide(false, false);
  if (m === 'find') { sel = null; newFind(); }
  else if (m === 'spawn') { sel = null; newSpawn(); }
  else { refreshExplore(); showCard(); }
  if (!silent) try { history.replaceState(null, '', '#' + m) } catch (e) { }
}

/* ---------- nav widgets ---------- */
$('#zin').addEventListener('click', () => view && view.zoom(1.55));
$('#zout').addEventListener('click', () => view && view.zoom(1 / 1.55));
$('#home').addEventListener('click', () => { stopTour(); view && home(); });
addEventListener('keydown', e => {
  if (e.target.closest('input')) return;
  if (e.key === 'Escape') { stopTour(); if (multiSel.size) setMulti([]); else if (mode === 'explore') select(null); }
  if (e.key === 'h' || e.key === 'H') $('#home').click();
});

/* ---------- flooded (fish) camp evolution ----------
   Each flooded camp has 3 creeps. Every 5:00 one creep evolves one stage (max twice per creep),
   six evolutions in all, the last at 30:00. The camp's size is its weakest creep's stage.
   Starting stage: 0 = 3 Pollywogs (small), 1 = 2 Boglets + Marshmage Apprentice (medium).
   Override per camp with "start" in data/camps.json. */
const FISH_LINES = [
  ['Pollywog', 'Boglet', 'Croaker', 'Ancient Croaker'],
  ['Pollywog', 'Boglet', 'Croaker', 'Ancient Croaker'],
  ['Pollywog', 'Marshmage Apprentice', 'Marshmage', 'Ancient Marshmage']
];
const FISH_ORDER = [2, 0, 1];
function fishStage(c, t) {
  const s0 = c.start, tiers = [s0, s0, s0], n = Math.min(6, Math.floor(t / 300));
  for (let k = 0; k < n; k++) { const i = FISH_ORDER[k % 3]; tiers[i] = Math.min(3, s0 + 2, tiers[i] + 1); }
  return { tiers, n, size: Math.min(...tiers), next: n < 6 ? (n + 1) * 300 : null, units: tiers.map((tr, i) => FISH_LINES[i][tr]) };
}
function initFish() {
  for (const c of camps) if (isF(c)) { c.start = typeof c.start === 'number' ? c.start : c.tier === 'FS' ? 0 : 1; c.fish = fishStage(c, 0); c.tier = 'F' + 'SMLA'[c.fish.size]; }
}
let fishEvo = 0;
function applyFish(t) {
  const n = Math.min(6, Math.floor(t / 300));
  if (n === fishEvo) return;
  fishEvo = n;
  for (const c of camps) {
    if (!isF(c)) continue;
    c.fish = fishStage(c, t);
    const nt = 'F' + 'SMLA'[c.fish.size];
    if (nt !== c.tier) { c.tier = nt; const b = pins.get(c.id); if (b) b.querySelector('.head').innerHTML = campIcon(nt); }
  }
  stylePins(); renderCreeps();
  if (camps.find(c => c.id === sel && isF(c))) showCard();
}
addEventListener('gametime', e => applyFish(e.detail.seconds));
// row of creep pictures with name + level under each (used in camp popups)
function unitPics(units, counts) {
  return '<span class="upics">' + units.map(u => `<span class="up${creepSel.has(u) ? ' sel' : ''}"><img src="${creepImg(u)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"><span>${counts && counts[u] > 1 ? counts[u] + '× ' : ''}${esc(u)}${LEVELS[u] ? ` <em>Lv ${LEVELS[u]}</em>` : ''}</span></span>`).join('') + '</span>';
}
function fishHTML(c) {
  const f = c.fish, count = {};
  f.units.forEach(u => count[u] = (count[u] || 0) + 1);
  return `<h3>At ${fmt(gameTime)}</h3><ul class="pool"><li>${unitPics(Object.keys(count), count)}<span>${f.n} of 6 evolutions done${f.next ? ` · next at ${fmt(f.next)}` : ' · fully evolved'}</span></li></ul>`;
}

/* ---------- game clock ----------
   Game time from 00:00 to 30:00 (in seconds). Nothing uses it yet; later it will drive
   neutral ability levels and the flooded (amphibian) camp stage. Listen with:
   addEventListener('gametime', e => e.detail.seconds) */
const GAME_MAX = 1800;
let gameTime = 0;
const fmt = s => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(Math.floor(s % 60)).padStart(2, '0');
function setGameTime(s) {
  const t = clamp(s, 0, GAME_MAX), whole = Math.floor(t) !== Math.floor(gameTime);
  gameTime = t;
  $('#clockTime').textContent = fmt(t);
  $('#clockRange').value = Math.floor(t);
  if (whole) dispatchEvent(new CustomEvent('gametime', { detail: { seconds: Math.floor(t) } }));
}
$('#clockRange').addEventListener('input', e => setGameTime(+e.target.value));
$('#clockReset').addEventListener('click', () => setGameTime(0));

/* if the page first loaded while hidden (0×0), centre the map once it gets a real size */
let wasTiny = innerWidth < 50 || innerHeight < 50;
addEventListener('resize', () => { if (wasTiny && innerWidth >= 50 && innerHeight >= 50 && view) { wasTiny = false; home(); } });

/* ---------- loop ---------- */
function loop(now) {
  if (view) {
    view.frame(now);
  }
  requestAnimationFrame(loop);
}

/* ---------- start ---------- */
setSide(innerWidth < 820 ? false : ui.side !== false, false);
build().then(() => {
  makePins(); renderFilters(); renderList(); renderCreeps();
  $('#legendIcons').innerHTML = [['S', 'Small'], ['M', 'Medium'], ['L', 'Large'], ['A', 'Ancient'], ['FM', 'Flooded']].map(([t, l]) => `<span><i class="li">${campIcon(t)}</i>${l}</span>`).join(' ');
  requestAnimationFrame(loop);
  $('#loader').classList.add('gone');
  const h = location.hash.slice(1);
  if (h.startsWith('camp-')) { const c = camps.find(c => 'camp-' + c.id === h); setMode('explore', true); if (c) select(c); else home(); }
  else { setMode('explore', true); home(); }
}).catch(err => { $('#ltext').textContent = 'Something went wrong loading the map: ' + err.message; });

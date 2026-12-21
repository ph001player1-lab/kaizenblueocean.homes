// «Житель будущего» (/future/): ваш город в 2126 году на планете.
//
// Шесть ориентаций — из паспорта на этом устройстве, со ссылки друга или выбранные здесь —
// это одна из 45 360 конфигураций модели Pluribus (vendor/pluribus.js). Тяжёлое посчитано
// заранее (assets/future/world.bin, собирает tools/export-world.mjs в репозитории Pluribus):
// кто в каком городе живёт в 2126 году и как устроены 200 стран сегодня. Здесь досчитывается
// один человек: его город, совпадение с законами и шесть частей его дня — сегодня и в 2126.
//
// Где на планете стоит город — условно. Широта — по климату: тропики у экватора, полярные —
// у полюсов. По долготе города лежат по порядку «общество → деньги → мировоззрение → быт →
// отношения» и только на суше (маска воды — та же, что у планеты). Чем ближе, тем больше общего.
//
// Имя спрашиваем только для карточки: оно живёт в ссылке (?t=коды&n=имя) и в картинке,
// а на устройстве — в localStorage. На сервер ничего не уходит.
//
// Ниже на странице — «Соседи» (neighbours.js): сколько людей с паспортом живёт в вашем городе
// и рядом, и «Своя цивилизация» (civ.js): рычажки законов и сравнение двух миров.

import * as THREE from './vendor/three.module.min.js';
import { Planet, webglAvailable } from './planet.js';
import { ORIENTATIONS } from './passport.js';
import {
  AXES, RADIX, DIGITS, encode, prepare, todayFrame, personToday, cityFrame, personCity,
} from './vendor/pluribus.js';

const DEG = Math.PI / 180;
const KEY = { pick: 'kbo.future.pick', name: 'kbo.future.name' };
const PASSPORT = ['kbo.passport.done', 'kbo.passport.pending'];
const LAW = ['Климат', 'Отношения', 'Быт', 'Общество', 'Деньги', 'Мировоззрение'];
const PART = ['111 — хочу, согласен, можно', 'Закон против «хочу»', 'Трение с соседями', 'Не тот климат', 'Работа ради денег', 'Неустранимое'];
// Полосы широт по климату (по модулю широты). Тропики — одна полоса через экватор.
const BANDS = [[0, 23], [23, 35], [35, 55], [55, 66], [66, 84]];
// Порядок осей по долготе: снаружи — общество, внутри — отношения.
const REST = [3, 4, 5, 2, 1];
const SPAN = REST.reduce((n, a) => n * RADIX[a], 1);   // 9072 города в каждой полосе
const COLOR = { city: '#e6c585', me: '#6cf5df', friend: '#fff1d2' };

const store = {
  get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* без памяти — не страшно */ } },
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cleanName = (s) => String(s || '').replace(/[<>"&\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
const nf = (x, d = 0) => x.toLocaleString('ru-RU', { maximumFractionDigits: d, minimumFractionDigits: d });
const pct = (x, d = 0) => `${nf(x * 100, d)}%`;
function people(n) {
  if (n >= 1e9) return `${nf(n / 1e9, 1)} млрд`;
  if (n >= 1e6) return `${nf(n / 1e6, n >= 1e7 ? 0 : 1)} млн`;
  if (n >= 1e3) return `${nf(n / 1e3)} тыс.`;
  return nf(n);
}
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Варианты осей в порядке модели, с подписями из паспорта.
const OPT = AXES.map((ax, i) => ax.opts.map(([code]) => {
  const o = ORIENTATIONS[i].options.find((x) => x[1] === code);
  return { code, v: o ? o[0] : 0, label: o ? o[2] : code };
}));
const codes = (pick, sep = ' · ') => pick.map((k, i) => OPT[i][k].code).join(sep);
const pickOf = (c) => Array.from(DIGITS.subarray(c * 6, c * 6 + 6));

export async function init() {
  const root = document.querySelector('[data-future]');
  if (!root || root.dataset.ready) return;
  root.dataset.ready = '1';
  const $ = (s) => document.querySelector(s);
  const card = $('[data-card]');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── модель: готовый мир + расчёт одного человека ──
  let world;
  try {
    world = await loadWorld(new URL('assets/future/world.bin', import.meta.url));
  } catch (e) {
    console.error('Мир будущего не загрузился', e);
    card.innerHTML = '<p class="card__wait">Не получилось загрузить расчёт. Обновите страницу.</p>';
    return;
  }
  const { head } = world;
  const ctx = prepare(head.params);
  const states = { norms: Array.from(world.norms), pop: Array.from(world.pop) };
  const tf = todayFrame(ctx, states, { comp: world.comp });
  const cf = cityFrame(ctx, world.cityOf);
  const alive = [];
  for (let c = 0; c < cf.cmass.length; c++) if (cf.cmass[c] > 0) alive.push(c);
  const largest = alive.reduce((b, c) => (cf.cmass[c] > cf.cmass[b] ? c : b), alive[0]);
  const common = ctx.shares.map((s) => s.indexOf(Math.max(...s)));
  fillFigures(head);

  function person(pick) {
    const p = encode(pick);
    const u = personCity(ctx, cf, p);
    const t = personToday(ctx, tf, p);
    return { p, pick, u, t, city: u.city, home: states.norms[t.home] };
  }

  // ── кто вы и кто друг ──
  function fromPassport() {
    const src = PASSPORT.map((k) => store.get(k)).find((x) => x && x.o);
    if (!src) return null;
    const digits = (v) => (Array.isArray(v) ? v : String(v == null ? '' : v).split('')).map(Number);
    const o = digits(src.o);
    const al = digits(src.al);
    if (o.length !== 6) return null;
    const skipped = [];
    const pick = o.map((v, i) => {
      const k = OPT[i].findIndex((x) => x.v === v);
      if (k < 0) skipped.push(i);
      return k < 0 ? common[i] : k;
    });
    const also = pick.map((k, i) => {
      const a = al.length === 6 ? OPT[i].findIndex((x) => x.v === al[i]) : -1;
      return a >= 0 && a !== k ? a : -1;
    });
    return { pick, also, skipped, source: 'passport' };
  }
  const parseCodes = (text) => {
    const parts = String(text || '').toUpperCase().split(/[^A-Z]+/).filter(Boolean);
    if (parts.length !== 6) return null;
    const pick = parts.map((code, i) => OPT[i].findIndex((o) => o.code === code));
    return pick.every((k) => k >= 0) ? pick : null;
  };

  const passport = fromPassport();
  const saved = parseCodes(store.get(KEY.pick));
  const params = new URLSearchParams(location.search);
  const friendPick = parseCodes(params.get('t'));
  const st = {
    era: 'utopia',
    me: null,
    friend: friendPick ? { pick: friendPick, name: cleanName(params.get('n')) } : null,
    focus: friendPick ? 'friend' : 'me',
    name: cleanName(store.get(KEY.name) || ''),
    moved: false,
  };
  if (saved) st.me = { pick: saved, also: passport ? passport.also.map((a, i) => (a !== saved[i] ? a : -1)) : [], skipped: [], source: 'saved' };
  else if (passport) st.me = passport;
  else if (!st.friend) st.me = { pick: pickOf(largest), also: [], skipped: [], source: 'example' };
  const res = { me: null, friend: null };
  let civ = null;   // «Своя цивилизация», когда загрузится
  let nbr = null;   // «Соседи», когда загрузятся
  let road = null;  // «Дорога отсюда», когда загрузится
  const recompute = () => {
    res.me = st.me ? person(st.me.pick) : null;
    res.friend = st.friend ? person(st.friend.pick) : null;
  };
  recompute();

  // ── планета ──
  const hero = root;
  const slot = $('#fut-slot');
  const canvas = $('#fut-planet');
  const pinsBox = root.querySelector('.fut__pins');
  const globe = { planet: null, ready: false, geo: null, cities: null, countries: null, marks: {}, pins: {}, tween: null, seen: true };

  function placeOf(mask) {
    // Суша по полосам: колонка за колонкой с запада на восток, в колонке — змейкой.
    const bands = BANDS.map(([lo, hi], ci) => {
      const out = [];
      const halves = ci === 0 ? [[-hi, hi]] : [[lo, hi], [-hi, -lo]];
      halves.forEach(([a, b], hIdx) => {
        const rows = [];
        for (let r = 0; r < 180; r++) { const lat = 89.5 - r; if (lat >= a && lat < b) rows.push(r); }
        for (let col = 0; col < 360; col++) {
          const rr = (col + hIdx) % 2 ? rows.slice().reverse() : rows;
          for (const r of rr) if (mask[r * 360 + col]) out.push(r * 360 + col);
        }
      });
      return out;
    });
    const cache = new Map();
    return (c) => {
      if (cache.has(c)) return cache.get(c);
      const cells = bands[DIGITS[c * 6]];
      let rank = 0;
      for (const a of REST) rank = rank * RADIX[a] + DIGITS[c * 6 + a];
      const cell = cells[Math.min(cells.length - 1, Math.floor(((rank + 0.5) / SPAN) * cells.length))];
      let h = Math.imul(c ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
      h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
      const at = {
        lat: 89.5 - Math.floor(cell / 360) + ((h & 255) / 255 - 0.5) * 0.9,
        lon: (cell % 360) - 179.5 + (((h >>> 8) & 255) / 255 - 0.5) * 0.9,
      };
      cache.set(c, at);
      return at;
    };
  }
  const vec = ({ lat, lon }, r = 1.012) => {
    const t = (90 - lat) * DEG;
    const f = (lon + 180) * DEG;
    return new THREE.Vector3(-Math.cos(f) * Math.sin(t) * r, Math.cos(t) * r, Math.sin(f) * Math.sin(t) * r);
  };

  async function landMask() {
    const img = new Image();
    img.src = new URL('assets/planet/water-2k.png', import.meta.url).href;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 360; c.height = 180;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, 360, 180);
    const d = g.getImageData(0, 0, 360, 180).data;
    const mask = new Uint8Array(360 * 180);
    for (let i = 0; i < mask.length; i++) mask[i] = d[i * 4] < 128 ? 1 : 0;
    return mask;
  }

  const DOT_VERT = `
    attribute float aSize;
    attribute float aBright;
    uniform float uScale;
    varying float vA;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      float face = dot(normalize(wp.xyz), normalize(cameraPosition - wp.xyz));
      vA = aBright * smoothstep(0.02, 0.3, face);
      gl_PointSize = aSize * uScale;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`;
  const DOT_FRAG = `
    uniform vec3 uColor;
    varying float vA;
    void main() {
      float r = length(gl_PointCoord - 0.5) * 2.0;
      float a = (1.0 - smoothstep(0.3, 1.0, r)) * vA;
      if (a < 0.01) discard;
      gl_FragColor = vec4(uColor, a);
      #include <colorspace_fragment>
    }`;
  const MARK_FRAG = `
    uniform vec3 uColor;
    uniform float uTime, uMotion;
    varying float vA;
    void main() {
      float r = length(gl_PointCoord - 0.5) * 2.0;
      float core = 1.0 - smoothstep(0.2, 0.28, r);
      float pr = 0.66 + 0.14 * sin(uTime * 2.4) * uMotion;
      float ring = 1.0 - smoothstep(0.0, 0.07, abs(r - pr));
      float halo = (1.0 - smoothstep(0.0, 1.0, r)) * 0.22;
      float a = max(core, max(ring * 0.9, halo)) * vA;
      if (a < 0.01) discard;
      gl_FragColor = vec4(uColor, a);
      #include <colorspace_fragment>
    }`;

  function dots(list, color, frag = DOT_FRAG, extra = {}) {
    const pos = new Float32Array(list.length * 3);
    const size = new Float32Array(list.length);
    const bright = new Float32Array(list.length);
    list.forEach((d, i) => { d.v.toArray(pos, i * 3); size[i] = d.size; bright[i] = d.bright; });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aBright', new THREE.BufferAttribute(bright, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uScale: { value: 1 }, ...extra },
      vertexShader: DOT_VERT, fragmentShader: frag, transparent: true, depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.renderOrder = 3;
    pts.frustumCulled = false;
    return pts;
  }

  function mark(color) {
    const m = dots([{ v: new THREE.Vector3(0, 0, 1.02), size: 34, bright: 1 }], color, MARK_FRAG,
      { uTime: globe.planet.shared.uTime, uMotion: { value: reduced ? 0 : 1 } });
    m.renderOrder = 4;
    m.visible = false;
    return m;
  }

  function buildLayers(place) {
    const P = globe.planet;
    const max = Math.log10(cf.cmass[largest] / 5000);
    globe.cities = dots(alive.map((c) => {
      const t = Math.min(1, Math.max(0, Math.log10(cf.cmass[c] / 5000) / max));
      return { v: vec(place(c)), size: 1.7 + 4.6 * t ** 1.2, bright: 0.5 + 0.5 * t };
    }), COLOR.city);
    const pmax = Math.max(...states.pop);
    globe.countries = dots(states.norms.map((c, s) => {
      const t = Math.sqrt(states.pop[s] / pmax);
      return { v: vec(place(c)), size: 4 + 12 * t, bright: 0.6 + 0.4 * t };
    }), COLOR.city);
    globe.marks.me = mark(COLOR.me);
    globe.marks.friend = mark(COLOR.friend);
    [globe.cities, globe.countries, globe.marks.me, globe.marks.friend].forEach((o) => P.spin.add(o));
    globe.place = place;
  }

  function pin(kind) {
    const el = document.createElement('span');
    el.className = `pin pin--${kind}`;
    el.hidden = true;
    pinsBox.append(el);
    return el;
  }

  function placeMarks() {
    if (!globe.ready) return;
    const today = st.era === 'today';
    globe.cities.visible = !today;
    globe.countries.visible = today;
    for (const who of ['me', 'friend']) {
      const r = res[who];
      const m = globe.marks[who];
      m.visible = !!r;
      if (!r) { globe.pins[who].hidden = true; continue; }
      const at = globe.place(today ? r.home : r.city);
      const v = vec(at, 1.016);
      m.geometry.attributes.position.setXYZ(0, v.x, v.y, v.z);
      m.geometry.attributes.position.needsUpdate = true;
      m.userData = { v, at };
      globe.pins[who].textContent = who === 'me' ? 'Вы' : (st.friend.name || 'Друг');
    }
  }

  function aim(at) {
    const f = (at.lon + 180) * DEG;
    return { y: -Math.atan2(-Math.cos(f), Math.sin(f)), x: Math.max(-62, Math.min(62, at.lat)) * DEG };
  }
  function focusOn(who, instant = false) {
    const m = globe.marks[who];
    if (!globe.ready || !m || !m.userData.at) return;
    const to = aim(m.userData.at);
    const { spin, tilt } = globe.planet;
    if (instant || reduced) {
      spin.rotation.y = to.y; tilt.rotation.x = to.x; globe.tween = null;
      onSettled();
      return;
    }
    globe.tween = { fy: spin.rotation.y, dy: wrap(to.y - spin.rotation.y), fx: tilt.rotation.x, dx: to.x - tilt.rotation.x, t: 0, dur: 1.6 };
  }

  function frame(dt) {
    const P = globe.planet;
    const tw = globe.tween;
    if (tw) {
      tw.t += dt;
      const k = ease(Math.min(1, tw.t / tw.dur));
      P.spin.rotation.y = tw.fy + tw.dy * k;
      P.tilt.rotation.x = tw.fx + tw.dx * k;
      if (tw.t >= tw.dur) { globe.tween = null; onSettled(); }
    }
    P.tilt.updateMatrixWorld();
    const g = globe.geo;
    if (!g) return;
    const cam = P.camera.position;
    for (const who of ['me', 'friend']) {
      const el = globe.pins[who];
      const m = globe.marks[who];
      if (!m.visible || !m.userData.v) { el.hidden = true; continue; }
      const w = m.userData.v.clone().applyMatrix4(P.spin.matrixWorld);
      const face = w.clone().normalize().dot(cam.clone().sub(w).normalize());
      el.hidden = face < 0.15;
      if (el.hidden) continue;
      w.project(P.camera);
      el.style.transform = `translate(${((w.x + 1) / 2) * g.w}px, ${((1 - w.y) / 2) * g.h}px)`;
    }
  }

  function layout() {
    const P = globe.planet;
    if (!P) return;
    const h = hero.getBoundingClientRect();
    const s = slot.getBoundingClientRect();
    if (!h.width || !s.width) return;
    const cx = s.left - h.left + s.width / 2;
    const cy = s.top - h.top + s.height / 2;
    const r = (Math.min(s.width, s.height) / 2) * 0.9;
    globe.geo = { w: h.width, h: h.height, cx, cy, r };
    P.layout(h.width, h.height, cx, cy, r);
    if (globe.ready) {
      const scale = P.renderer.getPixelRatio() * Math.max(0.7, Math.min(1.5, r / 300));
      [globe.cities, globe.countries, globe.marks.me, globe.marks.friend].forEach((o) => { o.material.uniforms.uScale.value = scale; });
    }
  }

  function run() {
    const P = globe.planet;
    if (!P) return;
    if (globe.seen && !document.hidden && !root.closest('[hidden]')) P.start(); else P.stop();
  }

  function drag() {
    let last = null;
    slot.addEventListener('pointerdown', (e) => {
      if (!globe.ready) return;
      last = { x: e.clientX, y: e.clientY, id: e.pointerId, touch: e.pointerType === 'touch' };
      slot.setPointerCapture(e.pointerId);
      slot.classList.add('is-drag');
    });
    slot.addEventListener('pointermove', (e) => {
      if (!last || e.pointerId !== last.id) return;
      const P = globe.planet;
      globe.tween = null;
      P.spin.rotation.y += (e.clientX - last.x) * 0.006;
      if (!last.touch) P.tilt.rotation.x = Math.max(-1.2, Math.min(1.2, P.tilt.rotation.x + (e.clientY - last.y) * 0.006));
      last.x = e.clientX; last.y = e.clientY;
      if (!st.moved) { st.moved = true; renderCard(); }
    });
    const end = () => { last = null; slot.classList.remove('is-drag'); };
    slot.addEventListener('pointerup', end);
    slot.addEventListener('pointercancel', end);
  }

  async function initGlobe() {
    if (!webglAvailable()) { root.classList.add('is-nogl'); return; }
    const mask = landMask().catch(() => null);
    const P = new Planet(canvas, {
      reducedMotion: reduced,
      textureBase: new URL('assets/planet/', import.meta.url).href,
      onReady: async (err) => {
        const m = await mask;
        if (err || !m) { root.classList.add('is-nogl'); return; }
        P.autoSpin = false;
        P.tilt.rotation.order = 'ZXY';
        P.tilt.rotation.set(0, 0, -0.18);
        P.set(st.era === 'utopia' ? 1 : 0, st.era === 'utopia' ? 1 : 0, { instant: true });
        buildLayers(placeOf(m));
        globe.pins.me = pin('me');
        globe.pins.friend = pin('friend');
        globe.ready = true;
        P.onFrame = frame;
        placeMarks();
        layout();
        focusOn(st.focus, true);
        canvas.classList.add('is-ready');
        root.classList.add('is-live');
        run();
      },
    });
    globe.planet = P;
    layout();
    const ro = new ResizeObserver(layout);
    ro.observe(hero);
    ro.observe(slot);
    if (document.fonts) document.fonts.ready.then(layout);
    let queued = false;
    window.addEventListener('scroll', () => {
      if (queued || !globe.seen) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; layout(); });
    }, { passive: true });
    const io = new IntersectionObserver(([entry]) => { globe.seen = entry.isIntersecting; run(); });
    io.observe(hero);
    document.addEventListener('visibilitychange', run);
    window.addEventListener('hashchange', () => setTimeout(() => { layout(); run(); }, 0));
    drag();
  }

  // ── карточка рядом с планетой ──
  function lawRows(pick, law, also = [], you = true) {
    return law.map((k, i) => {
      const mine = pick[i] === k;
      const ok = also[i] === k;
      const want = OPT[i][pick[i]].label;
      const note = mine ? (you ? 'как вы хотите' : 'совпадает') : ok ? 'тоже подходит' : `${you ? 'вы хотите' : 'хочет'}: ${want}`;
      return `<li class="${mine ? 'is-ok' : ok ? 'is-also' : 'is-yield'}"><span>${LAW[i]}</span><b>${esc(OPT[i][k].label)}</b><em>${esc(note)}</em></li>`;
    }).join('');
  }
  function bar(parts) {
    return `<div class="pbar" role="img" aria-label="${esc(parts.map((x, i) => `${PART[i]}: ${pct(x)}`).join('; '))}">${
      parts.map((x, i) => (x >= 0.004 ? `<i class="pc${i}" style="width:${(x * 100).toFixed(2)}%"></i>` : '')).join('')}</div>
      <ul class="plegend">${parts.map((x, i) => `<li><i class="pc${i}"></i>${PART[i]}<b>${pct(x)}</b></li>`).join('')}</ul>`;
  }
  const agree = (a, b) => a.reduce((n, k, i) => n + (k === b[i] ? 1 : 0), 0);

  function renderCard() {
    const who = st.focus === 'friend' && res.friend ? 'friend' : 'me';
    const r = res[who];
    const fname = st.friend ? (st.friend.name || 'друг') : '';
    const tabs = res.me && res.friend ? `<div class="card__tabs" role="group" aria-label="Чей город показать">
      <button type="button" data-focus="me" aria-pressed="${who === 'me'}">Вы</button>
      <button type="button" data-focus="friend" aria-pressed="${who === 'friend'}">${esc(st.friend.name || 'Друг')}</button></div>` : '';
    if (!r) {
      card.innerHTML = '<p class="card__wait">Выберите шесть ориентаций ниже — и мы найдём ваш город.</p>';
      return;
    }
    const today = st.era === 'today';
    const mine = who === 'me';
    const also = mine && st.me.also ? st.me.also : [];
    const u = r.u;
    const t = r.t;
    const k111 = today ? t.parts[0] : u.parts[0];
    const other = today ? u.parts[0] : t.parts[0];
    const law = pickOf(today ? r.home : r.city);
    const titleWho = today
      ? (mine ? 'Ваша страна сегодня' : `Страна друга сегодня · ${esc(fname)}`)
      : (mine ? 'Ваш город в 2126' : `Город друга в 2126 · ${esc(fname)}`);
    const example = mine && st.me.source === 'example' ? '<span class="card__tag">пример</span>' : '';
    const sub = today
      ? `Одна из ${nf(states.norms.length)} стран. ${mine ? 'Скорее всего, вы родились бы' : 'Скорее всего, здесь родился бы человек с такими ответами'} в&nbsp;стране с&nbsp;такими законами: шанс ${pct(t.birth[t.home])}. Уехать сегодня может ${pct(ctx.P.migration, 1)} людей.`
      : `≈&nbsp;${people(u.people)} жителей по модели.${r.city !== r.p ? ' Свой город у&nbsp;таких ответов слишком мал&nbsp;— это ближайший похожий.' : ''}`;
    const matchNow = today ? `${nf(t.match, 1)}` : `${u.match}`;
    const both = res.me && res.friend
      ? `<p class="card__pair">Вы и&nbsp;${esc(st.friend.name || 'друг')} совпадаете по&nbsp;<b>${agree(res.me.pick, res.friend.pick)} из&nbsp;6</b> ориентаций.</p>` : '';
    card.innerHTML = `${tabs}
      <p class="card__who">${titleWho}${example}</p>
      <h2 class="card__code">${codes(law)}</h2>
      <p class="card__sub">${sub}</p>
      <div class="figs">
        <div><p>Законы совпадают${today ? ', в&nbsp;среднем' : ''}</p><b>${matchNow}<small> из&nbsp;6</small></b><span>${today ? `в&nbsp;2126&nbsp;— ${u.match}` : `сегодня&nbsp;— ${nf(t.match, 1)}`}</span></div>
        <div><p>Жизнь по&nbsp;любви</p><b>${pct(k111)}</b><span>${today ? 'в&nbsp;2126' : 'сегодня'}&nbsp;— ${pct(other)}</span></div>
      </div>
      ${both}
      <ul class="laws">${lawRows(r.pick, law, also, mine)}</ul>
      <p class="card__h">Из чего состоит день</p>
      ${bar(today ? t.parts : u.parts)}
      <div class="card__btns">
        ${res.me ? '<a class="btn btn--shine" href="#share">Поделиться ↓</a>' : '<a class="btn btn--shine" href="#orient">Найти свой город ↓</a>'}
        <a class="btn btn--line" href="#orient">${res.me ? 'Изменить ответы' : 'Выбрать ответы'} ↓</a>
        ${globe.ready && st.moved ? '<button type="button" class="btn btn--line" data-refocus>Вернуть к городу</button>' : ''}
      </div>`;
    card.querySelectorAll('[data-focus]').forEach((b) => b.addEventListener('click', () => {
      st.focus = b.dataset.focus;
      st.moved = false;
      renderCard();
      focusOn(st.focus);
    }));
    const back = card.querySelector('[data-refocus]');
    if (back) back.addEventListener('click', () => { st.moved = false; renderCard(); focusOn(who); });
  }

  // ── время: сегодня или 2126 ──
  document.querySelectorAll('[data-era]').forEach((b) => b.addEventListener('click', () => {
    if (st.era === b.dataset.era) return;
    st.era = b.dataset.era;
    document.querySelectorAll('[data-era]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.era === st.era)));
    root.dataset.era = st.era;
    if (globe.planet) globe.planet.set(st.era === 'utopia' ? 1 : 0, st.era === 'utopia' ? 1 : 0);
    placeMarks();
    st.moved = false;
    renderCard();
    focusOn(st.focus === 'friend' && res.friend ? 'friend' : 'me');
  }));

  // ── шесть ориентаций ──
  const grid = $('[data-orient]');
  const srcNote = $('[data-src]');
  function renderOrient() {
    grid.innerHTML = AXES.map((_, i) => `<label class="sel" for="fo-${i}"><span>${ORIENTATIONS[i].name}<small>${esc(ORIENTATIONS[i].ask)}</small></span>
      <select id="fo-${i}" data-axis="${i}">${st.me ? '' : '<option value="" selected>Выберите…</option>'}${
        OPT[i].map((o, k) => `<option value="${k}"${st.me && st.me.pick[i] === k ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label>`).join('');
    grid.querySelectorAll('select').forEach((s) => s.addEventListener('change', onPick));
    renderSource();
  }
  function renderSource() {
    const me = st.me;
    const fromPass = passport && me && me.source !== 'passport' && codes(passport.pick) !== codes(me.pick);
    let text = '';
    if (!me) text = st.friend ? `Это город по ссылке${st.friend.name ? ` от&nbsp;${esc(st.friend.name)}` : ''}. Выберите свои шесть ответов&nbsp;— и&nbsp;увидите свой город рядом.` : 'Выберите шесть ответов.';
    else if (me.source === 'passport') text = 'Взяли из&nbsp;вашего когнитивного паспорта на&nbsp;этом устройстве. Поменяйте любой ответ&nbsp;— город пересчитается сразу.';
    else if (me.source === 'example') text = 'Пока это пример&nbsp;— самый большой город модели. Выберите свои ответы или&nbsp;<a href="#passport">заполните паспорт</a>.';
    else text = 'Выбрано здесь. Поменяйте любой ответ&nbsp;— город пересчитается сразу.';
    if (me && me.skipped && me.skipped.length) text += ` В&nbsp;паспорте нет ответа про ${me.skipped.map((i) => LAW[i].toLowerCase()).join(', ')}&nbsp;— взяли самый частый вариант.`;
    srcNote.innerHTML = text + (fromPass ? ' <button type="button" class="linkish" data-from-passport>Вернуть ответы из&nbsp;паспорта</button>' : '');
    const b = srcNote.querySelector('[data-from-passport]');
    if (b) b.addEventListener('click', () => {
      st.me = passport;
      store.set(KEY.pick, null);
      update();
      renderOrient();
    });
  }
  function onPick() {
    const vals = [...grid.querySelectorAll('select')].map((s) => s.value);
    if (vals.some((v) => v === '')) return;
    const pick = vals.map(Number);
    const prev = st.me;
    const also = passport ? passport.also.map((a, i) => (a !== pick[i] ? a : -1)) : [];
    st.me = { pick, also, skipped: [], source: passport && codes(passport.pick) === codes(pick) ? 'passport' : 'saved' };
    store.set(KEY.pick, st.me.source === 'saved' ? codes(pick, '-') : null);
    if (!prev) { st.focus = 'me'; renderOrient(); }
    st.focus = 'me';
    update();
    renderSource();
  }

  // ── всё пересчитать и показать ──
  function update() {
    recompute();
    if (civ) civ.refresh();
    if (nbr) nbr.refresh();
    if (road) road.refresh();
    st.moved = false;
    placeMarks();
    renderCard();
    focusOn(st.focus === 'friend' && res.friend ? 'friend' : 'me');
    scheduleCard();
  }

  // ── карточка для отправки ──
  const nameInput = $('#fut-name');
  const shareCanvas = $('[data-card-canvas]');
  const msg = $('[data-share-msg]');
  let snap = null;
  let cardTimer = 0;
  nameInput.value = st.name;
  nameInput.addEventListener('input', () => {
    st.name = cleanName(nameInput.value);
    store.set(KEY.name, st.name);
    scheduleCard();
  });

  function shareUrl() {
    const q = `?t=${codes(st.me.pick, '-')}${st.name ? `&n=${encodeURIComponent(st.name)}` : ''}`;
    return document.body.dataset.page ? `${location.origin}/future/${q}` : `${location.origin}${location.pathname}${q}#future`;
  }
  function shareText() {
    const r = res.me;
    return `${st.name ? `${st.name}: мой` : 'Мой'} город в 2126 году — ${codes(r.pick)}. Законы совпадают со мной по ${r.u.match} из 6, жизнь по любви — ${pct(r.u.parts[0])} (сегодня — ${pct(r.t.parts[0])}). А где ваш?`;
  }
  // Снимок планеты с вашим городом — сразу после отрисовки, пока кадр не стёрт.
  function onSettled() {
    if (!globe.ready || st.focus !== 'me' || !res.me || st.era !== 'utopia' || !globe.geo) return;
    const P = globe.planet;
    P.renderer.render(P.scene, P.camera);
    const g = globe.geo;
    const k = P.renderer.getPixelRatio();
    const side = g.r * 2.3;
    const c = snap || document.createElement('canvas');
    c.width = 640; c.height = 640;
    const x = c.getContext('2d');
    x.clearRect(0, 0, 640, 640);
    try {
      x.drawImage(P.renderer.domElement, (g.cx - side / 2) * k, (g.cy - side / 2) * k, side * k, side * k, 0, 0, 640, 640);
      snap = c;
      scheduleCard();
    } catch (e) { /* снимок не удался — нарисуем планету без него */ }
  }
  function scheduleCard() {
    clearTimeout(cardTimer);
    cardTimer = setTimeout(drawCard, 60);
  }
  async function drawCard() {
    const r = res.me;
    const W = 1200;
    const H = 630;
    const g = shareCanvas.getContext('2d');
    if (document.fonts) {
      await Promise.all(['400 40px Onest', '600 40px Onest', '600 20px Unbounded'].map((f) => document.fonts.load(f).catch(() => null)));
    }
    const bg = g.createRadialGradient(880, 300, 40, 880, 300, 760);
    bg.addColorStop(0, '#123139'); bg.addColorStop(0.45, '#0b2025'); bg.addColorStop(1, '#071519');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(230,197,133,.45)'; g.lineWidth = 1.5;
    g.strokeRect(22.5, 22.5, W - 45, H - 45);
    if (snap) g.drawImage(snap, 590, 15, 600, 600);
    else {
      const o = g.createRadialGradient(850, 280, 20, 890, 315, 250);
      o.addColorStop(0, '#7fb8e6'); o.addColorStop(0.55, '#2f6fa6'); o.addColorStop(1, '#0e2a47');
      g.fillStyle = o; g.beginPath(); g.arc(890, 315, 230, 0, Math.PI * 2); g.fill();
    }
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#e6c585'; g.font = '600 15px Unbounded, Onest, sans-serif';
    g.fillText('KAIZEN BLUE OCEAN', 84, 98);
    g.fillStyle = '#6cf5df'; g.font = '600 17px Onest, sans-serif';
    g.fillText('ЖИТЕЛЬ БУДУЩЕГО · 2126', 84, 150);
    g.fillStyle = '#fff1d2'; g.font = '400 64px Georgia, "Times New Roman", serif';
    g.fillText(fit(g, st.name || 'Мой город', 520), 84, 228);
    if (!r) return;
    g.fillStyle = '#e6c585'; g.font = '600 30px Onest, sans-serif';
    g.fillText(codes(r.pick), 84, 286);
    const row = (y, label, big, small) => {
      g.fillStyle = 'rgba(255,241,210,.72)'; g.font = '400 20px Onest, sans-serif';
      g.fillText(label, 84, y);
      g.fillStyle = '#fff1d2'; g.font = '400 52px Georgia, serif';
      g.fillText(big, 84, y + 56);
      const w = g.measureText(big).width;
      g.fillStyle = 'rgba(255,241,210,.62)'; g.font = '400 20px Onest, sans-serif';
      g.fillText(small, 84 + w + 16, y + 54);
    };
    row(350, 'Законы совпадают со мной', `${r.u.match} из 6`, `сегодня — ${nf(r.t.match, 1)}`);
    row(458, 'Жизнь по любви — хочу, согласен, можно', pct(r.u.parts[0]), `сегодня — ${pct(r.t.parts[0])}`);
    g.fillStyle = 'rgba(255,241,210,.62)'; g.font = '400 18px Onest, sans-serif';
    g.fillText('kaizenblueocean.homes/future · а где ваш город?', 84, 580);
    shareCanvas.setAttribute('aria-label', `Карточка: ${st.name ? `${st.name}, ` : ''}город ${codes(r.pick)}, законы совпадают по ${r.u.match} из 6, жизнь по любви ${pct(r.u.parts[0])}`);
  }
  function fit(g, text, w) {
    let s = text;
    while (g.measureText(s).width > w && s.length > 2) s = s.slice(0, -2) + '…';
    return s;
  }
  const blob = () => new Promise((ok) => shareCanvas.toBlob(ok, 'image/png'));
  const say = (text) => { msg.textContent = text; };
  $('[data-copy]').addEventListener('click', async () => {
    if (!res.me) { say('Сначала выберите шесть ответов.'); return; }
    try { await navigator.clipboard.writeText(shareUrl()); say('Ссылка скопирована.'); } catch (e) { say(shareUrl()); }
  });
  $('[data-download]').addEventListener('click', async () => {
    if (!res.me) { say('Сначала выберите шесть ответов.'); return; }
    await drawCard();
    const b = await blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = 'zhitel-budushchego.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });
  $('[data-share]').addEventListener('click', async () => {
    if (!res.me) { say('Сначала выберите шесть ответов.'); return; }
    await drawCard();
    const url = shareUrl();
    const text = shareText();
    try {
      const file = new File([await blob()], 'zhitel-budushchego.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Житель будущего', text: `${text} ${url}` });
        return;
      }
      if (navigator.share) { await navigator.share({ title: 'Житель будущего', text, url }); return; }
      await navigator.clipboard.writeText(`${text} ${url}`);
      say('Текст со ссылкой скопирован — вставьте его в сообщение.');
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      say(`Скопируйте ссылку: ${url}`);
    }
  });

  root.dataset.era = st.era;
  renderOrient();
  renderCard();
  scheduleCard();
  initGlobe();

  // ── соседи: сколько людей с паспортом живёт в вашем городе и рядом (neighbours.js) ──
  const nbrRoot = $('[data-nbr]');
  if (nbrRoot) {
    import('./neighbours.js').then((mod) => {
      nbr = mod.init({ root: nbrRoot, OPT, me: () => st.me });
    }).catch((e) => console.error('«Соседи» не загрузились', e));
  }

  // ── дорога отсюда: шаги от сегодняшнего мира к свободным городам (road.js) ──
  const roadRoot = $('[data-road]');
  if (roadRoot && head.road) {
    const startRoad = () => import('./road.js').then((mod) => {
      road = mod.init({
        root: roadRoot, head, states, comp: world.comp,
        me: () => (res.me ? { p: res.me.p, u: res.me.u, source: st.me && st.me.source } : null),
      });
    }).catch((e) => console.error('«Дорога отсюда» не загрузилась', e));
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((es) => {
        if (es.some((e) => e.isIntersecting)) { io.disconnect(); startRoad(); }
      }, { rootMargin: '600px 0px' });
      io.observe(roadRoot);
    } else startRoad();
  }

  // ── своя цивилизация: рычажки и сравнение двух миров (civ.js) ──
  const civRoot = $('[data-civ]');
  if (civRoot) {
    import('./civ.js').then((mod) => {
      civ = mod.init({
        root: civRoot, params: head.params, mass: ctx.mass, OPT, LAW, PART,
        me: () => (res.me ? { p: res.me.p, pick: res.me.pick } : null),
      });
    }).catch((e) => console.error('«Своя цивилизация» не загрузилась', e));
  }
}

// world.bin: 'PLRB', длина заголовка, заголовок JSON, массивы.
async function loadWorld(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`world.bin: ${res.status}`);
  const buf = await res.arrayBuffer();
  const magic = new TextDecoder().decode(new Uint8Array(buf, 0, 4));
  if (magic !== 'PLRB') throw new Error('world.bin: не тот формат');
  const len = new DataView(buf).getUint32(4, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, len)));
  const T = { Uint16Array, Float32Array };
  const out = { head };
  for (const [name, a] of Object.entries(head.arrays)) out[name] = new T[a.type](buf, 8 + len + a.offset, a.length);
  return out;
}

// Числа модели в тексте страницы — из того же файла, что и расчёт.
function fillFigures(head) {
  const all6 = (r) => r.matchDist[6];
  const values = {
    'today.places': nf(head.today.places),
    'utopia.places': nf(head.utopia.places),
    'utopia.halfIn': nf(head.utopia.halfIn),
    'params.minUtopia': nf(head.params.minUtopia),
    'params.needUtopia': pct(head.params.needUtopia),
    'params.needToday': pct(head.params.needToday),
    'today.k111': pct(head.today.k111),
    'utopia.k111': pct(head.utopia.k111),
    'today.all6': pct(all6(head.today), 1),
    'utopia.all6': pct(all6(head.utopia), 1),
  };
  const widths = {
    'today.k111': head.today.k111, 'utopia.k111': head.utopia.k111,
    'today.all6': all6(head.today), 'utopia.all6': all6(head.utopia),
  };
  document.querySelectorAll('[data-fig]').forEach((el) => {
    const v = values[el.dataset.fig];
    if (v != null) el.textContent = v;
  });
  document.querySelectorAll('[data-w]').forEach((el) => {
    const v = widths[el.dataset.w];
    if (v != null) el.style.width = `${(v * 100).toFixed(1)}%`;
  });
}

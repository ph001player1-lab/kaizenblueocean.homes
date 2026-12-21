// «Своя цивилизация» (/future/, раздел #civ): два мира с рычажками и их сравнение.
//
// Мир — это его правила: один закон для всех по любой из шести ориентаций (или свобода:
// у каждого города свой), выход (открыт, как сегодня, закрыт), экономика (работа ради
// денег, базовый доход, роботы), строгость законов и планета. Модель Pluribus
// (civilization() в vendor/pluribus.js) заново расселяет людей и считает долю дня по 111.
// Считает фоновый поток (civ-worker.js), чтобы страница не замирала; если потоков нет —
// страница считает сама. Посчитанные миры хранятся в памяти по ключу правил.
//
// Цена считается для закона, а не для веры или уклада: та же вера как выбор города
// ничего не стоит тем, кто её не выбрал.
//
// Правила обоих миров и выбранная ось помнятся на устройстве (localStorage).

import { AXES, RADIX, OFF, DIGITS, civilization } from './vendor/pluribus.js';

const KEY = 'kbo.future.civ';
const FREE = [-1, -1, -1, -1, -1, -1];
const WORLD = { a: 'Мир А', b: 'Мир Б' };
const store = {
  get() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } },
  set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* без памяти — не страшно */ } },
};
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (x, d = 0) => x.toLocaleString('ru-RU', { maximumFractionDigits: d, minimumFractionDigits: d });
const pct = (x, d = 0) => `${nf(x * 100, d)}%`;
function plural(n, one, few, many) {
  const a = Math.abs(Math.round(n)) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  return b >= 2 && b <= 4 ? few : many;
}
const points = (d) => `${nf(Math.abs(d))} ${plural(d, 'пункт', 'пункта', 'пунктов')}`;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const civ = (o) => ({ laws: FREE, exit: 'open', economy: 'robots', strict: 1, world: 'earth', ...o });
// Отношения MNG, быт PAT, общество CNS, мировоззрение CHR — номера вариантов в модели.
const PRESETS = [
  { id: 'today', name: 'Сегодня — 200 государств', civ: civ({ exit: 'today', economy: 'work' }) },
  { id: 'basic', name: 'Сегодня + базовый доход', civ: civ({ exit: 'today', economy: 'basic' }) },
  { id: 'utopia', name: '2126 — свободные города', civ: civ({}) },
  { id: 'faith', name: 'Одна вера для всех', civ: civ({ laws: [-1, -1, -1, -1, -1, 0] }) },
  { id: 'trad', name: 'Один традиционный уклад для всех', civ: civ({ laws: [-1, 0, 1, 3, -1, 0] }) },
  { id: 'closed', name: 'Без выхода: где родился, там и живёшь', civ: civ({ exit: 'closed' }) },
  { id: 'mars', name: 'Марс — 2 млн первых жителей', civ: civ({ world: 'mars' }) },
];
const DEFAULT = { a: 'utopia', b: 'faith' };

export function init({ root, params, mass, OPT, LAW, PART, me }) {
  const $ = (s) => root.querySelector(s);
  const panel = $('[data-civ-levers]');
  const out = $('[data-civ-out]');
  const who = $('[data-civ-who]');
  const mini = $('[data-civ-mini]');
  const tabs = root.querySelectorAll('[data-world]');
  const P = params;
  const people = (n) => (n >= 1e6 ? `${nf(n / 1e6)} млн` : `${nf(n / 1e3)} тыс.`);

  const LEVERS = [
    { k: 'exit', name: 'Выход', opts: [
      ['open', 'Открыт', 'Люди сами выбирают город с законами по себе и уходят в любой момент.'],
      ['today', 'Как сегодня', `${P.states} государств с границами. Переехать может ${pct(P.migration, 1)} людей.`],
      ['closed', 'Закрыт', `${P.states} государств, уехать нельзя: где родился, там и живёшь.`],
    ] },
    { k: 'economy', name: 'Экономика', opts: [
      ['work', 'Работа ради денег', `${pct(P.needToday)} дела — работа без желания, чтобы прожить. Свободный город прокормит себя от ${people(P.minArchipelago)} жителей.`],
      ['basic', 'Базовый доход', `Работа ради денег — ${pct(P.needBasic)} дела. Свободный город — от ${people(P.minArchipelago)} жителей.`],
      ['robots', 'Роботы', `Базовое бесплатно, работа ради денег — ${pct(P.needUtopia)} дела. Городу хватает ${nf(P.minUtopia)} жителей.`],
    ] },
    { k: 'strict', name: 'Строгость законов', opts: [
      [0.5, 'Мягкие', 'Закон вдвое мягче: несогласным чаще дают жить по-своему.'],
      [1, 'Как в модели', 'Зависит от порядка: мягче всего при анархизме, строже всего при авторитаризме.'],
      [1.5, 'Жёсткие', 'Закон в полтора раза строже.'],
    ] },
    { k: 'world', name: 'Планета', opts: [
      ['earth', 'Земля', `${nf(P.population / 1e9, 1)} млрд человек.`],
      ['mars', 'Марс', '2 млн первых жителей: городов меньше, и редким сочетаниям не хватает людей на свой город.'],
    ] },
  ];

  // ── правила миров ──
  const keyOf = (c) => JSON.stringify([c.laws, c.exit, c.economy, c.strict, c.world]);
  const presetOf = (c) => (PRESETS.find((p) => keyOf(p.civ) === keyOf(c)) || {}).id || '';
  const presetCiv = (id) => {
    const p = PRESETS.find((x) => x.id === id);
    return p ? { ...p.civ, laws: p.civ.laws.slice() } : null;
  };
  function clean(c, fallback) {
    if (!c || typeof c !== 'object') return presetCiv(fallback);
    const pick = (k, ok) => (LEVERS.find((l) => l.k === k).opts.some((o) => o[0] === c[k]) ? c[k] : ok);
    const laws = Array.isArray(c.laws) && c.laws.length === 6
      ? c.laws.map((v, i) => (Number.isInteger(v) && v >= 0 && v < RADIX[i] ? v : -1)) : FREE.slice();
    const d = presetCiv(fallback);
    return { laws, exit: pick('exit', d.exit), economy: pick('economy', d.economy), strict: pick('strict', d.strict), world: pick('world', d.world) };
  }
  const saved = store.get() || {};
  const st = {
    a: clean(saved.a, DEFAULT.a),
    b: clean(saved.b, DEFAULT.b),
    tab: 'a',
    axis: Number.isInteger(saved.axis) && saved.axis >= 0 && saved.axis < 6 ? saved.axis : null,
  };
  const save = () => store.set({ a: st.a, b: st.b, axis: st.axis });

  function desc(c) {
    const laws = c.laws.map((k, i) => (k >= 0 ? `${LAW[i].toLowerCase()}: ${OPT[i][k].label.toLowerCase()}` : null)).filter(Boolean);
    const bits = [
      { open: 'выход открыт', today: `${P.states} государств`, closed: 'выход закрыт' }[c.exit],
      { work: 'работа ради денег', basic: 'базовый доход', robots: 'роботы' }[c.economy],
    ];
    if (c.strict !== 1) bits.push(c.strict < 1 ? 'мягкие законы' : 'жёсткие законы');
    if (c.world === 'mars') bits.push('Марс');
    if (laws.length === 1) bits.push(`для всех ${laws[0]}`);
    else if (laws.length) bits.push(`${laws.length} ${plural(laws.length, 'закон', 'закона', 'законов')} для всех`);
    return cap(bits.join(' · '));
  }
  const lawText = (c) => c.laws.map((k, i) => (k >= 0 ? `${LAW[i].toLowerCase()} — ${OPT[i][k].label.toLowerCase()}` : null)).filter(Boolean).join(', ');

  // ── расчёт: фоновый поток, в памяти — по ключу правил ──
  const cache = new Map();
  const last = { a: null, b: null };
  let worker = null;
  let job = null;
  let seq = 0;
  let started = false;
  let failed = '';
  let noWorker = typeof Worker === 'undefined';
  let workerOk = false;
  let timer = 0;

  function ensureWorker() {
    if (worker) return worker;
    worker = new Worker(new URL('./civ-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      workerOk = true;
      if (!job || data.id !== job.id) return;
      if (data.error) fail(data.error); else done(job.key, data.r);
    };
    worker.onerror = (e) => {
      e.preventDefault();
      worker.terminate();
      worker = null;
      if (!workerOk) { noWorker = true; const k = job && job.key; job = null; if (k) pump(); return; }
      fail(e.message || 'ошибка потока');
    };
    return worker;
  }
  function done(key, r) {
    cache.set(key, r);
    const keep = new Set([keyOf(st.a), keyOf(st.b)]);
    for (const k of cache.keys()) if (cache.size > 14 && !keep.has(k)) cache.delete(k);
    job = null;
    failed = '';
    render();
    pump();
  }
  function fail(msg) {
    console.error('«Своя цивилизация»: расчёт не удался', msg);
    failed = 'Не получилось посчитать этот мир. Поменяйте рычажки или обновите страницу.';
    job = null;
    render();
  }
  function pump() {
    if (!started) return;
    const need = [st.a, st.b].map(keyOf).find((k) => !cache.has(k));
    if (!need) return;
    if (job && job.key === need) return;
    if (job && worker) { worker.terminate(); worker = null; }
    const id = ++seq;
    job = { key: need, id };
    const [laws, exit, economy, strict, world] = JSON.parse(need);
    const c = { laws, exit, economy, strict, world };
    if (noWorker) {
      // Без фоновых потоков: дать странице показать «Считаем…», потом считать здесь.
      setTimeout(() => {
        if (!job || job.id !== id) return;
        try { done(need, civilization(c, { params: P, full: true })); } catch (e) { fail(String(e)); }
      }, 40);
      return;
    }
    try { ensureWorker().postMessage({ id, civ: c, params: P }); } catch (e) { noWorker = true; job = null; pump(); }
  }
  function changed() {
    save();
    syncLevers();
    render();
    clearTimeout(timer);
    timer = setTimeout(pump, 180);
  }

  // ── рычажки: строятся один раз, дальше только сверяются с правилами ──
  panel.innerHTML = `
    <label class="sel civ__preset" for="civ-preset"><span>Начать с</span>
      <select id="civ-preset" data-preset><option value="" disabled>Свой мир</option>${
        PRESETS.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label>
    <fieldset class="civ__laws">
      <legend>Один закон для всех <small>«Свободно» — у каждого города или страны свой</small></legend>
      <div class="civ__lawgrid">${AXES.map((_, i) => `<label class="sel sel--sm" for="civ-law-${i}"><span>${LAW[i]}</span>
        <select id="civ-law-${i}" data-law="${i}"><option value="-1">Свободно</option>${
          OPT[i].map((o, k) => `<option value="${k}">${esc(o.label)}</option>`).join('')}</select></label>`).join('')}</div>
    </fieldset>
    ${LEVERS.map((L) => `<div class="seg" role="group" aria-labelledby="civ-${L.k}">
      <p id="civ-${L.k}">${L.name}</p>
      <div class="seg__btns">${L.opts.map(([v, name]) => `<button type="button" data-k="${L.k}" data-v="${v}">${name}</button>`).join('')}</div>
      <small data-hint="${L.k}"></small></div>`).join('')}`;

  function syncLevers() {
    const c = st[st.tab];
    tabs.forEach((b) => {
      const w = b.dataset.world;
      b.setAttribute('aria-pressed', String(w === st.tab));
      b.querySelector('small').textContent = desc(st[w]);
    });
    panel.setAttribute('aria-label', `Правила: ${WORLD[st.tab]}`);
    panel.querySelector('[data-preset]').value = presetOf(c);
    panel.querySelectorAll('[data-law]').forEach((s) => { s.value = String(c.laws[+s.dataset.law]); });
    panel.querySelectorAll('[data-k]').forEach((b) => b.setAttribute('aria-pressed', String(String(c[b.dataset.k]) === b.dataset.v)));
    LEVERS.forEach((L) => { panel.querySelector(`[data-hint="${L.k}"]`).textContent = L.opts.find((o) => o[0] === c[L.k])[2]; });
  }
  tabs.forEach((b) => b.addEventListener('click', () => { st.tab = b.dataset.world; syncLevers(); }));
  panel.querySelector('[data-preset]').addEventListener('change', (e) => {
    const c = presetCiv(e.target.value);
    if (c) { st[st.tab] = c; changed(); }
  });
  panel.querySelectorAll('[data-law]').forEach((s) => s.addEventListener('change', () => {
    const c = st[st.tab];
    st[st.tab] = { ...c, laws: c.laws.map((v, i) => (i === +s.dataset.law ? +s.value : v)) };
    if (+s.value >= 0) st.axis = +s.dataset.law;
    changed();
  }));
  panel.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => {
    const L = LEVERS.find((x) => x.k === b.dataset.k);
    const v = L.opts.find((o) => String(o[0]) === b.dataset.v)[0];
    if (st[st.tab][L.k] === v) return;
    st[st.tab] = { ...st[st.tab], [L.k]: v };
    changed();
  }));

  // ── итоги ──
  const view = (w) => {
    const r = cache.get(keyOf(st[w]));
    if (r) last[w] = { key: keyOf(st[w]), r };
    return { r: r || (last[w] && last[w].r), fresh: !!r };
  };
  const placesText = (c, r) => (c.exit === 'open'
    ? `${nf(r.places)} ${plural(r.places, 'город', 'города', 'городов')}`
    : `${nf(r.places)} ${plural(r.places, 'государство', 'государства', 'государств')}`);
  const codes = (c) => AXES.map((_, i) => OPT[i][DIGITS[c * 6 + i]].code).join('-');
  // Средняя доля 111 у группы людей в посчитанном мире.
  function groupF(r, inGroup) {
    let m = 0;
    let f = 0;
    for (let p = 0; p < mass.length; p++) if (inGroup(p)) { m += mass[p]; f += mass[p] * r.perF[p]; }
    return m ? f / m : 0;
  }
  const agrees = (law) => (p) => law.every((k, a) => k < 0 || DIGITS[p * 6 + a] === k);

  function column(w, v) {
    const c = st[w];
    const r = v.r;
    const head = `<p class="cw__name"><i class="sw sw--${w}"></i>${WORLD[w]}</p>`;
    const rules = `<p class="cw__desc">${esc(desc(c))}</p>`;
    if (!r) return `<div class="cw">${head}<p class="cw__wait">${started ? 'Считаем…' : 'Посчитаем, когда долистаете сюда.'}</p>${rules}</div>`;
    const m = me();
    const mine = m ? `<div><dt>Вам</dt><dd>${pct(r.perF[m.p])}${r.cityOf ? `<small>город ${codes(r.cityOf[m.p])}</small>` : ''}</dd></div>` : '';
    const law = r.law
      ? `<p class="cw__law">С&nbsp;законом согласны <b>${pct(r.law.agree)}</b> людей: у&nbsp;них ${pct(r.law.k111Agree)}. У&nbsp;остальных&nbsp;— <b>${pct(r.law.k111Disagree)}</b>.</p>` : '';
    return `<div class="cw${v.fresh ? '' : ' is-stale'}">${head}
      ${v.fresh ? '' : '<p class="cw__busy">Считаем…</p>'}
      <p class="cw__big">${pct(r.k111)}</p>
      <p class="cw__lbl">дня по&nbsp;любви: хочу, согласен, можно</p>
      <div class="pbar" role="img" aria-label="${esc(r.world.map((x, i) => `${PART[i]}: ${pct(x)}`).join('; '))}">${
        r.world.map((x, i) => (x >= 0.004 ? `<i class="pc${i}" style="width:${(x * 100).toFixed(2)}%"></i>` : '')).join('')}</div>
      <dl class="cw__figs">
        <div><dt>Мест для жизни</dt><dd>${placesText(c, r)}</dd></div>
        <div><dt>Законы совпадают по&nbsp;всем шести</dt><dd>${pct(r.all6, 1)} людей</dd></div>
        ${mine}
      </dl>
      ${law}${rules}</div>`;
  }
  function verdict(va, vb) {
    if (failed) return `<p class="civ__verdict">${esc(failed)}</p>`;
    if (!va.r || !vb.r || !va.fresh || !vb.fresh) return `<p class="civ__verdict is-wait">${started ? 'Считаем оба мира…' : ''}</p>`;
    const a = va.r;
    const b = vb.r;
    if (keyOf(st.a) === keyOf(st.b)) return '<p class="civ__verdict">Миры одинаковые. Поменяйте рычажки у&nbsp;одного из&nbsp;них.</p>';
    const d = Math.round((b.k111 - a.k111) * 100);
    const lines = [];
    lines.push(d === 0
      ? `Миры почти равны: в&nbsp;обоих по&nbsp;любви проходит около ${pct(a.k111)} дня.`
      : `В&nbsp;мире Б по&nbsp;любви проходит <b>${pct(b.k111)}</b> дня&nbsp;— на&nbsp;${points(d)} ${d < 0 ? 'меньше' : 'больше'}, чем в&nbsp;мире А.`);
    for (const [w, r, o, oname] of [['a', a, b, 'Б'], ['b', b, a, 'А']]) {
      if (!r.law) continue;
      const law = st[w].laws;
      const dis = groupF(o, (p) => !agrees(law)(p));
      const same = keyOf({ ...st[w], laws: FREE }) === keyOf({ ...st[w === 'a' ? 'b' : 'a'], laws: FREE });
      lines.push(`Закон ${WORLD[w].replace('Мир', 'мира')} (${esc(lawText(st[w]))}) совпадает с&nbsp;выбором ${pct(r.law.agree)} людей. Остальные ${pct(1 - r.law.agree)} платят за&nbsp;него: у&nbsp;них <b>${pct(r.law.k111Disagree)}</b> дня по&nbsp;любви, а&nbsp;в&nbsp;мире ${oname}&nbsp;— ${pct(dis)}.${
        same && !o.law ? ' Остальные правила у&nbsp;миров одинаковые, так что разница&nbsp;— это цена закона.' : ''}`);
    }
    // Без общего закона: кому один мир дороже другого сильнее всего (вариант с самой большой разницей).
    let worst = null;
    if (!a.law && !b.law) {
      for (let i = 0; i < a.byOption.length; i++) {
        if (a.popOption[i] < 0.002) continue;
        const gap = b.byOption[i] - a.byOption[i];
        if (!worst || Math.abs(gap) > Math.abs(worst.gap)) worst = { i, gap };
      }
    }
    if (worst && Math.abs(worst.gap) >= 0.02) {
      const ax = OFF.findIndex((o, n) => worst.i >= o && (n === 5 || worst.i < OFF[n + 1]));
      const label = OPT[ax][worst.i - OFF[ax]].label;
      const [dear, cheap, vd, vc] = worst.gap < 0
        ? ['Б', 'А', b.byOption[worst.i], a.byOption[worst.i]]
        : ['А', 'Б', a.byOption[worst.i], b.byOption[worst.i]];
      lines.push(`Дороже всех мир ${dear} обходится людям с&nbsp;ответом «${esc(label)}» (${LAW[ax].toLowerCase()}): у&nbsp;них ${pct(vd)} дня по&nbsp;любви против ${pct(vc)} в&nbsp;мире ${cheap}.`);
    }
    return `<p class="civ__verdict">${lines[0]}</p>${lines.slice(1).map((l) => `<p class="civ__line">${l}</p>`).join('')}`;
  }

  // ── кто платит: доля 111 у людей с каждым ответом одной оси, мир А и мир Б ──
  function axisNow() {
    if (st.axis != null) return st.axis;
    const law = [st.b, st.a].map((c) => c.laws.findIndex((k) => k >= 0)).find((i) => i >= 0);
    return law != null ? law : 5;
  }
  function renderWho(va, vb) {
    const axis = axisNow();
    const a = va.r;
    const b = vb.r;
    const any = a || b;
    const m = me();
    const lawOf = (c) => (c.laws[axis] >= 0 ? OPT[axis][c.laws[axis]].label : null);
    const head = `<div class="who__head">
      <h3 id="who-title">Кто платит</h3>
      <label class="sel sel--sm who__axis" for="civ-axis"><span>Ответ про</span><select id="civ-axis" data-civ-axis>${
        AXES.map((_, i) => `<option value="${i}"${i === axis ? ' selected' : ''}>${LAW[i]}</option>`).join('')}</select></label>
      <ul class="who__key" aria-label="Обозначения"><li><i class="sw sw--a"></i>Мир А</li><li><i class="sw sw--b"></i>Мир Б</li></ul>
    </div>
    <p class="who__lead">Какая доля дня проходит по&nbsp;любви у&nbsp;людей с&nbsp;каждым ответом. Справа&nbsp;— разница: мир Б минус мир А, в&nbsp;пунктах.</p>`;
    if (!any) { who.innerHTML = `${head}<p class="cw__wait">${started ? 'Считаем…' : ''}</p>`; bindAxis(); return; }
    const rows = OPT[axis].map((o, k) => {
      const i = OFF[axis] + k;
      return { k, label: o.label, share: any.popOption[i], va: a ? a.byOption[i] : null, vb: b ? b.byOption[i] : null };
    });
    const vals = rows.flatMap((r) => [r.va, r.vb]).filter((x) => x != null);
    const lo = Math.max(0, Math.floor((Math.min(...vals) - 0.02) * 10) / 10);
    const hi = Math.min(1, Math.ceil((Math.max(...vals) + 0.005) * 10) / 10);
    const step = hi - lo <= 0.3 ? 0.05 : 0.1;
    const x = (v) => ((v - lo) / (hi - lo)) * 100;
    const ticks = [];
    for (let t = lo; t <= hi + 1e-9; t += step) ticks.push(t);
    const grid = ticks.map((t) => `<i style="left:${x(t).toFixed(2)}%"></i>`).join('');
    const lawA = lawOf(st.a);
    const lawB = lawOf(st.b);
    const lawNote = lawA || lawB
      ? `<p class="who__law">${[lawA && `В мире А закон для всех: «${esc(lawA)}».`, lawB && `В мире Б закон для всех: «${esc(lawB)}».`].filter(Boolean).join(' ')}</p>` : '';
    const diffOf = (r) => (r.va != null && r.vb != null ? Math.round((r.vb - r.va) * 100) : null);
    who.innerHTML = `${head}${lawNote}
      <div class="who__chart">
        <ul class="who__rows" aria-describedby="who-title">${rows.map((r) => {
          const d = diffOf(r);
          const you = m && m.pick[axis] === r.k;
          const seg = r.va != null && r.vb != null
            ? `<span class="who__seg" style="left:${x(Math.min(r.va, r.vb)).toFixed(2)}%;width:${Math.abs(x(r.vb) - x(r.va)).toFixed(2)}%"></span>` : '';
          return `<li class="who__row${you ? ' is-you' : ''}" tabindex="0" data-row="${r.k}">
            <span class="who__lbl">${esc(r.label)}${you ? '<em>вы</em>' : ''}<small>${pct(r.share, r.share < 0.01 ? 1 : 0)} людей</small></span>
            <span class="who__plot">${grid}${seg}${r.va != null ? `<b class="dot dot--a" style="left:${x(r.va).toFixed(2)}%"></b>` : ''}${
              r.vb != null ? `<b class="dot dot--b" style="left:${x(r.vb).toFixed(2)}%"></b>` : ''}</span>
            <span class="who__d${d != null && Math.abs(d) >= 1 ? ' is-big' : ''}">${d == null ? '' : d === 0 ? '0' : `${d > 0 ? '+' : '−'}${nf(Math.abs(d))}`}</span>
          </li>`;
        }).join('')}
          <li class="who__axisrow" aria-hidden="true"><span></span><span class="who__ticks">${ticks.map((t) => `<i style="left:${x(t).toFixed(2)}%">${pct(t)}</i>`).join('')}</span><span></span></li>
        </ul>
        <div class="who__tip" role="tooltip" hidden></div>
      </div>
      <details class="who__table"><summary>Таблица</summary>
        <table><thead><tr><th scope="col">${LAW[axis]}</th><th scope="col">Людей</th><th scope="col">Мир А</th><th scope="col">Мир Б</th><th scope="col">Б − А</th></tr></thead>
        <tbody>${rows.map((r) => {
          const d = diffOf(r);
          return `<tr><th scope="row">${esc(r.label)}</th><td>${pct(r.share, 1)}</td><td>${r.va != null ? pct(r.va, 1) : '—'}</td><td>${r.vb != null ? pct(r.vb, 1) : '—'}</td><td>${d == null ? '—' : `${d > 0 ? '+' : d < 0 ? '−' : ''}${nf(Math.abs(d))}`}</td></tr>`;
        }).join('')}</tbody></table>
      </details>`;
    bindAxis();
    const tip = who.querySelector('.who__tip');
    const chart = who.querySelector('.who__chart');
    const show = (li) => {
      const r = rows[+li.dataset.row];
      const d = diffOf(r);
      tip.innerHTML = `<b>${esc(r.label)}</b><span>${pct(r.share, 1)} людей</span>${
        r.va != null ? `<span><i class="sw sw--a"></i>Мир А: ${pct(r.va, 1)}</span>` : ''}${
        r.vb != null ? `<span><i class="sw sw--b"></i>Мир Б: ${pct(r.vb, 1)}</span>` : ''}${
        d != null ? `<span>Разница: ${d === 0 ? 'меньше пункта' : `${d > 0 ? '+' : '−'}${points(d)}`}</span>` : ''}`;
      tip.hidden = false;
      const cr = chart.getBoundingClientRect();
      const lr = li.getBoundingClientRect();
      const top = lr.bottom - cr.top + 6;
      tip.style.top = `${top + tip.offsetHeight > cr.height ? lr.top - cr.top - tip.offsetHeight - 6 : top}px`;
    };
    const hide = () => { tip.hidden = true; };
    who.querySelectorAll('[data-row]').forEach((li) => {
      li.addEventListener('pointerenter', () => show(li));
      li.addEventListener('pointerleave', hide);
      li.addEventListener('focus', () => show(li));
      li.addEventListener('blur', hide);
    });
  }
  function bindAxis() {
    const s = who.querySelector('[data-civ-axis]');
    if (s) s.addEventListener('change', () => { st.axis = +s.value; save(); render(); });
  }

  function render() {
    const va = view('a');
    const vb = view('b');
    out.innerHTML = `${verdict(va, vb)}
      <div class="civ__cols">${column('a', va)}${column('b', vb)}</div>
      <ul class="civ__legend">${PART.map((p, i) => `<li><i class="pc${i}"></i>${p}</li>`).join('')}</ul>`;
    renderWho(va, vb);
    const busy = started && (!va.fresh || !vb.fresh);
    mini.innerHTML = `${['a', 'b'].map((w) => {
      const v = w === 'a' ? va : vb;
      return `<span><i class="sw sw--${w}"></i>${w === 'a' ? 'А' : 'Б'} <b>${v.r ? pct(v.r.k111) : '…'}</b></span>`;
    }).join('')}${busy ? '<em>Считаем…</em>' : ''}<a href="#civ-out">Итоги ↓</a>`;
  }

  syncLevers();
  render();
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting) || started) return;
    started = true;
    io.disconnect();
    render();
    pump();
  }, { rootMargin: '600px 0px' });
  io.observe(root);

  return { refresh: render };
}

// Модель Pluribus — копия sim.js из репозитория ph001player1-lab/Pluribus. Здесь не править:
// правка — там, потом скопировать сюда и пересобрать assets/future/world.bin
// (node tools/export-world.mjs …/src/assets/future/world.bin в репозитории Pluribus).

// Модель Pluribus: 45 360 вариантов жизни и цена утопии в кодах DCL.
// Чистые функции без DOM: работает в браузере (в воркере) и в Node.
// Описание модели и всех допущений — в README.md.

export const AXES = [
  { id: 'climate', name: 'Климат', opts: [['TRP', 'Тропический'], ['SUB', 'Субтропический'], ['TMP', 'Умеренный'], ['CLD', 'Холодный'], ['PLR', 'Полярный']] },
  { id: 'love', name: 'Отношения', opts: [['MNG', 'Моногамия'], ['PLY', 'Полиамория'], ['FRE', 'Свободные отношения'], ['ASX', 'Асексуальный уклад']] },
  { id: 'home', name: 'Быт', opts: [['SOL', 'Одиночное проживание'], ['PAT', 'Патриархальная семья'], ['MAT', 'Матриархальная семья'], ['PRT', 'Партнёрская семья'], ['COM', 'Коммуна'], ['GST', 'Гостевой брак']] },
  { id: 'society', name: 'Общество', opts: [['LIB', 'Либерализм'], ['DEM', 'Демократия'], ['SOC', 'Социализм'], ['CNS', 'Консерватизм'], ['CMM', 'Коммунизм'], ['ANA', 'Анархизм'], ['AUT', 'Авторитаризм']] },
  { id: 'money', name: 'Деньги', opts: [['ENT', 'Предприниматель'], ['EMP', 'Наёмный работник'], ['INV', 'Инвестор'], ['FRL', 'Фрилансер'], ['COO', 'Кооперативная экономика'], ['UBI', 'Базовый доход']] },
  { id: 'faith', name: 'Мировоззрение', opts: [['CHR', 'Христианство'], ['ISL', 'Ислам'], ['BUD', 'Буддизм'], ['JUD', 'Иудаизм'], ['SPR', 'Верующий вне конфессии'], ['ESO', 'Эзотерика'], ['AGN', 'Агностицизм'], ['SCI', 'Научный материализм'], ['ATH', 'Атеизм']] },
];

export const RADIX = AXES.map((a) => a.opts.length);            // 5 4 6 7 6 9
export const TOTAL = RADIX.reduce((a, b) => a * b, 1);            // 45 360
export const STRIDE = RADIX.map((_, i) => RADIX.slice(i + 1).reduce((a, b) => a * b, 1));
export const OFF = RADIX.map((_, i) => RADIX.slice(0, i).reduce((a, b) => a + b, 0));
export const NOPT = RADIX.reduce((a, b) => a + b, 0);             // 37 вариантов на всех осях
const SOCIETY = 3, MONEY = 4;

// Цифры каждой конфигурации: DIGITS[p*6 + ось] — номер варианта.
export const DIGITS = new Int8Array(TOTAL * 6);
for (let p = 0; p < TOTAL; p++) {
  let r = p;
  for (let a = 5; a >= 0; a--) { DIGITS[p * 6 + a] = r % RADIX[a]; r = Math.floor(r / RADIX[a]); }
}

export const encode = (d) => d.reduce((s, v, a) => s + v * STRIDE[a], 0);
export const codeOf = (p) => AXES.map((ax, a) => ax.opts[DIGITS[p * 6 + a]][0]).join('-');

// Части доли действий. Сумма шести частей у каждого человека равна 1.
export const PARTS = [
  ['free', '111 — хочу, согласен, можно'],
  ['norm', 'Закон города против «хочу»'],
  ['fric', 'Трение с соседями'],
  ['env', 'Не тот климат'],
  ['need', 'Работа ради денег'],
  ['irr', 'Неустранимое'],
];
const NP = PARTS.length;

export const DEFAULTS = {
  population: 8.2e9,
  // Доли желаемых ответов по осям. Это ДОПУЩЕНИЯ-заглушки, а не данные:
  // их нужно заменить распределением ответов из «Шести из шести».
  shares: [
    [0.25, 0.30, 0.35, 0.08, 0.02],
    [0.80, 0.06, 0.10, 0.04],
    [0.15, 0.30, 0.03, 0.40, 0.04, 0.08],
    [0.15, 0.30, 0.15, 0.25, 0.05, 0.03, 0.07],
    [0.20, 0.35, 0.05, 0.10, 0.05, 0.25],
    [0.29, 0.24, 0.06, 0.002, 0.12, 0.03, 0.10, 0.06, 0.08],
  ],
  // Доля бодрствования, которую занимают действия каждой сферы; остальное — вне осей.
  weights: [0.10, 0.06, 0.20, 0.06, 0.30, 0.08],
  // Строгость: насколько нормы города обязательны (L = 0 для несогласных), по общественному устройству.
  strict: [0.30, 0.50, 0.60, 0.75, 0.85, 0.15, 0.95],
  friction: 0.4,       // доля совместных действий, где расхождение с соседом даёт ноль у D₂ или C₂
  irreducible: 0.10,   // внутренние конфликты (101) и невзаимные желания: их не снимает никакое устройство
  needToday: 0.60,     // доля работы без желания, ради денег, сегодня
  needBasic: 0.30,     // то же при базовом доходе
  needUtopia: 0.05,    // то же, когда работают роботы и базовое бесплатно
  minArchipelago: 200000, // минимальный город без изобилия: нужна своя экономика
  minUtopia: 5000,        // минимальный город, когда работают роботы
  states: 200,
  affinity: 2,         // насколько чаще человек рождается в стране, совпадающей с ним по оси
  migration: 0.036,    // доля людей, которые сегодня могут переехать в другую страну (около 3,6% — мигранты по ООН)
  seed: 2126,
};

export function prepare(params = {}) {
  const P = { ...DEFAULTS, ...params };
  const shares = P.shares.map((v) => { const s = v.reduce((a, b) => a + b, 0); return v.map((x) => x / s); });
  const w = Float64Array.from(P.weights);
  const wFree = Math.max(0, 1 - w.reduce((a, b) => a + b, 0));
  const mass = new Float64Array(TOTAL);
  for (let p = 0; p < TOTAL; p++) {
    let m = P.population;
    for (let a = 0; a < 6; a++) m *= shares[a][DIGITS[p * 6 + a]];
    mass[p] = m;
  }
  return { P, shares, w, wFree, mass, strict: Float64Array.from(P.strict) };
}

// Таблица «сколько соседей ведут себя так же» для одного города.
// Несогласные с нормой подчиняются с вероятностью σ, поэтому строгость снижает трение у большинства.
function fillEff(eff, e, hist, h, mc, q, qd, sigma) {
  for (let a = 1; a < 6; a++) {
    const norm = q[qd + a];
    for (let o = 0; o < RADIX[a]; o++) {
      const s = mc > 0 ? hist[h + OFF[a] + o] / mc : 0;
      eff[e + OFF[a] + o] = o === norm ? s + sigma * (1 - s) : s * (1 - sigma);
    }
  }
}

// Доля действий 111 (без учёта неустранимого ε) у человека p в городе с нормой q.
function score(ctx, p, qd, q, sigma, eff, e, kappa, fmult) {
  const { w, wFree, P } = ctx, phi = P.friction * fmult, pd = p * 6;
  const dc = Math.abs(DIGITS[pd] - q[qd]);
  let F = w[0] * (1 - (dc >= 2 ? 1 : dc * 0.5)) + wFree;
  for (let a = 1; a < 6; a++) {
    const o = DIGITS[pd + a];
    const n = o === q[qd + a] ? 0 : sigma;
    const f = (1 - n) * Math.min(1, phi * (1 - eff[e + OFF[a] + o]));
    let rest = 1 - n - f;
    if (a === MONEY) rest *= 1 - kappa;
    F += w[a] * rest;
  }
  return F;
}

// То же с разбивкой на шесть частей; добавляет к out[o..o+5] с весом m.
function addParts(ctx, out, o, m, p, qd, q, sigma, eff, e, kappa, fmult) {
  const { w, wFree, P } = ctx, phi = P.friction * fmult, eps = P.irreducible, pd = p * 6;
  const dc = Math.abs(DIGITS[pd] - q[qd]);
  const env = dc >= 2 ? 1 : dc * 0.5;
  let norm = 0, fric = 0, need = 0, rest = w[0] * (1 - env) + wFree;
  for (let a = 1; a < 6; a++) {
    const v = DIGITS[pd + a];
    const n = v === q[qd + a] ? 0 : sigma;
    const f = (1 - n) * Math.min(1, phi * (1 - eff[e + OFF[a] + v]));
    const k = a === MONEY ? (1 - n - f) * kappa : 0;
    norm += w[a] * n; fric += w[a] * f; need += w[a] * k;
    rest += w[a] * (1 - n - f - k);
  }
  out[o] += m * rest * (1 - eps);
  out[o + 1] += m * norm;
  out[o + 2] += m * fric;
  out[o + 3] += m * w[0] * env;
  out[o + 4] += m * need;
  out[o + 5] += m * rest * eps;
}

function matches(p, qd, q) {
  let k = 0;
  for (let a = 0; a < 6; a++) if (DIGITS[p * 6 + a] === q[qd + a]) k++;
  return k;
}

function rng(seed) {
  let t = seed >>> 0;
  return () => { t += 0x6d2b79f5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}

// Страны сегодня: нормы — распространённые конфигурации, размеры — по закону Ципфа.
export function makeStates(ctx) {
  const { P, mass } = ctx, S = P.states, rnd = rng(P.seed);
  const keys = [];
  for (let p = 0; p < TOTAL; p++) keys.push([Math.log(rnd()) / mass[p], p]);
  keys.sort((a, b) => b[0] - a[0]);
  const norms = keys.slice(0, S).map((k) => k[1]);
  const zipf = norms.map((_, i) => 1 / (i + 1));
  const z = zipf.reduce((a, b) => a + b, 0);
  return { norms, pop: zipf.map((x) => x / z) };
}

function summarize(ctx, parts, matchDist) {
  const { mass, P } = ctx;
  const world = new Float64Array(NP);
  const perF = new Float32Array(TOTAL);
  for (let p = 0; p < TOTAL; p++) {
    for (let i = 0; i < NP; i++) world[i] += parts[p * NP + i];
    perF[p] = parts[p * NP] / mass[p];
    for (let i = 0; i < NP; i++) parts[p * NP + i] /= mass[p];
  }
  for (let i = 0; i < NP; i++) world[i] /= P.population;
  // Кто платит: люди по редкости своей конфигурации, десять групп по 10% населения.
  const order = Array.from({ length: TOTAL }, (_, i) => i).sort((a, b) => mass[b] - mass[a]);
  const deciles = new Float64Array(10), dm = new Float64Array(10);
  let cum = 0;
  for (const p of order) {
    const d = Math.min(9, Math.floor((cum + mass[p] / 2) / P.population * 10));
    deciles[d] += perF[p] * mass[p]; dm[d] += mass[p]; cum += mass[p];
  }
  for (let d = 0; d < 10; d++) deciles[d] = dm[d] ? deciles[d] / dm[d] : 0;
  const md = Array.from(matchDist, (x) => x / P.population);
  return { k111: world[0], world: Array.from(world), perF, perParts: parts, deciles: Array.from(deciles), matchDist: md };
}

// Сегодня: люди рождаются в одной из ~200 стран, уехать может малая доля.
// Рамка мира «Сегодня»: нормы стран, их строгость и состав — доли вариантов среди
// жителей (comp, по 37 чисел на страну). Состав можно передать готовым: так страница
// «Житель будущего» считает одного человека, не пересчитывая весь мир.
export function todayFrame(ctx, states, { society = -1, law = null, comp = null } = {}) {
  const { P, mass, strict } = ctx, S = states.norms.length;
  const q = new Int8Array(S * 6);
  const L = law ? law.slice() : [-1, -1, -1, -1, -1, -1];
  if (society >= 0) L[SOCIETY] = society;
  states.norms.forEach((c, s) => { for (let a = 0; a < 6; a++) q[s * 6 + a] = L[a] >= 0 ? L[a] : DIGITS[c * 6 + a]; });
  const sigma = new Float64Array(S); for (let s = 0; s < S; s++) sigma[s] = strict[q[s * 6 + SOCIETY]];
  const powA = Array.from({ length: 7 }, (_, k) => (1 + P.affinity) ** k);
  const fr = { S, q, sigma, pop: states.pop, powA, ws: new Float64Array(S), mt: new Uint8Array(S), sc: new Float64Array(S) };
  if (!comp) {
    comp = new Float64Array(S * NOPT);
    const smass = new Float64Array(S);
    for (let p = 0; p < TOTAL; p++) {
      birth(fr, p);
      for (let s = 0; s < S; s++) {
        const m = mass[p] * fr.ws[s]; smass[s] += m;
        for (let a = 0; a < 6; a++) comp[s * NOPT + OFF[a] + DIGITS[p * 6 + a]] += m;
      }
    }
    for (let s = 0; s < S; s++) for (let i = 0; i < NOPT; i++) comp[s * NOPT + i] = smass[s] > 0 ? comp[s * NOPT + i] / smass[s] : 0;
  }
  fr.comp = comp;
  fr.eff = new Float32Array(S * NOPT);
  for (let s = 0; s < S; s++) fillEff(fr.eff, s * NOPT, comp, s * NOPT, 1, q, s * 6, sigma[s]);
  return fr;
}

// Где рождается человек p: доли по странам (fr.ws, сумма 1) и совпадения со странами (fr.mt).
function birth(fr, p) {
  const { S, q, pop, powA, ws, mt } = fr;
  let t = 0;
  for (let s = 0; s < S; s++) { mt[s] = matches(p, s * 6, q); ws[s] = pop[s] * powA[mt[s]]; t += ws[s]; }
  for (let s = 0; s < S; s++) ws[s] /= t;
}

// Жизнь человека p сегодня: родился по fr.ws, малая доля уезжает в лучшую для себя страну.
// Добавляет разбивку с весом m0 в out[o..o+5] (если out дан) и совпадения в md.
function live(ctx, fr, p, kappa, mig, m0, out, o, md) {
  const { S, q, sigma, eff, ws, mt, sc } = fr;
  birth(fr, p);
  let best = 0;
  for (let s = 0; s < S; s++) { sc[s] = score(ctx, p, s * 6, q, sigma[s], eff, s * NOPT, kappa, 1); if (sc[s] > sc[best]) best = s; }
  let moved = 0, k = 0;
  for (let s = 0; s < S; s++) {
    const m = m0 * ws[s], mv = sc[best] - sc[s] > 0.002 ? m * mig : 0;
    moved += mv; k += (m - mv) * sc[s] + mv * sc[best];
    if (!out) continue;
    addParts(ctx, out, o, m - mv, p, s * 6, q, sigma[s], eff, s * NOPT, kappa, 1);
    if (mv) addParts(ctx, out, o, mv, p, best * 6, q, sigma[best], eff, best * NOPT, kappa, 1);
    md[mt[s]] += m - mv;
    md[mt[best]] += mv;
  }
  fr.best = best;
  fr.moved = moved;
  return k;
}

export function runToday(ctx, states, { kappa, society = -1, law = null, migration, kOnly = false } = {}) {
  const { P, mass } = ctx, fr = todayFrame(ctx, states, { society, law });
  const mig = migration ?? P.migration;
  const parts = kOnly ? null : new Float64Array(TOTAL * NP), matchDist = new Float64Array(7);
  let movers = 0, sum = 0;
  for (let p = 0; p < TOTAL; p++) {
    sum += live(ctx, fr, p, kappa, mig, mass[p], parts, p * NP, matchDist);
    movers += fr.moved;
  }
  if (kOnly) return { k111: sum * (1 - P.irreducible) / P.population };
  const r = summarize(ctx, parts, matchDist);
  r.places = fr.S; r.movers = movers / P.population;
  r.bySociety = null;
  return r;
}

// Один человек сегодня: шесть частей его дня, где он скорее всего родился и куда уехал бы.
export function personToday(ctx, fr, p, { kappa, migration } = {}) {
  const parts = new Float64Array(NP), md = new Float64Array(7);
  live(ctx, fr, p, kappa ?? ctx.P.needToday, migration ?? ctx.P.migration, 1, parts, 0, md);
  let home = 0; for (let s = 1; s < fr.S; s++) if (fr.ws[s] > fr.ws[home]) home = s;
  return {
    parts: Array.from(parts), birth: Array.from(fr.ws), home, best: fr.best,
    match: md.reduce((a, x, i) => a + x * i, 0), matchDist: Array.from(md),
  };
}

// Архипелаг: каждая конфигурация может стать городом со своими нормами,
// выйти можно всегда, город живёт, если в нём не меньше minCity человек.
// law — законы для всей планеты: law[ось] = вариант или −1 (каждый город решает сам).
// Тогда городами могут быть только конфигурации, где эти оси совпадают с законом,
// а «свой» город человека — его конфигурация с законом вместо его ответов (home).
// Пока этот город жив, человек в нём и остаётся.
export function runCities(ctx, { kappa, minCity, fmult = 1, radius = 2, topK = 64, delta = 0.001, maxIter = 40, onIter, law = null } = {}) {
  const { mass, P } = ctx;
  const fixed = law ? law.map((v) => v >= 0) : [false, false, false, false, false, false];
  const home = new Int32Array(TOTAL);
  for (let p = 0; p < TOTAL; p++) home[p] = law ? lawHome(p, law) : p;
  const city = Int32Array.from(home);
  const alive = new Uint8Array(TOTAL);
  for (let c = 0; c < TOTAL; c++) alive[c] = home[c] === c ? 1 : 0;
  const sigma = citySigma(ctx);
  const hist = new Float64Array(TOTAL * NOPT), cmass = new Float64Array(TOTAL), eff = new Float32Array(TOTAL * NOPT);
  const recount = () => compose(mass, city, hist, cmass);
  let iter = 0;
  for (; iter < maxIter; iter++) {
    recount();
    for (let c = 0; c < TOTAL; c++) if (alive[c]) fillEff(eff, c * NOPT, hist, c * NOPT, cmass[c], DIGITS, c * 6, sigma[c]);
    const big = []; for (let c = 0; c < TOTAL; c++) if (alive[c]) big.push(c);
    big.sort((a, b) => cmass[b] - cmass[a]);
    const top = big.slice(0, topK);
    for (let p = 0; p < TOTAL; p++) {
      const cur = city[p], hp = home[p];
      if (cur === hp && alive[hp]) continue;   // свой город жив — человек остаётся дома
      const curS = alive[cur] ? score(ctx, p, cur * 6, DIGITS, sigma[cur], eff, cur * NOPT, kappa, fmult) : -Infinity;
      let bestC = -1, bestS = -Infinity;
      const consider = (c) => {
        if (c === cur || !alive[c]) return;
        const s = score(ctx, p, c * 6, DIGITS, sigma[c], eff, c * NOPT, kappa, fmult);
        if (s > bestS) { bestS = s; bestC = c; }
      };
      consider(hp);
      const pd = hp * 6;
      for (let a = 0; a < 6; a++) {
        if (fixed[a]) continue;
        const base = hp - DIGITS[pd + a] * STRIDE[a];
        for (let o = 0; o < RADIX[a]; o++) if (o !== DIGITS[pd + a]) consider(base + o * STRIDE[a]);
      }
      if (radius >= 2) {
        for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) {
          if (fixed[a] || fixed[b]) continue;
          const base = hp - DIGITS[pd + a] * STRIDE[a] - DIGITS[pd + b] * STRIDE[b];
          for (let oa = 0; oa < RADIX[a]; oa++) if (oa !== DIGITS[pd + a])
            for (let ob = 0; ob < RADIX[b]; ob++) if (ob !== DIGITS[pd + b]) consider(base + oa * STRIDE[a] + ob * STRIDE[b]);
        }
      }
      for (const c of top) consider(c);
      if (bestC >= 0 && (curS === -Infinity || bestS > curS + delta)) city[p] = bestC;
    }
    recount();
    const T = minCity * Math.min(1, (iter + 1) / 6);
    let killed = 0;
    for (let c = 0; c < TOTAL; c++) if (alive[c] && cmass[c] < T) { alive[c] = 0; killed++; }
    if (onIter) onIter(iter, killed);
    if (!killed && T >= minCity) break;
  }
  // Итог: последний пересчёт норм и разбивка по частям.
  recount();
  for (let c = 0; c < TOTAL; c++) if (alive[c]) fillEff(eff, c * NOPT, hist, c * NOPT, cmass[c], DIGITS, c * 6, sigma[c]);
  const parts = new Float64Array(TOTAL * NP), matchDist = new Float64Array(7);
  for (let p = 0; p < TOTAL; p++) {
    const c = city[p];
    addParts(ctx, parts, p * NP, mass[p], p, c * 6, DIGITS, sigma[c], eff, c * NOPT, kappa, fmult);
    matchDist[matches(p, c * 6, DIGITS)] += mass[p];
  }
  const r = summarize(ctx, parts, matchDist);
  const sizes = []; for (let c = 0; c < TOTAL; c++) if (cmass[c] > 0) sizes.push(cmass[c]);
  sizes.sort((a, b) => b - a);
  let acc = 0, half = 0; while (acc < P.population / 2) acc += sizes[half++];
  r.places = sizes.length; r.halfIn = half; r.largest = sizes[0]; r.smallest = sizes[sizes.length - 1];
  r.iterations = iter + 1;
  r.cityOf = city;
  r.cityMass = cmass;
  r.bySociety = societyStats(ctx, r, (p) => DIGITS[city[p] * 6 + SOCIETY], cmass);
  return r;
}

// Состав городов: сколько людей в каждом (cmass) и сколько из них выбрали каждый вариант (hist).
function compose(mass, city, hist, cmass) {
  hist.fill(0); cmass.fill(0);
  for (let p = 0; p < TOTAL; p++) {
    const c = city[p], m = mass[p]; cmass[c] += m;
    for (let a = 0; a < 6; a++) hist[c * NOPT + OFF[a] + DIGITS[p * 6 + a]] += m;
  }
}

function citySigma(ctx) {
  const sigma = new Float64Array(TOTAL);
  for (let c = 0; c < TOTAL; c++) sigma[c] = ctx.strict[DIGITS[c * 6 + SOCIETY]];
  return sigma;
}

// Рамка готового архипелага: кто в каком городе живёт (cityOf) → размер, состав и строгость
// каждого города. Хватает, чтобы посчитать любого человека в любом живом городе.
export function cityFrame(ctx, cityOf) {
  const hist = new Float64Array(TOTAL * NOPT), cmass = new Float64Array(TOTAL), eff = new Float32Array(TOTAL * NOPT);
  const sigma = citySigma(ctx);
  compose(ctx.mass, cityOf, hist, cmass);
  for (let c = 0; c < TOTAL; c++) if (cmass[c] > 0) fillEff(eff, c * NOPT, hist, c * NOPT, cmass[c], DIGITS, c * 6, sigma[c]);
  return { cityOf, cmass, sigma, eff };
}

// Один человек p в городе c (по умолчанию — в своём по расчёту модели).
export function personCity(ctx, fr, p, { city = fr.cityOf[p], kappa, fmult = 1 } = {}) {
  const parts = new Float64Array(NP);
  addParts(ctx, parts, 0, 1, p, city * 6, DIGITS, fr.sigma[city], fr.eff, city * NOPT, kappa ?? ctx.P.needUtopia, fmult);
  return { parts: Array.from(parts), city, match: matches(p, city * 6, DIGITS), people: fr.cmass[city] };
}

// Конфигурация p, где на осях с законом стоят варианты закона.
export function lawHome(p, law) {
  let c = 0;
  for (let a = 0; a < 6; a++) c += (law[a] >= 0 ? law[a] : DIGITS[p * 6 + a]) * STRIDE[a];
  return c;
}

// Сводка по общественному устройству города, где человек оказался.
function societyStats(ctx, r, societyOf, cmass) {
  const n = RADIX[SOCIETY], pop = new Float64Array(n), f = new Float64Array(n), places = new Array(n).fill(0);
  for (let p = 0; p < TOTAL; p++) { const s = societyOf(p); pop[s] += ctx.mass[p]; f[s] += ctx.mass[p] * r.perF[p]; }
  for (let c = 0; c < TOTAL; c++) if (cmass[c] > 0) places[DIGITS[c * 6 + SOCIETY]]++;
  return Array.from({ length: n }, (_, s) => ({ pop: pop[s] / ctx.P.population, k111: pop[s] ? f[s] / pop[s] : 0, places: places[s] }));
}

// Колония без выхода: одна страна на всех с самой частой конфигурацией как нормой.
export function oneColony(ctx) {
  let best = 0; for (let p = 1; p < TOTAL; p++) if (ctx.mass[p] > ctx.mass[best]) best = p;
  return { norms: [best], pop: [1] };
}

// Все прогоны, которые показывает страница. emit(key, value) отдаёт каждый результат,
// как только он готов: сначала главные миры, потом сравнения.
export const MARS = 2e6;
export function runAll(params = {}, onProgress = () => {}, emit = () => {}) {
  const earth = prepare(params), P = earth.P;
  const mars = prepare({ ...params, population: MARS });
  const states = makeStates(earth), colony = oneColony(mars);
  const jobs = [
    ['today', 'Сегодня', () => runToday(earth, states, { kappa: P.needToday })],
    ['utopia', 'Утопия', () => runCities(earth, { kappa: P.needUtopia, minCity: P.minUtopia })],
    ['mars', 'Марс', () => runCities(mars, { kappa: P.needUtopia, minCity: P.minUtopia })],
    ['basic', 'С базовым доходом', () => runToday(earth, states, { kappa: P.needBasic })],
    ['archipelago', 'Архипелаг', () => runCities(earth, { kappa: P.needToday, minCity: P.minArchipelago })],
    ['orders', 'Семь устройств', () => AXES[SOCIETY].opts.map((_, s) => runToday(earth, states, { kappa: P.needToday, society: s, kOnly: true }).k111)],
    ['rules', 'Правила', () => ({
      exit: [runToday(earth, states, { kappa: P.needUtopia, migration: 0, kOnly: true }).k111, runToday(mars, colony, { kappa: P.needUtopia, migration: 0, kOnly: true }).k111],
      basic: [runCities(earth, { kappa: P.needToday, minCity: P.minUtopia }).k111, runCities(mars, { kappa: P.needToday, minCity: P.minUtopia }).k111],
      protect: [runCities(earth, { kappa: P.needUtopia, minCity: P.minUtopia, fmult: 2 }).k111, runCities(mars, { kappa: P.needUtopia, minCity: P.minUtopia, fmult: 2 }).k111],
    })],
  ];
  const out = { params: P };
  jobs.forEach(([key, label, fn], i) => {
    onProgress(i / jobs.length, label);
    out[key] = fn();
    emit(key, out[key]);
  });
  onProgress(1, '');
  return out;
}

// ── Своя цивилизация ─────────────────────────────────
// Рычажки страницы «Житель будущего». civ:
//   laws    — шесть чисел: вариант-закон для всей планеты или −1 (свободно);
//   exit    — 'open' (города, выйти можно всегда), 'today' (200 государств, уехать может μ), 'closed' (уехать нельзя);
//   economy — 'work' (работа ради денег, как сегодня), 'basic' (базовый доход), 'robots' (работают роботы);
//   strict  — множитель строгости законов (0,5 — мягкие правила, 1 — как в модели, 1,5 — жёсткие);
//   world   — 'earth' или 'mars'.
// Без изобилия (не 'robots') городу нужна своя экономика: минимум minArchipelago, иначе minUtopia.
export const ECONOMY = { work: 'needToday', basic: 'needBasic', robots: 'needUtopia' };
export function civilization(civ, { people = [], params = {}, full = false } = {}) {
  const base = { ...DEFAULTS, ...params };
  const k = civ.strict ?? 1;
  const ctx = prepare({ ...params, strict: base.strict.map((x) => Math.min(1, x * k)), population: civ.world === 'mars' ? MARS : base.population });
  const P = ctx.P, kappa = P[ECONOMY[civ.economy] || 'needUtopia'];
  const law = civ.laws && civ.laws.some((v) => v >= 0) ? civ.laws.slice(0, 6) : null;
  const r = civ.exit === 'open'
    ? runCities(ctx, { kappa, minCity: civ.economy === 'robots' ? P.minUtopia : P.minArchipelago, law })
    : runToday(ctx, makeStates(ctx), { kappa, law, migration: civ.exit === 'closed' ? 0 : P.migration });
  // Доля 111 у тех, кто выбрал каждый вариант, и у согласных и несогласных с законом.
  const byOption = new Float64Array(NOPT), popOption = new Float64Array(NOPT);
  let agree = 0, agreeF = 0, disF = 0;
  for (let p = 0; p < TOTAL; p++) {
    const m = ctx.mass[p], f = r.perF[p];
    for (let a = 0; a < 6; a++) { byOption[OFF[a] + DIGITS[p * 6 + a]] += m * f; popOption[OFF[a] + DIGITS[p * 6 + a]] += m; }
    if (law) { if (lawHome(p, law) === p) { agree += m; agreeF += m * f; } else disF += m * f; }
  }
  for (let i = 0; i < NOPT; i++) { byOption[i] = popOption[i] ? byOption[i] / popOption[i] : 0; popOption[i] /= P.population; }
  const dis = P.population - agree;
  return {
    k111: r.k111, world: r.world, places: r.places, all6: r.matchDist[6], deciles: r.deciles,
    byOption: Array.from(byOption), popOption: Array.from(popOption),
    law: law ? { agree: agree / P.population, k111Agree: agree ? agreeF / agree : 0, k111Disagree: dis > 0 ? disF / dis : 0 } : null,
    people: people.map((p) => ({ p, k111: r.perF[p], city: r.cityOf ? r.cityOf[p] : -1, parts: Array.from(r.perParts.subarray(p * NP, p * NP + NP)) })),
    population: P.population,
    // full — доля 111 и город каждого из 45 360 (для страницы: «вам» без пересчёта мира).
    ...(full ? { perF: Float32Array.from(r.perF), cityOf: r.cityOf ? Uint16Array.from(r.cityOf) : null } : {}),
  };
}

// Дорога отсюда: шаги от сегодняшнего мира к свободным городам, каждый — поверх предыдущих.
// Правила вместо законов — законы вдвое мягче; свободнее переезд — уехать может 20%, а не 3,6%;
// в свободных городах строгость уже не важна (закон — ваш собственный выбор), там она как в модели.
export const ROAD = [
  { id: 'today', exit: 'today', economy: 'work', strict: 1 },
  { id: 'rules', exit: 'today', economy: 'work', strict: 0.5 },
  { id: 'basic', exit: 'today', economy: 'basic', strict: 0.5 },
  { id: 'move', exit: 'today', economy: 'basic', strict: 0.5, migration: 0.2 },
  { id: 'robots', exit: 'today', economy: 'robots', strict: 0.5, migration: 0.2 },
  { id: 'cities', exit: 'open', economy: 'robots', strict: 1 },
];
export function roadStep(step, params = {}, opts = {}) {
  const p = step.migration != null ? { ...params, migration: step.migration } : params;
  return civilization({ laws: [-1, -1, -1, -1, -1, -1], exit: step.exit, economy: step.economy, strict: step.strict, world: 'earth' }, { ...opts, params: p });
}
export function road(params = {}) {
  return ROAD.map((s) => {
    const r = roadStep(s, params);
    return { id: s.id, k111: r.k111, world: r.world, all6: r.all6, places: r.places };
  });
}
// Рамка шага «сегодня-подобного» мира для расчёта одного человека (personToday): ctx со своей
// строгостью, kappa и migration. Состав стран (comp) от шага не зависит — можно взять готовый.
export function roadFrame(step, states, { params = {}, comp = null } = {}) {
  const base = { ...DEFAULTS, ...params };
  const ctx = prepare({ ...params, strict: base.strict.map((x) => Math.min(1, x * step.strict)) });
  const fr = todayFrame(ctx, states, { comp });
  return { ctx, fr, kappa: ctx.P[ECONOMY[step.economy]], migration: step.migration ?? ctx.P.migration };
}

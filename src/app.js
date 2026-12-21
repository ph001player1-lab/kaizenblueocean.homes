// Сайт Kaizen Blue Ocean: главная с двумя дверями и две страницы — «Любовь» и «Деньги».
// Сайт пока только на русском; английская версия — в archive/site-v2/.
//
// Один и тот же код работает в двух режимах:
// — исходник (src/index.html, он же прототип): все страницы в одном файле,
//   переключаются якорями #love и #money;
// — собранный сайт (tools/build_site.py): у каждой страницы свой адрес.
// На главной — две двери (распахиваются при входе), ниже планета: кнопки
// «Любовь» и «Деньги» лечат её половины. На «Любви» — главы фильма
// и когнитивный паспорт (passport.js). Подстраница «Житель будущего»
// (/future/, future.js) — ваш город в 2126 году на той же планете.

const PAGES = ['love', 'money', 'future'];

// Что происходит на планете в каждом из четырёх состояний.
// Код: первая цифра — «Любовь» (Kaizen), вторая — «Деньги» (Blue Ocean).
const STATES = {
  '00': {
    title: 'Планета больна',
    list: ['Красные очаги — там, где люди выгорают, ссорятся и воюют.', 'Смог, мутная вода и выжженная земля — так выглядит жизнь в нехватке.'],
    meaning: 'Когда не хватает любви и денег, люди борются за то, чего мало.',
    next: 'Начните с первой кнопки — «Любовь».',
  },
  '10': {
    title: 'Любви стало больше',
    list: ['Земля зеленеет, огни городов теплеют: люди заботятся друг о друге и реже остаются одни.', 'Но красные очаги ещё тлеют: без денег люди по-прежнему борются за выживание.'],
    meaning: 'Kaizen — это улучшать отношения маленькими шагами: больше внимания, заботы и согласия дома.',
    next: 'Теперь добавьте деньги.',
  },
  '01': {
    title: 'Денег стало больше',
    list: ['Вода очищается, ресурсов хватает на всех.', 'Но огни холодные и одинокие: деньги без близких людей не делают счастливыми.'],
    meaning: 'Blue Ocean — это зарабатывать, создавая новое, а не отнимая клиентов у других.',
    next: 'Теперь добавьте любовь.',
  },
  '11': {
    title: 'Планета выздоравливает',
    list: ['Воздух и вода чистые, земля зелёная, огни тёплые.', 'Красных очагов почти не осталось: людям незачем воевать за то, чего не хватает.'],
    meaning: 'Нужно и то и другое: любовь без денег остаётся бедной, деньги без любви — холодными. Не максимум, а в самый раз.',
    next: '',
  },
};

const HEALTH = ['больна', 'наполовину здорова', 'выздоравливает'];
const TITLES = {
  home: 'Kaizen Blue Ocean · Любовь или деньги?', love: 'Любовь · Kaizen Blue Ocean', money: 'Деньги · Kaizen Blue Ocean',
  future: 'Житель будущего · Kaizen Blue Ocean',
};

// Ореол атмосферы чуть шире диска: он не должен упираться в текст и в края экрана.
const HALO = 1.12;
const DOOR_MS = 560;

const store = {
  get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* без памяти — не страшно */ } },
};

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

const bar = $('#bar');
const hero = $('.hero');
const slot = $('#planet-slot');
const copy = $('.hero__copy');
const canvas = $('#planet');
const swK = $('#sw-kaizen');
const swB = $('#sw-blue');
const explain = $('#explain');
const cue = $('#cue');
const health = $('#health');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

// Все страницы в одном файле — значит, это исходник, и переключаем их сами.
const routed = $$('[data-view]').length > 1;

let state = { k: 0, b: 0 };
const savedState = store.get('kbo.state');
if (savedState && typeof savedState === 'object') state = { k: savedState.k ? 1 : 0, b: savedState.b ? 1 : 0 };
let view = routed ? null : (document.body.dataset.page || 'home');
let homeY = 0;
let planet = null;
let heroSeen = true;
let swapTimer = 0;
let futureLoaded = false;

// ── планета, подсказка, шкала и объяснение ───────────
function renderState(animate = true) {
  if (!hero) return;
  const code = `${state.k}${state.b}`;
  swK.setAttribute('aria-pressed', String(!!state.k));
  swB.setAttribute('aria-pressed', String(!!state.b));
  // «Нажмите» — над следующей кнопкой, пока обе не нажаты.
  const next = !state.k ? 'k' : !state.b ? 'b' : 'none';
  cue.dataset.at = next;
  swK.classList.toggle('is-next', next === 'k');
  swB.classList.toggle('is-next', next === 'b');
  // Любовь лечит одну половину планеты, деньги — другую.
  const level = state.k + state.b;
  health.dataset.level = String(level);
  $('#health-status').textContent = HEALTH[level];
  health.querySelector('.health__half--love').classList.toggle('is-on', !!state.k);
  health.querySelector('.health__half--money').classList.toggle('is-on', !!state.b);

  const fill = () => {
    const t = STATES[code];
    explain.querySelector('.explain__title').textContent = t.title;
    explain.querySelector('.explain__list').replaceChildren(...t.list.map((text) => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    }));
    explain.querySelector('.explain__meaning').textContent = t.meaning;
    const nextLine = explain.querySelector('.explain__next');
    nextLine.textContent = t.next;
    nextLine.hidden = !t.next;
    $('#more-kaizen').hidden = code !== '10';
    $('#more-blue').hidden = code !== '01';
    $('#why').hidden = code !== '11';
    $('#more-future').hidden = code !== '11';
    explain.dataset.state = code;
    explain.classList.remove('explain--swap');
  };
  clearTimeout(swapTimer);
  if (!animate || reduced) { fill(); return; }
  explain.classList.add('explain--swap');
  swapTimer = setTimeout(fill, 180);
}

function toggle(key) {
  state = { ...state, [key]: state[key] ? 0 : 1 };
  store.set('kbo.state', state);
  if (planet) planet.set(state.k, state.b);
  renderState();
}

function layout() {
  if (!planet || view !== 'home') return;
  const h = hero.getBoundingClientRect();
  const s = slot.getBoundingClientRect();
  if (!h.width || !s.width) return;
  const cx = s.left - h.left + s.width / 2;
  const cy = s.top - h.top + s.height / 2;
  let room = Math.min(cx, h.width - cx) - 8;
  const c = copy.getBoundingClientRect();
  if (c.right <= s.left + 1) room = Math.min(room, s.left + s.width / 2 - c.right - 16);
  const radius = Math.min((Math.min(s.width, s.height) / 2) * 0.9, room / HALO);
  planet.layout(h.width, h.height, cx, cy, radius);
}

// Рисуем, только пока планета на месте, видна и вкладка открыта.
function run() {
  if (!planet) return;
  if (view === 'home' && heroSeen && !document.hidden) planet.start();
  else planet.stop();
}

function noWebgl() {
  planet = null;
  document.body.classList.add('no-webgl');
}

// Планету и Three.js грузим, только когда до неё докрутили: первый экран — двери.
async function initPlanet() {
  let mod;
  try {
    mod = await import('./planet.js');
  } catch (e) {
    console.error('Планета не загрузилась', e);
    noWebgl();
    return;
  }
  if (!mod.webglAvailable()) { noWebgl(); return; }
  planet = new mod.Planet(canvas, {
    reducedMotion: reduced,
    textureBase: new URL('assets/planet/', import.meta.url).href,
    onReady: (err) => {
      if (err) { noWebgl(); return; }
      planet.set(state.k, state.b, { instant: true });
      layout();
      canvas.classList.add('is-ready');
      run();
    },
  });
  layout();
  const ro = new ResizeObserver(layout);
  ro.observe(hero);
  ro.observe(slot);
  if (document.fonts) document.fonts.ready.then(layout);
  new IntersectionObserver(([entry]) => { heroSeen = entry.isIntersecting; run(); }).observe(hero);
  document.addEventListener('visibilitychange', run);
}

function lazyPlanet() {
  if (!('IntersectionObserver' in window)) { initPlanet(); return; }
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) { io.disconnect(); initPlanet(); }
  }, { rootMargin: '600px 0px' });
  io.observe(hero);
}

// ── две двери: дверь распахивается, потом переходим ──
function openDoor(a, go) {
  if (reduced) { go(); return; }
  a.classList.add('is-opening');
  setTimeout(go, DOOR_MS);
}

// Вернулись кнопкой «Назад» — двери снова закрыты.
window.addEventListener('pageshow', () => $$('.portal.is-opening').forEach((a) => a.classList.remove('is-opening')));

// ── фильм: главы перематывают видео ──────────────────
function initFilm() {
  const video = $('[data-film]');
  const buttons = $$('[data-chapters] button');
  const live = video && !video.hidden;
  buttons.forEach((b) => {
    if (!live) { b.disabled = true; return; }
    b.addEventListener('click', () => {
      const t = Number(b.dataset.t) || 0;
      // Пока фильм не начал грузиться (preload="none"), время ставим, когда узнаем длину.
      if (video.readyState >= 1) video.currentTime = t;
      else video.addEventListener('loadedmetadata', () => { video.currentTime = t; }, { once: true });
      video.play().catch(() => { /* браузер не дал включить звук — человек нажмёт сам */ });
      video.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'center' });
    });
  });
}

// ── страницы в исходнике ─────────────────────────────
function hashId() {
  try { return decodeURIComponent(location.hash.slice(1)); } catch (e) { return ''; }
}

// Якорь внутри страницы (например, #passport) открывает ту страницу, где он стоит.
function pageOf(id) {
  if (PAGES.includes(id)) return id;
  const el = id && id !== 'top' ? document.getElementById(id) : null;
  const holder = el && el.closest('[data-view]');
  return holder ? holder.dataset.view : 'home';
}

function go(id, { first = false } = {}) {
  const next = pageOf(id);
  const changed = next !== view;
  if (view === 'home' && changed) homeY = window.scrollY;
  view = next;
  $$('[data-view]').forEach((el) => { el.hidden = el.dataset.view !== view; });
  $$('[data-nav]').forEach((a) => {
    if (a.dataset.nav === view) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  $$('.portal.is-opening').forEach((a) => a.classList.remove('is-opening'));
  document.title = TITLES[view];
  layout();
  run();
  initFuture();
  if (first) return;

  const target = id && id !== 'top' && !PAGES.includes(id) ? document.getElementById(id) : null;
  const behavior = changed || reduced ? 'auto' : 'smooth';
  if (target) target.scrollIntoView({ behavior });
  else if (changed && view === 'home' && !id) window.scrollTo(0, homeY);
  else if (changed || id === 'top') window.scrollTo({ top: 0, behavior });
  if (changed && !target) {
    const h1 = $(`[data-view="${view}"] h1`);
    h1.setAttribute('tabindex', '-1');
    h1.focus({ preventScroll: true });
  }
}

const plainClick = (e) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

if (routed) {
  // Внутренние ссылки обрабатываем сами: так страницы переключаются и там,
  // где адрес страницы менять нельзя (например, внутри песочницы).
  window.addEventListener('click', (e) => {
    if (!plainClick(e)) return;
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    e.preventDefault();
    const id = a.getAttribute('href').slice(1);
    const navigate = () => {
      if (location.hash !== '#' + id) {
        try { history.pushState(null, '', '#' + id); } catch (err) { /* адрес не меняется — не страшно */ }
      }
      go(id);
    };
    if (a.classList.contains('portal')) openDoor(a, navigate);
    else navigate();
  }, true);
  window.addEventListener('popstate', () => go(hashId()));
  window.addEventListener('hashchange', () => go(hashId()));
  try { history.scrollRestoration = 'manual'; } catch (e) { /* нет — и ладно */ }
} else {
  $$('.portal').forEach((a) => a.addEventListener('click', (e) => {
    if (!plainClick(e) || reduced) return;
    e.preventDefault();
    if (a.classList.contains('is-opening')) return;
    openDoor(a, () => { location.href = a.href; });
  }));
}

// ── события ──────────────────────────────────────────
const onScroll = () => bar.classList.toggle('bar--scrolled', window.scrollY > 4);
window.addEventListener('scroll', onScroll, { passive: true });

renderState(false);
if (routed) go(hashId(), { first: true });
onScroll();

if (hero) {
  swK.addEventListener('click', () => toggle('k'));
  swB.addEventListener('click', () => toggle('b'));
  if (routed) initPlanet(); else lazyPlanet();
}
initFilm();

// Житель будущего: планета с городами и карточка (future.js) — только на своей странице.
function initFuture() {
  if (futureLoaded || view !== 'future' || !$('[data-future]')) return;
  futureLoaded = true;
  import('./future.js').then((mod) => mod.init()).catch((e) => console.error('«Житель будущего» не загрузился', e));
}
initFuture();

// Когнитивный паспорт: анкета, личный результат и счётчик базы.
if ($('[data-passport]')) {
  import('./passport.js').then((mod) => mod.init()).catch((e) => console.error('Паспорт не загрузился', e));
}

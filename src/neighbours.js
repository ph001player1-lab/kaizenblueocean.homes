// «Соседи» (/future/, раздел #neighbours): сколько людей с когнитивным паспортом живёт
// в вашем городе 2126 года и рядом.
//
// Страница спрашивает у скрипта таблицы (ENDPOINT из passport.js, ?near=) только числа:
// сколько паспортов совпадает с вашими шестью ориентациями по всем шести (ваш город), по пяти
// (соседние города) и по четырём, и сколько из совпавших оставили контакт. Уходят только шесть
// номеров — без имени, контакта и паспорта; скрипт их не записывает и не отдаёт числа меньше
// трёх. Если эти шесть ответов уже ушли в базу с вашим паспортом, спрашиваем сразу (и себя
// не считаем); иначе — после кнопки «Посчитать соседей», и это согласие помнится на устройстве.
//
// Знакомит автор, и только если хотят оба: для этого в паспорте нужен контакт.

import { ENDPOINT } from './passport.js';

const KEY = { ok: 'kbo.future.near', done: 'kbo.passport.done' };
const NEED = 6;   // версия скрипта, которая умеет ?near=
const store = {
  get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* без памяти — не страшно */ } },
};
const nf = (x) => x.toLocaleString('ru-RU');
function plural(n, one, few, many) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  return b >= 2 && b <= 4 ? few : many;
}

export function init({ root, OPT, me }) {
  const body = root.querySelector('[data-nbr-body]');
  const passportHref = document.body.dataset.page ? '/love/#passport' : '#passport';
  const st = { base: null, res: null, busy: false, error: '', started: false, ok: store.get(KEY.ok) === true };
  const cache = new Map();
  let timer = 0;
  let asked = '';

  const digitsOf = (pick) => pick.map((k, i) => OPT[i][k].v).join('');
  // Паспорт, который уже в базе: его ориентации (номерами) и есть ли контакт.
  function sent() {
    const d = store.get(KEY.done);
    if (!d || d.o == null) return null;
    const o = (Array.isArray(d.o) ? d.o : String(d.o).split('')).join('');
    const about = d.about || {};
    return { o, contact: typeof about.contact === 'string' ? about.contact.trim() !== '' : null };
  }
  function current() {
    const m = me();
    if (!m || m.source === 'example') return null;
    const q = digitsOf(m.pick);
    const own = sent();
    return { q, self: !!own && own.o === q, selfIntro: !!own && own.o === q && own.contact === true };
  }

  async function loadBase() {
    try {
      const r = await (await fetch(`${ENDPOINT}?passports=1`)).json();
      st.base = r && r.passports ? { v: Number(r.v) || 0, count: Number(r.count) || 0 } : { v: 0, count: 0 };
    } catch (e) {
      st.base = { v: 0, count: 0, failed: true };
    }
    render();
    ask();
  }

  async function ask(force = false) {
    const c = current();
    if (!st.base || st.base.v < NEED || !c || (!st.ok && !c.self && !force)) { render(); return; }
    const key = `${c.q}|${c.self ? 1 : 0}|${c.selfIntro ? 1 : 0}`;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < 60000) { st.res = hit.r; st.error = ''; render(); return; }
    asked = key;
    st.busy = true;
    render();
    try {
      const url = `${ENDPOINT}?near=${c.q}${c.self ? '&self=1' : ''}${c.selfIntro ? '&si=1' : ''}`;
      const r = await (await fetch(url)).json();
      if (asked !== key) return;
      if (!r || !r.near) { st.base.v = 0; st.res = null; }
      else if (r.error) { st.error = r.error === 'busy' ? 'Сейчас слишком много запросов. Попробуйте через несколько минут.' : 'Не получилось посчитать соседей.'; }
      else { st.res = r; st.error = ''; cache.set(key, { r, at: Date.now() }); }
    } catch (e) {
      if (asked !== key) return;
      st.error = 'Не получилось связаться с базой. Попробуйте позже.';
    }
    st.busy = false;
    render();
  }

  // Число или «меньше трёх» — меньшие числа база не отдаёт, чтобы никого нельзя было вычислить.
  const fig = (x, min) => (x == null
    ? `<b class="nbr__few">меньше ${min}</b>`
    : `<b>${nf(x)}</b><small>${plural(x, 'человек', 'человека', 'человек')}</small>`);

  function introBlock() {
    const own = sent();
    const text = own && own.contact === true
      ? '<p class="nbr__intro is-ok">В&nbsp;вашем паспорте есть контакт. Когда сосед тоже оставит контакт и&nbsp;будет искать то&nbsp;же (друзей или пару), автор сначала спросит каждого из&nbsp;вас и&nbsp;познакомит, только если хотите оба.</p>'
      : own && own.contact === null
        ? `<p class="nbr__intro">Если в&nbsp;вашем паспорте есть контакт, автор спросит каждого из&nbsp;вас и&nbsp;познакомит с&nbsp;соседом, только если хотите оба. Если контакта нет, его можно добавить. <a href="${passportHref}">Изменить паспорт</a></p>`
      : own
        ? `<p class="nbr__intro">Чтобы знакомиться с&nbsp;соседями, добавьте в&nbsp;паспорт контакт: автор спросит каждого и&nbsp;познакомит, только если хотите оба. <a href="${passportHref}">Изменить паспорт</a></p>`
        : `<p class="nbr__intro">Хотите знакомиться с&nbsp;соседями? Заполните когнитивный паспорт и&nbsp;оставьте контакт: тогда вас посчитают среди жителей, а&nbsp;автор спросит каждого и&nbsp;познакомит, только если хотите оба. <a href="${passportHref}">Заполнить паспорт</a></p>`;
    return `${text}<p class="nbr__note">Контакт видит только автор. Здесь&nbsp;— только числа, без имён.</p>`;
  }

  function render() {
    const c = current();
    const base = st.base;
    if (!base) { body.innerHTML = `<p class="nbr__wait">${st.started ? 'Узнаём, сколько паспортов в&nbsp;базе…' : ''}</p>`; return; }
    const total = base.count ? `В&nbsp;базе ${nf(base.count)} ${plural(base.count, 'паспорт', 'паспорта', 'паспортов')}.` : 'База паспортов только открылась.';
    if (base.v < NEED) {
      body.innerHTML = `<p class="nbr__lead2">${base.failed ? '' : `${total} `}Скоро здесь будет видно, сколько из&nbsp;них живёт в&nbsp;вашем городе и&nbsp;рядом.</p>${introBlock()}`;
      return;
    }
    if (!c) {
      body.innerHTML = `<p class="nbr__lead2">${total} Выберите свои шесть ответов выше&nbsp;— и&nbsp;посчитаем, сколько из&nbsp;них живёт рядом с&nbsp;вами. <a href="#orient">К&nbsp;ответам ↑</a></p>${introBlock()}`;
      return;
    }
    if (!st.ok && !c.self) {
      body.innerHTML = `<p class="nbr__lead2">${total} Посчитаем, сколько из&nbsp;них живёт в&nbsp;вашем городе и&nbsp;рядом.</p>
        <div class="nbr__ask"><button type="button" class="btn btn--shine" data-nbr-go>Посчитать соседей</button>
        <p class="nbr__note">Для подсчёта сайт отправит в&nbsp;базу только ваши шесть ответов&nbsp;— без имени, контакта и&nbsp;паспорта. База их не&nbsp;записывает и&nbsp;не&nbsp;показывает числа меньше трёх.</p></div>
        ${introBlock()}`;
      body.querySelector('[data-nbr-go]').addEventListener('click', () => { st.ok = true; store.set(KEY.ok, true); ask(true); });
      return;
    }
    const r = st.res;
    if (st.error && !r) { body.innerHTML = `<p class="nbr__lead2">${st.error}</p>${introBlock()}`; return; }
    if (!r) { body.innerHTML = '<p class="nbr__wait">Считаем соседей…</p>'; return; }
    const min = r.min || 3;
    const none = r.same == null && r.one == null && r.two == null;
    const intro = r.introSame != null || r.introOne != null
      ? `<p class="nbr__ready">Оставили контакт для знакомства: в&nbsp;вашем городе&nbsp;— ${r.introSame == null ? `меньше ${min}` : nf(r.introSame)}, в&nbsp;соседних&nbsp;— ${r.introOne == null ? `меньше ${min}` : nf(r.introOne)}.</p>` : '';
    body.innerHTML = `<div class="nbr__figs${st.busy ? ' is-busy' : ''}">
        <div><p>В&nbsp;вашем городе</p>${fig(r.same, min)}<span>совпадают все шесть ориентаций${c.self ? ', кроме вас' : ''}</span></div>
        <div><p>В&nbsp;соседних городах</p>${fig(r.one, min)}<span>совпадают пять из&nbsp;шести</span></div>
        <div><p>Рядом</p>${fig(r.two, min)}<span>совпадают четыре из&nbsp;шести</span></div>
      </div>
      <p class="nbr__total">Из&nbsp;${nf(r.count)} ${plural(r.count, 'паспорта', 'паспортов', 'паспортов')} в&nbsp;базе. Числа меньше ${min} не&nbsp;показываем, чтобы никого нельзя было вычислить.${st.error ? ` ${st.error}` : ''}</p>
      ${none ? `<p class="nbr__lead2">Пока соседей мало. Позовите тех, с&nbsp;кем хотели&nbsp;бы жить рядом: пусть найдут свой город. <a href="#share">Позвать ↓</a></p>` : intro}
      ${introBlock()}`;
  }

  render();
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting) || st.started) return;
    st.started = true;
    io.disconnect();
    render();
    loadBase();
  }, { rootMargin: '400px 0px' });
  io.observe(root);

  return {
    // Ответы поменялись: пересчитать, если человек уже согласился (или это его отправленный паспорт).
    refresh() {
      st.res = null;
      st.error = '';
      clearTimeout(timer);
      render();
      timer = setTimeout(() => ask(), 400);
    },
  };
}

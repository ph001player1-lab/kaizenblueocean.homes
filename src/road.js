// «Дорога отсюда» (/future/, раздел #road): от сегодняшнего мира к свободным городам по шагам.
//
// Шаги — ROAD из модели Pluribus (vendor/pluribus.js), каждый поверх предыдущих: правила вместо
// законов, базовый доход, свободнее переезд, дивиденды машин, свободные города. Доля 111 всего
// мира на каждом шаге посчитана заранее (world.bin, head.road). Ваша доля считается здесь же:
// для шагов в мире 200 государств — personToday на рамке шага (roadFrame), для свободных городов —
// ваш город 2126 года, как в карточке наверху.
//
// Лестница: строка на шаг, столбец — весь мир (что уже было и прибавка шага), точка — вы.
// Подсказка при наведении и таблица — для точных чисел.

import { ROAD, roadFrame, personToday } from './vendor/pluribus.js';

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
const signed = (d) => (d > 0 ? `+${nf(d)}` : d < 0 ? `−${nf(-d)}` : '0');
const pp = (x) => Math.round(x * 100);   // доля → целые проценты, как на экране

export function init({ root, head, states, comp, me }) {
  const P = head.params;
  const R = head.road;
  const at = (id) => R.find((r) => r.id === id);
  const passportHref = document.body.dataset.page ? '/love/#passport' : '#passport';

  // Тексты шагов. Числа — из модели, чтобы текст не расходился с лестницей.
  const STEP = {
    today: {
      name: 'Сегодня',
      sub: `${P.states} государств, уехать может ${pct(P.migration, 1)} людей, работа ради денег — ${pct(P.needToday)} дела`,
    },
    rules: {
      name: 'Правила вместо законов',
      what: `Где можно договориться — договариваемся: дома, в&nbsp;команде, в&nbsp;клубе. Правило действует, пока с&nbsp;ним согласны, и&nbsp;из&nbsp;него можно выйти. В&nbsp;модели законы становятся вдвое мягче: «закон против хочу» падает с&nbsp;${pct(at('today').world[1])} до&nbsp;${pct(at('rules').world[1])} дня. Зато растёт трение с&nbsp;соседями (${pct(at('today').world[2])} → ${pct(at('rules').world[2])}): рядом живут люди с&nbsp;другими привычками.`,
      who: ['вы', 'семья и команда', 'клубы и города'],
      now: 'Семейные договорённости, уставы клубов и&nbsp;кооперативов, правила команды&nbsp;— всё, где согласие важнее запрета.',
    },
    basic: {
      name: 'Базовый доход',
      what: `Деньги на&nbsp;жизнь каждому, без условий. Работа ради денег занимает ${pct(P.needBasic)} дела вместо ${pct(P.needToday)}.`,
      who: ['государство', 'город', 'фонды'],
      now: 'Пилоты шли в&nbsp;Финляндии (2017–2018) и&nbsp;в&nbsp;Стоктоне, США (2019–2021), долгое исследование идёт в&nbsp;Кении (GiveDirectly). Аляска с&nbsp;1982 года раз в&nbsp;год платит каждому жителю дивиденд из&nbsp;нефтяного фонда.',
    },
    move: {
      name: 'Свободнее переезд',
      what: `Удалённая работа и&nbsp;визы для удалённых работников: уехать может ${pct(0.2)} людей, а&nbsp;не&nbsp;${pct(P.migration, 1)}. Шаг даёт мало: законы в&nbsp;${P.states} государствах всё равно не&nbsp;ваши. Важно не&nbsp;только уехать, но&nbsp;и&nbsp;куда.`,
      who: ['вы', 'компании', 'государство'],
      now: 'Визы для удалённых работников есть у&nbsp;десятков стран&nbsp;— например, у&nbsp;Эстонии (с&nbsp;2020 года) и&nbsp;Португалии (с&nbsp;2022-го).',
    },
    robots: {
      name: 'Дивиденды машин',
      what: `Роботы и&nbsp;ИИ делают базовое бесплатным, а&nbsp;доход от&nbsp;машин делится на&nbsp;всех: работа ради денег&nbsp;— ${pct(P.needUtopia)} дела. Это продолжение базового дохода, когда работы для людей становится мало.`,
      who: ['государство', 'компании'],
      now: 'Налог на&nbsp;роботов и&nbsp;на&nbsp;вычисления обсуждают экономисты и&nbsp;политики. Как делить общий доход на&nbsp;всех, показывает дивиденд Аляски.',
    },
    cities: {
      name: 'Свободные города',
      what: `Выход открыт для всех, а&nbsp;города живут по&nbsp;своим законам: шесть ориентаций закреплены как нормы. Кто не&nbsp;согласен, уезжает туда, где законы его. Самый сильный шаг: все шесть законов совпадают уже не&nbsp;у&nbsp;${pct(at('robots').all6, 1)}, а&nbsp;у&nbsp;${pct(at('cities').all6, 1)} людей, и&nbsp;строгость законов больше не&nbsp;важна&nbsp;— закон теперь ваш выбор.`,
      who: ['города', 'сообщества', 'государства'],
      now: 'Особые экономические зоны (Шэньчжэнь&nbsp;— с&nbsp;1980 года) и&nbsp;попытки городов-хартий. Начать можно с&nbsp;виртуального города: чат или клуб с&nbsp;правилами по&nbsp;шести ориентациям, как в&nbsp;Mars Genesis.',
    },
  };
  const RISKS = [
    ['«Вежливые годы»', 'Если доля 111 города станет витриной, люди начнут подделывать «хочу». Честнее мерить не&nbsp;самоотчёты, а&nbsp;то, сколько людей уезжает из&nbsp;города и&nbsp;возвращается.'],
    ['Места на&nbsp;всех не&nbsp;хватит', 'Субтропики у&nbsp;моря не&nbsp;безграничны. Квота на&nbsp;въезд&nbsp;— это «нельзя» для новичков, поэтому правила очереди нужно договорить заранее.'],
    ['Новый центр власти', 'Тридцать тысяч городов и&nbsp;один ИИ-арбитр над ними&nbsp;— снова центр. Арбитров должно быть несколько, а&nbsp;правила&nbsp;— открыты.'],
    ['Кто владеет машинами', 'Если роботы останутся у&nbsp;немногих, дивидендов не&nbsp;будет, и&nbsp;свобода от&nbsp;работы обернётся бедностью. Поэтому шаги про доход важнее, чем кажутся.'],
    ['Дети и&nbsp;те, кто не&nbsp;может сказать «не&nbsp;хочу»', 'Выход открыт не&nbsp;для всех. Детям и&nbsp;тем, кто зависит от&nbsp;других, нужен опекун со&nbsp;стороны и&nbsp;право уйти, когда смогут.'],
  ];

  // ── ваша доля на каждом шаге ──
  const frames = new Map();
  function yours() {
    const m = me();
    if (!m) return null;
    return ROAD.map((step) => {
      if (step.exit === 'open') return m.u.parts[0];
      if (!frames.has(step.id)) frames.set(step.id, roadFrame(step, states, { params: P, comp }));
      const f = frames.get(step.id);
      return personToday(f.ctx, f.fr, m.p, { kappa: f.kappa, migration: f.migration }).parts[0];
    });
  }

  const chart = root.querySelector('[data-road-chart]');
  const you = root.querySelector('[data-road-you]');
  const cards = root.querySelector('[data-road-steps]');
  const risks = root.querySelector('[data-road-risks]');

  function render() {
    const mine = yours();
    const ex = me()?.source === 'example';   // пример жителя, пока вы не выбрали ответы
    const who = ex ? 'Пример' : 'Вы';
    const lv = R.map((r) => pp(r.k111));
    const my = mine ? mine.map(pp) : null;
    const rows = R.map((r, i) => {
      const s = STEP[r.id];
      const prev = i ? R[i - 1].k111 : 0;
      const d = i ? lv[i] - lv[i - 1] : null;
      const kind = i === 0 ? 'is-today' : r.id === 'cities' ? 'is-goal' : '';
      return `<li class="way__row ${kind}" tabindex="0" data-i="${i}">
        <span class="way__lbl">${i ? `<em>${i}</em>` : '<em class="way__zero" aria-hidden="true"></em>'}${s.name}</span>
        <span class="way__track">${i ? `<i class="way__prev" style="width:${(prev * 100).toFixed(2)}%"></i>` : ''}<i class="way__inc" style="left:${(prev * 100).toFixed(2)}%;width:${((r.k111 - prev) * 100).toFixed(2)}%"></i>${
          my ? `<b class="way__dot" style="left:${(mine[i] * 100).toFixed(2)}%"></b>` : ''}</span>
        <span class="way__val"><b>${lv[i]}%</b>${d != null ? `<small>${signed(d)}</small>` : ''}</span>
      </li>`;
    }).join('');
    chart.innerHTML = `
      <ul class="way__key" aria-label="Обозначения">
        <li><i class="way__k way__k--inc"></i>Прибавка шага</li><li><i class="way__k way__k--prev"></i>Уже было</li>${
        my ? `<li><i class="way__k way__k--dot"></i>${who}</li>` : ''}</ul>
      <div class="way__chart">
        <ol class="way__rows" aria-label="Доля дня по любви на каждом шаге">${rows}
          <li class="way__axis" aria-hidden="true"><span></span><span class="way__ticks">${[0, 25, 50, 75, 100].map((t) => `<i style="left:${t}%">${t}%</i>`).join('')}</span><span></span></li>
        </ol>
        <div class="way__tip" role="tooltip" hidden></div>
      </div>
      <details class="way__table"><summary>Таблица</summary>
        <table><thead><tr><th scope="col">Шаг</th><th scope="col">Весь мир</th><th scope="col">Прибавка</th>${my ? `<th scope="col">${who}</th>` : ''}</tr></thead>
        <tbody>${R.map((r, i) => `<tr><th scope="row">${STEP[r.id].name}</th><td>${pct(r.k111, 1)}</td><td>${i ? `${signed(Math.round((r.k111 - R[i - 1].k111) * 1000) / 10).replace('.', ',')}` : '—'}</td>${
          my ? `<td>${pct(mine[i], 1)}</td>` : ''}</tr>`).join('')}</tbody></table>
      </details>`;
    // Подсказка: весь мир и вы на этом шаге.
    const tip = chart.querySelector('.way__tip');
    const box = chart.querySelector('.way__chart');
    chart.querySelectorAll('[data-i]').forEach((li) => {
      const i = +li.dataset.i;
      const show = () => {
        const r = R[i];
        tip.innerHTML = `<b>${STEP[r.id].name}</b><span>Весь мир: ${pct(r.k111, 1)}${i ? ` (${signed(lv[i] - lv[i - 1])})` : ''}</span>${
          my ? `<span>${who}: ${pct(mine[i], 1)}${i ? ` (${signed(my[i] - my[i - 1])})` : ''}</span>` : ''}${i === 0 ? `<span>${STEP.today.sub}</span>` : ''}`;
        tip.hidden = false;
        const cr = box.getBoundingClientRect();
        const lr = li.getBoundingClientRect();
        const top = lr.bottom - cr.top + 6;
        tip.style.top = `${top + tip.offsetHeight > cr.height ? lr.top - cr.top - tip.offsetHeight - 6 : top}px`;
      };
      const hide = () => { tip.hidden = true; };
      li.addEventListener('pointerenter', show);
      li.addEventListener('pointerleave', hide);
      li.addEventListener('focus', show);
      li.addEventListener('blur', hide);
    });

    // Ваш путь словами.
    if (my) {
      const steps = my.slice(1).map((v, k) => ({ i: k + 1, d: v - my[k] }));
      const best = steps.reduce((a, b) => (b.d > a.d ? b : a));
      const worst = steps.filter((s) => s.d < 0);
      const them = ex ? 'ему' : 'вам';
      you.innerHTML = `<p><b>${ex ? 'Путь примера' : 'Ваш путь'}:</b> ${my.map((v) => `${v}%`).join(' → ')}.</p>
        <p>Больше всего ${them} даёт шаг «${STEP[R[best.i].id].name}»: ${signed(best.d)} ${plural(best.d, 'пункт', 'пункта', 'пунктов')}.${
          worst.length ? ` ${worst.map((s) => `Шаг «${STEP[R[s.i].id].name}» ${them} стоит ${points(s.d)}`).join('; ')}: сам по&nbsp;себе он&nbsp;${them} не&nbsp;выгоден, выигрыш приходит вместе с&nbsp;другими шагами.` : ''}${
          ex ? ' Чтобы увидеть свой путь, выберите ответы выше или заполните паспорт.' : ''}</p>`;
      you.hidden = false;
    } else {
      you.hidden = true;
    }
  }

  // Карточки шагов: шаг 0 — мерить, дальше — по лестнице.
  cards.innerHTML = `<li class="wstep wstep--zero">
      <p class="wstep__n">Шаг 0 · уже сейчас</p>
      <h3>Мерить</h3>
      <p>Заполнить когнитивный паспорт и&nbsp;смотреть на&nbsp;свой день через DCL: хочу, согласен, можно. Сейчас доли людей по&nbsp;ориентациям в&nbsp;модели&nbsp;— допущения автора. Ответы паспортов заменят их, и&nbsp;карта станет правдой.</p>
      <p class="wstep__who"><span>Кто может:</span> вы</p>
      <p class="wstep__act"><a class="btn btn--line" href="${passportHref}">Заполнить паспорт</a> <a class="btn btn--line" href="#share">Позвать друзей</a></p>
    </li>${R.slice(1).map((r, k) => {
      const i = k + 1;
      const s = STEP[r.id];
      const d = pp(r.k111) - pp(R[i - 1].k111);
      return `<li class="wstep${r.id === 'cities' ? ' wstep--goal' : ''}">
        <p class="wstep__n">Шаг ${i} · ${signed(d)} ${plural(d, 'пункт', 'пункта', 'пунктов')} для всех</p>
        <h3>${s.name}</h3>
        <p>${s.what}</p>
        <p class="wstep__who"><span>Кто может:</span> ${s.who.map(esc).join(', ')}</p>
        <p class="wstep__now"><span>Уже есть:</span> ${s.now}</p>
      </li>`;
    }).join('')}`;
  risks.innerHTML = RISKS.map(([t, x]) => `<li><b>${t}</b><span>${x}</span></li>`).join('');

  render();
  return { refresh: render };
}

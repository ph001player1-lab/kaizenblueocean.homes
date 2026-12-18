// Когнитивный паспорт на странице «Любовь».
//
// 36 вопросов по модели фильма «Инженерия отношений», в духе паспорта DCL:
//   часть 1 — что у вас есть: 5 датчиков × 3 режима (сейчас, память,
//   воображение) × 2 вопроса = 30;
//   часть 2 — что вы передаёте: 3 вещества × «дать» и «взять» = 6.
// Плюс шесть ориентаций — варианты из приложения «Шесть из шести» — и,
// по желанию, пол, кого ищете, возраст и контакт для совпадения.
//
// Ответы уходят в Google Таблицу автора через тот же скрипт, что принимал голоса
// (tools/utopia-vote/Code.gs). Имя не спрашиваем; наружу скрипт отдаёт только
// число паспортов и, начиная с 20, общую статистику. Пока скрипт не обновлён,
// паспорт сохраняется на устройстве и отправится сам, когда приём откроется.

const ENDPOINT = 'https://script.google.com/macros/s/AKfycbw3prdqhFkwQ0mgXP2lLKBcCVZZi8ldUKVry2OENw6DZ6exK_TPCIzxFZ-R8O1HrZfl/exec';
const SHOW_STATS_FROM = 20;

// Шкалы — как в когнитивном паспорте DCL (dcl832.click/passport/).
const SCALES = {
  vivid: ['Ничего не возникает — просто знаю', 'Смутно, еле-еле', 'Различимо', 'Ярко и отчётливо', 'Почти как наяву'],
  freq: ['Никогда', 'Редко', 'Иногда', 'Часто', 'Почти всегда'],
  ease: ['Не получается', 'С трудом', 'Получается', 'Легко', 'Очень легко'],
};
const MODES = [
  { name: 'Сейчас', hint: 'как датчик ловит то, что происходит прямо сейчас' },
  { name: 'Память', hint: 'как вы достаёте из головы то, что уже было' },
  { name: 'Воображение', hint: 'можете ли вы создать в голове то, чего ещё не было' },
];

// Пять датчиков из фильма. В каждом режиме — два вопроса: {t: текст, s: шкала} или {t, o: свои варианты}.
export const SENSORS = [
  { key: 'img', name: 'Образы', title: 'Образы — то, что вы видите', q: [
    [{ t: 'Вы смотрите на закат. Сколько оттенков вы в нём замечаете?', o: ['Пару цветов', 'Несколько', 'Много', 'Очень много', 'Десятки, и все разные'] },
     { t: 'Как часто вы замечаете детали, которые другие пропускают: пятнышко на рубашке, новую вывеску, сдвинутую вещь?', s: 'freq' }],
    [{ t: 'Вспомните лицо близкого человека. Что возникает у вас в голове?', o: ['Ничего не вижу — просто знаю, как он выглядит', 'Слабый, размытый образ', 'Различимый образ', 'Яркое, детальное лицо', 'Вижу почти как вживую'] },
     { t: 'Вспомните комнату, в которой вы выросли. Насколько отчётливо вы её видите?', s: 'vivid' }],
    [{ t: 'Представьте красное яблоко на синей тарелке. Что происходит у вас в голове?', o: ['Ничего не вижу, просто понимаю, что это', 'Возникает слабый образ', 'Вижу достаточно различимый образ', 'Вижу яркое детальное изображение', 'Вижу практически как реальный предмет'] },
     { t: 'Представьте дом, в котором вы никогда не были, — таким, каким хотели бы его видеть. Получается увидеть его в цвете и деталях?', s: 'vivid' }],
  ] },
  { key: 'snd', name: 'Звуки', title: 'Звуки — то, что вы слышите', q: [
    [{ t: 'Вы сидите у моря. Сколько разных звуков вы различаете в шуме прибоя?', o: ['Ровный шум', 'Пару звуков', 'Несколько', 'Много', 'Целый оркестр голосов'] },
     { t: 'Как часто интонация человека говорит вам больше, чем его слова?', s: 'freq' }],
    [{ t: 'Вспомните голос близкого человека. Насколько отчётливо вы можете его мысленно услышать?', s: 'vivid' },
     { t: 'Вспомните любимую песню. Слышите ли вы её в голове — с голосом и инструментами?', s: 'vivid' }],
    [{ t: 'Представьте, как знакомая песня звучит в исполнении детского хора. Получается её услышать?', s: 'vivid' },
     { t: 'Попробуйте придумать мелодию, которой ещё нет, и мысленно её напеть. Получается?', s: 'ease' }],
  ] },
  { key: 'tch', name: 'Прикосновения', title: 'Прикосновения — то, что чувствует кожа', q: [
    [{ t: 'Насколько тонко вы чувствуете ткань, температуру, лёгкое прикосновение?', o: ['Почти не замечаю', 'Слабо', 'Обычно', 'Тонко', 'Очень тонко — чувствую любую мелочь'] },
     { t: 'Как часто прикосновение или объятие успокаивает вас быстрее любых слов?', s: 'freq' }],
    [{ t: 'Вспомните, каково гладить кошку или трогать мягкое полотенце. Насколько отчётливо ощущение в ладони?', s: 'vivid' },
     { t: 'Вспомните, как идёте босиком по горячему песку. Чувствуете это ступнями?', s: 'vivid' }],
    [{ t: 'Представьте, что держите в ладони камень — тёплый, гладкий и тяжёлый. Ощущаете его?', s: 'vivid' },
     { t: 'Представьте ткань, которой не бывает: мягкую, как мех, и прохладную, как шёлк. Получается её почувствовать?', s: 'vivid' }],
  ] },
  { key: 'sml', name: 'Запахи', title: 'Запахи', q: [
    [{ t: 'Как часто вы замечаете запахи раньше других?', s: 'freq' },
     { t: 'Насколько запах места или человека влияет на ваше впечатление?', o: ['Совсем не влияет', 'Чуть-чуть', 'Заметно', 'Сильно', 'Решает всё'] }],
    [{ t: 'Вспомните запах свежего хлеба или кофе. Получается его почувствовать?', s: 'vivid' },
     { t: 'Бывает ли, что запах мгновенно возвращает вас в детство или в конкретный день?', s: 'freq' }],
    [{ t: 'Представьте запах, которого не бывает: клубника с дымом костра. Получается его почувствовать?', s: 'vivid' },
     { t: 'Представьте, как пахнет дом вашей мечты. Возникает ли запах?', s: 'vivid' }],
  ] },
  { key: 'tst', name: 'Вкусы', title: 'Вкусы', q: [
    [{ t: 'Насколько тонко вы различаете оттенки вкуса в еде и напитках?', o: ['Почти не различаю', 'Только основное: сладко, солоно', 'Обычно', 'Тонко', 'Очень тонко — как дегустатор'] },
     { t: 'Как часто вкусная еда становится главным удовольствием дня?', s: 'freq' }],
    [{ t: 'Можете ли вы мысленно ощутить вкус любимого блюда?', s: 'vivid' },
     { t: 'Вспомните вкус блюда из детства. Насколько он отчётлив?', s: 'vivid' }],
    [{ t: 'Представьте вкус мороженого с солёным огурцом. Ощущаете хоть что-то?', s: 'vivid' },
     { t: 'Читая рецепт незнакомого блюда, вы мысленно «пробуете» его на вкус?', s: 'freq' }],
  ] },
];

// Что вы передаёте: три вещества из фильма, «дать» и «взять».
export const SUBSTANCES = [
  { name: 'Информация', give: { t: 'Как часто вы объясняете, рассказываете и делитесь тем, что знаете?', s: 'freq' }, take: { t: 'Как часто вы с интересом слушаете и расспрашиваете близкого человека?', s: 'freq' } },
  { name: 'Ресурс', give: { t: 'Как часто вы выражаете заботу делами, подарками или деньгами?', s: 'freq' }, take: { t: 'Насколько легко вам принимать помощь, подарки и заботу делом?', s: 'ease' } },
  { name: 'Состояние', give: { t: 'Когда вам плохо или хорошо, как часто вы делитесь этим с близким?', s: 'freq' }, take: { t: 'Как часто вы можете просто выслушать и побыть рядом, не давая советов?', s: 'freq' } },
];

// Шесть ориентаций — варианты из приложения «Шесть из шести» (бот @six_by_six_bot).
// v — номер варианта, как в его справочнике axis_options: номера не менять, иначе разъедутся ответы.
export const ORIENTATIONS = [
  { name: 'Климатическая', ask: 'Где вы хотите жить?', options: [
    [1, 'TRP', 'Тропический', 'Круглый год +24…+35 °C'], [2, 'SUB', 'Субтропический', 'Лето +25…+35 °C, зима +5…+15 °C'],
    [3, 'TMP', 'Умеренный', 'Лето +20…+30 °C, зима −10…0 °C'], [4, 'CLD', 'Холодный', 'Лето +10…+20 °C, зима −30…−10 °C'],
    [5, 'PLR', 'Полярный', 'Лето около 0 °C, зима ниже −30 °C']] },
  { name: 'Личная', ask: 'Какая модель отношений вам ближе?', options: [
    [1, 'MNG', 'Моногамия', 'Один партнёр, взаимная исключительность'], [2, 'PLY', 'Полиамория', 'Несколько близких связей по согласию всех'],
    [3, 'FRE', 'Свободные отношения', 'Без обязательств об исключительности'], [4, 'ASX', 'Асексуальный образ жизни', 'Близость без сексуальной составляющей']] },
  { name: 'Бытовая', ask: 'Какой уклад жизни вам подходит?', options: [
    [1, 'SOL', 'Одиночное проживание', 'Своё пространство, никого рядом постоянно'], [2, 'PAT', 'Патриархальная семья', 'Решения и ответственность за мужчиной'],
    [3, 'MAT', 'Матриархальная семья', 'Решения и ответственность за женщиной'], [4, 'PRT', 'Партнёрская семья', 'Равный вклад и общие решения'],
    [5, 'COM', 'Коммуна', 'Несколько человек, общий быт и ресурсы'], [6, 'GST', 'Гостевой брак', 'Вместе, но живём раздельно']] },
  { name: 'Социальная', ask: 'Какие общественные порядки вам по душе?', options: [
    [1, 'LIB', 'Либерализм', 'Максимум личной свободы, минимум государства'], [7, 'DEM', 'Демократия', 'Решения принимает большинство, власть сменяема'],
    [2, 'SOC', 'Социализм', 'Государство выравнивает возможности'], [3, 'CNS', 'Консерватизм', 'Опора на традицию и устоявшийся порядок'],
    [4, 'CMM', 'Коммунизм', 'Общая собственность, распределение по нуждам'], [5, 'ANA', 'Анархизм', 'Самоорганизация без принуждающей власти'],
    [6, 'AUT', 'Авторитаризм', 'Сильная вертикаль и жёсткий порядок']] },
  { name: 'Ресурсная', ask: 'Как вы хотите зарабатывать?', options: [
    [1, 'ENT', 'Предприниматель', 'Своё дело, доход от него'], [2, 'EMP', 'Наёмный работник', 'Зарплата, работа по найму'],
    [3, 'INV', 'Инвестор', 'Доход с вложенного капитала'], [4, 'FRL', 'Фрилансер', 'Проекты, заказчики, свободный график'],
    [5, 'COO', 'Кооперативная экономика', 'Общее дело с равными долями'], [6, 'UBI', 'Безусловный базовый доход', 'Гарантированный доход, дальше сам решаю']] },
  { name: 'Мировоззренческая', ask: 'Во что вы верите?', options: [
    [1, 'CHR', 'Христианство', ''], [2, 'ISL', 'Ислам', ''], [3, 'BUD', 'Буддизм', ''], [4, 'JUD', 'Иудаизм', ''],
    [9, 'SPR', 'Верующий, но не религиозный', 'Высшее начало есть, конфессия — нет'], [7, 'ESO', 'Эзотерика', 'Скрытые связи и практики'],
    [6, 'AGN', 'Агностицизм', 'Достоверно знать нельзя'], [5, 'SCI', 'Научный материализм', 'Мир объясним через науку'],
    [8, 'ATH', 'Атеизм', 'Бога нет']] },
];
const SKIP = 'Не хочу отвечать';
const optionOf = (i, v) => ORIENTATIONS[i].options.find((o) => o[0] === v);

const ABOUT = [
  { key: 'sex', label: 'Я', options: [['f', 'Женщина'], ['m', 'Мужчина'], ['', 'Не скажу']] },
  { key: 'seek', label: 'Ищу', options: [['m', 'Мужчину'], ['f', 'Женщину'], ['any', 'Не важно'], ['', 'Не скажу']] },
  { key: 'age', label: 'Возраст', options: [['18', 'до 25'], ['25', '25–34'], ['35', '35–44'], ['45', '45–54'], ['55', '55 и старше'], ['', 'Не скажу']] },
];

const N = 36;
const STEPS = SENSORS.length + 3;   // 5 датчиков, вещества, ориентации, о себе
const KEY = { draft: 'kbo.passport.draft', done: 'kbo.passport.done', pending: 'kbo.passport.pending', id: 'kbo.passport.id' };

const store = {
  get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* без памяти — не страшно */ } },
  del(key) { try { localStorage.removeItem(key); } catch (e) { /* нет — и ладно */ } },
};

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const plural = (n, one, few, many) => {
  const t = n % 100;
  const u = n % 10;
  if (t >= 11 && t <= 14) return many;
  if (u === 1) return one;
  if (u >= 2 && u <= 4) return few;
  return many;
};

// ── расчёт результата ────────────────────────────────
export function profile(a) {
  // Датчик × режим: сумма двух ответов, 2…10 → 0…100.
  const grid = SENSORS.map((_, s) => MODES.map((__, m) => {
    const sum = a[s * 6 + m * 2] + a[s * 6 + m * 2 + 1];
    return Math.round(((sum - 2) / 8) * 100);
  }));
  const bySensor = grid.map((row) => row.reduce((x, y) => x + y, 0));
  const best = Math.max(...bySensor);
  const top = bySensor.map((v, i) => (v === best ? i : -1)).filter((i) => i >= 0);
  const byMode = MODES.map((_, m) => grid.reduce((sum, row) => sum + row[m], 0));
  const bestMode = byMode.indexOf(Math.max(...byMode));
  const flow = SUBSTANCES.map((_, i) => ({ give: a[30 + i * 2], take: a[31 + i * 2] }));
  return { grid, top, bestMode, flow };
}

function newId() {
  const bytes = new Uint8Array(12);
  (window.crypto || {}).getRandomValues ? crypto.getRandomValues(bytes) : bytes.forEach((_, i) => { bytes[i] = Math.random() * 256; });
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ── анкета ───────────────────────────────────────────
export function init() {
  const root = document.querySelector('[data-passport]');
  const counter = document.querySelector('[data-passport-count]');
  if (!root) return null;

  const draft = store.get(KEY.draft) || {};
  let answers = Array.isArray(draft.a) && draft.a.length === N ? draft.a.map((v) => (v >= 1 && v <= 5 ? v : 0)) : Array(N).fill(0);
  let orient = Array.isArray(draft.o) && draft.o.length === 6 ? draft.o.map((v, i) => (v === 0 || optionOf(i, v) ? v : -1)) : Array(6).fill(-1);
  let about = Object.assign({ sex: '', seek: '', age: '', contact: '', notify: false }, draft.about || {});
  let step = 0;
  let opened = Date.now();
  let open = null;   // принимает ли скрипт паспорта: null — ещё не знаем

  const save = () => store.set(KEY.draft, { a: answers, o: orient, about });
  const card = document.createElement('div');
  card.className = 'pp';
  root.replaceChildren(card);

  // ── счётчик базы ──
  async function loadStats() {
    try {
      const res = await fetch(`${ENDPOINT}?passports=1`);
      const data = await res.json();
      open = !!(data && data.passports);
      if (!open) { counter.hidden = true; return; }
      const n = Number(data.count) || 0;
      counter.innerHTML = n
        ? `В базе уже <b>${n}</b> ${plural(n, 'паспорт', 'паспорта', 'паспортов')}.`
        : 'База только открылась — ваш паспорт может стать первым.';
      if (n >= SHOW_STATS_FROM && data.top) {
        const rows = SENSORS.map((s) => [s.name, Number(data.top[s.key]) || 0]);
        const max = Math.max(1, ...rows.map((r) => r[1]));
        counter.innerHTML += `<span class="base"><span class="pr__h">Главный датчик у участников</span>${rows.map(([name, v]) =>
          `<span class="base__row"><span>${name}</span><s><i style="width:${Math.round((v / max) * 100)}%"></i></s><em>${Math.round((v / n) * 100)}%</em></span>`).join('')}</span>`;
      }
      counter.hidden = false;
      flushPending();
    } catch (e) {
      open = false;
      counter.hidden = true;
    }
  }

  async function post(payload) {
    // text/plain — чтобы браузер не делал предварительный запрос, его Apps Script не понимает.
    const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) });
    return res.json();
  }

  // Паспорт, заполненный до открытия приёма, уходит сам при следующем визите.
  async function flushPending() {
    const pending = store.get(KEY.pending);
    if (!pending || !open) return;
    try {
      const r = await post(Object.assign({}, pending, { elapsed: Math.max(3000, Number(pending.elapsed) || 0) }));
      if (r && r.ok) { store.del(KEY.pending); store.set(KEY.done, { a: pending.a, o: pending.o, at: Date.now() }); loadStats(); }
    } catch (e) { /* в следующий раз */ }
  }

  // ── экраны ──
  function render(focus = true) {
    if (step === 0) renderStart();
    else if (step <= SENSORS.length) renderSensor(step - 1);
    else if (step === SENSORS.length + 1) renderSubstances();
    else if (step === SENSORS.length + 2) renderOrientations();
    else if (step === STEPS) renderAbout();
    else renderResult();
    if (focus && step > 0) {
      const h = card.querySelector('h3');
      if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
      const top = card.getBoundingClientRect().top;
      if (top < 0 || top > innerHeight * 0.5) card.scrollIntoView({ block: 'start' });
    }
  }

  function progress() {
    const titles = [...SENSORS.map((s) => s.name), 'Что вы передаёте', 'Ориентации', 'О вас'];
    return `<div class="pp__progress"><p class="pp__step"><b>Шаг ${step} из ${STEPS}</b><span>${titles[step - 1]}</span></p>
      <div class="pp__bar"><i style="width:${Math.round((step / STEPS) * 100)}%"></i></div></div>`;
  }

  function scale(index, q) {
    const v = answers[index];
    const labels = q.o || SCALES[q.s];
    return `<fieldset class="pq" data-q="${index}"><legend>${esc(q.t)}</legend><div class="chips chips--scale">${labels.map((label, i) =>
      `<label><input type="radio" name="q${index}" value="${i + 1}"${v === i + 1 ? ' checked' : ''}><span>${esc(label)}</span></label>`).join('')}</div></fieldset>`;
  }

  function nav(nextLabel = 'Дальше →') {
    return `<div class="pp__nav"><button type="button" class="btn btn--line" data-back>← Назад</button>
      <button type="button" class="btn btn--shine" data-next>${nextLabel}</button></div>`;
  }

  function renderStart() {
    const done = store.get(KEY.done);
    const pending = store.get(KEY.pending);
    const started = answers.some((v) => v);
    card.innerHTML = `<div class="pp__start">
      ${done ? '<p>Ваш паспорт уже в базе. Можно посмотреть свой результат или пройти заново.</p>'
        : pending ? '<p>Ваш паспорт сохранён на этом устройстве и отправится в базу, как только откроется приём.</p>'
          : '<p>Отвечайте как есть, а не как «правильно». Здесь нет хороших и плохих ответов: любое сочетание — вариант нормы.</p>'}
      <div class="pp__nav" style="margin-top:4px">
        <button type="button" class="btn btn--shine" data-begin>${done || pending ? 'Пройти заново' : started ? 'Продолжить' : 'Заполнить паспорт'}</button>
        ${done || pending ? '<button type="button" class="btn btn--line" data-result>Мой результат</button>' : ''}
      </div></div>`;
    card.querySelector('[data-begin]').addEventListener('click', () => {
      if (done || pending) { answers = Array(N).fill(0); orient = Array(6).fill(-1); save(); }
      opened = Date.now();
      step = answers.some((v) => v) ? Math.min(firstGap(), STEPS) : 1;
      render();
    });
    const r = card.querySelector('[data-result]');
    if (r) r.addEventListener('click', () => {
      const src = done || pending;
      answers = src.a.split ? src.a.split('').map(Number) : src.a;
      orient = src.o.split ? src.o.split('').map(Number) : src.o;
      step = STEPS + 1;
      render();
    });
  }

  // Первый шаг, где есть пропуски, — с него и продолжаем.
  function firstGap() {
    for (let s = 0; s < SENSORS.length; s++) if (answers.slice(s * 6, s * 6 + 6).some((v) => !v)) return s + 1;
    if (answers.slice(30).some((v) => !v)) return SENSORS.length + 1;
    if (orient.some((v) => v < 0)) return SENSORS.length + 2;
    return STEPS;
  }

  function renderSensor(s) {
    const sensor = SENSORS[s];
    card.innerHTML = `${progress()}<h3>${sensor.title}</h3>
      <p class="pp__intro">Отвечайте как есть, а не как «правильно». Слабый образ или его отсутствие — вариант нормы, а не поломка.</p>
      ${MODES.map((mode, m) => `<p class="pp__mode">${mode.name}<span>${mode.hint}</span></p>
        ${sensor.q[m].map((text, i) => scale(s * 6 + m * 2 + i, text)).join('')}`).join('')}
      ${nav()}`;
    wireScale(s * 6, s * 6 + 6);
  }

  function renderSubstances() {
    card.innerHTML = `${progress()}<h3>Что вы передаёте</h3>
      <p class="pp__intro">Между людьми передаются три вещества: информация, ресурс и состояние. Что вам ближе — давать или брать?</p>
      ${SUBSTANCES.map((sub, i) => `<p class="pp__mode">${sub.name}</p>${scale(30 + i * 2, sub.give)}${scale(31 + i * 2, sub.take)}`).join('')}
      ${nav()}`;
    wireScale(30, 36);
  }

  function wireScale(from, to) {
    card.querySelectorAll('.pq input').forEach((input) => input.addEventListener('change', () => {
      const q = Number(input.closest('.pq').dataset.q);
      answers[q] = Number(input.value);
      input.closest('.pq').classList.remove('is-missing');
      save();
    }));
    wireNav(() => {
      const missing = [];
      for (let i = from; i < to; i++) if (!answers[i]) missing.push(i);
      return missing.map((i) => card.querySelector(`.pq[data-q="${i}"]`));
    });
  }

  function renderOrientations() {
    card.innerHTML = `${progress()}<h3>Шесть ориентаций</h3>
      <p class="pp__intro">Отвечайте не про то, как живёте сейчас, а про то, как хотите жить. Сомневаетесь — берите ближайшее. Не хотите отвечать — так и отметьте.</p>
      ${ORIENTATIONS.map((o, i) => `<fieldset class="pq" data-o="${i}"><legend><b>${o.name}.</b> ${o.ask}</legend><div class="chips">
        ${o.options.map(([v, , label, hint]) => `<label${hint ? ` title="${esc(hint)}"` : ''}><input type="radio" name="o${i}" value="${v}"${orient[i] === v ? ' checked' : ''}><span>${esc(label)}${hint ? `<small>${esc(hint)}</small>` : ''}</span></label>`).join('')}
        <label class="chips__skip"><input type="radio" name="o${i}" value="0"${orient[i] === 0 ? ' checked' : ''}><span>${SKIP}</span></label>
      </div></fieldset>`).join('')}
      ${nav()}`;
    card.querySelectorAll('.pq input').forEach((input) => input.addEventListener('change', () => {
      const i = Number(input.closest('.pq').dataset.o);
      orient[i] = Number(input.value);
      input.closest('.pq').classList.remove('is-missing');
      save();
    }));
    wireNav(() => orient.map((v, i) => (v < 0 ? card.querySelector(`.pq[data-o="${i}"]`) : null)).filter(Boolean));
  }

  function renderAbout() {
    card.innerHTML = `${progress()}<h3>О вас — по желанию</h3>
      <p class="pp__intro">Это поможет будущей свахе. Можно ничего не указывать.</p>
      ${ABOUT.map((f) => `<fieldset class="pq"><legend>${f.label}</legend><div class="chips">
        ${f.options.map(([value, label]) => `<label${value ? '' : ' class="chips__skip"'}><input type="radio" name="${f.key}" value="${value}"${about[f.key] === value ? ' checked' : ''}><span>${label}</span></label>`).join('')}
      </div></fieldset>`).join('')}
      <label class="pp__field">Контакт для совпадения
        <input type="text" name="contact" maxlength="120" autocomplete="off" placeholder="@telegram, телефон или почта" value="${esc(about.contact)}">
        <small>Напишем, только если найдётся совпадение. Наружу контакт не показываем.</small></label>
      <label class="pp__check" data-consent><input type="checkbox" name="consent"><span>Разрешаю хранить мои ответы, чтобы искать совпадения. Знаю, что могу попросить удалить их, написав автору.</span></label>
      <div class="pp__trap" aria-hidden="true"><label>Сайт <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
      ${nav('Сохранить паспорт')}
      <p class="pp__msg" data-msg hidden></p>`;
    card.querySelectorAll('.chips input').forEach((input) => input.addEventListener('change', () => { about[input.name] = input.value; save(); }));
    const contact = card.querySelector('[name="contact"]');
    contact.addEventListener('input', () => { about.contact = contact.value; save(); });
    card.querySelector('[data-back]').addEventListener('click', () => { step -= 1; render(); });
    card.querySelector('[data-next]').addEventListener('click', submit);
  }

  function wireNav(missing) {
    card.querySelector('[data-back]').addEventListener('click', () => { step -= 1; render(); });
    card.querySelector('[data-next]').addEventListener('click', () => {
      const gaps = missing();
      if (gaps.length) {
        gaps.forEach((el) => el.classList.add('is-missing'));
        gaps[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
        const first = gaps[0].querySelector('input');
        if (first) first.focus({ preventScroll: true });
        return;
      }
      step += 1;
      render();
    });
  }

  async function submit() {
    const consent = card.querySelector('[name="consent"]');
    const msg = card.querySelector('[data-msg]');
    const button = card.querySelector('[data-next]');
    if (!consent.checked) {
      card.querySelector('[data-consent]').classList.add('is-missing');
      consent.focus();
      return;
    }
    let id = store.get(KEY.id);
    if (typeof id !== 'string' || !/^[0-9a-f]{24}$/.test(id)) { id = newId(); store.set(KEY.id, id); }
    const contactValue = about.contact.trim().slice(0, 120);
    const payload = {
      type: 'passport', v: 1, id,
      a: answers.join(''), o: orient.map((v) => Math.max(0, v)).join(''),
      sex: about.sex, seek: about.seek, age: about.age,
      contact: contactValue, notify: !!contactValue, consent: true,
      website: card.querySelector('[name="website"]').value, elapsed: Date.now() - opened,
    };
    if (open === null) await loadStats();
    if (!open) {
      store.set(KEY.pending, payload);
      finish('Приём паспортов в базу откроется в ближайшие дни. Ваш паспорт сохранён на этом устройстве и отправится сам, когда вы снова зайдёте на сайт.', 'ok');
      return;
    }
    button.disabled = true;
    msg.hidden = false;
    msg.dataset.state = '';
    msg.textContent = 'Отправляем…';
    try {
      const r = await post(payload);
      if (r && r.ok) {
        store.set(KEY.done, { a: payload.a, o: payload.o, at: Date.now() });
        store.del(KEY.pending);
        loadStats();
        finish(r.updated ? 'Паспорт обновлён. Спасибо!' : 'Паспорт в базе. Спасибо!', 'ok');
        return;
      }
      const why = r && r.error === 'busy' ? 'Сейчас слишком много анкет. Попробуйте через несколько минут.' : 'Не получилось отправить. Попробуйте ещё раз.';
      msg.dataset.state = 'error';
      msg.textContent = why;
    } catch (e) {
      store.set(KEY.pending, payload);
      msg.dataset.state = 'error';
      msg.textContent = 'Нет связи с базой. Паспорт сохранён на этом устройстве и отправится сам при следующем визите.';
    }
    button.disabled = false;
  }

  let finalNote = null;
  function finish(text, state) {
    finalNote = { text, state };
    store.del(KEY.draft);
    step = STEPS + 1;
    render();
  }

  function renderResult() {
    const p = profile(answers);
    const names = p.top.map((i) => SENSORS[i].name);
    const main = names.length === 1 ? `Ваш главный датчик&nbsp;— <em>${names[0]}</em>` : `Ваши главные датчики&nbsp;— <em>${names.slice(0, -1).join(', ')} и ${names[names.length - 1]}</em>`;
    const code = orient.map((v, i) => (v > 0 && optionOf(i, v) ? optionOf(i, v)[1] : '—')).join('·');
    card.innerHTML = `<div class="pr">
      <div><p class="pr__h">Ваш когнитивный паспорт</p><h3 class="pr__main">${main}.</h3>
        <p class="pp__intro">Сильнее всего у вас режим «${MODES[p.bestMode].name}» — ${MODES[p.bestMode].hint}.</p></div>
      <div><p class="pr__h">Датчики и режимы</p><div class="pr__grid" role="table" aria-label="Датчики по режимам, от 0 до 100">
        <span role="columnheader"></span>${MODES.map((m) => `<span role="columnheader">${m.name}</span>`).join('')}
        ${SENSORS.map((s, i) => `<b role="rowheader"${p.top.includes(i) ? ' class="is-top"' : ''}>${s.name}</b>${p.grid[i].map((v) =>
          `<i role="cell" style="--a:${(0.08 + (v / 100) * 0.62).toFixed(2)}">${v}</i>`).join('')}`).join('')}
      </div></div>
      <div><p class="pr__h">Что вы передаёте</p><div class="pr__bars">
        ${p.flow.map((f, i) => `<div class="pr__bar"><span>${SUBSTANCES[i].name}</span><s title="Давать: ${f.give} из 5"><i style="width:${f.give * 20}%"></i></s><s title="Брать: ${f.take} из 5"><i style="width:${f.take * 20}%"></i></s></div>`).join('')}
        <p class="pr__legend"><span>давать</span><span>брать</span></p></div></div>
      <div><p class="pr__h">Ориентации · код <span class="pr__code">${code}</span></p><ul class="pr__orient">
        ${ORIENTATIONS.map((o, i) => `<li>${o.name}: <b>${orient[i] > 0 && optionOf(i, orient[i]) ? esc(optionOf(i, orient[i])[2]) : '—'}</b></li>`).join('')}</ul></div>
      ${finalNote ? `<p class="pp__msg" data-state="${finalNote.state}">${esc(finalNote.text)}</p>` : ''}
      <div class="pp__nav"><button type="button" class="btn btn--line" data-again>Пройти заново</button>
        <a class="btn btn--shine" href="#books">Почитать о любви</a></div>
    </div>`;
    finalNote = null;
    card.querySelector('[data-again]').addEventListener('click', () => {
      answers = Array(N).fill(0); orient = Array(6).fill(-1); save();
      opened = Date.now();
      step = 1;
      render();
    });
  }

  render(false);
  loadStats();
  return { profile };
}

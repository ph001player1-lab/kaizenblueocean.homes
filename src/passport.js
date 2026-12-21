// Когнитивный паспорт и проверка совместимости на странице «Любовь».
//
// Паспорт — по модели фильма «Инженерия отношений», в духе паспорта DCL:
//   8 датчиков × 3 режима (сейчас, память, воображение) × 2 вопроса = 48 ответов,
//   плюс шесть ориентаций — варианты из приложения «Шесть из шести».
// Датчики: пять привычных чувств, тело в пространстве (движение), ощущения внутри
// тела (интероцепция) и смыслы (идеи, системы, логика). Порядок не менять: первые
// пять были в паспорте с самого начала, по ним сохраняются прежние ответы.
// По желанию: что человек ищет (отношения, друзей), пол и контакт для совпадения.
// «Что вы передаёте» (дать / взять) и возраст в паспорт не входят — решение автора
// 18.12.2026: передача решается в моменте и с каждым по-своему, возраст не важен.
//
// Ответы уходят в Google Таблицу автора (tools/utopia-vote/Code.gs). Имя не спрашиваем;
// наружу скрипт отдаёт только число паспортов и, с 20, общую статистику.
//
// Совместимость считается прямо в браузере. Паспорт сворачивается в код из 28 знаков
// (48 ответов и 6 ориентаций; с «тоже подходит» — 32); код и ссылку-приглашение человек сам отправляет
// партнёру или другу. Скрипт ответы наружу не отдаёт — только отмечает в таблице,
// кто включил сравнение и кто пришёл по чьему приглашению.

export const ENDPOINT = 'https://script.google.com/macros/s/AKfycbw3prdqhFkwQ0mgXP2lLKBcCVZZi8ldUKVry2OENw6DZ6exK_TPCIzxFZ-R8O1HrZfl/exec';
const SHOW_STATS_FROM = 20;
const API = 3;   // версия скрипта, которая принимает паспорт из 48 ответов
const API_EDIT = 4;
const API_ALSO = 5;   // скрипт хранит «тоже подходит»   // и которая умеет правку: чего нет в запросе, остаётся как было

// Шкалы — как в когнитивном паспорте DCL (dcl832.click/passport/).
const SCALES = {
  vivid: ['Ничего не возникает — просто знаю', 'Смутно, еле-еле', 'Различимо', 'Ярко и отчётливо', 'Почти как наяву'],
  freq: ['Никогда', 'Редко', 'Иногда', 'Часто', 'Почти всегда'],
  ease: ['Не получается', 'С трудом', 'Получается', 'Легко', 'Очень легко'],
};
// Значки режимов: память — часы со стрелкой назад, сейчас — песочные часы, воображение — планета с искрой.
const ICON = (d) => `<svg class="mode-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d}</svg>`;
// Порядок в массиве — порядок ответов в коде паспорта; менять нельзя. Показываем по TIMELINE.
const MODES = [
  { key: 'now', name: 'Сейчас', when: 'настоящее', short: 'как воспринимаете', hint: 'как датчик ловит то, что происходит прямо сейчас',
    icon: ICON('<path d="M6.5 3h11M6.5 21h11"/><path d="M8 3v2.5c0 2.6 4 4.4 4 6.5s-4 3.9-4 6.5V21M16 3v2.5c0 2.6-4 4.4-4 6.5s4 3.9 4 6.5V21"/><path class="mode-ico__sand" d="M9.6 19.2 12 16.6l2.4 2.6z"/>') },
  { key: 'past', name: 'Память', when: 'прошлое', short: 'как вспоминаете', hint: 'как вы достаёте из головы то, что уже было',
    icon: ICON('<path d="M3.6 12.5a8.5 8.5 0 1 0 2.6-6.6"/><path d="M5.2 3.4v3.6h3.6"/><path d="M12 7.6V12l3 2"/>') },
  { key: 'dream', name: 'Воображение', when: 'возможное будущее', short: 'как представляете', hint: 'можете ли вы создать в голове то, чего ещё не было',
    icon: ICON('<circle cx="10.5" cy="13.5" r="5"/><path d="M3.2 17.6c-.9 1.7 2.9 1.4 7.3-1.1s7.4-5.9 6.5-7.6c-.4-.8-1.8-.8-3.7-.2"/><path d="M19 2.6v4.2M16.9 4.7h4.2"/>') },
];
// Шкала времени: прошлое → настоящее → возможное будущее.
const TIMELINE = [1, 0, 2];

// Пять датчиков из фильма. В каждом режиме — два вопроса: {t: текст, s: шкала} или {t, o: свои варианты}.
export const SENSORS = [
  { key: 'img', name: 'Образы', title: 'Образы — то, что вы видите', format: 'картинки, фото, видео, наглядные примеры', q: [
    [{ t: 'Вы смотрите на закат. Сколько оттенков вы в нём замечаете?', o: ['Пару цветов', 'Несколько', 'Много', 'Очень много', 'Десятки, и все разные'] },
     { t: 'Как часто вы замечаете детали, которые другие пропускают: пятнышко на рубашке, новую вывеску, сдвинутую вещь?', s: 'freq' }],
    [{ t: 'Вспомните лицо близкого человека. Что возникает у вас в голове?', o: ['Ничего не вижу — просто знаю, как он выглядит', 'Слабый, размытый образ', 'Различимый образ', 'Яркое, детальное лицо', 'Вижу почти как вживую'] },
     { t: 'Вспомните комнату, в которой вы выросли. Насколько отчётливо вы её видите?', s: 'vivid' }],
    [{ t: 'Представьте красное яблоко на синей тарелке. Что происходит у вас в голове?', o: ['Ничего не вижу, просто понимаю, что это', 'Возникает слабый образ', 'Вижу достаточно различимый образ', 'Вижу яркое детальное изображение', 'Вижу практически как реальный предмет'] },
     { t: 'Представьте дом, в котором вы никогда не были, — таким, каким хотели бы его видеть. Получается увидеть его в цвете и деталях?', s: 'vivid' }],
  ] },
  { key: 'snd', name: 'Звуки', title: 'Звуки — то, что вы слышите', format: 'голос, разговор, объяснение вслух', q: [
    [{ t: 'Вы сидите у моря. Сколько разных звуков вы различаете в шуме прибоя?', o: ['Ровный шум', 'Пару звуков', 'Несколько', 'Много', 'Целый оркестр голосов'] },
     { t: 'Как часто интонация человека говорит вам больше, чем его слова?', s: 'freq' }],
    [{ t: 'Вспомните голос близкого человека. Насколько отчётливо вы можете его мысленно услышать?', s: 'vivid' },
     { t: 'Вспомните любимую песню. Слышите ли вы её в голове — с голосом и инструментами?', s: 'vivid' }],
    [{ t: 'Представьте, как знакомая песня звучит в исполнении детского хора. Получается её услышать?', s: 'vivid' },
     { t: 'Попробуйте придумать мелодию, которой ещё нет, и мысленно её напеть. Получается?', s: 'ease' }],
  ] },
  { key: 'tch', name: 'Прикосновения', short: 'Касание', title: 'Прикосновения — то, что чувствует кожа', format: 'прикосновение, объятие, предмет в руках', q: [
    [{ t: 'Насколько тонко вы чувствуете ткань, температуру, лёгкое прикосновение?', o: ['Почти не замечаю', 'Слабо', 'Обычно', 'Тонко', 'Очень тонко — чувствую любую мелочь'] },
     { t: 'Как часто прикосновение или объятие успокаивает вас быстрее любых слов?', s: 'freq' }],
    [{ t: 'Вспомните, каково гладить кошку или трогать мягкое полотенце. Насколько отчётливо ощущение в ладони?', s: 'vivid' },
     { t: 'Вспомните, как идёте босиком по горячему песку. Чувствуете это ступнями?', s: 'vivid' }],
    [{ t: 'Представьте, что держите в ладони камень — тёплый, гладкий и тяжёлый. Ощущаете его?', s: 'vivid' },
     { t: 'Представьте ткань, которой не бывает: мягкую, как мех, и прохладную, как шёлк. Получается её почувствовать?', s: 'vivid' }],
  ] },
  { key: 'sml', name: 'Запахи', title: 'Запахи', format: 'живые детали места и обстановки', q: [
    [{ t: 'Как часто вы замечаете запахи раньше других?', s: 'freq' },
     { t: 'Насколько запах места или человека влияет на ваше впечатление?', o: ['Совсем не влияет', 'Чуть-чуть', 'Заметно', 'Сильно', 'Решает всё'] }],
    [{ t: 'Вспомните запах свежего хлеба или кофе. Получается его почувствовать?', s: 'vivid' },
     { t: 'Бывает ли, что запах мгновенно возвращает вас в детство или в конкретный день?', s: 'freq' }],
    [{ t: 'Представьте запах, которого не бывает: клубника с дымом костра. Получается его почувствовать?', s: 'vivid' },
     { t: 'Представьте, как пахнет дом вашей мечты. Возникает ли запах?', s: 'vivid' }],
  ] },
  { key: 'tst', name: 'Вкусы', title: 'Вкусы', format: 'сравнения с привычными ощущениями, совместная еда', q: [
    [{ t: 'Насколько тонко вы различаете оттенки вкуса в еде и напитках?', o: ['Почти не различаю', 'Только основное: сладко, солоно', 'Обычно', 'Тонко', 'Очень тонко — как дегустатор'] },
     { t: 'Как часто вкусная еда становится главным удовольствием дня?', s: 'freq' }],
    [{ t: 'Можете ли вы мысленно ощутить вкус любимого блюда?', s: 'vivid' },
     { t: 'Вспомните вкус блюда из детства. Насколько он отчётлив?', s: 'vivid' }],
    [{ t: 'Представьте вкус мороженого с солёным огурцом. Ощущаете хоть что-то?', s: 'vivid' },
     { t: 'Читая рецепт незнакомого блюда, вы мысленно «пробуете» его на вкус?', s: 'freq' }],
  ] },
  { key: 'kin', name: 'Тело', title: 'Тело — движение и положение в пространстве', format: 'сделать вместе, показать руками, попробовать самому', q: [
    [{ t: 'Насколько точно вы чувствуете своё тело с закрытыми глазами: где руки, как стоите, куда наклонились?', o: ['Почти не чувствую', 'Смутно', 'Обычно', 'Точно', 'Очень точно'] },
     { t: 'Насколько легко вы повторяете новое движение за кем-то: танец, упражнение, приём?', s: 'ease' }],
    [{ t: 'Вспомните, как вы катались на велосипеде или плавали. Чувствуете движение тела?', s: 'vivid' },
     { t: 'Вспомните, как поднимались в гору или по крутой лестнице. Ощущаете усилие в ногах?', s: 'vivid' }],
    [{ t: 'Представьте, что делаете сальто на батуте. Чувствуете движение — разбег, толчок, поворот?', s: 'vivid' },
     { t: 'Разбираясь, как что-то сделать, вы мысленно проигрываете движения — руками, телом?', s: 'freq' }],
  ] },
  { key: 'int', name: 'Ощущения', title: 'Ощущения внутри тела — сердце, дыхание, голод, волнение', format: 'время прислушаться к себе, без спешки', q: [
    [{ t: 'Насколько рано вы замечаете, что происходит внутри: голод, жажду, усталость, участившееся сердце?', o: ['Только когда уже сильно', 'Поздно', 'Обычно', 'Рано', 'Сразу, по малейшим признакам'] },
     { t: 'Принимая решение, вы опираетесь на ощущения в теле — «внутри сжалось», «стало легко»?', s: 'freq' }],
    [{ t: 'Вспомните, каково быть очень голодным или сильно уставшим. Возникает ли это ощущение в теле сейчас?', s: 'vivid' },
     { t: 'Вспомните сильное волнение — экзамен, важную встречу. Чувствуете, как тогда было внутри?', s: 'vivid' }],
    [{ t: 'Представьте, что вы только что взбежали на десятый этаж. Ощущаете дыхание и стук сердца?', s: 'vivid' },
     { t: 'Представьте, что прыгаете в холодную воду. Чувствуете, как перехватывает дыхание?', s: 'vivid' }],
  ] },
  { key: 'sem', name: 'Смыслы', title: 'Смыслы — идеи, системы, абстракции, логика', format: 'сначала суть и общая идея, детали потом', q: [
    [{ t: 'Слушая человека или читая текст, как быстро вы схватываете главную мысль — суть, а не детали?', o: ['С трудом', 'Не сразу', 'Обычно', 'Быстро', 'Мгновенно, раньше, чем договорят'] },
     { t: 'Как часто вы видите систему там, где другие видят отдельные факты: связи, закономерности, причины?', s: 'freq' }],
    [{ t: 'Вспомните книгу или фильм, который видели год назад. Насколько хорошо вы помните суть — о чём это и чем закончилось?', o: ['Почти ничего', 'Обрывки', 'Основное', 'Хорошо', 'Очень хорошо, со смыслом и выводами'] },
     { t: 'Вспомните давний важный разговор. Насколько ясно вы помните его суть и выводы — даже если забыли слова?', s: 'vivid' }],
    [{ t: 'Бывает ли, что новая идея приходит целиком — вы понимаете её раньше, чем находите слова?', s: 'freq' },
     { t: 'Можете ли вы в уме выстроить длинную цепочку рассуждений — «если…, то…, а значит…» — и не потерять нить?', s: 'ease' }],
  ] },
];

// Шесть ориентаций — варианты из приложения «Шесть из шести» (бот @six_by_six_bot).
// v — номер варианта, как в его справочнике axis_options: номера не менять, иначе разъедутся ответы и коды.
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
// Для дружбы личная и бытовая ориентации не важны — их в сравнении не считаем.
const FRIENDS_SKIP = [1, 2];

const GOALS = [['r', 'Отношения', 'романтические, для пары'], ['f', 'Друзей', 'например, после переезда']];
const SEX = [['f', 'Женщина'], ['m', 'Мужчина'], ['', 'Не скажу']];
const SEEK = [['m', 'Мужчину'], ['f', 'Женщину'], ['any', 'Не важно'], ['', 'Не скажу']];

const N = SENSORS.length * 6;       // 48 ответов
const OLD = 30;                     // до 18.12.2026 было пять датчиков
const STEPS = SENSORS.length + 2;   // 8 датчиков, ориентации, о себе
const KEY = {
  draft: 'kbo.passport.draft', done: 'kbo.passport.done', pending: 'kbo.passport.pending', id: 'kbo.passport.id',
  pub: 'kbo.passport.pub', share: 'kbo.passport.share', invite: 'kbo.passport.invite', name: 'kbo.passport.name', kind: 'kbo.passport.kind',
};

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
const list = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} и ${names[names.length - 1]}` : names[0]);
const cleanName = (s) => String(s || '').replace(/[<>"&\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);

function digits(v, len) {
  const arr = Array.isArray(v) ? v : String(v == null ? '' : v).split('').map(Number);
  return arr.slice(0, len);
}
// Ранние паспорта — 30 или 36 ответов (последние шесть были «дать / взять»): первые 30 —
// те же пять датчиков, остальное дополняем нулями, человек ответит на новые вопросы.
function fit(v) {
  const a = digits(v, N);
  if (a.length === N) return a;
  return a.length >= OLD ? a.slice(0, OLD).concat(Array(N - OLD).fill(0)) : Array(N).fill(0);
}

// Свой готовый паспорт: уже в базе или ждёт отправки.
function own() {
  const src = store.get(KEY.done) || store.get(KEY.pending);
  if (!src) return null;
  const a = digits(src.a, N);
  const o = digits(src.o, 6);
  if (a.length !== N || !a.every((v) => v >= 1 && v <= 5) || o.length !== 6) return null;
  return { a, o, al: alOf(src.al, o), sex: src.sex === 'm' || src.sex === 'f' ? src.sex : '' };
}
// «Тоже подходит» к каждой ориентации: 0 — нет, иначе вариант, отличный от главного.
const NONE = [0, 0, 0, 0, 0, 0];
function alOf(v, o) {
  const al = digits(v, 6);
  return al.length === 6 && al.every((x, i) => x === 0 || (o[i] > 0 && x !== o[i] && optionOf(i, x))) ? al : NONE.slice();
}
// Паспорт из ранней версии: прежние ответы есть, новых датчиков нет.
function legacy() {
  const src = store.get(KEY.done) || store.get(KEY.pending);
  if (!src || own()) return null;
  const a = fit(src.a);
  const o = digits(src.o, 6);
  return a.some((v) => v) && o.length === 6 ? { a, o } : null;
}

// Что запомнить на устройстве после отправки: ответы, пол и то, что известно из «О вас»
// (цель и контакт — чтобы показать их при правке). extra.about — что было известно раньше.
function doneFrom(p, extra = {}) {
  const about = Object.assign({}, extra.about || {});
  if (typeof p.goal === 'string') { about.goal = p.goal; about.seek = p.seek || ''; }
  if (typeof p.contact === 'string') about.contact = p.contact;
  const out = { a: p.a, o: p.o, al: typeof p.al === 'string' ? p.al : '', sex: p.sex || '', at: Date.now(), shared: !!p.share, about };
  if (extra.restored) out.restored = true;
  return out;
}

// ── код паспорта ─────────────────────────────────────
// 48 ответов (основание 5) и 6 ориентаций (основание 10) — одно число меньше 2^135.
// Пишем его 27 знаками Crockford Base32 (без I, L, O, U — их не спутать) и добавляем
// контрольный знак, чтобы опечатка в коде не дала чужой паспорт.
// Если отмечено «тоже подходит», к числу добавляются ещё 6 цифр: 31 знак и контрольный.
// Без «тоже подходит» код прежний, 28 знаков, — старые коды и ссылки читаются как были.
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const BODY = 27;
const BODY_AL = 31;
const CODE_RE = /^(?:[0-9A-HJKMNP-TV-Z]{28}|[0-9A-HJKMNP-TV-Z]{32})$/;
const PUB_RE = /^[0-9A-HJKMNP-TV-Z]{8}$/;
const MAXN = 5n ** 48n * 10n ** 6n;
const MAXN_AL = MAXN * 10n ** 6n;
const checkChar = (s) => B32[[...s].reduce((sum, c, i) => sum + (i + 1) * B32.indexOf(c), 0) % 31];

export function encode(a, o, al = NONE) {
  const extra = al.some((v) => v > 0);
  let n = 0n;
  for (const d of a) n = n * 5n + BigInt(d - 1);
  for (const d of o) n = n * 10n + BigInt(Math.max(0, d));
  if (extra) for (const d of al) n = n * 10n + BigInt(Math.max(0, d));
  let s = '';
  for (let i = 0, len = extra ? BODY_AL : BODY; i < len; i++) { s = B32[Number(n % 32n)] + s; n /= 32n; }
  return s + checkChar(s);
}

export function decode(raw) {
  const s = String(raw || '').toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (!CODE_RE.test(s)) return null;
  const len = s.length - 1;
  if (checkChar(s.slice(0, len)) !== s[len]) return null;
  let n = 0n;
  for (const c of s.slice(0, len)) n = n * 32n + BigInt(B32.indexOf(c));
  if (n >= (len === BODY_AL ? MAXN_AL : MAXN)) return null;
  const al = [];
  if (len === BODY_AL) for (let i = 0; i < 6; i++) { al.unshift(Number(n % 10n)); n /= 10n; }
  const o = [];
  for (let i = 0; i < 6; i++) { o.unshift(Number(n % 10n)); n /= 10n; }
  const a = [];
  for (let i = 0; i < N; i++) { a.unshift(Number(n % 5n) + 1); n /= 5n; }
  if (!o.every((v, i) => v === 0 || optionOf(i, v))) return null;
  if (al.length && alOf(al, o).some((v, i) => v !== al[i])) return null;
  return { a, o, al: al.length ? al : NONE.slice() };
}

const fmt = (code) => (code.length === 32
  ? code.replace(/^(.{8})(.{8})(.{8})(.{8})$/, '$1-$2-$3-$4')
  : code.replace(/^(.{7})(.{7})(.{7})(.{7})$/, '$1-$2-$3-$4'));

// Код, ссылку-приглашение или сообщение со ссылкой — во что-то одно.
export function parseInvite(text) {
  const raw = String(text || '').trim();
  let code = raw;
  let ref = '';
  let name = '';
  let kind = 'pair';
  let sex = '';
  const link = raw.match(/[?&]p=([0-9A-Za-z-]+)/);
  if (link) {
    code = link[1];
    const r = raw.match(/[?&]r=([0-9A-Za-z]{8})(?=[&#\s]|$)/);
    ref = r ? r[1].toUpperCase() : '';
    const n = raw.match(/[?&]n=([^&#\s]*)/);
    if (n) { try { name = decodeURIComponent(n[1].replace(/\+/g, ' ')); } catch (e) { name = ''; } }
    if (/[?&]g=f(?=[&#\s]|$)/.test(raw)) kind = 'friends';
    const sx = raw.match(/[?&]s=([mf])(?=[&#\s]|$)/);
    if (sx) sex = sx[1];
  } else if (!decode(raw)) {
    // Код внутри сообщения: сначала длинный (с «тоже подходит»), потом прежний.
    const m = [/[0-9A-Za-z]{8}-?[0-9A-Za-z]{8}-?[0-9A-Za-z]{8}-?[0-9A-Za-z]{8}/, /[0-9A-Za-z]{7}-?[0-9A-Za-z]{7}-?[0-9A-Za-z]{7}-?[0-9A-Za-z]{7}/]
      .map((re) => raw.match(re)).find((x) => x && decode(x[0]));
    if (m) code = m[0];
  }
  const data = decode(code);
  if (!data) return null;
  return { code: encode(data.a, data.o, data.al), ref: PUB_RE.test(ref) ? ref : '', name: cleanName(name), kind, sex, at: Date.now() };
}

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
  return { grid, top, bestMode };
}

// Совместимость двух паспортов. mode: 'pair' — отношения, 'friends' — дружба.
export function compare(me, other, mode = 'pair') {
  const p = profile(me.a);
  const q = profile(other.a);
  let diff = 0;
  p.grid.forEach((row, s) => row.forEach((v, m) => { diff += Math.abs(v - q.grid[s][m]); }));
  const perception = Math.round(100 - diff / (SENSORS.length * MODES.length));
  const avg = (row) => Math.round(row.reduce((x, y) => x + y, 0) / row.length);
  const sensors = SENSORS.map((s, i) => ({ name: s.name, me: avg(p.grid[i]), other: avg(q.grid[i]) }));
  const lead = (pr) => SENSORS[pr.top[0]];
  // Главные совпали — полное совпадение. Главный одного — «тоже подходит» у другого
  // или у обоих подходит один и тот же вариант — частичное, считается за половину.
  const ma = me.al || NONE;
  const oa = other.al || NONE;
  const opt = (i, v) => (v > 0 && optionOf(i, v) ? optionOf(i, v)[2] : '');
  const orient = ORIENTATIONS.map((o, i) => {
    const x = me.o[i];
    const y = other.o[i];
    const xa = ma[i];
    const ya = oa[i];
    let state = 'skip';
    let both = 0;
    if (x > 0 && y > 0) {
      if (x === y) state = 'same';
      else {
        both = x === ya ? x : y === xa ? y : xa && xa === ya ? xa : 0;
        state = both ? 'part' : 'diff';
      }
    }
    if (mode === 'friends' && FRIENDS_SKIP.includes(i)) state = 'off';
    return { name: o.name, state, me: opt(i, x), other: opt(i, y), meAlso: opt(i, xa), otherAlso: opt(i, ya), both: opt(i, both) };
  });
  const asked = orient.filter((r) => r.state === 'same' || r.state === 'part' || r.state === 'diff').length;
  const same = orient.filter((r) => r.state === 'same').length;
  const part = orient.filter((r) => r.state === 'part').length;
  const total = asked ? Math.round((perception + ((same + part / 2) / asked) * 100) / 2) : perception;
  const byMode = MODES.map((_, m) => Math.round(100 - p.grid.reduce((sum, row, i) => sum + Math.abs(row[m] - q.grid[i][m]), 0) / SENSORS.length));
  return { total, perception, same, part, asked, sensors, orient, byMode, grids: [p.grid, q.grid], modes: [p.bestMode, q.bestMode], main: [lead(p), lead(q)] };
}

// Код ориентаций для экрана: TRP+SUB·FRE·… («+» — тоже подходит).
function orientCode(o, al) {
  return o.map((v, i) => (v > 0 && optionOf(i, v) ? optionOf(i, v)[1] + (al[i] > 0 && optionOf(i, al[i]) ? '+' + optionOf(i, al[i])[1] : '') : '—')).join('·<wbr>');
}

// Подписи в сравнении: «вы» — свой паспорт; иначе имя из ссылки или запасное слово («партнёр», «первый»).
const YOU = { who: 'вы', Who: 'Вы', you: true };
function label(name, fallback) {
  const n = cleanName(name) || fallback;
  return { who: n, Who: n.charAt(0).toUpperCase() + n.slice(1), you: false };
}

// A и B — подписи участников (A может быть «вы»).
function notes(c, A, B) {
  const out = [];
  const common = c.sensors.filter((s) => s.me >= 60 && s.other >= 60).map((s) => s.name);
  out.push(common.length
    ? `<b>Общий язык — ${list(common)}.</b> Здесь вы понимаете друг друга с полуслова. Через ${common.length > 1 ? 'эти датчики' : 'этот датчик'} проще всего договариваться и радовать друг друга.`
    : '<b>Явного общего датчика нет.</b> Это не плохо: просто договариваться придётся словами и примерами, а не намёками.');
  const gap = [...c.sensors].sort((x, y) => Math.abs(y.me - y.other) - Math.abs(x.me - x.other))[0];
  if (Math.abs(gap.me - gap.other) >= 30) {
    out.push(`<b>Сильнее всего вы различаетесь в датчике «${gap.name}»:</b> ${esc(A.who)} — ${gap.me}, ${esc(B.who)} — ${gap.other}. Что одному очевидно, второй может просто не заметить. Объясняйте словами — это не упрёк, а перевод.`);
  }
  out.push(c.modes[0] === c.modes[1]
    ? `<b>У обоих сильнее режим «${MODES[c.modes[0]].name}»</b> — ${MODES[c.modes[0]].hint}.`
    : `<b>${esc(A.Who)} сильнее в режиме «${MODES[c.modes[0]].name}», ${esc(B.who)} — в режиме «${MODES[c.modes[1]].name}».</b> Вместе вы замечаете больше, чем поодиночке.`);
  out.push(A.you
    ? `<b>Как объяснять друг другу.</b> Вам лучше всего заходит: ${c.main[0].format} (главный датчик — ${c.main[0].name}). ${esc(B.Who)}: ${c.main[1].format} (${c.main[1].name}).`
    : `<b>Как объяснять друг другу.</b> ${esc(A.Who)}: ${c.main[0].format} (главный датчик — ${c.main[0].name}). ${esc(B.Who)}: ${c.main[1].format} (${c.main[1].name}).`);
  return out;
}

// Круговая диаграмма датчиков, как в паспорте DCL: до двух профилей поверх друг друга.
// series — [{ values: [0…100 по датчикам], name, tone }]; tone: m — синий, f — розовый,
// a / b — нейтральные (пол не указан). Второй профиль всегда пунктиром, чтобы не слиться.
const tone = (sex, fallback) => (sex === 'm' || sex === 'f' ? sex : fallback);
function radar(series) {
  const size = 360;
  const c = size / 2;
  const R = 122;
  const n = SENSORS.length;
  const pt = (i, r) => {
    const a = ((-90 + (360 / n) * i) * Math.PI) / 180;
    return [c + Math.cos(a) * r, c + Math.sin(a) * r];
  };
  const xy = (p) => p.map((v) => v.toFixed(1)).join(',');
  const ring = (k) => SENSORS.map((_, i) => xy(pt(i, (R * k) / 4))).join(' ');
  let svg = `<svg class="radar" viewBox="-66 0 492 ${size}" role="img" aria-label="Круговая диаграмма датчиков, от 0 до 100">`;
  for (let k = 1; k <= 4; k++) svg += `<polygon class="radar__ring" points="${ring(k)}"/>`;
  SENSORS.forEach((sensor, i) => {
    const [x, y] = pt(i, R);
    const [lx, ly] = pt(i, R + 20);
    const anchor = Math.abs(lx - c) < 4 ? 'middle' : lx > c ? 'start' : 'end';
    svg += `<line class="radar__axis" x1="${c}" y1="${c}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
    svg += `<text class="radar__label" x="${lx.toFixed(1)}" y="${(ly + 5).toFixed(1)}" text-anchor="${anchor}">${sensor.short || sensor.name}</text>`;
  });
  series.forEach((one, j) => {
    const pts = one.values.map((v, i) => pt(i, (R * Math.max(4, v)) / 100));
    const cls = `radar--${one.tone || (j ? 'b' : 'a')}${j ? ' is-second' : ''}`;
    svg += `<polygon class="radar__shape ${cls}" points="${pts.map(xy).join(' ')}"/>`;
    pts.forEach(([x, y], i) => {
      svg += `<circle class="radar__dot ${cls}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5"><title>${esc(one.name)}: ${SENSORS[i].name} — ${one.values[i]} из 100</title></circle>`;
    });
  });
  return `${svg}</svg>`;
}
// Три диаграммы по шкале времени: память (прошлое), сейчас, воображение (возможное будущее).
// people — [{ grid, name, tone }]; scores — совпадение по режимам (для сравнения).
function radars(people, scores) {
  return `<div class="radars">${TIMELINE.map((k) => {
    const m = MODES[k];
    return `<figure class="radars__one radars__one--${m.key}"><figcaption>${m.icon}<b>${m.name}</b><em>${m.short}</em>${scores ? `<span>совпадение ${scores[k]}%</span>` : ''}</figcaption>
    ${radar(people.map((x) => ({ values: x.grid.map((row) => row[k]), name: x.name, tone: x.tone })))}</figure>`;
  }).join('')}</div>`;
}

function randomBytes(n) {
  const bytes = new Uint8Array(n);
  if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes);
  else bytes.forEach((_, i) => { bytes[i] = Math.floor(Math.random() * 256); });
  return bytes;
}
const newId = () => [...randomBytes(12)].map((b) => b.toString(16).padStart(2, '0')).join('');
// Публичный номер паспорта для приглашений — не ключ строки: по нему ничего не перезаписать.
function pub() {
  let p = store.get(KEY.pub);
  if (typeof p !== 'string' || !PUB_RE.test(p)) { p = [...randomBytes(8)].map((b) => B32[b % 32]).join(''); store.set(KEY.pub, p); }
  return p;
}

// ── анкета ───────────────────────────────────────────
export function init() {
  const root = document.querySelector('[data-passport]');
  const counter = document.querySelector('[data-passport-count]');
  const matchRoot = document.querySelector('[data-match]');
  if (!root) return null;

  const draft = store.get(KEY.draft) || {};
  let answers = fit(draft.a).map((v) => (v >= 1 && v <= 5 ? v : 0));
  let orient = Array.isArray(draft.o) && draft.o.length === 6 ? draft.o.map((v, i) => (v === 0 || optionOf(i, v) ? v : -1)) : Array(6).fill(-1);
  let also = alOf(draft.al, orient);
  const about = { goal: '', sex: '', seek: '', contact: '' };
  ['goal', 'sex', 'seek', 'contact'].forEach((k) => { if (draft.about && typeof draft.about[k] === 'string') about[k] = draft.about[k]; });
  let share = store.get(KEY.share) === true;
  let name = cleanName(store.get(KEY.name));
  let step = 0;
  let opened = Date.now();
  let open = null;      // отвечает ли скрипт: null — ещё не знаем
  let apiV = 0;         // версия скрипта: 3 — паспорта, 4 — правка, 5 — «тоже подходит»
  let selfLink = false;
  let invite = readInvite();
  let mode = invite && invite.kind === 'friends' ? 'friends' : 'pair';
  let pair2 = null;          // «сравнить два кода» — только в памяти, ничего не сохраняем
  let mode2 = 'pair';
  let restoredNote = false;  // паспорт только что открыли по коду из блока совместимости
  let editing = null;        // правка паспорта по разделам: {section, orig, known, touched, snap, drop, started}

  // Черновик — только для нового паспорта; правка его не трогает.
  const save = () => { if (!editing) store.set(KEY.draft, { a: answers, o: orient, al: also, about }); };
  // Какая версия скрипта нужна, чтобы принять эту отправку.
  const ready = (body) => open === true && apiV >= (/[1-9]/.test(String(body.al || '')) ? API_ALSO : body.keep ? API_EDIT : API);
  const reset = () => { answers = Array(N).fill(0); orient = Array(6).fill(-1); also = NONE.slice(); save(); };
  const card = document.createElement('div');
  card.className = 'pp';
  root.replaceChildren(card);

  // Пришли по ссылке-приглашению: запоминаем его и убираем код из адресной строки.
  function readInvite() {
    if (/[?&]p=/.test(location.search)) {
      const found = parseInvite(location.search);
      try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* адрес останется как есть */ }
      if (found) {
        const mine = own();
        if (mine && encode(mine.a, mine.o, mine.al) === found.code) selfLink = true;
        else { store.set(KEY.invite, found); return found; }
      }
    }
    const saved = store.get(KEY.invite);
    return saved && decode(saved.code) ? saved : null;
  }

  // ── счётчик базы ──
  async function loadStats() {
    try {
      const res = await fetch(`${ENDPOINT}?passports=1`);
      const data = await res.json();
      open = !!(data && data.passports);
      apiV = open ? Number(data.v) || 0 : 0;
      if (!open) { counter.hidden = true; return; }
      const n = Number(data.count) || 0;
      counter.innerHTML = n
        ? `В базе уже <b>${n}</b> ${plural(n, 'паспорт', 'паспорта', 'паспортов')}.`
        : 'База только открылась — ваш паспорт может стать первым.';
      if (n >= SHOW_STATS_FROM && data.top) {
        const rows = SENSORS.map((s) => [s.name, Number(data.top[s.key]) || 0]);
        const max = Math.max(1, ...rows.map((r) => r[1]));
        counter.innerHTML += `<span class="base"><span class="pr__h">Главный датчик у участников</span>${rows.map(([label, v]) =>
          `<span class="base__row"><span>${label}</span><s><i style="width:${Math.round((v / max) * 100)}%"></i></s><em>${Math.round((v / n) * 100)}%</em></span>`).join('')}</span>`;
      }
      counter.hidden = false;
      await flushPending();
      syncShare();
    } catch (e) {
      open = false;
      apiV = 0;
      counter.hidden = true;
    }
  }

  async function post(payload) {
    // text/plain — чтобы браузер не делал предварительный запрос, его Apps Script не понимает.
    const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) });
    return res.json();
  }

  // Паспорт, который не успел уйти в базу, уходит сам при следующем визите.
  async function flushPending() {
    const pending = store.get(KEY.pending);
    // Паспорт из ранней версии ждёт, пока человек ответит на новые вопросы.
    if (!pending || !ready(pending) || digits(pending.a, N).length !== N) return;
    const body = Object.assign({}, pending, {
      v: API, a: digits(pending.a, N).join(''), elapsed: Math.max(3000, Number(pending.elapsed) || 0),
    });
    delete body.age;
    if (share && !body.share) { body.share = true; body.pub = pub(); }
    try {
      const r = await post(body);
      if (r && r.ok) {
        store.del(KEY.pending);
        store.set(KEY.done, doneFrom(body, { about: (store.get(KEY.done) || {}).about }));
        loadStats();
        renderMatch();
      }
    } catch (e) { /* в следующий раз */ }
  }

  // Сравнение включили, когда паспорт уже был в базе: отмечаем это в таблице.
  async function syncShare() {
    const done = store.get(KEY.done);
    const id = store.get(KEY.id);
    if (!share || !done || done.shared || !open || apiV < API || typeof id !== 'string') return;
    try {
      const r = await post({ type: 'passport-share', id, pub: pub(), share: true });
      if (r && r.ok) { done.shared = true; store.set(KEY.done, done); }
    } catch (e) { /* в следующий раз */ }
  }

  // ── экраны паспорта ──
  function render(focus = true) {
    if (editing) {
      const k = editing.section;
      if (k === null) renderEdit();
      else if (k < SENSORS.length) renderSensor(k);
      else if (k === SENSORS.length) renderOrientations();
      else renderAbout();
    } else if (step === 0) renderStart();
    else if (step <= SENSORS.length) renderSensor(step - 1);
    else if (step === SENSORS.length + 1) renderOrientations();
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
    const titles = [...SENSORS.map((s) => s.name), 'Ориентации', 'О вас'];
    if (editing) return `<div class="pp__progress"><p class="pp__step"><b>Правка паспорта</b><span>${titles[editing.section]}</span></p></div>`;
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
    if (editing) {
      return `<div class="pp__nav"><button type="button" class="btn btn--line" data-back>← Отменить</button>
      <button type="button" class="btn btn--shine" data-next>Готово</button></div>`;
    }
    return `<div class="pp__nav"><button type="button" class="btn btn--line" data-back>← Назад</button>
      <button type="button" class="btn btn--shine" data-next>${nextLabel}</button></div>`;
  }

  function begin() {
    opened = Date.now();
    step = answers.some((v) => v) ? Math.min(firstGap(), STEPS) : 1;
    render();
  }

  function renderStart() {
    const old = legacy();
    if (old) {
      card.innerHTML = `<div class="pp__start">
        <p><b>Паспорт стал полнее.</b> Добавились три датчика — «Тело», «Ощущения» и «Смыслы». Ваши прежние ответы сохранены: осталось ответить на 18&nbsp;новых вопросов, около трёх минут.</p>
        <div class="pp__nav" style="margin-top:4px"><button type="button" class="btn btn--shine" data-upgrade>Дополнить паспорт</button></div></div>`;
      card.querySelector('[data-upgrade]').addEventListener('click', () => {
        answers = old.a;
        orient = old.o.map((v, i) => (v === 0 || optionOf(i, v) ? v : -1));
        also = NONE.slice();
        save();
        begin();
      });
      return;
    }
    const done = store.get(KEY.done);
    const pending = store.get(KEY.pending);
    const started = answers.some((v) => v);
    card.innerHTML = `<div class="pp__start">
      ${done ? '<p>Ваш паспорт уже в базе. Можно посмотреть свой результат или пройти заново.</p>'
        : pending ? '<p>Ваш паспорт сохранён на этом устройстве и уйдёт в базу сам, когда вы снова зайдёте на сайт.</p>'
          : '<p>Отвечайте как есть, а не как «правильно». Здесь нет хороших и плохих ответов: любое сочетание — вариант нормы.</p>'}
      <div class="pp__nav" style="margin-top:4px">
        <button type="button" class="btn btn--shine" data-begin>${done || pending ? 'Пройти заново' : started ? 'Продолжить' : 'Заполнить паспорт'}</button>
        ${done || pending ? `<button type="button" class="btn btn--line" data-result>Мой результат</button>${own() ? '<button type="button" class="btn btn--line" data-edit>Изменить ответы</button>' : ''}` : '<button type="button" class="btn btn--line" data-have>У меня уже есть код</button>'}
      </div>
      ${done || pending ? '' : `<div class="pp__restore" data-restore hidden>
        <p>Проходили паспорт в другом браузере или на другом устройстве? Вставьте свой код или свою ссылку-приглашение — паспорт откроется здесь, проходить заново не нужно.</p>
        ${restoreForm()}</div>`}</div>`;
    card.querySelector('[data-begin]').addEventListener('click', () => {
      if (done || pending) reset();
      begin();
    });
    const have = card.querySelector('[data-have]');
    if (have) have.addEventListener('click', () => {
      const box = card.querySelector('[data-restore]');
      box.hidden = !box.hidden;
      if (!box.hidden) box.querySelector('input').focus();
    });
    wireRestore(card, 'passport');
    const ed = card.querySelector('[data-edit]');
    if (ed) ed.addEventListener('click', startEdit);
    const r = card.querySelector('[data-result]');
    if (r) r.addEventListener('click', () => {
      const mine = own();
      if (!mine) return;
      answers = mine.a;
      orient = mine.o;
      also = mine.al;
      about.sex = mine.sex;
      step = STEPS + 1;
      render();
    });
  }

  // ── свой паспорт по коду: прошли в другом браузере — открываем здесь, ничего не отправляя ──
  function restoreForm() {
    return `<form class="mt__row" data-restore-form>
        <input class="mt__link" type="text" name="mycode" autocomplete="off" placeholder="Ваш код или ваша ссылка-приглашение" aria-label="Ваш код или ваша ссылка-приглашение">
        <button type="submit" class="btn btn--line">Открыть мой паспорт</button></form>
      <div class="pp__msg" data-restore-msg hidden></div>`;
  }

  function wireRestore(container, from) {
    const form = container.querySelector('[data-restore-form]');
    if (!form) return;
    const msg = container.querySelector('[data-restore-msg]');
    const ask = (html, state = 'ok') => { msg.hidden = false; msg.dataset.state = state; msg.innerHTML = html; };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const found = parseInvite(e.target.elements.mycode.value);
      if (!found) { ask('Код не распознан. Проверьте, что скопировали его целиком.', 'error'); return; }
      const next = () => {
        if (found.sex) { restore(found, found.sex, from); return; }
        // В самом коде пола нет — спрашиваем, чтобы раскрасить диаграммы.
        ask(`Код принят. Кто вы? Это нужно только для цвета диаграмм.
          <span class="mt__sex">${SEX.map(([v, l]) => `<button type="button" class="btn btn--line" data-sex="${v}">${l}</button>`).join('')}</span>`);
        msg.querySelectorAll('[data-sex]').forEach((b) => b.addEventListener('click', () => restore(found, b.dataset.sex, from)));
      };
      // Это код из приглашения: так бывает, если человек открыл на телефоне собственную ссылку.
      if (invite && found.code === invite.code) {
        ask(`Это код из приглашения${invite.name ? ` от ${esc(invite.name)}` : ''}. Это ваш собственный паспорт?
          <span class="mt__sex"><button type="button" class="btn btn--line" data-mine>Да, это мой код</button></span>`);
        msg.querySelector('[data-mine]').addEventListener('click', () => { invite = null; store.del(KEY.invite); next(); });
        return;
      }
      next();
    });
  }

  function restore(found, sex, from) {
    const d = decode(found.code);
    if (!d) return;
    const s = sex === 'm' || sex === 'f' ? sex : '';
    // Паспорт уже в базе — отмечаем его отправленным, чтобы не создать вторую строку в таблице.
    store.set(KEY.done, { a: d.a.join(''), o: d.o.join(''), al: d.al.join(''), sex: s, at: Date.now(), shared: true, restored: true });
    store.del(KEY.draft);
    // Из своей ссылки забираем и номер приглашения, и подпись: новые приглашения пойдут от той же строки.
    if (found.ref) { store.set(KEY.pub, found.ref); store.set(KEY.kind, found.kind); }
    if (found.name) { name = found.name; store.set(KEY.name, name); }
    share = true;
    store.set(KEY.share, true);
    answers = d.a;
    orient = d.o;
    also = d.al;
    about.sex = s;
    step = STEPS + 1;
    finalNote = { text: 'Паспорт открыт на этом устройстве. Заново в базу он не отправлялся — он там уже есть.', state: 'ok' };
    if (from === 'passport') {
      render();
      renderMatch();
      return;
    }
    render(false);
    restoredNote = true;
    renderMatch();
    (matchRoot.querySelector('[data-cmp]') || matchRoot).scrollIntoView({ block: 'start' });
  }

  // Первый шаг, где есть пропуски, — с него и продолжаем.
  function firstGap() {
    for (let s = 0; s < SENSORS.length; s++) if (answers.slice(s * 6, s * 6 + 6).some((v) => !v)) return s + 1;
    if (orient.some((v) => v < 0)) return SENSORS.length + 1;
    return STEPS;
  }

  function renderSensor(s) {
    const sensor = SENSORS[s];
    card.innerHTML = `${progress()}<h3>${sensor.title}</h3>
      <p class="pp__intro">Отвечайте как есть, а не как «правильно». Слабый образ или его отсутствие — вариант нормы, а не поломка.</p>
      ${TIMELINE.map((i) => `<p class="pp__mode pp__mode--${MODES[i].key}">${MODES[i].icon}${MODES[i].name}<span>${MODES[i].hint}</span></p>
        ${sensor.q[i].map((text, j) => scale(s * 6 + i * 2 + j, text)).join('')}`).join('')}
      ${nav()}`;
    card.querySelectorAll('.pq input').forEach((input) => input.addEventListener('change', () => {
      const q = Number(input.closest('.pq').dataset.q);
      answers[q] = Number(input.value);
      input.closest('.pq').classList.remove('is-missing');
      save();
    }));
    wireNav(() => {
      const missing = [];
      for (let i = s * 6; i < s * 6 + 6; i++) if (!answers[i]) missing.push(i);
      return missing.map((i) => card.querySelector(`.pq[data-q="${i}"]`));
    });
  }

  // «Ещё подходит»: появляется, когда выбран главный вариант; можно отметить один любой другой.
  function alsoRow(i) {
    if (!(orient[i] > 0)) return '';
    return `<p class="pq__also-h">Ещё подходит <span>— по желанию, один вариант</span></p><div class="chips chips--also">
      ${ORIENTATIONS[i].options.filter(([v]) => v !== orient[i]).map(([v, , label]) => `<label><input type="checkbox" name="al${i}" value="${v}"${also[i] === v ? ' checked' : ''}><span>${esc(label)}</span></label>`).join('')}</div>`;
  }
  function wireAlso(field, i) {
    field.querySelectorAll(`[name="al${i}"]`).forEach((input) => input.addEventListener('change', () => {
      also[i] = input.checked ? Number(input.value) : 0;
      field.querySelectorAll(`[name="al${i}"]`).forEach((other) => { if (other !== input) other.checked = false; });
      save();
    }));
  }

  function renderOrientations() {
    card.innerHTML = `${progress()}<h3>Шесть ориентаций</h3>
      <p class="pp__intro">Отвечайте не про то, как живёте сейчас, а про то, как хотите жить. Выберите главное. Если подходит и другой вариант, отметьте его ниже, в «Ещё подходит». Не хотите отвечать — так и отметьте.</p>
      ${ORIENTATIONS.map((o, i) => `<fieldset class="pq" data-o="${i}"><legend><b>${o.name}.</b> ${o.ask}</legend><div class="chips">
        ${o.options.map(([v, , label, hint]) => `<label${hint ? ` title="${esc(hint)}"` : ''}><input type="radio" name="o${i}" value="${v}"${orient[i] === v ? ' checked' : ''}><span>${esc(label)}${hint ? `<small>${esc(hint)}</small>` : ''}</span></label>`).join('')}
        <label class="chips__skip"><input type="radio" name="o${i}" value="0"${orient[i] === 0 ? ' checked' : ''}><span>${SKIP}</span></label>
      </div><div class="pq__also" data-also>${alsoRow(i)}</div></fieldset>`).join('')}
      ${nav()}`;
    card.querySelectorAll('.pq[data-o]').forEach((field) => wireAlso(field, Number(field.dataset.o)));
    card.querySelectorAll('.pq [name^="o"]').forEach((input) => input.addEventListener('change', () => {
      const field = input.closest('.pq');
      const i = Number(field.dataset.o);
      orient[i] = Number(input.value);
      if (also[i] === orient[i] || orient[i] <= 0) also[i] = 0;
      field.querySelector('[data-also]').innerHTML = alsoRow(i);
      wireAlso(field, i);
      field.classList.remove('is-missing');
      save();
    }));
    wireNav(() => orient.map((v, i) => (v < 0 ? card.querySelector(`.pq[data-o="${i}"]`) : null)).filter(Boolean));
  }

  function renderAbout() {
    const radios = (key, options) => options.map(([value, label]) => `<label${value ? '' : ' class="chips__skip"'}><input type="radio" name="${key}" value="${value}"${about[key] === value ? ' checked' : ''}><span>${label}</span></label>`).join('');
    // При правке цели и контакта может не быть на устройстве: тогда пустое поле — «оставить как было».
    const goalUnknown = editing && !editing.known.goal;
    const contactUnknown = editing && !editing.known.contact;
    card.innerHTML = `${progress()}<h3>О вас — по желанию</h3>
      <p class="pp__intro">${editing ? 'Поменяйте только то, что хотите.' : 'Это поможет будущей свахе. Можно ничего не указывать.'}</p>
      <fieldset class="pq"><legend>Что ищете</legend><div class="chips">
        ${GOALS.map(([value, label, hint]) => `<label><input type="checkbox" name="goal" value="${value}"${about.goal.includes(value) ? ' checked' : ''}><span>${label}<small>${hint}</small></span></label>`).join('')}
      </div>${goalUnknown ? '<small class="pp__keep">Если ничего не отмечать, в базе останется как было.</small>' : ''}</fieldset>
      <fieldset class="pq"><legend>Я</legend><div class="chips">${radios('sex', SEX)}</div></fieldset>
      <fieldset class="pq" data-seek${about.goal.includes('r') ? '' : ' hidden'}><legend>Для отношений ищу</legend><div class="chips">${radios('seek', SEEK)}</div></fieldset>
      <label class="pp__field">Контакт для совпадения
        <input type="text" name="contact" maxlength="120" autocomplete="off" placeholder="${contactUnknown ? 'Оставьте пустым — останется прежний' : '@telegram, телефон или почта'}" value="${esc(about.contact)}"${editing && editing.drop ? ' disabled' : ''}>
        <small>Напишем, только если найдётся совпадение. Наружу контакт не показываем.</small></label>
      ${contactUnknown ? `<label class="pp__check"><input type="checkbox" name="dropcontact"${editing.drop ? ' checked' : ''}><span>Убрать мой контакт из базы</span></label>` : ''}
      ${editing ? '' : `<label class="pp__check" data-consent><input type="checkbox" name="consent"><span>Разрешаю хранить мои ответы, чтобы искать совпадения. Знаю, что могу попросить удалить их, написав автору.</span></label>
      <label class="pp__check"><input type="checkbox" name="share"${share ? ' checked' : ''}><span>Хочу проверить совместимость с партнёром или другом: дайте мне ссылку-приглашение. Тот, кому я её отправлю, увидит мои датчики и ориентации.</span></label>
      <div class="pp__trap" aria-hidden="true"><label>Сайт <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>`}
      ${nav('Сохранить паспорт')}
      <p class="pp__msg" data-msg hidden></p>`;
    const touch = (k) => { if (editing) editing.touched[k] = true; };
    card.querySelectorAll('[name="goal"]').forEach((input) => input.addEventListener('change', () => {
      about.goal = GOALS.map(([v]) => v).filter((v) => card.querySelector(`[name="goal"][value="${v}"]`).checked).join('');
      card.querySelector('[data-seek]').hidden = !about.goal.includes('r');
      touch('goal');
      save();
    }));
    card.querySelectorAll('[name="sex"], [name="seek"]').forEach((input) => input.addEventListener('change', () => {
      about[input.name] = input.value;
      if (input.name === 'seek') touch('goal');
      save();
    }));
    const contact = card.querySelector('[name="contact"]');
    contact.addEventListener('input', () => { about.contact = contact.value; touch('contact'); save(); });
    const drop = card.querySelector('[name="dropcontact"]');
    if (drop) drop.addEventListener('change', () => {
      editing.drop = drop.checked;
      contact.disabled = drop.checked;
      if (drop.checked) { about.contact = ''; contact.value = ''; }
    });
    if (editing) {
      card.querySelector('[data-back]').addEventListener('click', undoSection);
      card.querySelector('[data-next]').addEventListener('click', () => {
        if (/[<>]/.test(about.contact)) { showMsg('Уберите из контакта знаки < и >.', 'error'); return; }
        editing.section = null;
        render();
      });
      return;
    }
    card.querySelector('[name="share"]').addEventListener('change', (e) => { share = e.target.checked; store.set(KEY.share, share); });
    card.querySelector('[data-back]').addEventListener('click', () => { step -= 1; render(); });
    card.querySelector('[data-next]').addEventListener('click', submit);
  }

  function showMsg(text, state) {
    const msg = card.querySelector('[data-msg]');
    if (!msg) return;
    msg.hidden = false;
    msg.dataset.state = state;
    msg.textContent = text;
  }

  function wireNav(missing) {
    card.querySelector('[data-back]').addEventListener('click', () => {
      if (editing) { undoSection(); return; }
      step -= 1;
      render();
    });
    card.querySelector('[data-next]').addEventListener('click', () => {
      const gaps = missing();
      if (gaps.length) {
        gaps.forEach((el) => el.classList.add('is-missing'));
        gaps[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
        const first = gaps[0].querySelector('input');
        if (first) first.focus({ preventScroll: true });
        return;
      }
      if (editing) { editing.section = null; render(); return; }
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
      type: 'passport', v: API, id,
      a: answers.join(''), o: orient.map((v) => Math.max(0, v)).join(''), al: also.join(''),
      goal: about.goal, sex: about.sex, seek: about.goal.includes('r') ? about.seek : '',
      contact: contactValue, notify: !!contactValue, consent: true,
      share, pub: share ? pub() : '', ref: invite ? invite.ref : '',
      website: card.querySelector('[name="website"]').value, elapsed: Date.now() - opened,
    };
    if (open === null) await loadStats();
    if (!ready(payload)) {
      store.set(KEY.pending, payload);
      finish('Паспорт сохранён на этом устройстве и уйдёт в базу сам, когда вы снова зайдёте на сайт.', 'ok');
      return;
    }
    button.disabled = true;
    msg.hidden = false;
    msg.dataset.state = '';
    msg.textContent = 'Отправляем…';
    try {
      const r = await post(payload);
      if (r && r.ok) {
        store.set(KEY.done, doneFrom(payload));
        store.del(KEY.pending);
        loadStats();
        finish(r.updated ? 'Паспорт обновлён. Спасибо!' : 'Паспорт в базе. Спасибо!', 'ok');
        return;
      }
      msg.dataset.state = 'error';
      msg.textContent = r && r.error === 'busy' ? 'Сейчас слишком много анкет. Попробуйте через несколько минут.' : 'Не получилось отправить. Попробуйте ещё раз.';
    } catch (e) {
      store.set(KEY.pending, payload);
      msg.dataset.state = 'error';
      msg.textContent = 'Нет связи с базой. Паспорт сохранён на этом устройстве и уйдёт сам при следующем визите.';
    }
    button.disabled = false;
  }

  // ── правка паспорта по разделам ──
  // Обновить строку в базе можно только оттуда, где паспорт проходили: там лежит её секретный ключ.
  function canSync() {
    const id = store.get(KEY.id);
    const done = store.get(KEY.done);
    return typeof id === 'string' && /^[0-9a-f]{24}$/.test(id) && !(done && done.restored);
  }
  // Цель и контакт отправляем, только если знаем их на устройстве или человек их указал.
  const sendGoal = () => editing.known.goal || (editing.touched.goal && about.goal !== '');
  const sendContact = () => editing.known.contact || editing.drop || about.contact.trim() !== '';
  function aboutDiff() {
    const o = editing.orig;
    const seek = about.goal.includes('r') ? about.seek : '';
    return about.sex !== o.sex
      || (sendGoal() && (about.goal !== o.goal || seek !== o.seek))
      || (sendContact() && (editing.drop || about.contact.trim() !== o.contact));
  }
  const sensorChanged = (i) => answers.slice(i * 6, i * 6 + 6).some((v, k) => v !== editing.orig.a[i * 6 + k]);
  const orientChanged = () => orient.some((v, i) => v !== editing.orig.o[i] || also[i] !== editing.orig.al[i]);

  function startEdit() {
    const mine = own();
    if (!mine) return;
    const done = store.get(KEY.done);
    const pending = store.get(KEY.pending);
    // Что известно о цели и контакте: у новых паспортов и после правок — из done.about,
    // у паспорта, который ещё не ушёл в базу, — из него самого.
    const known = done ? Object.assign({}, done.about) : pending ? { goal: pending.goal || '', seek: pending.seek || '', contact: pending.contact || '' } : {};
    const str = (v) => (typeof v === 'string' ? v : '');
    answers = mine.a.slice();
    orient = mine.o.slice();
    also = mine.al.slice();
    Object.assign(about, { sex: mine.sex, goal: str(known.goal), seek: str(known.seek), contact: str(known.contact) });
    editing = {
      section: null, snap: null, drop: false, touched: {}, started: Date.now(),
      known: { goal: typeof known.goal === 'string', contact: typeof known.contact === 'string' },
      orig: { a: answers.slice(), o: orient.slice(), al: also.slice(), sex: about.sex, goal: about.goal, seek: about.goal.includes('r') ? about.seek : '', contact: about.contact },
    };
    render();
  }

  function renderEdit() {
    const p = profile(answers);
    const changed = SENSORS.some((_, i) => sensorChanged(i)) || orientChanged() || aboutDiff();
    const code = orientCode(orient, also);
    const goalText = sendGoal() ? (GOALS.filter(([v]) => about.goal.includes(v)).map(([, l]) => l.toLowerCase()).join(' и ') || 'не указано') : '';
    const sexText = about.sex ? (SEX.find(([v]) => v === about.sex) || ['', ''])[1].toLowerCase() : '';
    const contactText = editing.drop ? 'контакт убрать' : sendContact() ? (about.contact.trim() ? 'контакт оставлен' : 'без контакта') : '';
    const aboutText = [sexText, goalText ? `ищете: ${goalText}` : '', contactText].filter(Boolean).join(' · ') || 'пол, цель, контакт';
    const item = (k, name, vals, on, wide) => `<li${wide ? ' class="pe__wide"' : ''}><button type="button" class="pe__item${on ? ' is-changed' : ''}" data-sec="${k}">
      <span class="pe__name">${name}${on ? '<em>изменено</em>' : ''}</span><span class="pe__vals">${vals}</span><span class="pe__go" aria-hidden="true"><span>Изменить&nbsp;</span>→</span></button></li>`;
    card.innerHTML = `<div class="pe">
      <div><p class="pr__h">Правка паспорта</p><h3>Что хотите изменить?</h3>
        <p class="pp__intro">Выберите раздел — откроются ваши ответы. Поменяйте нужное, остальное останется как было.</p></div>
      <p class="pe__legend">${TIMELINE.map((k) => `<span class="f-${MODES[k].key}">${MODES[k].icon}${MODES[k].name}</span>`).join('')}</p>
      <ul class="pe__list">
        ${SENSORS.map((sensor, i) => item(i, sensor.name, TIMELINE.map((k) => `<span class="f-${MODES[k].key}" title="${MODES[k].name}">${p.grid[i][k]}</span>`).join(''), sensorChanged(i))).join('')}
        ${item(SENSORS.length, 'Ориентации', `<span class="pe__code">${code}</span>`, orientChanged(), true)}
        ${item(SENSORS.length + 1, 'О вас', `<span class="pe__about">${esc(aboutText)}</span>`, aboutDiff(), true)}
      </ul>
      ${canSync() ? '' : '<p class="pe__note">Паспорт открыт здесь по коду, поэтому изменения сохранятся только на этом устройстве: результат и код обновятся, а в базе останется прежняя версия. Обновить базу можно в том браузере, где вы проходили паспорт.</p>'}
      ${changed ? '<p class="pe__note">После сохранения код и ссылка-приглашение изменятся: по старой ссылке будет видна прежняя версия паспорта.</p>' : ''}
      <div class="pp__nav"><button type="button" class="btn btn--line" data-cancel>Отменить правку</button>
        <button type="button" class="btn btn--shine" data-save>Сохранить паспорт</button></div>
      <p class="pp__msg" data-msg hidden></p>
    </div>`;
    card.querySelectorAll('[data-sec]').forEach((b) => b.addEventListener('click', () => {
      editing.snap = { a: answers.slice(), o: orient.slice(), al: also.slice(), about: Object.assign({}, about), touched: Object.assign({}, editing.touched), drop: editing.drop };
      editing.section = Number(b.dataset.sec);
      render();
    }));
    card.querySelector('[data-cancel]').addEventListener('click', () => {
      const o = editing.orig;
      answers = o.a.slice();
      orient = o.o.slice();
      also = o.al.slice();
      Object.assign(about, { sex: o.sex, goal: o.goal, seek: o.seek, contact: o.contact });
      editing = null;
      step = STEPS + 1;
      render();
    });
    card.querySelector('[data-save]').addEventListener('click', saveEdit);
  }

  // «← Отменить» в разделе: возвращаем раздел как было до входа в него.
  function undoSection() {
    const snap = editing.snap;
    if (snap) {
      answers = snap.a;
      orient = snap.o;
      also = snap.al;
      Object.assign(about, snap.about);
      editing.touched = snap.touched;
      editing.drop = snap.drop;
    }
    editing.section = null;
    render();
  }

  async function saveEdit() {
    const same = !aboutDiff() && !orientChanged() && !SENSORS.some((_, i) => sensorChanged(i));
    const close = (text) => { editing = null; finish(text, 'ok'); };
    if (same) { close('Вы ничего не изменили.'); return; }
    const NEWCODE = ' Ваш код и ссылка-приглашение изменились — отправляйте новую.';
    const done = store.get(KEY.done);
    const pending = store.get(KEY.pending);
    const prev = { about: done ? done.about : null };
    const fields = { a: answers.join(''), o: orient.map((v) => Math.max(0, v)).join(''), al: also.join(''), sex: about.sex };
    if (sendGoal()) { fields.goal = about.goal; fields.seek = about.goal.includes('r') ? about.seek : ''; }
    if (sendContact()) { const c = editing.drop ? '' : about.contact.trim().slice(0, 120); fields.contact = c; fields.notify = !!c; }

    // Паспорт ещё не ушёл в базу — правим его самого, он уйдёт целиком.
    if (!done && pending && !pending.keep) {
      store.set(KEY.pending, Object.assign({}, pending, fields));
      close('Изменения сохранены. Паспорт уйдёт в базу сам, когда вы снова зайдёте на сайт.');
      return;
    }
    // Паспорт открыт по коду: ключа строки здесь нет, правим только на устройстве.
    if (!canSync()) {
      store.set(KEY.done, doneFrom(Object.assign({ share: !!(done && done.shared) }, fields), { about: prev.about, restored: !!(done && done.restored) }));
      close('Изменения сохранены на этом устройстве. В базе осталась прежняя версия: обновить её можно в том браузере, где вы проходили паспорт.' + NEWCODE);
      return;
    }
    const shared = share || !!(done && done.shared);
    let payload = Object.assign({ type: 'passport', v: API, id: store.get(KEY.id), keep: true }, fields, {
      consent: true, share: shared, pub: shared ? pub() : '', ref: '', website: '', elapsed: Math.max(3000, Date.now() - editing.started),
    });
    // Прежняя правка ещё ждёт отправки — новая её дополняет, а не стирает.
    if (pending && pending.keep) payload = Object.assign({}, pending, payload);
    const later = (text) => {
      store.set(KEY.pending, payload);
      store.set(KEY.done, doneFrom(payload, prev));
      close(text + NEWCODE);
    };
    if (open === null) await loadStats();
    if (!ready(payload)) { later('Изменения сохранены и уйдут в базу сами при следующем визите.'); return; }
    const button = card.querySelector('[data-save]');
    button.disabled = true;
    showMsg('Сохраняем…', '');
    try {
      const r = await post(payload);
      if (r && r.ok) {
        store.del(KEY.pending);
        store.set(KEY.done, doneFrom(payload, prev));
        loadStats();
        close('Паспорт обновлён.' + NEWCODE);
        return;
      }
      showMsg(r && r.error === 'busy' ? 'Сейчас слишком много анкет. Попробуйте через несколько минут.' : 'Не получилось сохранить. Попробуйте ещё раз.', 'error');
    } catch (e) {
      later('Нет связи с базой. Изменения сохранены на этом устройстве и уйдут сами при следующем визите.');
      return;
    }
    button.disabled = false;
  }

  let finalNote = null;
  function finish(text, state) {
    finalNote = { text, state };
    store.del(KEY.draft);
    step = STEPS + 1;
    render();
    renderMatch();
  }

  function renderResult() {
    const p = profile(answers);
    const names = p.top.map((i) => SENSORS[i].name);
    const main = names.length === 1 ? `Ваш главный датчик&nbsp;— <em>${names[0]}</em>` : `Ваши главные датчики&nbsp;— <em>${list(names)}</em>`;
    const code = orientCode(orient, also);
    card.innerHTML = `<div class="pr">
      <div><p class="pr__h">Ваш когнитивный паспорт</p><h3 class="pr__main">${main}.</h3>
        <p class="pp__intro">Сильнее всего у вас режим «${MODES[p.bestMode].name}» — ${MODES[p.bestMode].hint}.</p></div>
      <div><p class="pr__h">Ваши датчики в трёх режимах</p>${radars([{ grid: p.grid, name: 'Вы', tone: tone(about.sex, 'a') }])}</div>
      <div><p class="pr__h">Ваши заводские настройки</p>
        <p class="pr__lead">Так вы устроены сейчас: каждая шкала — от&nbsp;0 до&nbsp;100. Любую настройку можно прокачать, как мышцы в&nbsp;спортзале: это требует времени и&nbsp;усилий, и&nbsp;решать вам. А&nbsp;можно уже сейчас искать тех, с&nbsp;кем вам с&nbsp;такими настройками будет хорошо звучать вместе&nbsp;— в&nbsp;паре, в&nbsp;дружбе, в&nbsp;союзе.</p>
        <div class="pr__grid" role="table" aria-label="Заводские настройки: датчики по режимам, от 0 до 100">
        <span role="columnheader"></span>${TIMELINE.map((k) => `<span role="columnheader" class="pr__mh pr__mh--${MODES[k].key}">${MODES[k].icon}<b>${MODES[k].name}</b><small>${MODES[k].when}</small></span>`).join('')}
        <s class="pr__time" aria-hidden="true"></s>
        ${SENSORS.map((s, i) => `<b role="rowheader"${p.top.includes(i) ? ' class="is-top"' : ''}>${s.short
          ? `<span class="pr__full">${s.name}</span><span class="pr__short">${s.short}</span>` : s.name}</b>${TIMELINE.map((k) => {
          const v = p.grid[i][k];
          return `<i role="cell" class="f-${MODES[k].key}${v >= 50 ? ' is-hi' : ''}" style="--v:${v}%"><span>${v}</span></i>`;
        }).join('')}`).join('')}
      </div></div>
      <div><p class="pr__h">Ориентации · код <span class="pr__code">${code}</span></p><ul class="pr__orient">
        ${ORIENTATIONS.map((o, i) => `<li>${o.name}: <b>${orient[i] > 0 && optionOf(i, orient[i]) ? esc(optionOf(i, orient[i])[2]) : '—'}</b>${also[i] > 0 && optionOf(i, also[i]) ? `<small> · тоже подходит: ${esc(optionOf(i, also[i])[2])}</small>` : ''}</li>`).join('')}</ul></div>
      ${finalNote ? `<p class="pp__msg" data-state="${finalNote.state}">${esc(finalNote.text)}</p>` : ''}
      <div class="pp__nav">${own() ? '<button type="button" class="btn btn--line" data-edit>Изменить ответы</button>' : ''}<button type="button" class="btn btn--line" data-again>Пройти заново</button>
        <a class="btn btn--shine" href="#match">${invite ? 'Смотреть совместимость ↓' : 'Проверить совместимость ↓'}</a>
        <a class="btn btn--line" href="${document.body.dataset.page ? '/future/' : '#future'}">Мой город в 2126 →</a></div>
    </div>`;
    finalNote = null;
    const ed = card.querySelector('[data-edit]');
    if (ed) ed.addEventListener('click', startEdit);
    card.querySelector('[data-again]').addEventListener('click', () => {
      reset();
      begin();
    });
  }

  // ── совместимость ──
  const base = () => (document.body.dataset.page ? `${location.origin}/love/` : `${location.origin}${location.pathname}`);
  const kind = () => {
    const k = store.get(KEY.kind);
    if (k === 'pair' || k === 'friends') return k;
    return about.goal === 'f' ? 'friends' : 'pair';
  };
  // Ответная ссылка — того же вида, что приглашение: пара так пара, друзья так друзья.
  const linkKind = () => (invite ? invite.kind : kind());
  function inviteLink(code) {
    const sex = (own() || {}).sex;
    const params = `p=${code}&r=${pub()}${linkKind() === 'friends' ? '&g=f' : ''}${sex ? `&s=${sex}` : ''}${name ? `&n=${encodeURIComponent(name)}` : ''}`;
    return `${base()}?${params}#match`;
  }
  function inviteText(code) {
    const what = linkKind() === 'friends' ? 'насколько мы совпадаем как друзья' : 'насколько мы совместимы';
    return `Мой когнитивный паспорт готов. Заполни свой — и посмотрим, ${what}. Мой код: ${fmt(code)}`;
  }

  // x, y — паспорта {a, o, sex}; A, B — подписи; md — «пара» или «друзья»;
  // group — имя переключателя режима, tag — метка блока (два сравнения на странице не должны путаться).
  function compareView(x, y, A, B, md, group = 'cmpmode', tag = 'cmp') {
    const c = compare(x, y, md);
    const toneA = tone(x.sex, 'a');
    const toneB = tone(y.sex, 'b');
    const pick = (main, more) => `<b>${esc(main)}</b>${more ? ` <small>(тоже ${esc(more.toLowerCase())})</small>` : ''}`;
    const row = (r) => {
      if (r.state === 'same') return `<li class="is-same"><i>✓</i><span>${r.name}: <b>${esc(r.me)}</b> — у обоих</span></li>`;
      if (r.state === 'part') return `<li class="is-part"><i>≈</i><span>${r.name}: ${esc(A.who)} — ${pick(r.me, r.meAlso)}, ${esc(B.who)} — ${pick(r.other, r.otherAlso)}. Подходит обоим: <b>${esc(r.both)}</b></span></li>`;
      if (r.state === 'diff') return `<li class="is-diff"><i>≠</i><span>${r.name}: ${esc(A.who)} — ${pick(r.me, r.meAlso)}, ${esc(B.who)} — ${pick(r.other, r.otherAlso)}</span></li>`;
      if (r.state === 'off') return `<li class="is-off"><i>·</i><span>${r.name}: для дружбы не учитываем</span></li>`;
      return `<li><i>—</i><span>${r.name}: не сравнить, кто-то не захотел отвечать</span></li>`;
    };
    return `<div class="cmp" data-${tag}>
      <div class="cmp__top"><p class="pr__h">${esc(A.Who)} и ${esc(B.who)}</p>
        <div class="chips cmp__mode" role="radiogroup" aria-label="Как сравнивать">
          <label><input type="radio" name="${group}" value="pair"${md === 'pair' ? ' checked' : ''}><span>Как пара</span></label>
          <label><input type="radio" name="${group}" value="friends"${md === 'friends' ? ' checked' : ''}><span>Как друзья</span></label>
        </div></div>
      <div><p class="cmp__score"><b>${c.total}%</b><span>${md === 'friends' ? 'совпадение как друзей' : 'совместимость'}</span></p>
        <p class="cmp__parts"><span>Восприятие: <b>${c.perception}%</b></span><span>Ориентации: <b>${c.asked ? `${c.same} из ${c.asked}${c.part ? `, ещё ${c.part} частично` : ''}` : 'не с чем сравнить'}</b></span></p></div>
      <div><p class="pr__h">Датчики: как вспоминаете, воспринимаете и представляете</p>
        <p class="cmp__legend"><span class="radar--${toneA}">${esc(A.who)}</span><span class="radar--${toneB} is-second">${esc(B.who)}</span></p>
        ${radars([{ grid: c.grids[0], name: A.Who, tone: toneA }, { grid: c.grids[1], name: B.Who, tone: toneB }], c.byMode)}
        <details class="cmp__table"><summary>Цифры по датчикам</summary><table><tr><th>Датчик</th>${TIMELINE.map((k) => `<th>${MODES[k].name}</th>`).join('')}</tr>
          ${SENSORS.map((s, i) => `<tr><td>${s.name}</td>${TIMELINE.map((k) => `<td>${c.grids[0][i][k]} · ${c.grids[1][i][k]}</td>`).join('')}</tr>`).join('')}</table>
          <p>В каждой клетке: ${esc(A.who)} · ${esc(B.who)}. От 0 до 100.</p></details></div>
      <ul class="cmp__notes">${notes(c, A, B).map((t) => `<li>${t}</li>`).join('')}</ul>
      <div><p class="pr__h">Ориентации</p><ul class="cmp__orient">${c.orient.map(row).join('')}</ul></div>
      <p class="cmp__foot">Совпадение не выбирают. Оно показывает, где вам будет легко, а где придётся договариваться. Это карта, а не приговор.</p>
    </div>`;
  }

  function shareView(mine) {
    const code = encode(mine.a, mine.o, mine.al);
    const who = invite ? invite.name || 'партнёр' : '';
    const lead = invite
      ? `Отправьте свою ссылку в ответ — тогда сравнение увидит и ${esc(who)}.`
      : 'Отправьте ссылку-приглашение со своим кодом партнёру или другу. Он заполнит свой паспорт по ссылке и сразу увидит совпадение, а вы — когда откроете ссылку, которую он пришлёт в ответ.';
    if (!share) {
      return `<div class="mt__block"><p class="pr__h">${invite ? 'Ответная ссылка' : 'Ваше приглашение'}</p><p>${lead}</p>
        <label class="pp__check" data-share-check><input type="checkbox" name="mshare"><span>Сохранить мой паспорт в базе для сравнения. Тот, кому я отправлю ссылку, увидит мои датчики и ориентации.</span></label>
        <div><button type="button" class="btn btn--shine" data-share-on>Получить ссылку-приглашение</button></div></div>`;
    }
    const link = inviteLink(code);
    const text = inviteText(code);
    return `<div class="mt__block"><p class="pr__h">${invite ? 'Ответная ссылка' : 'Ваше приглашение'}</p><p>${lead}</p>
      <p class="mt__code">Ваш код: <b>${fmt(code)}</b></p>
      ${invite ? '' : `<fieldset class="pq mt__kind"><legend>Кого приглашаете</legend><div class="chips">
        <label><input type="radio" name="kind" value="pair"${kind() === 'pair' ? ' checked' : ''}><span>Партнёра</span></label>
        <label><input type="radio" name="kind" value="friends"${kind() === 'friends' ? ' checked' : ''}><span>Друга</span></label></div></fieldset>`}
      <label class="pp__field">Как подписать приглашение (по желанию)
        <input type="text" name="invname" maxlength="24" autocomplete="off" placeholder="Ваше имя" value="${esc(name)}"></label>
      <input class="mt__link" type="text" readonly value="${esc(link)}" aria-label="Ссылка-приглашение" data-link>
      <div class="mt__share">
        ${navigator.share ? '<button type="button" class="btn btn--shine" data-act="share">Поделиться</button>' : ''}
        <button type="button" class="btn ${navigator.share ? 'btn--line' : 'btn--shine'}" data-act="copy">Скопировать приглашение</button>
        <a class="btn btn--line" data-act="tg" href="https://t.me/share/url?url=${encodeURIComponent(link)}&amp;text=${encodeURIComponent(text)}" target="_blank" rel="noopener">Telegram</a>
        <a class="btn btn--line" data-act="wa" href="https://wa.me/?text=${encodeURIComponent(`${text}\n${link}`)}" target="_blank" rel="noopener">WhatsApp</a>
      </div>
      <p class="mt__done" data-copied hidden>Приглашение скопировано — вставьте его в любой мессенджер.</p>
      <p class="mt__fine">В ссылке и коде — ваши ответы. Отправляйте их только тем, с кем хотите сравниться.</p></div>`;
  }

  function renderMatch() {
    if (!matchRoot) return;
    const mine = own();
    const other = invite ? decode(invite.code) : null;
    let html = '';
    if (selfLink) html += '<p class="pp__msg" data-state="ok">Это ваша собственная ссылка. Отправьте её партнёру или другу, а сами откройте ссылку, которую пришлют в ответ.</p>';
    if (invite && other && !mine) {
      const what = invite.kind === 'friends' ? 'проверить, насколько вы совпадаете как друзья' : 'проверить совместимость';
      html += `<div class="mt__invite"><p><b>${invite.name ? `${esc(invite.name)} приглашает вас` : 'Вас пригласили'} ${what}.</b></p>
        <p>Код приглашения: ${fmt(invite.code)}. Заполните свой паспорт — 48&nbsp;вопросов и&nbsp;6&nbsp;ориентаций, около 8&nbsp;минут, — и сразу увидите, где вы совпадаете.</p>
        <div><button type="button" class="btn btn--shine" data-fill>Заполнить паспорт</button></div></div>`;
    }
    if (!mine && !invite) {
      html += `<div class="mt__block"><p class="pr__h">Шаг 1</p><p>${legacy() ? 'Сначала дополните свой паспорт: добавились три датчика, это 18&nbsp;новых вопросов.' : 'Сначала заполните свой паспорт: 48&nbsp;вопросов и&nbsp;6&nbsp;ориентаций, около 8&nbsp;минут.'}</p>
        <div><button type="button" class="btn btn--shine" data-fill>Заполнить паспорт</button></div></div>`;
    }
    if (!mine) {
      html += `<div class="mt__block mt__sep"><p class="pr__h">Уже проходили паспорт?</p>
        <p>Если вы заполняли его в другом браузере или на другом устройстве, вставьте свой код или свою ссылку-приглашение. Паспорт откроется здесь, проходить заново не нужно.</p>
        ${restoreForm()}</div>`;
    }
    if (mine && restoredNote) {
      html = `<p class="pp__msg" data-state="ok">Ваш паспорт открыт на этом устройстве — результат выше, в&nbsp;«Когнитивном паспорте». ${other ? 'Сравнение — ниже.' : 'Теперь вставьте код или ссылку друга в&nbsp;поле ниже.'}</p>${html}`;
      restoredNote = false;
    }
    if (mine && other) html += compareView(mine, Object.assign({}, other, { sex: invite.sex }), YOU, label(invite.name, 'партнёр'), mode);
    if (mine) html += shareView(mine);
    html += `<div class="mt__block mt__sep"><p class="pr__h">${mine ? 'Есть код или ссылка от партнёра?' : 'Уже есть код партнёра?'}</p>
      <form class="mt__row" data-code-form><input class="mt__link" type="text" name="code" autocomplete="off" placeholder="Вставьте код или ссылку" aria-label="Код или ссылка партнёра">
        <button type="submit" class="btn btn--line">${mine ? 'Сравнить' : 'Сохранить'}</button></form>
      <p class="pp__msg" data-code-msg hidden></p>
      ${invite ? '<div><button type="button" class="mt__clear" data-clear>Убрать это сравнение</button></div>' : ''}</div>`;
    html += twoBlock();
    const box = document.createElement('div');
    box.className = 'pp mt';
    box.innerHTML = html;
    matchRoot.replaceChildren(box);
    wireMatch(box, mine);
  }

  // «Сравнить два кода»: любые два паспорта, свой не нужен. Ничего не сохраняем и не отправляем.
  function twoBlock() {
    const v = (i) => (pair2 ? esc(pair2.raw[i]) : '');
    return `<details class="mt__two mt__sep" data-two${pair2 ? ' open' : ''}><summary>Сравнить два кода</summary>
      <div class="mt__block">
        <p>Вставьте два кода или две ссылки-приглашения — свои, друзей, кого угодно. Свой паспорт для этого не нужен: ничего не сохраняется и никуда не отправляется.</p>
        <form class="mt__two-form" data-two-form>
          <input class="mt__link" type="text" name="c1" autocomplete="off" placeholder="Первый код или ссылка" aria-label="Первый код или ссылка" value="${v(0)}">
          <input class="mt__link" type="text" name="c2" autocomplete="off" placeholder="Второй код или ссылка" aria-label="Второй код или ссылка" value="${v(1)}">
          <button type="submit" class="btn btn--line">Сравнить</button></form>
        <p class="pp__msg" data-two-msg hidden></p>
      </div>
      ${pair2 ? compareView(pair2.x, pair2.y, pair2.A, pair2.B, mode2, 'cmpmode2', 'cmp2') : ''}
    </details>`;
  }

  function wireTwo(box, mine) {
    box.querySelectorAll('[name="cmpmode2"]').forEach((input) => input.addEventListener('change', () => {
      mode2 = input.value === 'friends' ? 'friends' : 'pair';
      renderMatch();
    }));
    box.querySelector('[data-two-form]').addEventListener('submit', (e) => {
      e.preventDefault();
      const msg = box.querySelector('[data-two-msg]');
      const raw = [e.target.elements.c1.value.trim(), e.target.elements.c2.value.trim()];
      const found = raw.map(parseInvite);
      msg.hidden = false;
      msg.dataset.state = 'error';
      if (!found[0] || !found[1]) {
        msg.textContent = !found[0] && !found[1] ? 'Оба кода не распознаны.' : `${found[0] ? 'Второй' : 'Первый'} код не распознан.`;
        msg.textContent += !found[0] && !found[1]
          ? ' Проверьте, что скопировали их целиком.'
          : ' Проверьте, что скопировали его целиком.';
        return;
      }
      if (found[0].code === found[1].code) { msg.textContent = 'Это один и тот же код. Вставьте два разных.'; return; }
      const myCode = mine ? encode(mine.a, mine.o, mine.al) : '';
      let people = found.map((f) => {
        const d = decode(f.code);
        const me = f.code === myCode;
        return { x: { a: d.a, o: d.o, al: d.al, sex: f.sex || (me ? mine.sex : '') }, me, name: f.name };
      });
      if (people[1].me) people = [people[1], people[0]];   // «вы» — всегда первым
      const someoneIsMe = people[0].me;
      const A = someoneIsMe ? YOU : label(people[0].name, 'первый');
      let B = label(people[1].name, someoneIsMe ? 'партнёр' : 'второй');
      if (!someoneIsMe && A.who === B.who) B = label(`${B.who} 2`, 'второй');
      if (found.some((f) => f.kind === 'friends')) mode2 = 'friends';
      pair2 = { x: people[0].x, y: people[1].x, A, B, raw };
      renderMatch();
      const cmp = matchRoot.querySelector('[data-cmp2]');
      if (cmp) cmp.scrollIntoView({ block: 'start' });
    });
  }

  function wireMatch(box, mine) {
    wireTwo(box, mine);
    wireRestore(box, 'match');
    box.querySelectorAll('[data-fill]').forEach((b) => b.addEventListener('click', () => {
      if (!share) { share = true; store.set(KEY.share, true); }
      const old = legacy();
      if (old && step === 0) { answers = old.a; orient = old.o.map((v, i) => (v === 0 || optionOf(i, v) ? v : -1)); also = NONE.slice(); save(); }
      if (step === 0) begin();
      else document.getElementById('passport').scrollIntoView({ block: 'start' });
    }));
    box.querySelectorAll('[name="cmpmode"]').forEach((input) => input.addEventListener('change', () => {
      mode = input.value === 'friends' ? 'friends' : 'pair';
      renderMatch();
    }));
    const on = box.querySelector('[data-share-on]');
    if (on) on.addEventListener('click', () => {
      const check = box.querySelector('[name="mshare"]');
      if (!check.checked) { box.querySelector('[data-share-check]').classList.add('is-missing'); check.focus(); return; }
      share = true;
      store.set(KEY.share, true);
      const pending = store.get(KEY.pending);
      if (pending) { pending.share = true; pending.pub = pub(); store.set(KEY.pending, pending); }
      syncShare();
      renderMatch();
    });
    box.querySelectorAll('[name="kind"]').forEach((input) => input.addEventListener('change', () => { store.set(KEY.kind, input.value); refreshLink(box, mine); }));
    const nameInput = box.querySelector('[name="invname"]');
    if (nameInput) nameInput.addEventListener('input', () => { name = cleanName(nameInput.value); store.set(KEY.name, name); refreshLink(box, mine); });
    box.querySelectorAll('[data-act]').forEach((el) => el.addEventListener('click', async (e) => {
      const code = encode(mine.a, mine.o, mine.al);
      const link = inviteLink(code);
      const text = inviteText(code);
      if (el.dataset.act === 'share') {
        e.preventDefault();
        try { await navigator.share({ title: 'Проверим совместимость?', text, url: link }); } catch (err) { /* передумали */ }
      } else if (el.dataset.act === 'copy') {
        e.preventDefault();
        const done = await copy(`${text}\n${link}`, box.querySelector('[data-link]'));
        const note = box.querySelector('[data-copied]');
        note.hidden = false;
        note.textContent = done ? 'Приглашение скопировано — вставьте его в любой мессенджер.' : 'Скопируйте ссылку из поля выше.';
      }
    }));
    box.querySelector('[data-code-form]').addEventListener('submit', (e) => {
      e.preventDefault();
      const msg = box.querySelector('[data-code-msg]');
      const found = parseInvite(e.target.elements.code.value);
      msg.hidden = false;
      msg.dataset.state = 'error';
      if (!found) { msg.textContent = 'Код не распознан. Проверьте, что скопировали его целиком.'; return; }
      if (mine && found.code === encode(mine.a, mine.o, mine.al)) { msg.textContent = 'Это ваш собственный код. Нужен код партнёра или друга.'; return; }
      invite = found;
      selfLink = false;
      mode = found.kind === 'friends' ? 'friends' : mode;
      store.set(KEY.invite, found);
      renderMatch();
      const cmp = matchRoot.querySelector('[data-cmp]') || matchRoot;
      cmp.scrollIntoView({ block: 'start' });
    });
    const clear = box.querySelector('[data-clear]');
    if (clear) clear.addEventListener('click', () => { invite = null; store.del(KEY.invite); renderMatch(); });
  }

  function refreshLink(box, mine) {
    const code = encode(mine.a, mine.o, mine.al);
    const link = inviteLink(code);
    const text = inviteText(code);
    box.querySelector('[data-link]').value = link;
    box.querySelector('[data-act="tg"]').href = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`;
    box.querySelector('[data-act="wa"]').href = `https://wa.me/?text=${encodeURIComponent(`${text}\n${link}`)}`;
  }

  async function copy(text, field) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* старый браузер */ }
    if (field) { field.focus(); field.select(); }
    try { return document.execCommand('copy'); } catch (e) { return false; }
  }

  render(false);
  renderMatch();
  loadStats();
  return { profile };
}

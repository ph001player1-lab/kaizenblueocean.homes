/**
 * Приём с сайта kaizenblueocean.homes: таблица и Telegram.
 *
 * Скрипт живёт внутри Google Таблицы автора (Расширения → Apps Script) и
 * опубликован как веб-приложение. Как установить — в README.md рядом.
 *
 *   POST  — {type:'passport'}: когнитивный паспорт со страницы «Любовь» →
 *           лист «Паспорта» и короткое сообщение автору в Telegram;
 *           {type:'passport-share'}: человек включил сравнение уже после отправки;
 *           без type — голос за Утопию (раздел снят с сайта, приём оставлен).
 *   GET   — ?passports=1: версия приёма, число паспортов, а с 20 — общая статистика;
 *           ?near=шесть номеров ориентаций: сколько паспортов совпадает с ними по 6, 5 и 4
 *           ориентациям (соседи на странице «Житель будущего»), только числа от трёх;
 *           ?stats=1: число голосов, страны и разрешённые имена.
 *           Контакты наружу не отдаются никогда.
 *
 * Свойства скрипта (Настройки проекта → Свойства скрипта):
 *   TELEGRAM_TOKEN — токен бота от @BotFather;
 *   OWNER_CHAT_ID  — заполняет функция setup().
 */

const SHEET_NAME = 'Голоса';
const HEADERS = ['Время', 'Имя', 'Контакт', 'Страна', 'Разрешил показать', 'На сайте', 'Детей', 'Язык', 'Ключ'];
const COL = { time: 1, name: 2, contact: 3, country: 4, allow: 5, shown: 6, kids: 7, lang: 8, key: 9 };
const NAME_RE = /^[A-Za-zÀ-ÖØ-öø-ÿĀ-žА-Яа-яЁё][A-Za-zÀ-ÖØ-öø-ÿĀ-žА-Яа-яЁё .'’-]{1,39}$/;
const MAX_PER_10_MIN = 40;   // защита от потока ботов
const SHOWN_NAMES = 300;

// ── сайт → таблица ───────────────────────────────────
function doPost(e) {
  let data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return json({ ok: false, error: 'format' });
  }
  if (data && data.type === 'passport') return passport(data);
  if (data && data.type === 'passport-share') return passportShare(data);
  if (data.website) return json({ ok: true, count: stats().count });   // ловушка для ботов: делаем вид, что всё в порядке
  if (!(data.elapsed >= 3000)) return json({ ok: false, error: 'fast' });

  const name = String(data.name || '').trim().replace(/\s+/g, ' ');
  const contact = String(data.contact || '').trim().slice(0, 120);
  const country = /^[A-Z]{3}$/.test(data.country || '') ? data.country : '';
  const kids = Math.max(0, Math.min(10, parseInt(data.kids, 10) || 0));
  const allow = data.show === true;
  const lang = data.lang === 'ru' ? 'ru' : 'en';
  if (!NAME_RE.test(name) || contact.length < 3 || /[<>]/.test(contact) || data.dcl !== true || data.consent !== true) {
    return json({ ok: false, error: 'invalid' });
  }

  const cache = CacheService.getScriptCache();
  const recent = Number(cache.get('recent') || 0);
  if (recent >= MAX_PER_10_MIN) return json({ ok: false, error: 'busy' });
  cache.put('recent', String(recent + 1), 600);

  const key = contact.toLowerCase().replace(/[\s()+\-@.]/g, '');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  let row;
  try {
    const sheet = getSheet();
    const last = sheet.getLastRow();
    if (last > 1) {
      const keys = sheet.getRange(2, COL.key, last - 1, 1).getValues();
      if (keys.some((r) => r[0] === key)) return json({ ok: true, duplicate: true, count: last - 1 });
    }
    sheet.appendRow([new Date(), name, cell(contact), country, allow, allow, kids, lang, key]);
    row = sheet.getLastRow();
    sheet.getRange(row, COL.allow, 1, 2).insertCheckboxes();
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  cache.remove('stats');
  const s = stats();
  notify(row, { name, contact, country, kids, allow, lang }, s);
  return json({ ok: true, count: s.count });
}

// ── таблица → сайт: счётчик и список ────────────────
function doGet(e) {
  if (e && e.parameter && e.parameter.passports === '1') return json(Object.assign({ ok: true }, passportStats()));
  if (e && e.parameter && e.parameter.near) return json(Object.assign({ ok: true }, nearStats(e.parameter.near, e.parameter.self === '1', e.parameter.si === '1')));
  if (e && e.parameter && e.parameter.lessons === '1') return json(publicLessons());
  if (!e || !e.parameter || !e.parameter.stats) return json({ ok: true });
  return json(Object.assign({ ok: true }, stats()));
}

function stats() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('stats');
  if (hit) return JSON.parse(hit);
  const sheet = getSheet();
  const last = sheet.getLastRow();
  const out = { count: 0, kids: 0, countries: {}, names: [] };
  if (last > 1) {
    const rows = sheet.getRange(2, 1, last - 1, HEADERS.length).getValues();
    out.count = rows.length;
    rows.forEach((r) => {
      out.kids += Number(r[COL.kids - 1]) || 0;
      const c = r[COL.country - 1];
      if (c) out.countries[c] = (out.countries[c] || 0) + 1;
    });
    // Имя на сайте — только если разрешил сам человек и автор не снял галочку «На сайте».
    out.names = rows.filter((r) => r[COL.allow - 1] === true && r[COL.shown - 1] === true)
      .reverse().slice(0, SHOWN_NAMES)
      .map((r) => ({ n: r[COL.name - 1], c: r[COL.country - 1] || '' }));
  }
  cache.put('stats', JSON.stringify(out), 60);
  return out;
}

// Автор снял или поставил галочку — список на сайте обновится сразу.
function onEdit(e) {
  if (!e || !e.range) return;
  const name = e.range.getSheet().getName();
  if (name === SHEET_NAME) CacheService.getScriptCache().remove('stats');
  if (name === PASSPORT_SHEET) CacheService.getScriptCache().removeAll(['pstats', 'porients']);
}

// ── Telegram ─────────────────────────────────────────
function notify(row, v, s) {
  const props = PropertiesService.getScriptProperties();
  const token = props.getProperty('TELEGRAM_TOKEN');
  const chat = props.getProperty('OWNER_CHAT_ID');
  if (!token || !chat) return;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const link = `${ss.getUrl()}#gid=${getSheet().getSheetId()}&range=A${row}`;
  const lines = [
    `🗳 <b>Новый голос за Утопию</b> — всего ${s.count}`,
    `Имя: ${esc(v.name)}${v.country ? ` · ${v.country}` : ''}`,
    `Контакт: ${esc(v.contact)}`,
    v.kids ? `Детей с ним: ${v.kids}` : '',
    v.allow ? 'Имя показывается на сайте. Чтобы скрыть — снимите галочку «На сайте».' : 'Имя на сайте не показывается.',
    `<a href="${link}">Открыть строку в таблице</a>`,
  ].filter(Boolean);
  send(token, chat, lines.join('\n'));
}

function send(token, chat, html) {
  UrlFetchApp.fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'post',
    payload: { chat_id: chat, text: html, parse_mode: 'HTML', disable_web_page_preview: 'true' },
    muteHttpExceptions: true,
  });
}

// Запустить один раз из редактора: создаёт лист и находит ваш чат с ботом.
// Перед запуском напишите своему боту в Telegram любое сообщение, например /start.
function setup() {
  getSheet();
  const props = PropertiesService.getScriptProperties();
  const token = props.getProperty('TELEGRAM_TOKEN');
  if (!token) throw new Error('Добавьте свойство TELEGRAM_TOKEN: Настройки проекта → Свойства скрипта.');
  const owner = props.getProperty('OWNER_CHAT_ID');
  if (owner) {
    send(token, owner, 'Готово: сюда будут приходить голоса за Утопию.');
    return;
  }
  const res = JSON.parse(UrlFetchApp.fetch(`https://api.telegram.org/bot${token}/getUpdates`, { muteHttpExceptions: true }).getContentText());
  const updates = (res.result || []).filter((u) => u.message && u.message.chat && u.message.chat.type === 'private');
  if (!updates.length) throw new Error('Бот пока не получил ни одного сообщения. Напишите ему /start в Telegram и запустите setup ещё раз.');
  const chat = String(updates[updates.length - 1].message.chat.id);
  props.setProperty('OWNER_CHAT_ID', chat);
  send(token, chat, 'Готово: сюда будут приходить голоса за Утопию.');
}

// ── служебное ────────────────────────────────────────
function getSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    const first = ss.getSheets()[0];
    sheet = first.getLastRow() === 0 ? first.setName(SHEET_NAME) : ss.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    sheet.hideColumns(COL.key);
  }
  return sheet;
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Текст, который таблица могла бы принять за формулу (=, +, -, @), пишем как текст.
function cell(s) {
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

// ── Когнитивный паспорт ─────────────────────────────
// 48 ответов (1–5): 8 датчиков × 3 режима (сейчас, память, воображение) × 2 вопроса.
// Ранние паспорта (до 18.12.2026) — 30 ответов, только первые пять датчиков.
// 6 ориентаций: номер варианта из справочника «Шести из шести», 0 — человек не захотел отвечать.
// Одно устройство — один паспорт: повторная отправка с тем же ключом обновляет строку.
// Ответы наружу не отдаются: совместимость сайт считает сам по коду, который человек
// отправляет партнёру. В таблице — только отметки, кто включил сравнение и кто чей гость.
const PASSPORT_API = 6;   // 4 — правка: полей, которых нет в запросе, не трогаем; 5 — «тоже подходит»; 6 — соседи
const PASSPORT_SHEET = 'Паспорта';
const PASSPORT_HEADERS = ['Время', 'Главный датчик', 'Ориентации', 'Ответы (48)', 'Ориентации (номера)', 'Пол', 'Ищет (для отношений)', 'Что ищет', 'Контакт', 'Сообщить о совпадении', 'Ключ', 'Сравнение', 'Код для приглашений', 'По приглашению', 'Тоже подходит (номера)', 'Код паспорта', 'Ссылка для сравнения'];
const PCOL = { time: 1, top: 2, orient: 3, answers: 4, code: 5, sex: 6, seek: 7, goal: 8, contact: 9, notify: 10, key: 11, share: 12, pub: 13, ref: 14, also: 15, pcode: 16, plink: 17 };
const PASSPORT_PAGE = 'https://kaizenblueocean.homes/love/';

// Код паспорта — тот же, что считает сайт (src/passport.js, encode): 48 ответов в пятеричной
// записи, 6 ориентаций и, если есть, 6 «тоже подходит» — Crockford Base32 и контрольный знак.
// Без «тоже подходит» — 28 знаков, с ним — 32. Для ранних паспортов (30 ответов) кода нет.
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
function passportCode(a, o, al) {
  a = String(a || '').replace(/^'/, '');
  o = String(o || '').replace(/^'/, '');
  al = String(al || '').replace(/^'/, '');
  if (!/^[1-5]{48}$/.test(a) || !/^[0-9]{6}$/.test(o)) return '';
  const extra = validAlso(al, o) && /[1-9]/.test(al);
  // Большое число храним цифрами по основанию 32 (младшая — первой): редактор Apps Script
  // не понимает BigInt, а умножить на 5 или 10 и прибавить цифру можно и так.
  const n = [];
  const push = function (base, d) {
    let carry = d;
    for (let i = 0; i < n.length; i++) {
      const v = n[i] * base + carry;
      n[i] = v % 32;
      carry = Math.floor(v / 32);
    }
    while (carry > 0) { n.push(carry % 32); carry = Math.floor(carry / 32); }
  };
  for (let i = 0; i < a.length; i++) push(5, Number(a[i]) - 1);
  for (let i = 0; i < o.length; i++) push(10, Number(o[i]));
  if (extra) for (let i = 0; i < al.length; i++) push(10, Number(al[i]));
  let body = '';
  for (let i = (extra ? 31 : 27) - 1; i >= 0; i--) body += B32[n[i] || 0];
  let sum = 0;
  for (let i = 0; i < body.length; i++) sum += (i + 1) * B32.indexOf(body[i]);
  return body + B32[sum % 31];
}
// «Тоже подходит»: к каждой ориентации — один вариант, отличный от главного, или 0.
function validAlso(al, o) {
  return /^[0-9]{6}$/.test(al) && /^[0-9]{6}$/.test(o)
    && al.split('').every((d, i) => d === '0' || (o[i] !== '0' && d !== o[i] && !!ORIENTATIONS[i][1][d]));
}
// Для таблицы — с дефисами, как на сайте: 7-7-7-7 или 8-8-8-8.
function fmtCode(code) {
  const part = code.length / 4;
  return code ? [0, 1, 2, 3].map((i) => code.slice(i * part, (i + 1) * part)).join('-') : '';
}
// Ссылка открывает сравнение с этим паспортом на странице «Любовь» (как приглашение этого человека).
function passportLink(code, pub, sex) {
  if (!code) return '';
  return PASSPORT_PAGE + '?p=' + code + (PUB_RE.test(String(pub || '')) ? '&r=' + pub : '') + (sex === 'm' || sex === 'f' ? '&s=' + sex : '') + '#match';
}
const SEX_CODE = { 'женщина': 'f', 'мужчина': 'm' };

// Дописывает код и ссылку строкам, где их ещё нет (паспорта, пришедшие до этих колонок).
// Запускается сам при обновлении заголовков; можно запустить и вручную из редактора.
function fillPassportCodes(sheet) {
  sheet = sheet || getPassportSheet();
  const last = sheet.getLastRow();
  if (last < 2) return 0;
  const width = PASSPORT_HEADERS.length;
  const rows = sheet.getRange(2, 1, last - 1, width).getValues();
  let filled = 0;
  const out = rows.map((r) => {
    const code = passportCode(r[PCOL.answers - 1], r[PCOL.code - 1], r[PCOL.also - 1]);
    const link = passportLink(code, r[PCOL.pub - 1], SEX_CODE[r[PCOL.sex - 1]]);
    if (code && (r[PCOL.pcode - 1] !== fmtCode(code) || r[PCOL.plink - 1] !== link)) filled++;
    return [code ? fmtCode(code) : r[PCOL.pcode - 1], code ? link : r[PCOL.plink - 1]];
  });
  if (filled) sheet.getRange(2, PCOL.pcode, out.length, 2).setValues(out);
  return filled;
}
const SENSORS = [['img', 'Образы'], ['snd', 'Звуки'], ['tch', 'Прикосновения'], ['sml', 'Запахи'], ['tst', 'Вкусы'], ['kin', 'Тело'], ['int', 'Ощущения'], ['sem', 'Смыслы']];
const PUB_RE = /^[0-9A-HJKMNP-TV-Z]{8}$/;
// Варианты — из справочника приложения «Шесть из шести» (axis_options): номер варианта → [код, название].
const ORIENTATIONS = [
  ['Климатическая', { 1: ['TRP', 'Тропический'], 2: ['SUB', 'Субтропический'], 3: ['TMP', 'Умеренный'], 4: ['CLD', 'Холодный'], 5: ['PLR', 'Полярный'] }],
  ['Личная', { 1: ['MNG', 'Моногамия'], 2: ['PLY', 'Полиамория'], 3: ['FRE', 'Свободные отношения'], 4: ['ASX', 'Асексуальный образ жизни'] }],
  ['Бытовая', { 1: ['SOL', 'Одиночное проживание'], 2: ['PAT', 'Патриархальная семья'], 3: ['MAT', 'Матриархальная семья'], 4: ['PRT', 'Партнёрская семья'], 5: ['COM', 'Коммуна'], 6: ['GST', 'Гостевой брак'] }],
  ['Социальная', { 1: ['LIB', 'Либерализм'], 7: ['DEM', 'Демократия'], 2: ['SOC', 'Социализм'], 3: ['CNS', 'Консерватизм'], 4: ['CMM', 'Коммунизм'], 5: ['ANA', 'Анархизм'], 6: ['AUT', 'Авторитаризм'] }],
  ['Ресурсная', { 1: ['ENT', 'Предприниматель'], 2: ['EMP', 'Наёмный работник'], 3: ['INV', 'Инвестор'], 4: ['FRL', 'Фрилансер'], 5: ['COO', 'Кооперативная экономика'], 6: ['UBI', 'Безусловный базовый доход'] }],
  ['Мировоззренческая', { 1: ['CHR', 'Христианство'], 2: ['ISL', 'Ислам'], 3: ['BUD', 'Буддизм'], 4: ['JUD', 'Иудаизм'], 9: ['SPR', 'Верующий, но не религиозный'], 7: ['ESO', 'Эзотерика'], 6: ['AGN', 'Агностицизм'], 5: ['SCI', 'Научный материализм'], 8: ['ATH', 'Атеизм'] }],
];
const SEX = { f: 'женщина', m: 'мужчина' };
const SEEK = { f: 'женщину', m: 'мужчину', any: 'не важно' };
const GOAL = { r: 'отношения', f: 'друзей', rf: 'отношения и друзей' };
const PASSPORT_STATS_FROM = 20;

function passport(data) {
  if (data.website) return json({ ok: true });   // ловушка для ботов
  if (!(data.elapsed >= 3000)) return json({ ok: false, error: 'fast' });
  let a = String(data.a || '');
  const o = String(data.o || '');
  const key = String(data.id || '');
  const contact = String(data.contact || '').trim().slice(0, 120);
  const known = /^[0-9]{6}$/.test(o) && o.split('').every((d, i) => d === '0' || ORIENTATIONS[i][1][d]);
  let al = String(data.al || '');
  if (!known || !validAlso(al, o)) al = '000000';
  if (/^[1-5]{30}(?:[1-5]{6})?$/.test(a)) a = a.slice(0, 30);   // ранний паспорт со старой страницы
  else if (!/^[1-5]{48}$/.test(a)) a = '';
  if (!a || !known || !/^[0-9a-f]{24}$/.test(key) || data.consent !== true || /[<>]/.test(contact)) {
    return json({ ok: false, error: 'invalid' });
  }
  const sex = SEX[data.sex] ? data.sex : '';
  const seek = SEEK[data.seek] ? data.seek : '';
  const goal = GOAL[data.goal] ? data.goal : '';
  const share = data.share === true;
  const pub = share && PUB_RE.test(String(data.pub || '')) ? String(data.pub) : '';
  let ref = PUB_RE.test(String(data.ref || '')) ? String(data.ref) : '';
  // Правка паспорта с сайта: цель и контакт сайт присылает, только если знает их или человек их менял.
  const keep = data.keep === true;
  const has = (k) => Object.prototype.hasOwnProperty.call(data, k) && data[k] !== null && data[k] !== undefined;

  const cache = CacheService.getScriptCache();
  const recent = Number(cache.get('recent') || 0);
  if (recent >= MAX_PER_10_MIN) return json({ ok: false, error: 'busy' });
  cache.put('recent', String(recent + 1), 600);

  const top = mainSensors(a).map((i) => SENSORS[i][1]).join(', ');
  const orientText = ORIENTATIONS.map(([name, options], i) => name + ': ' + (options[o[i]] ? options[o[i]][1] + ' (' + options[o[i]][0] + ')' : '—')
    + (options[al[i]] ? ', тоже ' + options[al[i]][1] + ' (' + options[al[i]][0] + ')' : '')).join('; ');
  const code = passportCode(a, o, al);
  const values = [new Date(), top, orientText, "'" + a, "'" + o, SEX[sex] || '', SEEK[seek] || '', GOAL[goal] || '', cell(contact), !!contact, key, share, pub, ref, /[1-9]/.test(al) ? "'" + al : '', fmtCode(code), ''];

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  let row;
  let updated = false;
  try {
    const sheet = getPassportSheet();
    const last = sheet.getLastRow();
    if (last > 1) {
      const keys = sheet.getRange(2, PCOL.key, last - 1, 1).getValues();
      const found = keys.findIndex((r) => r[0] === key);
      if (found >= 0) { row = found + 2; updated = true; }
    }
    if (updated) {
      // Код и приглашение не теряем, если в новой отправке их нет.
      const was = sheet.getRange(row, PCOL.pub, 1, 2).getValues()[0];
      if (!values[PCOL.pub - 1] && was[0]) { values[PCOL.pub - 1] = was[0]; values[PCOL.share - 1] = true; }
      if (!values[PCOL.ref - 1] && was[1]) values[PCOL.ref - 1] = was[1];
      if (keep) {
        const prev = sheet.getRange(row, 1, 1, PCOL.ref).getValues()[0];
        if (!has('goal')) { values[PCOL.seek - 1] = cell(String(prev[PCOL.seek - 1])); values[PCOL.goal - 1] = cell(String(prev[PCOL.goal - 1])); }
        if (!has('contact')) { values[PCOL.contact - 1] = cell(String(prev[PCOL.contact - 1])); values[PCOL.notify - 1] = prev[PCOL.notify - 1] === true; }
      }
      values[PCOL.plink - 1] = passportLink(code, values[PCOL.pub - 1], sex);
      sheet.getRange(row, 1, 1, values.length).setValues([values]);
    } else {
      values[PCOL.plink - 1] = passportLink(code, values[PCOL.pub - 1], sex);
      sheet.appendRow(values);
      row = sheet.getLastRow();
    }
    ref = values[PCOL.ref - 1];
    sheet.getRange(row, PCOL.notify).insertCheckboxes();
    sheet.getRange(row, PCOL.share).insertCheckboxes();
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  cache.removeAll(['pstats', 'porients']);
  const s = passportStats();
  notifyPassport(row, { top, contact: !!values[PCOL.contact - 1], updated, edit: keep && updated, goal: String(values[PCOL.goal - 1] || ''), share: !!values[PCOL.pub - 1], from: ref ? inviterRow(ref) : 0, neighbours: introNeighbours(row) }, s.count);
  return json({ ok: true, updated, count: s.count });
}

// Человек включил сравнение, когда паспорт уже был в базе: отмечаем, без сообщения в Telegram.
function passportShare(data) {
  const key = String(data.id || '');
  const pub = String(data.pub || '');
  if (!/^[0-9a-f]{24}$/.test(key) || !PUB_RE.test(pub) || data.share !== true) return json({ ok: false, error: 'invalid' });
  const cache = CacheService.getScriptCache();
  const recent = Number(cache.get('recent') || 0);
  if (recent >= MAX_PER_10_MIN) return json({ ok: false, error: 'busy' });
  cache.put('recent', String(recent + 1), 600);
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const sheet = getPassportSheet();
    const last = sheet.getLastRow();
    if (last < 2) return json({ ok: false, error: 'missing' });
    const found = sheet.getRange(2, PCOL.key, last - 1, 1).getValues().findIndex((r) => r[0] === key);
    if (found < 0) return json({ ok: false, error: 'missing' });
    sheet.getRange(found + 2, PCOL.share, 1, 2).setValues([[true, pub]]);
    sheet.getRange(found + 2, PCOL.share).insertCheckboxes();
    fillPassportCodes(sheet);   // в ссылке теперь есть номер приглашения
  } finally {
    lock.releaseLock();
  }
  return json({ ok: true });
}

// Строка того, кто пригласил, — по его коду для приглашений.
function inviterRow(ref) {
  const sheet = getPassportSheet();
  const last = sheet.getLastRow();
  if (last < 2) return 0;
  const found = sheet.getRange(2, PCOL.pub, last - 1, 1).getValues().findIndex((r) => r[0] === ref);
  return found >= 0 ? found + 2 : 0;
}

// Главный датчик — тот, у которого сумма шести ответов больше; при равенстве — все такие.
// В раннем паспорте (30 ответов) датчиков пять.
function mainSensors(a) {
  const count = a.length >= 48 ? SENSORS.length : 5;
  const sums = SENSORS.slice(0, count).map((_, s) => a.slice(s * 6, s * 6 + 6).split('').reduce((x, d) => x + Number(d), 0));
  const best = Math.max.apply(null, sums);
  return sums.map((v, i) => (v === best ? i : -1)).filter((i) => i >= 0);
}

function passportStats() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('pstats');
  if (hit) return JSON.parse(hit);
  const sheet = getPassportSheet();
  const last = sheet.getLastRow();
  const out = { passports: true, v: PASSPORT_API, count: Math.max(0, last - 1) };
  if (out.count >= PASSPORT_STATS_FROM) {
    const rows = sheet.getRange(2, PCOL.answers, last - 1, 2).getValues();
    out.top = {};
    SENSORS.forEach(([k]) => { out.top[k] = 0; });
    out.orient = ORIENTATIONS.map(() => [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    rows.forEach(([answers, code]) => {
      const a = String(answers).replace(/^'/, '');
      const o = String(code).replace(/^'/, '');
      if (/^[1-5]{48}$/.test(a) || /^[1-5]{30}(?:[1-5]{6})?$/.test(a)) mainSensors(a.length === 36 ? a.slice(0, 30) : a).forEach((i) => { out.top[SENSORS[i][0]] += 1; });
      if (/^[0-9]{6}$/.test(o)) o.split('').forEach((d, i) => { out.orient[i][Number(d)] += 1; });
    });
  }
  cache.put('pstats', JSON.stringify(out), 60);
  return out;
}

// В Telegram — без ответов и ориентаций: только число, главный датчик и есть ли контакт.
function notifyPassport(row, v, count) {
  const props = PropertiesService.getScriptProperties();
  const token = props.getProperty('TELEGRAM_TOKEN');
  const chat = props.getProperty('OWNER_CHAT_ID');
  if (!token || !chat) return;
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const link = `${ss.getUrl()}#gid=${getPassportSheet().getSheetId()}&range=A${row}`;
  const lines = [
    `🧭 <b>${v.edit ? 'Паспорт изменён (правка)' : v.updated ? 'Паспорт обновлён' : 'Новый когнитивный паспорт'}</b> — всего ${count}`,
    `Главный датчик: ${esc(v.top)}`,
    v.goal ? `Ищет: ${esc(v.goal)}` : '',
    v.contact ? 'Контакт оставлен: просит сообщить о совпадении.' : 'Без контакта.',
    v.from ? `По приглашению — из строки ${v.from}.` : '',
    v.share ? 'Сравнение с партнёром включено.' : '',
    v.neighbours && v.neighbours.length
      ? `Соседи по городу 2126 с контактом: ${v.neighbours.map((n) => `строка ${n.row} (${n.m} из 6 · ${esc(n.why)})`).join(', ')}. Сначала спросите каждого — знакомьте, только если хотят оба.`
      : '',
    `<a href="${link}">Открыть строку в таблице</a>`,
  ].filter(Boolean);
  send(token, chat, lines.join('\n'));
}

function getPassportSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(PASSPORT_SHEET);
  if (!sheet) sheet = ss.insertSheet(PASSPORT_SHEET);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(PASSPORT_HEADERS);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, PASSPORT_HEADERS.length).setFontWeight('bold');
    sheet.hideColumns(PCOL.key);
  } else {
    // Лист из ранней версии: обновляем заголовки (новые колонки — справа).
    const head = sheet.getRange(1, 1, 1, PASSPORT_HEADERS.length);
    if (head.getValues()[0].join('|') !== PASSPORT_HEADERS.join('|')) {
      head.setValues([PASSPORT_HEADERS]).setFontWeight('bold');
      fillPassportCodes(sheet);
    }
  }
  return sheet;
}

// ── Соседи (страница «Житель будущего») ─────────────
// Сайт присылает шесть номеров ориентаций — без имени, контакта и паспорта — и получает только
// числа: сколько паспортов совпадает с ними по всем шести ориентациям (тот же город в 2126),
// по пяти (соседние города) и по четырём, и сколько из совпавших оставили контакт. Число меньше
// NEAR_MIN не отдаётся (null), чтобы по нему нельзя было вычислить человека. Запрос нигде
// не записывается. self=1 — это ориентации самого спрашивающего, уже отправленные в паспорте:
// его самого не считаем (si=1 — и среди оставивших контакт).
//
// Знакомит автор, и только если хотят оба: в сообщении о новом паспорте с контактом — строки
// соседей (5–6 совпадений из 6), которые тоже оставили контакт и ищут то же (друзей или пару).
// Все такие пары сразу — функция neighbourSheet() в редакторе (лист «Соседи»).
const NEAR_MIN = 3;
const MAX_NEAR_PER_10_MIN = 400;
const NEIGHBOUR_SHEET = 'Соседи';
const orientOf = (r) => String(r[PCOL.code - 1] || '').replace(/^'/, '');
const contactOk = (r) => String(r[PCOL.contact - 1] || '').trim() !== '' && r[PCOL.notify - 1] === true;
// Сколько ориентаций совпадает; «не хочу отвечать» (0) не совпадает ни с чем.
function sameCount(a, b) {
  let m = 0;
  for (let i = 0; i < 6; i++) if (a[i] !== '0' && a[i] === b[i]) m++;
  return m;
}

// Ориентации всех паспортов и есть ли контакт — без самих контактов. Кэш на минуту.
function passportOrients() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get('porients');
  if (hit) return JSON.parse(hit);
  const sheet = getPassportSheet();
  const last = sheet.getLastRow();
  const out = [];
  if (last > 1) {
    sheet.getRange(2, 1, last - 1, PCOL.notify).getValues().forEach((r) => {
      const o = orientOf(r);
      if (/^[0-9]{6}$/.test(o)) out.push([o, contactOk(r) ? 1 : 0]);
    });
  }
  cache.put('porients', JSON.stringify(out), 60);
  return out;
}

function nearStats(q, self, selfIntro) {
  q = String(q || '');
  const base = { near: true, v: PASSPORT_API, min: NEAR_MIN };
  if (!/^[0-9]{6}$/.test(q) || !q.split('').every((d, i) => ORIENTATIONS[i][1][d])) return Object.assign(base, { error: 'invalid' });
  const cache = CacheService.getScriptCache();
  const recent = Number(cache.get('nearq') || 0);
  if (recent >= MAX_NEAR_PER_10_MIN) return Object.assign(base, { error: 'busy' });
  cache.put('nearq', String(recent + 1), 600);
  const rows = passportOrients();
  const n = { same: 0, one: 0, two: 0, introSame: 0, introOne: 0 };
  rows.forEach(([o, intro]) => {
    const m = sameCount(q, o);
    if (m === 6) { n.same++; if (intro) n.introSame++; }
    else if (m === 5) { n.one++; if (intro) n.introOne++; }
    else if (m === 4) n.two++;
  });
  if (self) n.same = Math.max(0, n.same - 1);
  if (self && selfIntro) n.introSame = Math.max(0, n.introSame - 1);
  const shown = (x) => (x >= NEAR_MIN ? x : null);
  return Object.assign(base, {
    count: rows.length, same: shown(n.same), one: shown(n.one), two: shown(n.two),
    introSame: shown(n.introSame), introOne: shown(n.introOne),
  });
}

// Что подходит обоим: друзья, пара (если каждый ищет пол другого) или «цель не указана».
function seeking(r) {
  const g = String(r[PCOL.goal - 1] || '');
  const seek = { 'женщину': 'f', 'мужчину': 'm', 'не важно': 'any' }[r[PCOL.seek - 1]] || '';
  return { r: g.indexOf('отношения') >= 0, f: g.indexOf('друзей') >= 0, sex: SEX_CODE[r[PCOL.sex - 1]] || '', seek };
}
function meet(x, y) {
  const a = seeking(x);
  const b = seeking(y);
  if ((!a.r && !a.f) || (!b.r && !b.f)) return 'цель не указана — спросите';
  // true — подходит, false — нет, null — кто-то не указал пол или кого ищет.
  const fits = (p, q) => (p.seek === 'any' ? true : p.seek && q.sex ? p.seek === q.sex : null);
  const both = [];
  if (a.f && b.f) both.push('друзья');
  if (a.r && b.r) {
    const f1 = fits(a, b);
    const f2 = fits(b, a);
    if (f1 !== false && f2 !== false) both.push(f1 && f2 ? 'пара' : 'пара — уточните, кого ищут');
  }
  return both.join(', ');
}

// Соседи с контактом для строки row: 5–6 совпадений из 6 и общая цель. Самые близкие — первыми.
function introNeighbours(row) {
  const sheet = getPassportSheet();
  const last = sheet.getLastRow();
  if (last < 3) return [];
  const rows = sheet.getRange(2, 1, last - 1, PCOL.notify).getValues();
  const me = rows[row - 2];
  if (!me || !contactOk(me)) return [];
  const out = [];
  rows.forEach((r, i) => {
    if (i === row - 2 || !contactOk(r)) return;
    const m = sameCount(orientOf(me), orientOf(r));
    if (m < 5) return;
    const why = meet(me, r);
    if (why) out.push({ row: i + 2, m, why });
  });
  return out.sort((a, b) => b.m - a.m || a.row - b.row).slice(0, 8);
}

// Запустить из редактора: лист «Соседи» — все пары соседей, которые оставили контакт.
function neighbourSheet() {
  const sheet = getPassportSheet();
  const last = sheet.getLastRow();
  const rows = last > 1 ? sheet.getRange(2, 1, last - 1, PCOL.notify).getValues() : [];
  const pairs = [];
  for (let i = 0; i < rows.length; i++) {
    if (!contactOk(rows[i])) continue;
    for (let j = i + 1; j < rows.length; j++) {
      if (!contactOk(rows[j])) continue;
      const m = sameCount(orientOf(rows[i]), orientOf(rows[j]));
      if (m < 5) continue;
      const why = meet(rows[i], rows[j]);
      if (why) pairs.push([i + 2, j + 2, m + ' из 6', why]);
    }
  }
  pairs.sort((a, b) => b[2].localeCompare(a[2]) || a[0] - b[0]);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const out = ss.getSheetByName(NEIGHBOUR_SHEET) || ss.insertSheet(NEIGHBOUR_SHEET);
  out.clear();
  out.appendRow(['Строка паспорта', 'Строка паспорта', 'Совпадает ориентаций', 'Что подходит обоим']);
  out.setFrozenRows(1);
  out.getRange(1, 1, 1, 4).setFontWeight('bold');
  if (pairs.length) out.getRange(2, 1, pairs.length, 4).setValues(pairs);
  return pairs.length;
}

// ── Открытые уроки любви ────────────────────────────
// Only the minute trigger mutates attendance. The public GET never accepts writes.
const LESSON_FILES = 'https://kaizenblueocean.homes/assets/lessons/';
const FORMATS = ['phuket', 'online', 'both'];
const LIMIT = 10;

function telegramCall(method, body) {
  const token = PropertiesService.getScriptProperties().getProperty('TELEGRAM_TOKEN');
  const res = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/' + method, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true
  });
  const result = JSON.parse(res.getContentText());
  if (!result.ok) {
    if (method === 'sendMessage' && (result.error_code === 403 || result.description === 'Bad Request: chat not found')) return false;
    throw Error('Telegram ' + method + ' HTTP ' + result.error_code);
  }
  return result.result;
}

function lessonSend(id, text, keyboard) {
  const body = {chat_id: id, text};
  if (keyboard) body.reply_markup = {inline_keyboard: keyboard};
  return telegramCall('sendMessage', body);
}

function setupLessons() {
  const props = PropertiesService.getScriptProperties();
  if (!/^\d+$/.test(props.getProperty('OWNER_CHAT_ID') || '')) throw Error('Проверьте OWNER_CHAT_ID в свойствах проекта.');
  if (telegramCall('getWebhookInfo', {}).url) throw Error('У бота уже есть webhook. Сначала согласуйте использование этого бота.');
  const bot = telegramCall('getMe', {});
  syncLessonFiles(props);
  if (!lessonSend(props.getProperty('OWNER_CHAT_ID'), 'Уроки любви подключены. Здесь будут уведомления о кворуме.')) throw Error('Откройте чат с ботом.');
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'pollLessons'))
    ScriptApp.newTrigger('pollLessons').timeBased().everyMinutes(1).create();
  props.setProperty('lessonBot', bot.username);
}

function syncLessonFiles(props) {
  const get = name => JSON.parse(UrlFetchApp.fetch(LESSON_FILES + name).getContentText());
  const program = get('program.json');
  const manual = get('meetings.json');
  if (!program.intro) throw Error('Не удалось прочитать программу.');
  const previous = JSON.parse(props.getProperty('lessonManual') || '{}');
  for (const [key, m] of Object.entries(manual)) {
    if (!program[key] || !validMeeting(m)) throw Error('Проверьте meetings.json: ' + key);
    if (JSON.stringify(m) !== JSON.stringify(previous[key])) props.setProperty('meeting:' + key, JSON.stringify(m));
  }
  props.setProperties({lessonProgram: JSON.stringify(Object.fromEntries(Object.entries(program).map(([k,v]) => [k,[v.ru[0], v.en[0]]]))),
    lessonManual: JSON.stringify(manual), lessonSynced: String(Date.now())});
}

function validMeeting(m) {
  return m && ['online','phuket'].includes(m.format) && typeof m.start === 'string' &&
    /^\d{4}-\d\d-\d\dT\d\d:\d\d(?:Z|[+-]\d\d:\d\d)$/.test(m.start) && Number.isFinite(Date.parse(m.start)) &&
    typeof m.place === 'string' && m.place.trim().length > 0 && m.place.length <= 400 &&
    (m.price === null || (Number.isFinite(m.price) && m.price >= 0 && m.price <= 25000));
}

function lessonState(all) {
  const topics = {};
  for (const key of Object.keys(JSON.parse(all.lessonProgram || '{}')))
    topics[key] = {phuket:0, online:0, meeting: JSON.parse(all['meeting:' + key] || 'null')};
  for (const [key, raw] of Object.entries(all)) {
    if (!key.startsWith('join:')) continue;
    const t = topics[key.split(':')[1]];
    if (!t) continue;
    const {format} = JSON.parse(raw);
    if (format !== 'online') t.phuket++;
    if (format !== 'phuket') t.online++;
  }
  return topics;
}

function publicLessons() {
  const all = PropertiesService.getScriptProperties().getProperties();
  if (!all.lessonBot) return {ok:false};
  return {version:1, bot:all.lessonBot, topics:lessonState(all)};
}

function lessonMeetingText(m, en) {
  const time = Utilities.formatDate(new Date(m.start), 'Asia/Bangkok', 'dd.MM.yyyy HH:mm');
  return [time + ' (UTC+7)', m.format === 'online' ? (en ? 'Online' : 'Онлайн') : (en ? 'Phuket' : 'Пхукет'),
    m.place, (m.price === null ? '0–25 000' : m.price) + (en ? ' THB' : ' бат')].join(' · ');
}

function handleLessonUpdate(update, props, names) {
  const callback = update.callback_query;
  const message = callback ? callback.message : update.message;
  if (!message || message.chat.type !== 'private') return;
  const id = String(message.chat.id);
  const text = (message.text || '').trim();
  if (!callback && text.startsWith('/meet ') && id === props.getProperty('OWNER_CHAT_ID')) {
    const [cmd, start, place, cost] = text.split('|').map(s => s.trim());
    const [,key,format] = cmd.split(/\s+/);
    const m = {format,start,place,price: cost === '-' ? null : /^\d+$/.test(cost) ? Number(cost) : NaN};
    if (!names[key] || !validMeeting(m) || Date.parse(start) <= Date.now())
      return lessonSend(id, 'Формат: /meet тема phuket|ГГГГ-ММ-ДДTЧЧ:ММ+07:00|адрес|цена 0–25000 или -');
    props.setProperty('meeting:' + key, JSON.stringify(m));
    return lessonSend(id, 'Назначено: ' + names[key][0] + '\n' + lessonMeetingText(m,false));
  }
  const match = callback ? /^lesson:([a-z0-9-]+):(ru|en):(online|phuket|both|cancel)$/.exec(callback.data)
    : /^\/start ([a-z0-9-]+)_(ru|en)$/.exec(text);
  if (!match || !names[match[1]]) return;
  const [,key,lang,choice] = match;
  const en = lang === 'en';
  const title = names[key][en ? 1 : 0];
  const reg = 'join:' + key + ':' + id;
  const meeting = JSON.parse(props.getProperty('meeting:' + key) || 'null');
  if (choice === 'cancel') {
    props.deleteProperty(reg);
    return lessonSend(id,en ? 'Registration withdrawn.' : 'Заявка отозвана.');
  }
  if (meeting && Date.parse(meeting.start) + 90 * 60000 <= Date.now())
    return lessonSend(id, en ? 'This lesson has ended.' : 'Этот урок уже состоялся.');
  if (choice) {
    const old = JSON.parse(props.getProperty(reg) || '{}');
    props.setProperty(reg, JSON.stringify({format:choice, lang, sent:old.sent || ''}));
    const all = props.getProperties();
    notifyLessonQuorum(props, all, names, key, lessonState(all)[key]);
    return lessonSend(id,(en ? 'Registered: ' : 'Заявка принята: ') + title + ' · ' + (en ? choice : {online:'Онлайн',phuket:'Пхукет',both:'Оба формата'}[choice]),
      [[{text:en ? 'Withdraw' : 'Отозвать заявку',callback_data:'lesson:' + key + ':' + lang + ':cancel'}]]);
  }
  const labels = en ? ['Phuket','Online','Either','Withdraw'] : ['Пхукет','Онлайн','Подойдут оба','Отозвать заявку'];
  const keys = props.getProperty(reg) ? FORMATS.concat('cancel') : FORMATS;
  lessonSend(id, title + '\n' + (meeting ? lessonMeetingText(meeting,en) + '\n' : '') +
    (en ? 'Which format works for you?' : 'Какой формат вам подходит?'), keys.map((f,i) =>
      [{text:labels[i],callback_data:'lesson:' + key + ':' + lang + ':' + f}]));
}

function notifyLessonQuorum(props, all, names, key, t) {
  if (!t.meeting && Math.max(t.online,t.phuket) >= LIMIT && !all['alert:' + key]) {
    const fmt = t.phuket >= LIMIT ? 'phuket' : 'online';
    const sent = lessonSend(all.OWNER_CHAT_ID, names[key][0] + ' — группа собрана. Пхукет: ' + t.phuket + ', онлайн: ' + t.online +
      '. Участники с обоими вариантами учтены в каждом. Пришлите дату, время, место и цену.\n/meet ' + key + ' ' + fmt +
      ' | ГГГГ-ММ-ДДTЧЧ:ММ+07:00 | место или ссылка | цена или -');
    if (sent) props.setProperty('alert:' + key, '1');
  }
}

// Persist successful deliveries. Transient failures are retried on the next tick.
function deliverLessons(props, names) {
  const all = props.getProperties();
  const topics = lessonState(all);
  let delivered = 0;
  for (const [key,t] of Object.entries(topics)) {
    notifyLessonQuorum(props, all, names, key, t);
  }
  for (const [reg,raw] of Object.entries(all)) {
    if (!reg.startsWith('join:')) continue;
    const [,key,id] = reg.split(':');
    const meeting = topics[key] && topics[key].meeting;
    if (!meeting || Date.parse(meeting.start) + 90 * 60000 <= Date.now()) continue;
    const signature = JSON.stringify(meeting);
    const user = JSON.parse(raw);
    if (user.sent === signature) continue;
    const en = user.lang === 'en';
    lessonSend(id, names[key][en ? 1 : 0] + '\n' + lessonMeetingText(meeting,en));
    user.sent = signature;
    props.setProperty(reg, JSON.stringify(user));
    if (++delivered >= 20) break;
  }
}

function pollLessons() {
  const lock = LockService.getUserLock();
  if (!lock.tryLock(100)) return;
  try {
    const props = PropertiesService.getScriptProperties();
    if (Date.now() - Number(props.getProperty('lessonSynced')) > 300000) {
      try { syncLessonFiles(props); } catch (err) { if (!props.getProperty('lessonProgram')) throw err; console.warn('Lesson catalog refresh failed'); }
    }
    const names = JSON.parse(props.getProperty('lessonProgram'));
    const updates = telegramCall('getUpdates', {offset:Number(props.getProperty('lessonOffset') || 0),limit:30,timeout:0,
      allowed_updates:['message','callback_query']});
    for (const u of updates) {
      handleLessonUpdate(u, props, names);
      props.setProperty('lessonOffset', String(u.update_id + 1));
      if (u.callback_query) {
        // Buttons may be older than Telegram's answer window by the time the minute trigger runs.
        try { telegramCall('answerCallbackQuery', {callback_query_id:u.callback_query.id}); } catch (_) {}
      }
    }
    deliverLessons(props, names);
  } finally { lock.releaseLock(); }
}

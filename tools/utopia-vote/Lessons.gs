// Installed alongside Code.gs in the existing bound Apps Script project.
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

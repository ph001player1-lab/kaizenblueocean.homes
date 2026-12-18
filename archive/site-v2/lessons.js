// Attendance is public only in aggregate. A click opens Telegram; it never votes.
const cards = [...document.querySelectorAll('[data-lesson]')];
const ru = document.documentElement.lang === 'ru';
const word = (r, e) => ru ? r : e;

function show(card, state, bot) {
  const health = card.querySelector('.lesson-health');
  let ready = false;
  for (const row of card.querySelectorAll('[data-format]')) {
    const count = state[row.dataset.format];
    if (!Number.isInteger(count) || count < 0) throw Error('Invalid attendance');
    ready ||= count >= 10;
    const remaining = Math.max(0, 10 - count);
    row.querySelector('small').textContent = remaining
      ? word(`${count} / 10 · ещё ${remaining}`, `${count} / 10 · ${remaining} to go`)
      : word(`${count} · группа собрана`, `${count} · quorum reached`);
    const progress = row.querySelector('progress');
    progress.value = Math.min(10, count);
    progress.hidden = false;
  }
  const meeting = state.meeting;
  const details = card.querySelector('.lesson-details');
  if (meeting) {
    const date = new Intl.DateTimeFormat(ru ? 'ru-RU' : 'en-GB', {
      timeZone: 'Asia/Bangkok', dateStyle: 'long', timeStyle: 'short'
    }).format(new Date(meeting.start));
    details.textContent = [date + ' (UTC+7)', meeting.format === 'online' ? word('Онлайн','Online') : word('Пхукет','Phuket'),
      meeting.place, (meeting.price ?? '0–25 000') + word(' бат',' THB')].join(' · ');
  } else {
    details.textContent = card.dataset.staticMeeting || '';
  }
  const ended = Date.now() >= Date.parse(meeting?.start || card.dataset.start) + 90 * 60000;
  card.toggleAttribute('data-ready', ready || !!details.textContent);
  card.querySelector('.lesson-status').textContent = ended ? word('Урок состоялся','Lesson completed')
    : details.textContent ? word('Встреча назначена','Meeting scheduled')
    : ready ? word('Группа собрана · согласуем встречу','Group ready · arranging the meeting')
    : word('Идёт набор','Gathering a group');
  const join = card.querySelector('.lesson-join');
  join.href = 'https://t.me/' + bot + '?start=' + card.dataset.lesson + '_' + (ru ? 'ru' : 'en');
  join.textContent = word('Хочу на этот урок','Join this lesson');
  join.hidden = !!ended;
  health.textContent = '';
}

async function refresh() {
  try {
    const url = new URL(cards[0].dataset.endpoint);
    url.searchParams.set('lessons', '1');
    const response = await fetch(url, {cache:'no-store', signal:AbortSignal.timeout(15000)});
    if (!response.ok) throw Error('Attendance unavailable');
    const data = await response.json();
    if (data.version !== 1 || !/^[a-zA-Z0-9_]+bot$/i.test(data.bot)) throw Error('Bot unavailable');
    for (const card of cards) show(card, data.topics[card.dataset.lesson], data.bot);
  } catch {
    for (const card of cards) card.querySelector('.lesson-health').textContent =
      word('Свежие данные недоступны. О записи можно спросить в Telegram.', 'Live attendance unavailable. Ask about joining in Telegram.');
  }
}
for (const card of cards) {
  card.dataset.staticMeeting = card.querySelector('.lesson-details').textContent;
  if (Date.now() >= Date.parse(card.dataset.start) + 90 * 60000) {
    card.querySelector('.lesson-status').textContent = word('Урок состоялся','Lesson completed');
    card.querySelector('.lesson-join').hidden = true;
  }
}
if (cards.length) {
  async function poll() {
    if (!document.hidden) await refresh();
    setTimeout(poll, 60000);
  }
  poll();
}

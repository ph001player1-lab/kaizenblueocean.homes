"""Static invitations served by Pages; Telegram provides live attendance counts."""
import json
from datetime import datetime, timedelta, timezone
from html import escape
from pathlib import Path
from urllib.parse import urlencode

DATA = Path(__file__).resolve().parents[1] / 'src/assets/lessons'


def load(name):
    return json.loads((DATA / name).read_text(encoding='utf-8'))


PROGRAM = load('program.json')
CONTACT = load('contact.json')
MEETINGS = load('meetings.json')


def meeting_text(meeting, ru):
    start = datetime.fromisoformat(meeting['start'])
    assert start.utcoffset() is not None and meeting['format'] in ('online', 'phuket')
    assert meeting['place'].strip() and (meeting['price'] is None or 0 <= meeting['price'] <= 25000)
    local = start.astimezone(timezone(timedelta(hours=7)))
    fmt = {'online': 'Онлайн' if ru else 'Online', 'phuket': 'Пхукет' if ru else 'Phuket'}
    price = meeting['price']
    return ' · '.join([local.strftime('%d.%m.%Y %H:%M') + ' (UTC+7)', fmt[meeting['format']],
                      meeting['place'], (str(price) if price is not None else '0–25 000') + (' бат' if ru else ' THB')])


def card(key, lang, site, single=False):
    ru = lang == 'ru'
    pick = lambda r, e: r if ru else e
    title, question = map(escape, PROGRAM[key][lang])
    route = ('/ru' if ru else '') + '/love/' + key + '/'
    contact = 'https://t.me/' + CONTACT['organizer'] + '?' + urlencode({'text': pick('Хочу на урок «', 'I would like to join “') + PROGRAM[key][lang][0] + pick('». Как записаться?', '”. How can I sign up?')})
    share = 'https://t.me/share/url?' + urlencode({'url': site + route, 'text': PROGRAM[key][lang][0]})
    rows = []
    for code, label in [('phuket', pick('Пхукет', 'Phuket')), ('online', pick('Онлайн', 'Online'))]:
        rows.append(f'<div class="lesson-meter" data-format="{code}"><span>{label}</span><small>— / 10</small>'
                    f'<progress aria-label="{label}" max="10" hidden></progress></div>')
    title_html = title if single else f'<a href="{route}">{title}</a>'
    heading = 'h1' if single else 'h3'
    text = escape(meeting_text(MEETINGS[key], ru)) if key in MEETINGS else ''
    starts = escape(MEETINGS[key]['start']) if key in MEETINGS else ''
    return f'''<article data-start="{starts}" class="lesson-card" data-lesson="{key}" data-endpoint="{escape(CONTACT['endpoint'])}">
      <{heading}>{title_html}</{heading}><p>{question}</p>
      <div class="lesson-status">{pick("Встреча назначена", "Meeting scheduled") if text else pick("Дата по мере набора группы", "Date set when a group forms")}</div>
      <p class="lesson-details">{text}</p>
      {''.join(rows)}
      <small class="lesson-health">{pick("Число заявок уточняется", "Checking attendance")}</small>
      <div class="actions"><a class="btn btn--love lesson-join" href="{escape(contact)}">{pick("Спросить о записи", "Ask about joining")}</a>
      <a href="{escape(share)}">{pick("Поделиться", "Share")}</a></div></article>'''


def price_faq(lang):
    if lang == 'ru':
        question = 'Почему стоимость от 0 до 25 000 бат?'
        answer = 'Вы сами выбираете сумму по своему желанию и возможностям. Можно прийти бесплатно. Если хотите поддержать лекцию, внесите любую сумму до 25 000 бат.'
    else:
        question = 'Why does the price range from 0 to 25,000 THB?'
        answer = 'You choose what to pay based on your budget and preference. You are welcome to attend for free. If you would like to support the lecture, you can contribute any amount up to 25,000 THB.'
    return f'<details><summary>{question}</summary><p>{answer}</p></details>'


def main_section(lang, site):
    ru = lang == 'ru'
    pick = lambda r, e: r if ru else e
    cards = ''.join(card(key, lang, site) for key in PROGRAM if key != 'intro')
    return f'''<section class="lesson-hero"><div class="lesson-wrap">
      <div class="lesson-opening"><p>{pick("Открытые лекции для взрослых", "Open lectures for adults")}</p>
      <h1>{pick("Уроки любви", "Lessons in love")}</h1>
      <h2>{pick("Для тех, кто прогулял их в школе.", "For those who missed them at school.")}</h2>
      <p>{pick("В школе были химия, физика и литература. А где были уроки любви? На лекциях разбираем теории о любви и обсуждаем, как они помогают понять отношения.", "We had chemistry, physics and literature. Where were the lessons in love? In these lectures we explore theories of love and discuss how they help us understand relationships.")}</p>
      <p><b>{pick("Пхукет или онлайн · 90 минут", "Phuket or online · 90 minutes")}</b><br>{pick("Взнос по желанию · от 0 до 25 000 бат", "Optional contribution · 0–25,000 THB")}</p>
      <a href="#lesson-program">{pick("Выбрать тему", "Explore the subjects")}</a> · <a href="#love-book">{pick("Выбрать книгу", "Choose a book")}</a></div>
      {card('intro', lang, site)}</div></section>
      <section class="sec lesson-paper" id="lesson-program"><div class="sec__in">
      <h2>{pick("На какой урок вы бы пришли?", "Which lesson would you come to?")}</h2>
      <p class="sec__lead">{pick("Можно начать с любой темы. Выберите урок, затем в Telegram отметьте Пхукет, онлайн или оба варианта. Когда один формат подойдёт десяти людям, преподаватель назначит встречу. Бот пришлёт вам приглашение.", "Start with any subject. Choose a lesson, then select Phuket, online or either in Telegram. When ten people can attend in one format, the teacher sets a date and the bot sends you the invitation.")}</p>
      <div class="lesson-grid">{cards}</div></div></section>
      <section class="sec"><div class="sec__in"><h2>{pick("Как проходит лекция", "What to expect at a lecture")}</h2>
      <p>{pick("Основное время посвящаем теории. В зависимости от темы можем разобрать примеры или предложить практическое упражнение. Можно просто слушать. Практика и домашние задания — по желанию.", "The focus is on theory. Depending on the topic, we may work through examples or offer a practical exercise. You are welcome to just listen. Exercises and homework are optional.")}</p>
      <p class="sec__lead">{pick("Вы сами решаете, чем делиться. Различаем результаты исследований, гипотезы и авторские идеи. Книга Николая Буленкова пригодится тем, кто хочет подробнее разобраться в инженерном подходе к отношениям.", "You choose what to share. We distinguish research findings, hypotheses and the author’s ideas. Nikolay Bulenkov’s book explores the engineering approach in more depth.")}</p></div></section>
      <section class="sec sec--flush"><div class="sec__in"><h2>{pick("Вопросы об участии", "Questions about joining")}</h2>
      {price_faq(lang)}
      <details><summary>{pick("Нужно ли читать книгу заранее?", "Do I need to read the book first?")}</summary><p>{pick("Можно прийти без подготовки и выбрать любой урок. Обе книги можно скачать ниже.", "Come without preparation and choose any lesson. Both books are free to download below.")}</p></details>
      <details><summary>{pick("Как изменить заявку?", "How do I change my registration?")}</summary><p>{pick("Откройте тот же урок в боте и выберите другой формат или отзовите заявку.", "Open the same lesson in the bot to change your format or withdraw.")}</p></details>
      <a href="https://t.me/{escape(CONTACT['organizer'])}">{pick("Задать свой вопрос Николаю", "Ask Nikolay a question")}</a></div></section>
      <script type="module" src="/lessons.js"></script>'''


def invitation(key, lang, site):
    ru = lang == 'ru'
    base = ('/ru' if ru else '') + '/love/'
    other = ('' if ru else '/ru') + '/love/' + key + '/'
    url = site + base + key + '/'
    title, description = map(escape, PROGRAM[key][lang])
    if key in MEETINGS:
        description += ' · ' + escape(meeting_text(MEETINGS[key], ru))
    return f'''<!doctype html><html lang="{lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>{title} · Kaizen Blue Ocean</title>
<link rel="canonical" href="{url}"><meta name="description" content="{description}">
<meta property="og:title" content="{title}"><meta property="og:description" content="{description}">
<meta property="og:image" content="{site}/assets/lessons/posters/{key}-{lang}.png"><meta property="og:url" content="{url}"><meta property="og:type" content="website">
<link rel="stylesheet" href="/assets/fonts/fonts.css"><link rel="stylesheet" href="/styles.css"></head>
<body><main class="lesson-hero lesson-invite"><div class="lesson-wrap"><nav><a href="{base}">← {"Все уроки любви" if ru else "All lessons in love"}</a> · <a href="{other}">{"EN" if ru else "RU"}</a></nav>
<p>{"Открытая лекция для взрослых · 90 минут · Пхукет или онлайн · взнос по желанию от 0 до 25 000 бат" if ru else "Open lecture for adults · 90 minutes · Phuket or online · optional contribution of 0–25,000 THB"}</p>
{card(key, lang, site, True)}
{price_faq(lang)}</div></main><script type="module" src="/lessons.js"></script></body></html>'''

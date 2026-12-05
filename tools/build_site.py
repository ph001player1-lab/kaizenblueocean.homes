#!/usr/bin/env python3
"""Собирает сайт из src/ в _site/ — то, что публикует GitHub Pages.

src/index.html — один файл на все страницы и оба языка: так его удобно
править и показывать как прототип. Здесь из него получаются отдельные
страницы, у каждой свой адрес. Английский — по умолчанию, в корне:

  /            /money/            /love/            /time/            /utopia/
  /ru/         /ru/money/         /ru/love/         /ru/time/         /ru/utopia/

Плюс обе книги в /files/, 404, sitemap.xml, robots.txt, llms.txt и CNAME.
Шрифты, Three.js и данные карты лежат на самом сайте. Единственный внешний
запрос — голос за Утопию: его принимает скрипт Google Таблицы автора.
Старые адреса раздела «Идеи» (/ideas/) ведут на «Утопию».

Запуск:  python3 tools/build_site.py      (нужен только Python 3.9+)
"""
import love_lessons
import hashlib
import html
import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'src'
OUT = ROOT / '_site'
DOMAIN = 'kaizenblueocean.homes'
SITE = f'https://{DOMAIN}'

LANGS = {'en': '/', 'ru': '/ru/'}
PAGES = {'home': '', 'money': 'money/', 'love': 'love/', 'time': 'time/', 'utopia': 'utopia/'}
REDIRECTS = {'ideas/': 'utopia'}   # снятые разделы → куда вести их старые адреса
LOCALE = {'en': 'en_US', 'ru': 'ru_RU'}

RAW = 'https://raw.githubusercontent.com/ph001player1-lab/kaizenblueocean.homes/claude/zealous-dirac-yrij3p/materials/'
BOOKS = {  # ссылка в исходнике → файл в materials/ → адрес на сайте
    RAW + 'vremya-po-lyubvi.pdf': ('vremya-po-lyubvi.pdf', '/files/vremya-po-lyubvi.pdf'),
    RAW + 'potok-lyubvi.pdf': ('potok-lyubvi.pdf', '/files/potok-lyubvi.pdf'),
    RAW + 'the-flow-of-love.pdf': ('the-flow-of-love.pdf', '/files/the-flow-of-love.pdf'),
}

DOWNLOAD_NAMES = {
    '/files/vremya-po-lyubvi.pdf': 'Время по любви — повесть.pdf',
    '/files/potok-lyubvi.pdf': 'Поток любви — Н. В. Буленков.pdf',
    '/files/the-flow-of-love.pdf': 'The Flow of Love — N. V. Bulenkov.pdf',
}

META = {
    ('en', 'home'): ('Kaizen Blue Ocean — The world lacks love and money',
                     'When people lack love and money, they destroy themselves, each other and the planet. '
                     'Press “Love” and “Money” and watch the planet heal.'),
    ('en', 'money'): ('Money: red ocean or blue? — Kaizen Blue Ocean',
                      'In most markets everyone fights for the same customers. Learn to create new demand instead: '
                      'Market Game is a team business game where players find the blue ocean themselves.'),
    ('en', 'love'): ('Open lessons in love — Kaizen Blue Ocean',
                     'Explore relationships in Phuket or online. Choose a lesson or download one of two books about relationships: a practical guide and a Russian-language novella.'),
    ('en', 'time'): ('Time machine: what time do you live in? — Kaizen Blue Ocean',
                     'Everyone shares one calendar, but not one way of life: 671 million people live without electricity, '
                     'while 935 million already use AI. A world map on open data, from the Middle Ages to 6G, AGI, robots '
                     'and basic income.'),
    ('en', 'utopia'): ('Utopia: a place that does not exist yet — Kaizen Blue Ocean',
                       'We are gathering the people who want to live where robots and AI do the work, everyone has a high '
                       'income and one principle holds between people: DCL. The vote is free and promises no payments.'),
    ('ru', 'home'): ('Kaizen Blue Ocean — Миру не хватает любви и денег',
                     'Когда людям не хватает любви и денег, они разрушают себя, друг друга и планету. '
                     'Нажмите «Любовь» и «Деньги» и посмотрите, как планета выздоравливает.'),
    ('ru', 'money'): ('Деньги: красный океан или голубой? — Kaizen Blue Ocean',
                      'На большинстве рынков все дерутся за одних и тех же клиентов. Научитесь создавать новый спрос: '
                      'Market Game — командная бизнес-игра, в которой игроки сами находят голубой океан.'),
    ('ru', 'love'): ('Открытые уроки любви — Kaizen Blue Ocean',
                     'Выберите тему открытого урока на Пхукете или онлайн и скачайте «Поток любви» или повесть «Время по любви».'),
    ('ru', 'time'): ('Машина времени: в каком времени вы живёте? — Kaizen Blue Ocean',
                     'Календарь у всех один, а быт разный: 671 млн человек живут без электричества, а 935 млн уже '
                     'пользуются ИИ. Карта мира на открытых данных: от Средних веков до 6G, AGI, роботов и базового дохода.'),
    ('ru', 'utopia'): ('Утопия — место, которого пока нет — Kaizen Blue Ocean',
                       'Мы собираем тех, кто хочет жить там, где работают роботы и ИИ, у каждого высокий доход, а между '
                       'людьми действует один принцип — DCL. Голос бесплатный и не обещает выплат.'),
}

VOID = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'}
TOKEN = re.compile(r'(<!--.*?-->|<[^>]+>)', re.S)


# ── разметка ─────────────────────────────────────────
def tag_name(tok):
    m = re.match(r'</?([a-zA-Z][\w-]*)', tok)
    return m.group(1).lower() if m else None


def is_start(tok):
    return tok.startswith('<') and not tok.startswith(('</', '<!'))


def attr(tok, name):
    m = re.search(r'\s' + re.escape(name) + r'="([^"]*)"', tok)
    return m.group(1) if m else None


def set_attr(tok, name, value):
    value = value.replace('"', '&quot;')
    if attr(tok, name) is not None:
        return re.sub(r'(\s' + re.escape(name) + r'=")[^"]*(")', lambda m: m.group(1) + value + m.group(2), tok, count=1)
    return re.sub(r'\s*(/?>)$', lambda m: f' {name}="{value}"' + m.group(1), tok, count=1)


def del_attr(tok, name):
    return re.sub(r'\s' + re.escape(name) + r'(="[^"]*")?(?=[\s/>])', '', tok, count=1)


def drop(tokens, keep):
    """Убирает элементы (целиком, с содержимым), для которых keep(тег) ложно."""
    out, i = [], 0
    while i < len(tokens):
        tok = tokens[i]
        if is_start(tok) and not keep(tok):
            name = tag_name(tok)
            if name in VOID or tok.endswith('/>'):
                i += 1
                continue
            depth, j = 1, i + 1
            while depth:
                t = tokens[j]
                if tag_name(t) == name:
                    if is_start(t) and not t.endswith('/>'):
                        depth += 1
                    elif t.startswith('</'):
                        depth -= 1
                j += 1
            i = j
            continue
        out.append(tok)
        i += 1
    return out


def url(lang, page):
    return LANGS[lang] + PAGES[page]


def version(path):
    return hashlib.sha1(path.read_bytes()).hexdigest()[:8]


# ── страница ─────────────────────────────────────────
def head(lang, page):
    title, desc = META[(lang, page)]
    canonical = SITE + url(lang, page)
    other = 'ru' if lang == 'en' else 'en'
    og = f'{SITE}/assets/og/{page}-{lang}.jpg'
    fonts = ['onest-latin', 'unbounded-latin'] if lang == 'en' else ['onest-cyrillic', 'unbounded-cyrillic']
    e = html.escape
    lines = [
        f'<title>{e(title)}</title>',
        f'<meta name="description" content="{e(desc)}">',
        f'<link rel="canonical" href="{canonical}">',
        f'<link rel="alternate" hreflang="en" href="{SITE + url("en", page)}">',
        f'<link rel="alternate" hreflang="ru" href="{SITE + url("ru", page)}">',
        f'<link rel="alternate" hreflang="x-default" href="{SITE + url("en", page)}">',
        '<meta name="theme-color" content="#f7fafc">',
        '<link rel="icon" href="/favicon.ico" sizes="32x32">',
        '<link rel="icon" href="/assets/icons/favicon.svg" type="image/svg+xml">',
        '<link rel="apple-touch-icon" href="/assets/icons/apple-touch-icon.png">',
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="Kaizen Blue Ocean">',
        f'<meta property="og:title" content="{e(title.split(" — ")[0])}">',
        f'<meta property="og:description" content="{e(desc)}">',
        f'<meta property="og:url" content="{canonical}">',
        f'<meta property="og:image" content="{og}">',
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
        f'<meta property="og:locale" content="{LOCALE[lang]}">',
        f'<meta property="og:locale:alternate" content="{LOCALE[other]}">',
        '<meta name="twitter:card" content="summary_large_image">',
    ]
    lines += [f'<link rel="preload" href="/assets/fonts/{f}.woff2" as="font" type="font/woff2" crossorigin>' for f in fonts]
    lines += [
        '<link rel="stylesheet" href="/assets/fonts/fonts.css">',
        f'<link rel="stylesheet" href="/styles.css?v={version(SRC / "styles.css")}">',
    ]
    ld = structured(lang, page)
    if ld:
        lines.append('<script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False) + '</script>')
    return '\n'.join(lines)


def structured(lang, page):
    author = {'@type': 'Person', 'name': 'Nikolay Bulenkov' if lang == 'en' else 'Николай Владимирович Буленков',
              'url': SITE + url(lang, 'home'), 'sameAs': ['https://t.me/DCL832']}
    if page == 'home':
        return [{'@context': 'https://schema.org', '@type': 'WebSite', 'name': 'Kaizen Blue Ocean',
                 'url': SITE + url(lang, 'home'), 'inLanguage': lang, 'author': author}]
    if page == 'love':
        en = lang == 'en'
        return [{'@context': 'https://schema.org', '@type': 'Book',
                 'name': 'The Flow of Love: An Owner’s Manual' if en else 'Поток любви. Инструкция по эксплуатации',
                 'author': author, 'inLanguage': lang, 'bookFormat': 'https://schema.org/EBook',
                 'numberOfPages': 95 if en else 89, 'isAccessibleForFree': True,
                 'url': SITE + ('/files/the-flow-of-love.pdf' if en else '/files/potok-lyubvi.pdf'),
                 'image': SITE + ('/assets/img/book-en.webp' if en else '/assets/img/book.webp')},
                {'@context': 'https://schema.org', '@type': 'Book', 'name': 'Время по любви',
                 'genre': 'Повесть', 'inLanguage': 'ru', 'numberOfPages': 35, 'isAccessibleForFree': True,
                 'bookFormat': 'https://schema.org/EBook', 'url': SITE + '/files/vremya-po-lyubvi.pdf'}]
    if page == 'time':
        en = lang == 'en'
        return [{'@context': 'https://schema.org', '@type': 'Dataset',
                 'name': 'Love, money and time on the world map' if en else 'Любовь, деньги и время на карте мира',
                 'description': META[(lang, 'time')][1], 'url': SITE + url(lang, 'time'), 'inLanguage': lang,
                 'creator': author, 'isAccessibleForFree': True,
                 'isBasedOn': ['https://v-dem.net/', 'https://pip.worldbank.org/', 'https://www.worldbank.org/en/publication/globalfindex',
                               'https://unstats.un.org/sdgs/dataportal', 'https://ourworldindata.org/', 'https://ifr.org/',
                               'https://www.naturalearthdata.com/'],
                 'distribution': {'@type': 'DataDownload', 'encodingFormat': 'application/json',
                                  'contentUrl': SITE + '/assets/map/world.json'}}]
    return None


def lang_switch(lang, page):
    items = []
    for code in LANGS:
        label = code.upper()
        if code == lang:
            items.append(f'<span aria-current="true" lang="{code}">{label}</span>')
        else:
            items.append(f'<a href="{url(code, page)}" hreflang="{code}" lang="{code}">{label}</a>')
    name = 'Language · Язык'
    return f'<div class="lang" role="group" aria-label="{name}">\n    ' + '\n    '.join(items) + '\n  </div>'


def anchors(source):
    """Якорь → страница, где он стоит. Ссылка #vote с главной ведёт на /utopia/#vote."""
    found = {}
    main = source.split('<main>', 1)[1].split('</main>', 1)[0]
    parts = re.split(r'data-view="(\w+)"', main)
    for view, chunk in zip(parts[1::2], parts[2::2]):
        for name in re.findall(r'\sid="([\w-]+)"', chunk):
            found.setdefault(name, view)
    return found


def render(source, lang, page):
    """Одна страница на одном языке. page='404' — страница «не найдено»."""
    doc = source
    # <head>: свои заголовок, описание, превью; шрифты — с сайта.
    doc, n = re.subn(r'<title>.*?<link rel="stylesheet" href="styles\.css">', lambda m: head(lang, 'home' if page == '404' else page),
                     doc, count=1, flags=re.S)
    assert n == 1
    doc, n = re.subn(r'<div class="lang" role="group".*?</div>', lambda m: lang_switch(lang, 'home' if page == '404' else page),
                     doc, count=1, flags=re.S)
    assert n == 1
    tokens = TOKEN.split(doc)
    tokens = drop(tokens, lambda t: attr(t, 'data-l') in (None, lang))
    tokens = drop(tokens, lambda t: attr(t, 'data-view') in (None, page))
    prefix = LANGS[lang]
    elsewhere = anchors(source)
    out = []
    for tok in tokens:
        if is_start(tok):
            name = tag_name(tok)
            tok = del_attr(tok, 'data-l')
            if attr(tok, 'data-view') is not None:
                tok = del_attr(del_attr(tok, 'hidden'), 'data-view')
            alt = attr(tok, f'data-alt-{lang}')
            if alt is not None:
                tok = set_attr(tok, 'alt', alt)
            label = attr(tok, f'data-label-{lang}')
            if label is not None:
                tok = set_attr(tok, 'aria-label', label)
            for key in ('data-alt-ru', 'data-alt-en', 'data-label-ru', 'data-label-en'):
                tok = del_attr(tok, key)
            href = attr(tok, 'href')
            if href is not None:
                if href in ('#top', '#'):
                    tok = set_attr(tok, 'href', prefix)
                elif href[1:] in PAGES and href.startswith('#'):
                    tok = set_attr(tok, 'href', url(lang, href[1:]))
                elif href.startswith('#') and elsewhere.get(href[1:], page) != page:
                    tok = set_attr(tok, 'href', url(lang, elsewhere[href[1:]]) + href)
                elif html.unescape(href) in BOOKS:
                    # Книга скачивается сразу, с понятным именем файла.
                    file = BOOKS[html.unescape(href)][1]
                    tok = set_attr(tok, 'href', file)
                    tok = set_attr(tok, 'download', DOWNLOAD_NAMES[file])
                    tok = del_attr(del_attr(tok, 'target'), 'rel')
                elif href == 'styles.css' or href.startswith('assets/'):
                    tok = set_attr(tok, 'href', '/' + href)
            if attr(tok, 'data-nav') is not None:
                if attr(tok, 'data-nav') == page:
                    tok = set_attr(tok, 'aria-current', 'page')
                tok = del_attr(tok, 'data-nav')
            src = attr(tok, 'src')
            if src is not None and src.startswith('assets/'):
                tok = set_attr(tok, 'src', '/' + src)
            if src == 'app.js':
                tok = set_attr(tok, 'src', f'/app.js?v={version(SRC / "app.js")}')
            if name == 'html':
                tok = set_attr(tok, 'lang', lang)
            if name == 'body':
                tok = set_attr(tok, 'data-page', 'home' if page == '404' else page)
        out.append(tok)
    doc = ''.join(out)
    if page == 'love':
        doc = re.sub(r'<!-- love:lessons -->.*?<!-- /love:lessons -->',
                     lambda _: love_lessons.main_section(lang, SITE), doc, count=1, flags=re.S)
    if page == 'utopia':
        doc = fill_countries(doc, lang)
    if page == '404':
        doc = re.sub(r'<main>.*?</main>', lambda m: not_found(), doc, count=1, flags=re.S)
        doc = doc.replace('<meta name="description"', '<meta name="robots" content="noindex">\n<meta name="description"', 1)
        doc = re.sub(r'<title>.*?</title>', '<title>Page not found · Страница не найдена — Kaizen Blue Ocean</title>', doc, count=1)
        doc = re.sub(r'<script type="module"[^>]*></script>\n?', '', doc)
    leftovers = re.findall(r'data-l=|data-view=|data-alt-|data-label-|fonts\.googleapis|raw\.githubusercontent', doc)
    assert not leftovers, (lang, page, leftovers[:5])
    return re.sub(r'\n{3,}', '\n\n', doc)


def not_found():
    return '''<main>
<section class="page-hero">
  <div class="page-hero__text">
    <p class="label">404</p>
    <h1>Page not found</h1>
    <p class="lead">The link may be old or mistyped. Start from the home page.</p>
    <p class="lead" lang="ru">Страница не найдена. Возможно, ссылка устарела или в ней опечатка.</p>
    <div class="actions">
      <a class="btn btn--money btn--lg" href="/">Home</a>
      <a class="btn btn--ghost btn--lg" href="/ru/" lang="ru">Главная</a>
    </div>
  </div>
</section>
</main>'''


# ── утопия: список стран для голоса ─────────────────
def fill_countries(doc, lang):
    """Вписывает в форму голоса страны из данных карты, по алфавиту языка страницы."""
    world = json.loads((SRC / 'assets' / 'map' / 'world.json').read_text(encoding='utf-8'))['c']
    key = lambda code: world[code][lang].lower().replace('ё', 'е')
    options = ''.join(f'<option value="{code}">{html.escape(world[code][lang])}</option>' for code in sorted(world, key=key))
    doc, n = re.subn(r'<!-- utopia:countries -->', lambda m: options, doc, count=1)
    assert n == 1
    return doc


def redirect(lang, target):
    """Страница-переход со старого адреса: поисковикам — canonical, людям — ссылка."""
    to = SITE + url(lang, target)
    return f'''<!doctype html>
<html lang="{lang}"><head><meta charset="utf-8"><title>Kaizen Blue Ocean</title>
<meta name="robots" content="noindex"><link rel="canonical" href="{to}">
<meta http-equiv="refresh" content="0; url={to}"></head>
<body><p><a href="{to}">{to}</a></p></body></html>
'''


# ── служебные файлы ──────────────────────────────────
def sitemap():
    rows = ['<?xml version="1.0" encoding="UTF-8"?>',
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">']
    for lang in LANGS:
        for page in PAGES:
            rows.append('  <url>')
            rows.append(f'    <loc>{SITE + url(lang, page)}</loc>')
            for alt in LANGS:
                rows.append(f'    <xhtml:link rel="alternate" hreflang="{alt}" href="{SITE + url(alt, page)}"/>')
            rows.append(f'    <xhtml:link rel="alternate" hreflang="x-default" href="{SITE + url("en", page)}"/>')
            rows.append('  </url>')
    for lang in LANGS:
        for key in love_lessons.PROGRAM:
            rows.append(f"  <url><loc>{SITE}{url(lang, 'love')}{key}/</loc></url>")
    rows.append('</urlset>')
    return '\n'.join(rows) + '\n'


LLMS = f'''# Kaizen Blue Ocean

> Site of Nikolay Bulenkov (Н. В. Буленков), engineer and independent researcher, author of the book
> “The Flow of Love: An Owner's Manual” and of the business game Market Game. Motto: peace begins at home.
> Hypothesis: people destroy themselves, each other and the planet when they lack love and sufficiency.

Two directions: Kaizen (love: continuous improvement in small steps) and Blue Ocean (money: creating new
demand instead of fighting over the same customers). A third principle, lagom, is the measure: just right,
not the maximum. The site is in English (default) and Russian.

## Pages

- [Home]({SITE}/): the planet that heals when both directions are switched on
- [Money]({SITE}/money/): red ocean or blue; Market Game, a team business game; schedule and sign-up at marketgame.club
- [Love]({SITE}/love/): open lessons for adults in Phuket or online and two free books on relationships, nonfiction and fiction
- [Time]({SITE}/time/): a time machine on open data: which era people live in, from the Middle Ages to AI,
  and what lies ahead (6G, AGI, robots, basic income)
- [Utopia]({SITE}/utopia/): a vote, like a petition, for a place that does not exist yet: robots and AI do the
  work, everyone has a high income (the idea Elon Musk promotes; Musk is not involved), one principle between
  people, DCL (want · agree · allowed). Free; no payments are promised. The DCL app at https://dcl832.click/
  is the part that already works.
- Russian: [Главная]({SITE}/ru/), [Деньги]({SITE}/ru/money/), [Любовь]({SITE}/ru/love/), [Время]({SITE}/ru/time/),
  [Утопия]({SITE}/ru/utopia/)

The Money, Love and Time pages share a world map with three tabs: love (freedom, V-Dem civil liberties index),
money (daily income of the poorest 10%, World Bank) and time (the era people live in). Data:
[world.json]({SITE}/assets/map/world.json).

## Books

- [Время по любви, novella, PDF, Russian, 35 pages]({SITE}/files/vremya-po-lyubvi.pdf)
- [The Flow of Love: An Owner's Manual, PDF, English, 95 pages]({SITE}/files/the-flow-of-love.pdf)
- [Поток любви. Инструкция по эксплуатации, PDF, Russian, 89 pages]({SITE}/files/potok-lyubvi.pdf)

## Contacts

- Telegram channel: https://t.me/DCL832
- Telegram: https://t.me/Nickbv
- WhatsApp: https://wa.me/66823204796
- LINE ID: 62803839
- Market Game: https://marketgame.club/
'''


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir()
    source = (SRC / 'index.html').read_text(encoding='utf-8')
    for lang in LANGS:
        for page in PAGES:
            path = OUT / url(lang, page).lstrip('/') / 'index.html'
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(render(source, lang, page), encoding='utf-8')
    for lang in LANGS:
        for key in love_lessons.PROGRAM:
            path = OUT / url(lang, 'love').strip('/') / key / 'index.html'
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(love_lessons.invitation(key, lang, SITE), encoding='utf-8')
    (OUT / '404.html').write_text(render(source, 'en', '404'), encoding='utf-8')

    for name in ('styles.css', 'app.js', 'planet.js', 'atlas.js', 'utopia.js', 'lessons.js'):
        shutil.copy2(SRC / name, OUT / name)
    shutil.copytree(SRC / 'vendor', OUT / 'vendor')
    shutil.copytree(SRC / 'assets', OUT / 'assets')
    shutil.copy2(SRC / 'assets' / 'icons' / 'favicon.ico', OUT / 'favicon.ico')
    (OUT / 'files').mkdir()
    for file, published in BOOKS.values():
        shutil.copy2(ROOT / 'materials' / file, OUT / published.lstrip('/'))
    for lang in LANGS:
        for old, target in REDIRECTS.items():
            path = OUT / (LANGS[lang] + old).lstrip('/') / 'index.html'
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(redirect(lang, target), encoding='utf-8')

    (OUT / 'CNAME').write_text(DOMAIN + '\n')
    (OUT / 'robots.txt').write_text(f'User-agent: *\nAllow: /\n\nSitemap: {SITE}/sitemap.xml\n')
    (OUT / 'sitemap.xml').write_text(sitemap())
    (OUT / 'llms.txt').write_text(LLMS)

    files = [p for p in OUT.rglob('*') if p.is_file()]
    size = sum(p.stat().st_size for p in files)
    print(f'_site: {len(files)} файлов, {size / 1e6:.1f} МБ')


if __name__ == '__main__':
    main()

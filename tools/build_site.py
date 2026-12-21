#!/usr/bin/env python3
"""Собирает сайт из src/ в _site/ — то, что публикует GitHub Pages.

src/index.html — один файл на все страницы: так его удобно править и показывать
как прототип. Здесь из него получаются отдельные страницы, у каждой свой адрес.
Сайт пока только на русском:

  /            /love/            /money/            /future/

Плюс книги в /files/, 404, sitemap.xml, robots.txt, llms.txt и CNAME.
Шрифты и Three.js лежат на самом сайте. Внешний запрос один — когнитивный
паспорт: его принимает скрипт Google Таблицы автора.

Старые адреса ведут на новые: английские страницы и /ru/… — на те же страницы
по-русски, снятые разделы (Время, Утопия, Идеи, уроки любви) — на главную
или на «Любовь». Прежняя версия сайта — в archive/site-v2/.

Фильм «Инженерия отношений»: пока в src/assets/film/ нет MP4, на странице
стоит кадр-заглушка; положите файл — и сборка покажет плеер.

Запуск:  python3 tools/build_site.py      (нужен только Python 3.9+)
"""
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

PAGES = {'home': '', 'love': 'love/', 'money': 'money/', 'future': 'future/'}
FILM = SRC / 'assets' / 'film' / 'inzheneriya-otnosheniy.mp4'
FILM_VTT = FILM.with_suffix('.ru.vtt')

# Старый адрес → страница, куда он теперь ведёт.
REDIRECTS = {
    'ru/': 'home', 'ru/love/': 'love', 'ru/money/': 'money',
    'time/': 'home', 'ru/time/': 'home',
    'utopia/': 'home', 'ru/utopia/': 'home',
    'ideas/': 'home', 'ru/ideas/': 'home',
}
# Приглашения на уроки любви жили по адресам /love/<тема>/ и /ru/love/<тема>/.
LESSONS = SRC / 'assets' / 'lessons' / 'program.json'
if LESSONS.exists():
    for key in json.loads(LESSONS.read_text(encoding='utf-8')):
        if re.fullmatch(r'[a-z0-9-]+', key):
            REDIRECTS[f'love/{key}/'] = 'love'
            REDIRECTS[f'ru/love/{key}/'] = 'love'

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
    'home': ('Kaizen Blue Ocean — Любовь или деньги?',
             'Две двери: любовь и деньги. За первой — фильм «Инженерия отношений», когнитивный паспорт и книги. '
             'За второй — ИИ-автоматизация бизнеса.'),
    'love': ('Любовь: фильм «Инженерия отношений» и когнитивный паспорт — Kaizen Blue Ocean',
             'Почему с одним человеком мы понимаем друг друга с полуслова, а с другим спотыкаемся о простое? '
             'Фильм о датчиках, режимах и шести ориентациях, когнитивный паспорт, проверка совместимости с партнёром или другом и бесплатные книги.'),
    'money': ('Деньги: бизнес, который работает сам — Kaizen Blue Ocean',
              'В ближайшие 5–10 лет работу линейных сотрудников возьмёт на себя ИИ, а деньгами будут заниматься '
              'предприниматели. Хотите быть среди них — начните с ИИ-автоматизации на marketgame.biz.'),
    'future': ('Житель будущего: ваш город в 2126 году — Kaizen Blue Ocean',
               '45 360 вариантов жизни, у каждого города свои законы, а выйти можно в любой момент. Найдите свой город '
               'на планете по шести ориентациям, посмотрите, сколько вам стоит жизнь сегодня и в 2126 году, и поделитесь карточкой.'),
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


def url(page):
    return '/' + PAGES[page]


def version(path):
    return hashlib.sha1(path.read_bytes()).hexdigest()[:8]


# ── страница ─────────────────────────────────────────
def head(page):
    title, desc = META[page]
    canonical = SITE + url(page)
    e = html.escape
    lines = [
        f'<title>{e(title)}</title>',
        f'<meta name="description" content="{e(desc)}">',
        f'<link rel="canonical" href="{canonical}">',
        '<meta name="theme-color" content="#071519">',
        '<link rel="icon" href="/favicon.ico" sizes="32x32">',
        '<link rel="icon" href="/assets/icons/favicon.svg" type="image/svg+xml">',
        '<link rel="apple-touch-icon" href="/assets/icons/apple-touch-icon.png">',
        '<meta property="og:type" content="website">',
        '<meta property="og:site_name" content="Kaizen Blue Ocean">',
        f'<meta property="og:title" content="{e(title.split(" — ")[0])}">',
        f'<meta property="og:description" content="{e(desc)}">',
        f'<meta property="og:url" content="{canonical}">',
        f'<meta property="og:image" content="{SITE}/assets/og/{page}.jpg">',
        '<meta property="og:image:width" content="1200">',
        '<meta property="og:image:height" content="630">',
        '<meta property="og:locale" content="ru_RU">',
        '<meta name="twitter:card" content="summary_large_image">',
        '<link rel="preload" href="/assets/fonts/onest-cyrillic.woff2" as="font" type="font/woff2" crossorigin>',
        '<link rel="stylesheet" href="/assets/fonts/fonts.css">',
        f'<link rel="stylesheet" href="/styles.css?v={version(SRC / "styles.css")}">',
    ]
    ld = structured(page)
    if ld:
        lines.append('<script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False) + '</script>')
    return '\n'.join(lines)


def structured(page):
    author = {'@type': 'Person', 'name': 'Николай Владимирович Буленков', 'url': SITE + '/', 'sameAs': ['https://t.me/DCL832']}
    if page == 'home':
        return [{'@context': 'https://schema.org', '@type': 'WebSite', 'name': 'Kaizen Blue Ocean',
                 'url': SITE + '/', 'inLanguage': 'ru', 'author': author}]
    if page == 'love':
        items = [{'@context': 'https://schema.org', '@type': 'Book', 'name': 'Поток любви. Инструкция по эксплуатации',
                  'author': author, 'inLanguage': 'ru', 'bookFormat': 'https://schema.org/EBook',
                  'numberOfPages': 89, 'isAccessibleForFree': True,
                  'url': SITE + '/files/potok-lyubvi.pdf', 'image': SITE + '/assets/img/book.webp'},
                 {'@context': 'https://schema.org', '@type': 'Book', 'name': 'Время по любви', 'author': author,
                  'genre': 'Повесть', 'inLanguage': 'ru', 'numberOfPages': 35, 'isAccessibleForFree': True,
                  'bookFormat': 'https://schema.org/EBook', 'url': SITE + '/files/vremya-po-lyubvi.pdf'}]
        if FILM.exists():
            items.append({'@context': 'https://schema.org', '@type': 'VideoObject', 'name': 'Инженерия отношений',
                          'description': META['love'][1], 'inLanguage': 'ru', 'creator': author,
                          'thumbnailUrl': SITE + '/assets/film/poster.webp', 'contentUrl': SITE + '/assets/film/' + FILM.name,
                          'uploadDate': '2026-12-18', 'duration': 'PT8M54S'})
        return items
    return None


def anchors(source):
    """Якорь → страница, где он стоит. Ссылка #doors со страницы «Любовь» ведёт на /#doors."""
    found = {}
    main = source.split('<main>', 1)[1].split('</main>', 1)[0]
    parts = re.split(r'data-view="(\w+)"', main)
    for view, chunk in zip(parts[1::2], parts[2::2]):
        for name in re.findall(r'\sid="([\w-]+)"', chunk):
            found.setdefault(name, view)
    return found


def film(doc):
    """Есть MP4 — показываем плеер, нет — кадр с подписью «скоро»."""
    if FILM.exists():
        doc = re.sub(r'<!-- film:soon -->.*?<!-- /film:soon -->', '', doc, count=1, flags=re.S)
        track = ''
        if FILM_VTT.exists():
            track = f'\n          <track kind="subtitles" srclang="ru" label="Русские субтитры" src="/assets/film/{FILM_VTT.name}">'
        doc = re.sub(r'(<video[^>]*?) hidden(>)', r'\1\2', doc, count=1)
        doc = doc.replace('type="video/mp4">', 'type="video/mp4">' + track, 1)
    else:
        doc = re.sub(r'<!-- film:video -->.*?<!-- /film:video -->', '', doc, count=1, flags=re.S)
    return re.sub(r'\s*<!-- /?film:\w+ -->', '', doc)


def render(source, page):
    """Одна страница. page='404' — страница «не найдено»."""
    doc = source
    doc, n = re.subn(r'<title>.*?<link rel="stylesheet" href="styles\.css">', lambda m: head('home' if page == '404' else page),
                     doc, count=1, flags=re.S)
    assert n == 1
    tokens = TOKEN.split(doc)
    tokens = drop(tokens, lambda t: attr(t, 'data-l') in (None, 'ru'))
    tokens = drop(tokens, lambda t: attr(t, 'data-view') in (None, page))
    elsewhere = anchors(source)
    out = []
    for tok in tokens:
        if is_start(tok):
            name = tag_name(tok)
            tok = del_attr(tok, 'data-l')
            if attr(tok, 'data-view') is not None:
                tok = del_attr(del_attr(tok, 'hidden'), 'data-view')
            href = attr(tok, 'href')
            if href is not None:
                if href in ('#top', '#'):
                    tok = set_attr(tok, 'href', '/')
                elif href[1:] in PAGES and href.startswith('#'):
                    tok = set_attr(tok, 'href', url(href[1:]))
                elif href.startswith('#') and elsewhere.get(href[1:], page) != page:
                    target = elsewhere[href[1:]]
                    tok = set_attr(tok, 'href', url(target) + ('' if href == '#doors' else href))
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
            for key in ('src', 'poster'):
                value = attr(tok, key)
                if value is not None and value.startswith('assets/'):
                    tok = set_attr(tok, key, '/' + value)
            if attr(tok, 'src') == 'app.js':
                tok = set_attr(tok, 'src', f'/app.js?v={version(SRC / "app.js")}')
            if name == 'body':
                tok = set_attr(tok, 'data-page', 'home' if page == '404' else page)
        out.append(tok)
    doc = ''.join(out)
    if page == 'love':
        doc = film(doc)
    if page == '404':
        doc = re.sub(r'<main>.*?</main>', lambda m: not_found(), doc, count=1, flags=re.S)
        doc = doc.replace('<meta name="description"', '<meta name="robots" content="noindex">\n<meta name="description"', 1)
        doc = re.sub(r'<title>.*?</title>', '<title>Страница не найдена — Kaizen Blue Ocean</title>', doc, count=1)
        doc = re.sub(r'<script type="module"[^>]*></script>\n?', '', doc)
    leftovers = re.findall(r'data-l=|data-view=|fonts\.googleapis|raw\.githubusercontent|film:', doc)
    assert not leftovers, (page, leftovers[:5])
    return re.sub(r'\n{3,}', '\n\n', doc)


def not_found():
    return '''<main>
<section class="lost">
  <div class="lost__in">
    <p class="eyebrow eyebrow--lines">404</p>
    <h1>Такой двери здесь нет</h1>
    <p>Возможно, ссылка устарела или в ней опечатка. Вернитесь в зал и выберите одну из двух дверей.</p>
    <a class="btn btn--shine" href="/">К двум дверям</a>
  </div>
</section>
</main>'''


def redirect(target):
    """Страница-переход со старого адреса: поисковикам — canonical, людям — ссылка."""
    to = SITE + url(target)
    return f'''<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><title>Kaizen Blue Ocean</title>
<meta name="robots" content="noindex"><link rel="canonical" href="{to}">
<meta http-equiv="refresh" content="0; url={to}"></head>
<body><p><a href="{to}">{to}</a></p></body></html>
'''


# ── служебные файлы ──────────────────────────────────
def sitemap():
    rows = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    rows += [f'  <url><loc>{SITE + url(page)}</loc></url>' for page in PAGES]
    rows.append('</urlset>')
    return '\n'.join(rows) + '\n'


LLMS = f'''# Kaizen Blue Ocean

> Site of Nikolay Bulenkov (Николай Владимирович Буленков), engineer and independent researcher.
> Motto: peace begins at home. Hypothesis: people destroy themselves, each other and the planet when they
> lack love and money. The site is in Russian.

The home page asks one question: what interests you more right now, love or money? Two doors lead to two pages.
Kaizen stands for love (improving relationships in small daily steps); Blue Ocean stands for money (creating new
value instead of fighting over the same customers, today mainly through AI automation).

## Pages

- [Home]({SITE}/): two doors, and a planet that heals when both love and money are switched on
- [Love]({SITE}/love/): the film “Engineering of relationships” (“Инженерия отношений”, about 9 minutes): five
  senses, three modes (now, memory, imagination), six orientations (climate, personal, household, social, resource,
  worldview), and the DCL code (want · agree · allowed). A cognitive passport: eight senses (sight, sound, touch,
  smell, taste, body in space, interoception, meaning) in three modes (now, memory, imagination), 48 questions, plus
  six orientations; anonymous, collected for a future AI matchmaker. A compatibility check: send a partner or friend
  an invite link with your code and compare passports on an overlaid radar chart (as a couple or as friends; the
  comparison runs in the browser). Two free books.
- [Resident of the future]({SITE}/future/): the Pluribus model. Six orientations give 45,360 ways to live; in 2126 each
  city has its own six laws and everyone may leave at any moment. Pick your orientations (or take them from the passport)
  and see your city on the planet: how many of its laws match you and what share of your day runs on DCL 111 (want ·
  agree · allowed), today versus 2126. A shareable card and link; nothing is sent to the server. "Your own
  civilization": levers for two worlds side by side (one law for everyone on any axis, exit open/as today/closed,
  work/basic income/robots, strictness, Earth or Mars), recomputed in the browser, with who pays for each law.
  "Neighbours": how many passport holders share all six orientations with you (same city), five or four; counts
  only, never below three; introductions only through the author and only if both people want it.
  "The road from here": the steps from today's world to free cities, each on top of the previous ones (rules instead
  of laws, basic income, easier moving, machine dividends, free cities), with how much each step adds for the world
  and for you, what already exists today, and where the road can break.
- [Money]({SITE}/money/): the author's forecast that AI will replace line employees within 5–10 years and money will
  be made by entrepreneurs; a link to Market Game, AI automation for business, at https://marketgame.biz/

## Books

- [Поток любви. Инструкция по эксплуатации, PDF, Russian, 89 pages]({SITE}/files/potok-lyubvi.pdf)
- [The Flow of Love: An Owner's Manual, PDF, English, 95 pages]({SITE}/files/the-flow-of-love.pdf)
- [Время по любви, novella, PDF, Russian, 35 pages]({SITE}/files/vremya-po-lyubvi.pdf)

## Contacts

- Telegram channel: https://t.me/DCL832
- Telegram: https://t.me/Nickbv
- WhatsApp: https://wa.me/66823204796
- LINE ID: 62803839
- DCL app: https://dcl832.click/
'''


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir()
    source = (SRC / 'index.html').read_text(encoding='utf-8')
    for page in PAGES:
        path = OUT / url(page).lstrip('/') / 'index.html'
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(render(source, page), encoding='utf-8')
    (OUT / '404.html').write_text(render(source, '404'), encoding='utf-8')

    for name in ('styles.css', 'app.js', 'planet.js', 'passport.js', 'future.js', 'civ.js', 'civ-worker.js', 'neighbours.js', 'road.js'):
        shutil.copy2(SRC / name, OUT / name)
    shutil.copytree(SRC / 'vendor', OUT / 'vendor')
    shutil.copytree(SRC / 'assets', OUT / 'assets')
    shutil.copy2(SRC / 'assets' / 'icons' / 'favicon.ico', OUT / 'favicon.ico')
    (OUT / 'files').mkdir()
    for file, published in BOOKS.values():
        shutil.copy2(ROOT / 'materials' / file, OUT / published.lstrip('/'))
    for old, target in REDIRECTS.items():
        path = OUT / old / 'index.html'
        assert not path.exists(), old
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(redirect(target), encoding='utf-8')

    (OUT / 'CNAME').write_text(DOMAIN + '\n')
    (OUT / 'robots.txt').write_text(f'User-agent: *\nAllow: /\n\nSitemap: {SITE}/sitemap.xml\n')
    (OUT / 'sitemap.xml').write_text(sitemap())
    (OUT / 'llms.txt').write_text(LLMS)

    files = [p for p in OUT.rglob('*') if p.is_file()]
    size = sum(p.stat().st_size for p in files)
    print(f'_site: {len(files)} файлов, {size / 1e6:.1f} МБ' + ('' if FILM.exists() else ' · фильма пока нет: на «Любви» заглушка'))


if __name__ == '__main__':
    main()

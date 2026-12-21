// Картинки для превью ссылок (1200×630) и иконки сайта.
// Рисует их браузер: те же шрифты, цвета и те же сказочные сцены, что на сайте.
//
// Запуск:  node tools/make_og.cjs [home love money future]
// Без аргументов рисует все превью и иконки; с аргументами — только эти превью.
// Нужен Playwright с Chromium (npm i -g playwright). Результат — в src/assets/og/
// и src/assets/icons/; его кладём в репозиторий, сборке сайта Node не нужен.

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

let chromium;
try { ({ chromium } = require('playwright')); } catch (e) {
  ({ chromium } = require(execSync('npm root -g').toString().trim() + '/playwright'));
}

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const ORIGIN = 'https://kbo.local';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg',
  '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };

const TEXT = {
  home: { scene: 'hall', eyebrow: 'Две двери', title: 'Любовь или деньги?',
          sub: 'Что вам сейчас интереснее? За каждой дверью — свой&nbsp;мир.' },
  love: { scene: 'love', eyebrow: 'За первой дверью', title: 'Любовь',
          sub: 'Фильм «Инженерия отношений», когнитивный паспорт и&nbsp;книги.' },
  money: { scene: 'money', eyebrow: 'За второй дверью', title: 'Деньги',
           sub: 'ИИ берёт на себя работу. Деньги — у&nbsp;предпринимателей. Ваша ниша ещё&nbsp;свободна.' },
  // Своей сцены нет: фон — снимок планеты с городами с самой страницы (globeShot).
  future: { scene: null, eyebrow: 'Житель будущего · 2126', title: 'Найдите свой город',
            sub: '45&nbsp;360 вариантов жизни. У&nbsp;каждого города свои законы, а&nbsp;выйти можно в&nbsp;любой&nbsp;момент.' },
};

// Планета с городами будущего — со страницы /future/ (прототип src/index.html#future).
async function globeShot(ctx) {
  const tab = await ctx.newPage();
  await tab.setViewportSize({ width: 1400, height: 900 });
  await tab.goto(ORIGIN + '/index.html#future');
  await tab.waitForSelector('.fut.is-live', { timeout: 120000 });
  await tab.addStyleTag({ content: '.fut__pins, .fut__hint { display: none !important; }' });
  await tab.waitForTimeout(2500);
  const box = await tab.locator('#fut-slot').boundingBox();
  const pad = box.width * 0.08;
  const buf = await tab.screenshot({ clip: { x: box.x - pad, y: box.y - pad, width: box.width + pad * 2, height: box.height + pad * 2 } });
  await tab.close();
  return 'data:image/png;base64,' + buf.toString('base64');
}

function page(kind, globe) {
  const t = TEXT[kind];
  const glow = { home: '#e6c585', love: '#6cf5df', money: '#ffd171', future: '#6cf5df' }[kind];
  const bg = t.scene ? `url('/assets/scenes/${t.scene}.webp') ${kind === 'home' ? '50% 42%' : '62% 50%'} / cover no-repeat`
    : 'radial-gradient(70% 90% at 76% 50%, #123139 0%, #0b2025 45%, #071519 80%)';
  return `<!doctype html><html lang="ru"><head><meta charset="utf-8">
<link rel="stylesheet" href="/assets/fonts/fonts.css">
<style>
  html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
  body { background: #071519 ${bg};
         color: #fff1d2; font-family: Onest, system-ui, sans-serif; position: relative; }
  body::before { content: ''; position: absolute; inset: 0;
    background: linear-gradient(90deg, rgba(5,16,20,.94) 0%, rgba(5,16,20,.82) 38%, rgba(5,16,20,.2) 72%, rgba(5,16,20,.05) 100%),
                linear-gradient(0deg, rgba(5,16,20,.55), transparent 40%); }
  body::after { content: ''; position: absolute; inset: 22px; border: 1px solid rgba(230,197,133,.45); border-radius: 6px; }
  .copy { position: absolute; left: 84px; top: 0; bottom: 0; width: ${kind === 'home' ? 520 : 560}px; z-index: 1;
          display: flex; flex-direction: column; justify-content: center; gap: 22px; }
  .brand { display: flex; align-items: center; gap: 12px; font: 600 16px/1 Unbounded, sans-serif;
           letter-spacing: .16em; text-transform: uppercase; color: #e6c585; }
  .brand svg { width: 30px; height: 30px; }
  .eyebrow { display: flex; align-items: center; gap: 14px; font: 500 17px/1 Onest, sans-serif;
             letter-spacing: .28em; text-transform: uppercase; color: ${glow}; }
  .eyebrow::before { content: ''; width: 44px; height: 1px; background: currentColor; }
  h1 { margin: 0; font: 400 ${kind === 'home' ? 72 : 96}px/1.02 Georgia, 'Times New Roman', serif; letter-spacing: -.01em;
       text-shadow: 0 0 38px ${glow}55; }
  p { margin: 0; font-size: 26px; line-height: 1.4; color: rgba(255,241,210,.86); }
  .doors { position: absolute; right: 86px; top: 64px; bottom: 64px; display: flex; gap: 34px; z-index: 1; }
  .door { width: 214px; display: flex; flex-direction: column; align-items: center; gap: 16px; }
  .door i { flex: 1; width: 100%; border-radius: 107px 107px 8px 8px; border: 2px solid #e6c585;
            background: center / cover no-repeat; box-shadow: 0 0 0 7px rgba(7,21,25,.7), 0 0 0 8px rgba(230,197,133,.5), 0 0 60px var(--g); }
  .door span { font: 400 34px/1 Georgia, serif; color: var(--g); text-shadow: 0 0 22px var(--g); }
  .globe { position: absolute; right: 10px; top: 50%; width: 690px; height: 690px; margin-top: -345px;
           -webkit-mask-image: radial-gradient(closest-side, #000 84%, transparent 100%); mask-image: radial-gradient(closest-side, #000 84%, transparent 100%); }
</style></head><body>
${globe ? `<img class="globe" src="${globe}" alt="">` : ''}
${kind === 'home' ? `<div class="doors">
  <div class="door" style="--g:#6cf5df"><i style="background-image:url('/assets/scenes/love-900.webp')"></i><span>Любовь</span></div>
  <div class="door" style="--g:#ffd171"><i style="background-image:url('/assets/scenes/money-900.webp')"></i><span>Деньги</span></div>
</div>` : ''}
<div class="copy">
  <div class="brand"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7.2" fill="#0b78bf"/><path d="M12 4.8a7.2 7.2 0 0 1 0 14.4z" fill="#1e8449"/><ellipse cx="12" cy="12" rx="11" ry="3.6" fill="none" stroke="#e0a635" stroke-width="1.6" transform="rotate(-18 12 12)"/></svg>Kaizen Blue Ocean</div>
  <div class="eyebrow">${t.eyebrow}</div>
  <h1>${t.title}</h1>
  <p>${t.sub}</p>
</div>
<script>Promise.all([document.fonts.ready, new Promise((r) => { const i = new Image(); i.onload = i.onerror = r; i.src = ${t.scene ? `'/assets/scenes/${t.scene}.webp'` : "document.querySelector('.globe').src"}; })])
  .then(() => { document.title = 'ready'; });</script>
</body></html>`;
}

(async () => {
  // SwiftShader — чтобы планета «Жителя будущего» рисовалась и без видеокарты.
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  const pages = {};
  await ctx.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== ORIGIN) return route.abort();
    if (pages[u.pathname]) return route.fulfill({ status: 200, contentType: 'text/html', body: pages[u.pathname] });
    const file = path.join(SRC, decodeURIComponent(u.pathname));
    if (!file.startsWith(SRC) || !fs.existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({ status: 200, body: fs.readFileSync(file), contentType: TYPES[path.extname(file)] || 'application/octet-stream' });
  });
  const tab = await ctx.newPage();
  tab.on('pageerror', (e) => console.error('pageerror', e.message));
  const only = process.argv.slice(2);
  for (const kind of Object.keys(TEXT)) {
    if (only.length && !only.includes(kind)) continue;
    const p = `/og-${kind}.html`;
    pages[p] = page(kind, TEXT[kind].scene ? null : await globeShot(ctx));
    await tab.goto(ORIGIN + p);
    await tab.waitForFunction(() => document.title === 'ready', null, { timeout: 120000 });
    await tab.waitForTimeout(300);
    const out = path.join(SRC, 'assets', 'og', `${kind}.jpg`);
    await tab.screenshot({ path: out, type: 'jpeg', quality: 86 });
    console.log('og', path.relative(ROOT, out));
  }
  if (only.length) { await browser.close(); return; }
  // Иконки: 180 px для iOS (на светлом фоне) и 32/16 px — для favicon.ico.
  pages['/icon.html'] = `<!doctype html><html><head><style>html,body{margin:0;background:#f7fafc}
    img{display:block;width:140px;height:140px;margin:20px}</style></head>
    <body><img src="/assets/icons/favicon.svg"></body></html>`;
  await tab.setViewportSize({ width: 180, height: 180 });
  await tab.goto(ORIGIN + '/icon.html');
  await tab.waitForTimeout(300);
  await tab.screenshot({ path: path.join(SRC, 'assets', 'icons', 'apple-touch-icon.png') });
  pages['/icon-small.html'] = `<!doctype html><html><head><style>html,body{margin:0;background:transparent}
    img{display:block;width:256px;height:256px}</style></head><body><img src="/assets/icons/favicon.svg"></body></html>`;
  await tab.setViewportSize({ width: 256, height: 256 });
  await tab.goto(ORIGIN + '/icon-small.html');
  await tab.waitForTimeout(300);
  await tab.screenshot({ path: path.join(ROOT, '_icon-256.png'), omitBackground: true });
  await browser.close();
  // favicon.ico собирает Python (Pillow), если он есть.
  try {
    execSync(`python3 -c "from PIL import Image; im=Image.open('_icon-256.png'); im.save('src/assets/icons/favicon.ico', sizes=[(16,16),(32,32),(48,48)])"`, { cwd: ROOT });
    console.log('icons: apple-touch-icon.png, favicon.ico');
  } finally {
    fs.rmSync(path.join(ROOT, '_icon-256.png'), { force: true });
  }
})();

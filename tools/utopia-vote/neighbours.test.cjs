// Run with node --test tools/utopia-vote/neighbours.test.cjs. No external services.
// Соседи для «Жителя будущего»: только числа от трёх, себя не считаем, знакомим только с контактом.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function load(rows) {
  const store = new Map();
  const cache = {
    get: (k) => (store.has(k) ? store.get(k) : null),
    put: (k, v) => { store.set(k, v); },
    remove: (k) => { store.delete(k); },
    removeAll: (ks) => ks.forEach((k) => store.delete(k)),
  };
  let data;
  const sheet = {
    getLastRow: () => data.length,
    getRange: (r, c, nr = 1, nc = 1) => ({
      getValues: () => data.slice(r - 1, r - 1 + nr).map((row) => {
        const out = row.slice(c - 1, c - 1 + nc);
        while (out.length < nc) out.push('');
        return out;
      }),
    }),
  };
  const ctx = vm.createContext({
    CacheService: { getScriptCache: () => cache },
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => sheet }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
    console,
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'Code.gs'), 'utf8'), ctx);
  const H = vm.runInContext('PASSPORT_HEADERS', ctx);
  const P = vm.runInContext('PCOL', ctx);
  data = [H.slice()];
  // Строка паспорта: ориентации (номера), контакт, цель, пол, кого ищет.
  rows.forEach(([o, contact = '', goal = '', sex = '', seek = '']) => {
    const r = H.map(() => '');
    r[P.code - 1] = "'" + o;
    r[P.contact - 1] = contact;
    r[P.notify - 1] = !!contact;
    r[P.goal - 1] = goal;
    r[P.sex - 1] = sex;
    r[P.seek - 1] = seek;
    data.push(r);
  });
  return ctx;
}

// 3 1 4 7 2 1 — умеренный, моногамия, партнёрская семья, демократия, наёмный работник, христианство.
const ME = '314721';

test('числа соседей: только от трёх, себя не считаем', () => {
  const ctx = load([
    [ME, '@a', 'друзей', 'женщина'],
    [ME, '@b', 'друзей', 'мужчина'],
    [ME, '', '', ''],
    [ME, '@c', 'друзей'],
    ['314722', '@d', 'друзей'],      // 5 из 6
    ['314725'],                      // 5 из 6
    ['315722'],                      // 4 из 6
    ['314720'],                      // мировоззрение не указано: 5 из 6
    ['112345'],
  ]);
  const r = ctx.nearStats(ME, false, false);
  assert.equal(r.count, 9);
  assert.equal(r.same, 4);
  assert.equal(r.one, 3);
  assert.equal(r.two, null);          // один человек — не показываем
  assert.equal(r.introSame, 3);
  assert.equal(r.introOne, null);
  const self = ctx.nearStats(ME, true, true);
  assert.equal(self.same, 3);
  assert.equal(self.introSame, null); // 3 − я = 2: меньше трёх
  assert.equal(ctx.nearStats('314701', false, false).error, 'invalid');   // 0 — не вариант
  assert.equal(ctx.nearStats('31472', false, false).error, 'invalid');
  assert.doesNotMatch(JSON.stringify(r), /@/);
});

test('знакомство: соседи с контактом и общей целью', () => {
  const ctx = load([
    [ME, '@me', 'отношения и друзей', 'женщина', 'мужчину'],
    [ME, '@m1', 'отношения', 'мужчина', 'женщину'],      // пара
    ['314722', '@f1', 'друзей', 'женщина'],               // друзья, 5 из 6
    [ME, '@w', 'отношения', 'женщина', 'мужчину'],        // ищут не друг друга
    [ME, '', 'друзей'],                                   // без контакта
    ['315722', '@far', 'друзей'],                         // 4 из 6 — не сосед
    [ME, '@x', '', ''],                                   // цель не указана
    [ME, '@y', 'отношения', '', ''],                      // не сказал(а), кого ищет
  ]);
  const n = ctx.introNeighbours(2);
  assert.deepEqual(JSON.parse(JSON.stringify(n.map((x) => [x.row, x.m, x.why]))), [
    [3, 6, 'пара'],
    [8, 6, 'цель не указана — спросите'],
    [9, 6, 'пара — уточните, кого ищут'],
    [4, 5, 'друзья'],
  ]);
  assert.equal(ctx.introNeighbours(6).length, 0);   // у самого нет контакта
});

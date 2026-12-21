// Фоновый расчёт для «Своей цивилизации» (civ.js): один мир по его правилам.
// Модель — та же копия Pluribus, что и у страницы. Массивы долей и городов уходят
// обратно без копирования (transfer).

import { civilization } from './vendor/pluribus.js';

self.onmessage = ({ data }) => {
  const { id, civ, params } = data;
  try {
    const r = civilization(civ, { params, full: true });
    const transfer = [r.perF.buffer];
    if (r.cityOf) transfer.push(r.cityOf.buffer);
    self.postMessage({ id, r }, transfer);
  } catch (e) {
    self.postMessage({ id, error: String((e && e.message) || e) });
  }
};

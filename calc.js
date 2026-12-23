// Минск, 23.12.2026, https://diy.by/ugolki-zaglushki-soediniteli-dlya-plintusa/
// Только проверенные артикулы. Цена за две детали, для заглушек — Л+П.
const fittingPrices = new Map();
for (const [price, ids, jointPrice = price] of [
  [3.90, '55.229 55.230 55.253 55.251 55.208 55.415 55.267 55.206 55.210 55.007 55.213 55.001 55.252 55.218'],
  [3.69, '55.291 55.216'],
  [6.29, '70.001 70.211 70.291 70.187 70.213 70.186 70.274 70.033 70.221 70.352 70.296 70.265 70.253 70.255 70.294'],
  [7.39, '85.001 85.001-G 85.265 85.253 85.255 85.303 85.294 85.229 85.002 85.210'],
  [6.99, '80.001 80.204 80.220 80.224 80.435 80.421 80.100 80.219 80.424 80.063 80.406 80.401 80.270 80.438 80.437 80.217', 4.99],
  [4.99, '70.01 70.02 70.25'], [5.99, '70.19 70.135'], [3.99, '60.04']
]) {
  for (const id of ids.split(' ')) fittingPrices.set(id, { corners: price, outer: price, joints: jointPrice, caps: jointPrice });
}
const fittingPending = { '80.001': ['joints'], '70.19': ['corners','outer','caps'], '70.135': ['corners'] };

function wallJoints(room, board) {
  const joints = span => Math.max(0, Math.ceil(span / board - 1e-9) - 1);
  if (room.spans) return room.spans.reduce((sum,span)=>sum+joints(span),0);
  if (room.mode==='area') return room.joints;
  const long = Math.max(room.length, room.width), short = Math.min(room.length, room.width);
  // Проёмы распределяем равномерно, сначала по длинной стене.
  let doors = room.doors;
  return [long, long, short, short].reduce((sum, wall) => {
    const n = Math.min(doors, Math.floor(wall / DOOR_WIDTH_M + 1e-9));
    doors -= n;
    return sum + (n + 1) * joints((wall - n * DOOR_WIDTH_M) / (n + 1));
  }, 0);
}

// Расчёт материалов по SPEC, раздел 5.1 D. Только формулы, без интерфейса,
// чтобы их можно было проверить отдельно (tools/test_calc.js).

const DOOR_WIDTH_M = 0.9;   // ширина проёма, который не нужен плинтус
const UNDERLAY_EXTRA = 0.05; // запас подложки 5%
const SKIRTING_EXTRA = 0.05; // запас плинтуса 5%

// Число с запятой или точкой → число (или NaN)
function parseNum(s) {
  const text = String(s).trim().replace(',', '.');
  return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) ? Number(text) : NaN;
}

// Округление денег до копеек
function money(x) {
  return Math.round(x * 100) / 100;
}

/**
 * rooms: [{ length, width, doors, diagonal }]
 * decor: { price_m2, pack_m2 } и, если есть точная раскладка, board_m2, boards_floor, boards_reserve,
 *        sell_by ('pcs' — поштучно, 'pack' — упаковками), pack_pcs
 * underlay: { price, pack_m2 } или null (снята галочка)
 * skirting: { price, length_m, needs_accessories, corner_price, cap_price } или null
 * waste: { straight: 0.07, diagonal: 0.15 }
 */
function calculate(rooms, decor, underlay, skirting, waste) {
  let area = 0, areaWithWaste = 0, skirtingLen = 0, corners = 0, caps = 0;

  for (const r of rooms) {
    const s = r.area ?? r.length * r.width;
    area += s;
    // Ламинат считаем по каждой комнате со своим запасом, потом суммируем
    areaWithWaste += s * (1 + (r.diagonal ? waste.diagonal : waste.straight));
    // Плинтус: периметр минус двери, плюс 5%
    const len = r.run ?? (2 * (r.length + r.width) - DOOR_WIDTH_M * r.doors);
    skirtingLen += Math.max(0, len) * (1 + SKIRTING_EXTRA);
    corners += r.corners ?? 4;          // прямоугольная комната — 4 внутренних угла
    caps += r.caps ?? 2 * r.doors;   // 2 заглушки у каждой двери
  }

  const res = { area, areaWithWaste, lines: [] };

  if (decor.boards_floor) {
    // Точная раскладка: доски на пол + запас на весь заказ; салон продаёт поштучно
    const n = decor.boards_floor + decor.boards_reserve;
    if (decor.sell_by === 'pack' && decor.pack_pcs > 0) {
      const packs = Math.ceil(n / decor.pack_pcs), pcs = packs * decor.pack_pcs;
      res.lines.push({ key: 'laminate', qty: packs, unit: 'уп.', pcs, spare: pcs - n, m2: money(pcs * decor.board_m2), sum: money(pcs * decor.board_m2 * decor.price_m2) });
    } else {
      res.lines.push({ key: 'laminate', qty: n, unit: 'дос.', m2: money(n * decor.board_m2), sum: money(n * decor.board_m2 * decor.price_m2) });
    }
    res.boards = n;
  } else {
    const packs = Math.ceil(areaWithWaste / decor.pack_m2 - 1e-9);
    res.lines.push({ key: 'laminate', qty: packs, unit: 'уп.', m2: money(packs * decor.pack_m2), sum: money(packs * decor.pack_m2 * decor.price_m2) });
  }

  if (underlay) {
    const n = Math.ceil(area * (1 + UNDERLAY_EXTRA) / underlay.pack_m2 - 1e-9);
    res.lines.push({ key: 'underlay', qty: n, unit: 'уп.', sum: money(n * underlay.price) });
  }

  if (skirting && rooms.some(r=>r.mode==='area' && !r.run)) {
    res.missingRun = res.partial = true;
  } else if (skirting) {
    const n = Math.ceil(skirtingLen / skirting.length_m - 1e-9);
    res.lines.push({ key: 'skirting', qty: n, unit: 'шт.', len: money(skirtingLen), sum: money(n * skirting.price) });
    const prices = fittingPrices.get(skirting.id);
    if (skirting.fittings !== false && (prices || skirting.needs_accessories || skirting.fittings)) {
      const auto = { corners, outer: rooms.reduce((s,r)=>s+(r.outer||0),0), joints: rooms.reduce((s,r) => s + wallJoints(r, skirting.length_m), 0), caps };
      res.fittings = [];
      for (const [key, count] of Object.entries(auto)) {
        const qty = skirting.counts?.[key] ?? count;
        const pack = prices ? 2 : 1;
        const price = prices?.[key] ?? skirting.manualPrices?.[key] ?? ({ corners: skirting.corner_price, caps: skirting.cap_price }[key] || null);
        const packs = Math.ceil(qty / pack);
        const row = { key, qty, unit: 'шт.', packs, pack, price, pending: fittingPending[skirting.id]?.includes(key),
          sum: price == null ? null : money(packs * price) };
        res.fittings.push(row);
        if (qty) res.lines.push(row);
      }
      res.missingParts = rooms.some(r=>r.missingParts);
      res.partial = res.missingParts || res.lines.some(l => l.sum == null);
    }
  }

  res.total = money(res.lines.reduce((t, l) => t + (l.sum ?? 0), 0));
  return res;
}

// Короткий номер расчёта, например A-0417
function calcNumber() {
  const letter = 'ABCEHKMPT'[Math.floor(Math.random() * 9)]; // латиница, как в SPEC
  return letter + '-' + String(Math.floor(Math.random() * 10000)).padStart(4, '0');
}

if (typeof module !== 'undefined') module.exports = { calculate, parseNum, calcNumber, money };

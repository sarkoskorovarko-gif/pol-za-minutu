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

// Участок заканчивается у угла или проёма. Все размеры раскроя в мм.
function skirtingSpans(room) {
  if (room.spans) return room.spans;
  const long = Math.max(room.length,room.width), short = Math.min(room.length,room.width);
  let doors = room.doors;
  const spans = [];
  for (const wall of [long,long,short,short]) {
    const n = Math.min(doors,Math.floor(wall/DOOR_WIDTH_M + 1e-9));
    const length = (wall-n*DOOR_WIDTH_M)/(n+1);
    doors -= n;
    if (length>0) for(let i=0;i<=n;i++) spans.push(length);
  }
  return spans;
}

function skirtingPlan(rooms, item, reserve, packPrice) {
  const size = Math.round(item.length_m*1000), kerf = 3, minPiece = 200;
  const spans = rooms.flatMap(skirtingSpans).map(x=>Math.round(x*1000)).filter(x=>x>0);
  const tails = [], full = [];
  for (const [span, length] of spans.entries()) {
    let n = length;
    while (n>=size) {
      if (n>size && n-size<minPiece) {
        tails.push({span,mm:n-minPiece},{span,mm:minPiece});
        n=0;
      } else {
        full.push({span,mm:size});
        n-=size;
      }
    }
    if (n) tails.push({span,mm:n});
  }
  tails.sort((a,b)=>b.mm-a.mm);
  function pack(limit) {
    const boards=full.map(piece=>[piece]), open=[];
    function place(bin,piece) {
      bin.cuts.push(piece);
      bin.free-=piece.mm+kerf;
    }
    for (const piece of tails) {
      const {mm,span}=piece;
      open.sort((a,b)=>a.free-b.free);
      const bin=open.find(b=>b.free>=mm);
      if (bin) { place(bin,piece); continue; }
      // Дополнительный стык только между двумя пригодными остатками.
      const a=open.at(-1), b=open.at(-2);
      if (limit>0 && mm>=2*minPiece && b && b.free>=minPiece && a.free+b.free>=mm) {
        limit--;
        const first=Math.min(a.free,mm-minPiece);
        place(a,{span,mm:first});
        place(b,{span,mm:mm-first});
      } else {
        const next={cuts:[],free:size};
        place(next,piece);
        open.push(next);
        boards.push(next.cuts);
      }
    }
    const joints=boards.reduce((n,cuts)=>n+cuts.length,0)-spans.length;
    const qty=Math.max(reserve,boards.length);
    return {boards,spans,joints,qty,cost:money(qty*item.price+Math.ceil(joints/2)*(packPrice||0))};
  }
  const basic=pack(0);
  if (basic.qty===reserve || packPrice==null) return basic;
  const reuse=pack(basic.qty-reserve);
  return reuse.cost<basic.cost ? reuse : basic;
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
    const reserve = Math.ceil(skirtingLen / skirting.length_m - 1e-9);
    const prices = fittingPrices.get(skirting.id);
    const accessories = skirting.fittings !== false && (prices || skirting.needs_accessories || skirting.fittings);
    // В ранее отправленных сметах сохраняем исходный расчёт и поправки продавца.
    const legacy = skirting.legacy || rooms.some(r=>r.mode==='area');
    const plan = legacy ? null : skirtingPlan(rooms,skirting,reserve,accessories ? prices?.joints : 0);
    const n = plan?.qty ?? reserve;
    res.skPlan = plan;
    res.estimatedDoors = rooms.some(r=>!r.spans && r.mode!=='area' && r.doors);
    res.lines.push({ key:'skirting', qty:n, unit:'шт.', len:money(skirtingLen), sum:money(n*skirting.price) });
    if (accessories) {
      const joints = plan?.joints ?? rooms.reduce((sum,r)=>sum+(r.mode==='area' ? r.joints :
        skirtingSpans(r).reduce((x,v)=>x+Math.max(0,Math.ceil(v/skirting.length_m-1e-9)-1),0)),0);
      const auto = { corners, outer: rooms.reduce((s,r)=>s+(r.outer||0),0), joints, caps };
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

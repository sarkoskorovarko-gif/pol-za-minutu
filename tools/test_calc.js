// Проверка формул на тестовых комнатах. Запуск: node tools/test_calc.js
// Ожидаемые числа посчитаны вручную (расписано в комментариях).
const { calculate } = require('../calc.js');

const decor = { price_m2: 22.66, pack_m2: 1.99 };               // EPL038
const underlay = { price: 15, pack_m2: 10 };                      // ТЕСТ
const skirting = { price: 8.5, length_m: 2.5, needs_accessories: true, corner_price: 1.2, cap_price: 0.9 };
const waste = { straight: 0.07, diagonal: 0.15 };

const tests = [
  {
    // 5×4, 1 дверь, прямо. S=20, с запасом 21.4 → 21.4/1.99=10.75 → 11 уп = 21.89 м² × 22.66 = 496.03
    // подложка 21/10 → 3 уп = 45; плинтус (18−0.9)×1.05=17.955/2.5 → 8 шт = 68
    // уголки 4 = 4.80; заглушки 2 = 1.80. Итого 615.63
    name: 'Гостиная 5×4, прямо',
    rooms: [{ length: 5, width: 4, doors: 1, diagonal: false }],
    expect: { packs: 11, underlay: 3, skirting: 8, corners: 4, caps: 2, total: 615.63 },
  },
  {
    // 4×3.5, 1 дверь, диагональ. S=14 ×1.15=16.1/1.99=8.09 → 9 уп = 17.91 м² × 22.66 = 405.84
    // подложка 14.7/10 → 2 = 30; плинтус (15−0.9)×1.05=14.805/2.5 → минимум 6 по метражу.
    // Без цены стыка сохраняем минимум соединителей: 3 целых и 4 на 1550,1550,1500,1000+1000 мм. Итого 501.94
    name: 'Спальня 4×3,5, по диагонали',
    rooms: [{ length: 4, width: 3.5, doors: 1, diagonal: true }],
    expect: { packs: 9, underlay: 2, skirting: 7, corners: 4, caps: 2, total: 501.94 },
  },
  {
    // 4×3 (1 дверь) + 4×1.5 (2 двери), прямо. S=18 ×1.07=19.26/1.99=9.68 → 10 уп = 19.9 × 22.66 = 450.93
    // подложка 18.9/10 → 2 = 30; плинтус (13.1+9.2)×1.05=23.415/2.5 → 10 = 85
    // уголки 8 = 9.60; заглушки 6 = 5.40. Итого 580.93
    name: 'Две комнаты: 4×3 + коридор 4×1,5',
    rooms: [{ length: 4, width: 3, doors: 1, diagonal: false },
            { length: 4, width: 1.5, doors: 2, diagonal: false }],
    expect: { packs: 10, underlay: 2, skirting: 10, corners: 8, caps: 6, total: 580.93 },
  },
];

let fails = 0;
for (const t of tests) {
  const r = calculate(t.rooms, decor, underlay, skirting, waste);
  const q = k => r.lines.find(l => l.key === k)?.qty;
  const got = { packs: q('laminate'), underlay: q('underlay'), skirting: q('skirting'),
                corners: q('corners'), caps: q('caps'), total: r.total };
  const ok = JSON.stringify(got) === JSON.stringify(t.expect);
  if (!ok) fails++;
  console.log((ok ? 'OK    ' : 'ОШИБКА') + ' ' + t.name + ' → итого ' + r.total + ' руб.');
  if (!ok) console.log('   ждали', t.expect, '\n   вышло', got);
}
const assert = require('node:assert/strict');
const profiles = require('../data/catalog.json').skirting;
const room = {length:5,width:4,doors:1,diagonal:false};
const estimate = (id, opts = {}, rooms = [room]) =>
  calculate(rooms, decor, null, {...profiles.find(x => x.id === id), fittings:true, ...opts}, waste);
const row = (result,key) => result.fittings.find(l => l.key === key);
const basic = estimate('55.001');
assert.equal(row(basic,'joints').qty,4);
assert.equal(row(basic,'caps').packs,1);
assert.equal(row(basic,'corners').sum,7.8);
assert.equal(row(estimate('80.001'),'corners').price,6.99);
assert.equal(row(estimate('80.001'),'joints').price,4.99);
assert.equal(row(estimate('70.291',{counts:{outer:3}}),'outer').sum,12.58);
assert.equal(row(estimate('55.001',{},[room,room]),'joints').qty,8);
assert.equal(row(estimate('55.001',{},[{...room,length:4.4,width:2.2,doors:0}]),'joints').qty,2);
assert.equal(estimate('INTEGRA-10').partial,true);
assert.equal(estimate('INTEGRA-10',{manualPrices:{corners:1,joints:2,caps:3}}).partial,false);
assert.equal(estimate('55.001',{fittings:false}).fittings,undefined);
assert.equal(profiles.filter(x=>!estimate(x.id).partial).length,63);
// Совместная проверка длины, упаковок и возможности нарезать каждую планку.
const square=[{length:3.4,width:3.4,doors:0}];
const auto=estimate('55.001',{},square);
assert.deepEqual([auto.skPlan.qty,auto.skPlan.joints,row(auto,'joints').packs],[7,5,3]);
const old=estimate('55.001',{legacy:true},square);
assert.deepEqual([old.lines[1].qty,row(old,'joints').qty],[7,4]);
assert.equal(estimate('55.001',{price:2},square).skPlan.qty,8);
for (let i=1;i<=360;i++) {
  const rooms=[{length:1+(i*37%1200)/100,width:1+(i*113%900)/100,doors:i%2}];
  if(i%3===0) rooms.push(room);
  const item=profiles[i%profiles.length];
  const result=estimate(item.id,{},rooms);
  const {boards,spans,qty,joints}=result.skPlan;
  const totals=spans.map(()=>0);
  assert(qty>=boards.length);
  assert.equal(boards.flat().length-spans.length,joints);
  assert.equal(row(result,'joints').qty,joints);
  for(const cuts of boards) {
    const used=cuts.reduce((n,c)=>n+c.mm,0)+3*(cuts.length-1);
    assert(used<=Math.round(item.length_m*1000));
    for (const {span,mm} of cuts) {assert(mm>0);totals[span]+=mm;}
  }
  assert.deepEqual(totals,spans);
}
console.log(fails ? `\nОшибок: ${fails}` : '\nВсе расчёты совпали с ручными.');
process.exit(fails ? 1 : 0);

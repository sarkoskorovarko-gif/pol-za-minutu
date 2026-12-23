const assert = require('node:assert/strict');
const plan = require('../room-plan.js');
const {calculate} = require('../calc.js');
const sk = {...require('../data/catalog.json').skirting.find(x=>x.id==='55.001'), fittings:true};
const estimate = rooms => calculate(rooms,{pack_m2:2,price_m2:10},null,sk,{straight:0.07,diagonal:0.15});
const shape = [[0,0],[500,0],[500,300],[300,300],[300,400],[0,400],[0,0]];
for(const points of [shape,shape.slice().reverse()]) {
  const r=plan.measure(points);
  assert.deepEqual([r.area,r.perimeter,r.corners,r.outer],[18,18,5,1]);
}
const data={mode:'draw',points:shape,openings:[[0,10,90]],dir:'long',scheme:'deck'};
const decoded=plan.decode(plan.encode(data).split(','));
assert.deepEqual(plan.numbers(decoded),plan.measure(shape,data.openings));
const r=plan.numbers(decoded);
assert.equal(r.run,17.1);
const result=estimate([r]);
assert.deepEqual(result.fittings.map(f=>f.qty),[5,1,4,2]);
assert.deepEqual(result.fittings.map(f=>f.packs),[3,1,2,1]);
assert.equal(plan.measure(shape,[[0,15,80],[0,50,80]]),null);
assert.equal(plan.measure(shape,[[0,460,80]]),null);
assert.equal(plan.measure(shape.slice(1)),null);
assert.equal(plan.valid([[0,0],[500,0],[500,200],[200,200],[200,-100]]),false);
assert.equal(plan.valid([[0,0],[100,100]]),false);
assert.equal(plan.valid([[0,0],[200,0],[100,0]]),false);
const rectangle=[[0,0],[500,0],[500,400],[0,400],[0,0]];
for (const [offset,expected] of [[205,4],[10,5]]) {
  const m=plan.measure(rectangle,[[0,offset,90]]);
  assert.equal(estimate([m]).fittings.find(x=>x.key==='joints').qty,expected);
}
assert.equal(estimate([{mode:'area',area:18,doors:0,run:0}]).missingRun,true);
assert.equal(estimate([r,{mode:'area',area:10,doors:0,run:12,joints:3,corners:4,outer:0,caps:2}]).area,28);
console.log('Проверены геометрия, стыки, проёмы, ссылки и смешанный расчёт');

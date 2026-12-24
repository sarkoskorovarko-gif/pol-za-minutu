import {mount} from './plan-editor.js?v=103';
import { updateSkirting, changeLight, livingPhoto } from './skirting.js?v=103';
// Главный файл интерфейса. Формулы расчёта — в calc.js. Комната одна — гостиная, готовые картинки по декорам.

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const rub = x => x.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const NAMES = { laminate: 'Ламинат', underlay: 'Подложка', skirting: 'Плинтус',
                corners: 'Внутренние уголки', outer: 'Наружные уголки', joints: 'Соединители', caps: 'Заглушки' };
const COLOR_GROUPS = ['светлый', 'бежевый', 'серый', 'коричневый', 'тёмный'];
const BADGES = { hit: 'Хит', sale: 'Акция', new: 'Новинка' };

// ================= Хранилище (localStorage, всегда в try/catch) =================
const store = {
  get(k, def) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};

// Подложка отключена отдельно от плинтуса.
const UNDERLAY_ENABLED = false;

// Настройки промоутера. При пустом хранилище — значения по умолчанию
const DEFAULTS = {
  pin: null,             // PIN владельца
  pin2: null,            // PIN доверенного лица (выдаёт владелец)
  decors: {},            // id → { off, badge, price }
  order: [],             // порядок id (популярные первыми)
  hideOut: true,         // скрывать то, чего нет в наличии
  defaultDecor: null,
  underlay: null, skirting: null,
  waste: { straight: 7, diagonal: 15 }, // % — только для декоров без размеров доски
  reserve: { straight: 2, diag: 3 },     // запас досок сверху на весь заказ
  sellBy: 'pcs',                         // 'pcs' — поштучно, 'pack' — упаковками
  name: '', phone: '',
};
let S = { ...DEFAULTS, ...store.get('settings', {}) };
const saveSettings = () => { if (!VIEWER) store.set('settings', S); };   // получатель ссылки ничего не меняет в настройках
let LOG = store.get('log', []); // журнал расчётов: { t, n, d, a, s, b }
const saveLog = () => store.set('log', LOG);

// ================= Состояние экрана =================
let catalog = null;
const state = {
  rooms: [{ length: '', width: '', doors: 1, dir: 'auto', scheme: 'auto' }],
  use: { underlay: true, skirting: true, accessories: true },
  decorId: null,
  ul: null, sk: null,  // выбранные подложка и плинтус (по умолчанию — из меню промоутера)
  number: calcNumber(),
  shared: false,       // после отправки следующее изменение получает новый номер
  reserve: null,       // запас досок в этом расчёте (null — из настроек)
  view: 'look',        // картинка раскладки: 'look' — как будет выглядеть, 'plan' — чертёж
  filter: { color: null, cls: null, thick: null, water: false, sale: false, q: '' },
};

// Режим просмотра по ссылке (для покупателя)
const params = new URLSearchParams(location.search);
const VIEWER = params.has('d') || params.has('f');   // получатель ссылки (расчёт или избранное) — только смотрит

// ================= Декоры: видимые, порядок, цены =================
function decorPrice(d) {
  const p = parseNum(S.decors[d.id]?.price);
  return p > 0 ? p : d.price_m2;
}
// Все декоры, которые промоутер не выключил, в его порядке
// Получателю ссылки — только присланные декоры (избранное и/или декор расчёта), а не весь каталог
const SENT = new Set([...(params.get('f') || '').split(','), params.get('d')].filter(Boolean));
function enabledDecors() {
  if (VIEWER && SENT.size) return catalog.decors.filter(d => SENT.has(d.id));
  const list = catalog.decors.filter(d => !S.decors[d.id]?.off && !(S.hideOut && !d.in_stock));
  const pos = id => { const i = S.order.indexOf(id); return i < 0 ? 1e6 + catalog.decors.findIndex(d => d.id === id) : i; };
  return list.sort((a, b) => pos(a.id) - pos(b.id));
}
// С учётом фильтров покупателя
function visibleDecors() {
  const f = state.filter;
  const q = f.q.toLowerCase().replace(/\s+/g, '');                // поиск: часть названия или номера (273, epl273, тоскано)
  return enabledDecors().filter(d => (!q || (d.name + d.id).toLowerCase().replace(/\s+/g, '').includes(q)) &&
    (!f.color || d.color_group === f.color) && (!f.cls || d.class === f.cls) && (!f.thick || d.thickness_mm === f.thick) && (!f.water || d.water_resistant) && (!f.sale || Boolean(d.promotion)));
}
const current = () => catalog.decors.find(d => d.id === state.decorId);

// Светлота/теплота: из каталога; если текстуры ещё нет — примерно по группе цвета
const L_BY_GROUP = { 'светлый': 78, 'бежевый': 66, 'серый': 60, 'коричневый': 45, 'тёмный': 30 };
const lightness = d => d.lightness ?? L_BY_GROUP[d.color_group] ?? 55;
const warmth = d => d.warmth ?? (d.color_group === 'серый' ? 0 : 10);

// ================= Выбор декора =================
function estimateNote(decor) {
  if (!decor.price_date) return '';
  const date = new Date(decor.price_date).toLocaleDateString('ru-RU');
  return 'Предварительный расчёт. Последняя подтверждённая цена магазина — ' + date + '. Уточните цену и наличие.';
}

function pickDecor(id) {
  state.decorId = id;
  const d = current();
  if (!d) return;
  $('#updated').textContent = new Date(d.price_date || catalog.updated).toLocaleDateString('ru-RU');
  photoFloor(d);
  $('#decorName').textContent = d.name;
  $('#decorInfo').textContent = `${d.id} · ${rub(decorPrice(d))} руб/м² · класс ${d.class ?? '—'}`
    + (d.in_stock ? '' : ' · нет в наличии') + (d.texture ? '' : ' · фото декора пока нет');
  $$('#ribbon .tile').forEach(t => t.classList.toggle('on', t.dataset.id === id));
  const strip=$('#ribbon'), active=strip.querySelector('.tile.on');
  if(active&&strip.clientWidth&&!$('#gallery').open){
    const dx=active.getBoundingClientRect().left-strip.getBoundingClientRect().left+(active.offsetWidth-strip.clientWidth)/2;
    strip.scrollBy({left:dx,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
  renderNeighbours();
  syncSliders();
  renderFav();
  changed();
}

// Лента декоров
function renderRibbon() {
  const list = visibleDecors();
  $('#gridCount').textContent=list.length;
  if($('#gallery').open)galleryCount();
  $('#ribbon').innerHTML = list.length ? '' : '<p class="muted small">Нет декоров под этот фильтр</p>';
  for (const d of list) {
    const t = document.createElement('button');
    t.className = 'tile';
    t.dataset.id = d.id;
    const badge = d.promotion || BADGES[S.decors[d.id]?.badge];
    t.innerHTML = `<span class="sw" style="${swatchStyle(d)}"></span>`
      + (badge ? `<span class="badge b-${d.promotion ? 'sale' : S.decors[d.id].badge}">${badge}</span>` : '')
      + `<span class="tn">${esc(d.name)}</span><span class="tp">${rub(decorPrice(d))}</span>`;
    t.onclick = () => pickDecor(d.id);
    t.title=d.name+' · '+d.id;
    const code=document.createElement('span');code.className='productCode';code.textContent=d.id;
    t.querySelector('.tp').before(code);
    $('#ribbon').appendChild(t);
  }
  if($('#gallery').open){
    $$('#ribbon .tile').forEach(t=>t.classList.toggle('on',t.dataset.id===state.decorId));
    return;
  }
  if (!list.some(d => d.id === state.decorId) && list.length) pickDecor(list[0].id);
  else pickDecor(state.decorId);
}

function swatchStyle(d) {
  if (d.texture) return `background-image:url('data/${d.texture}')`;
  return `background:hsl(32,30%,${lightness(d)}%)`;
}

// Соседи по тону: чуть светлее слева, чуть темнее справа
function byLightness() { return visibleDecors().sort((a, b) => lightness(b) - lightness(a)); }
function renderNeighbours() {
  const list = byLightness(), i = list.findIndex(d => d.id === state.decorId);
  const set = (btn, d, arrow) => {
    btn.disabled = !d;
    btn.innerHTML = d ? `<span class="sw" style="${swatchStyle(d)}"></span>${arrow}` : '';
    btn.onclick = d ? () => pickDecor(d.id) : null;
  };
  set($('#lighter'), list[i - 1], '◀');
  set($('#darker'), list[i + 1], '▶');
}

// Ползунки «светлее/темнее», «теплее/холоднее» — прилипают к реальным декорам
function sliderList(kind) {
  const list = visibleDecors();
  return kind === 'L' ? list.sort((a, b) => lightness(b) - lightness(a))
                      : list.sort((a, b) => warmth(b) - warmth(a));
}
function syncSliders() {
  for (const k of ['L', 'W']) {
    const list = sliderList(k), el = $('#sl' + k);
    el.max = Math.max(0, list.length - 1);
    el.value = Math.max(0, list.findIndex(d => d.id === state.decorId));
    el.disabled = list.length < 2;
  }
}
for (const k of ['L', 'W']) {
  $('#sl' + k).oninput = e => {
    const d = sliderList(k)[+e.target.value];
    if (d && d.id !== state.decorId) pickDecor(d.id);
  };
}

// Фильтры
function renderFilters() {
  const chips = (box, items, key, label) => {
    box.innerHTML = '';
    for (const v of [null, ...items]) {
      const b = document.createElement('button');
      b.className = 'chip' + (state.filter[key] === v ? ' on' : '');
      b.textContent = v === null ? 'Все' : label(v);
      b.onclick = () => { state.filter[key] = v; renderFilters(); renderRibbon(); };
      box.appendChild(b);
    }
  };
  const en = enabledDecors();
  chips($('#colorFilter'), COLOR_GROUPS.filter(g => en.some(d => d.color_group === g)), 'color', v => v);
  chips($('#classFilter'), [...new Set(en.map(d => d.class).filter(Boolean))].sort(), 'cls', v => 'Класс ' + v);
  chips($('#thickFilter'), [...new Set(en.map(d => d.thickness_mm).filter(Boolean))].sort((a, b) => a - b), 'thick', v => v + ' мм');
}
$('#q').oninput = e => { state.filter.q = e.target.value.trim(); renderRibbon(); };
$('#saleOnly').onchange = e => { state.filter.sale = e.target.checked; renderRibbon(); };
$('#waterOnly').onchange = e => { state.filter.water = e.target.checked; renderRibbon(); };

// ================= Комнаты (размеры) =================
function bindPlan(el,r) {
  const find=s=>el.querySelector(s);
  const mode=r.mode || 'rect';

  el.querySelectorAll('.modes button').forEach(b=>{
    b.classList.toggle('on',b.dataset.mode===mode);
    b.onclick=()=>{r.mode=b.dataset.mode;renderRooms();};
  });
  find('.len').closest('.row').hidden=find('.doors').closest('.row').hidden=mode!=='rect';
  find('.schemes').hidden=find('.schemes').previousElementSibling.hidden=mode==='area';
  find('.dirs [data-v=cross]').hidden=mode==='area';
  find('.dirs [data-v=auto]').hidden=mode==='area'||VIEWER;
  if(mode!=='rect') {
    find('.dirs [data-v=long]').textContent=mode==='draw'?'По ширине':'Прямо';
    if(mode==='draw')find('.dirs [data-v=cross]').textContent='По высоте';
    if(mode==='area'&&r.dir==='cross')r.dir='long';
  }
  find('.by-area').hidden=mode!=='area';
  find('.sketch').hidden=mode!=='draw';
  if(mode==='area') {
    const field=find('.by-area-input');
    field.value=r.area||'';
    field.oninput=()=>{r.area=field.value;changed();};
    if (VIEWER && r.run) find('.area-info').textContent='Под плинтус '+r.run+' м';
  }
  if(mode!=='draw') return;
  const svg=find('svg'), status=find('.draw-status'), wall=find('.wall-choice');
  const p=r.points??=[], doors=r.openings??=[];
  let left,top,step;
  function paint() {
    const m=RoomPlan.measure(p,doors);
    const xs=p.map(a=>a[0]),ys=p.map(a=>a[1]);
    step=Math.max(50,Math.ceil(Math.max(Math.max(700,...xs)-Math.min(0,...xs),Math.max(500,...ys)-Math.min(0,...ys))/700)*50);
    left=Math.floor(Math.min(0,...xs)/step)*step-step;
    top=Math.floor(Math.min(0,...ys)/step)*step-step;
    const x=a=>20*(a[0]-left)/step, y=a=>20*(a[1]-top)/step;
    let scale=1;
    if (m) {
      const minX=Math.min(...p.map(x)),minY=Math.min(...p.map(y));
      const w=Math.max(...p.map(x))-minX,h=Math.max(...p.map(y))-minY;
      scale=Math.max(w/270,h/270);
      svg.setAttribute('viewBox',[minX-25*scale,minY-25*scale,w+50*scale,h+50*scale].join(' '));
      svg.style.aspectRatio=(w+50*scale)+' / '+(h+50*scale);
    } else {
      svg.setAttribute('viewBox','0 0 320 320');
      svg.style.aspectRatio='1';
    }
    const pts=p.map(a=>x(a)+','+y(a)).join(' ');
    let art='';
    for(let i=0;i<=320;i+=20) art+='<path d="M'+i+' 0v320 M0 '+i+'h320" stroke="#e8dfd3"/>';
    art+='<polyline points="'+pts+'" fill="'+(m?'#b575372b':'none')+'" stroke="#734124" stroke-width="'+(3*scale)+'"/>';
    wall.replaceChildren();
    for(let i=1;i<p.length;i++) {
      const a=p[i-1], b=p[i], len=RoomPlan.distance(a,b);
      const tx=(x(a)+x(b))/2,ty=(y(a)+y(b))/2;
      const label=(i)+' · '+len/100+' м';
      wall.add(new Option('Стена '+label,i-1));
      const arrow=a[0]===b[0]?(b[1]>a[1]?'↓':'↑'):(b[0]>a[0]?'→':'←');
      wall.lastChild.textContent+=' '+arrow;
      const size=12*scale;
      const tag=len*20/step < 60*scale ? String(i) : label;
      art+='<text x="'+tx+'" y="'+(ty-6*scale)+'" transform="rotate('+(a[0]===b[0]?-90:0)+' '+tx+' '+ty+')" text-anchor="middle" font-size="'+size+'" fill="#55321e" font-weight="600" stroke="white" stroke-width="'+(3*scale)+'" paint-order="stroke">'+tag+'</text>';
      for(const [j,off,width] of doors) if(j===i-1) {
        const pos=d=>(x(a)+(x(b)-x(a))*d/len)+','+(y(a)+(y(b)-y(a))*d/len);
        art+='<polyline points="'+pos(off)+' '+pos(off+width)+'" stroke="#d37a14" stroke-width="'+(6*scale)+'"/>';
      }
    }
    p.forEach((a,i)=>{if(!m || i<p.length-1) art+='<circle cx="'+x(a)+'" cy="'+y(a)+'" r="'+((i?3:6)*scale)+'" fill="'+(i?'#734124':'#df841b')+'"/>';});
    svg.innerHTML=art;
    find('.wall-list').hidden=!m;
    find('.wall-list span').textContent=Array.from(wall.options,o=>o.textContent).join('  ·  ');
    find('.reset-plan').hidden=!p.length;
    status.textContent=m?'Периметр '+rub(m.perimeter)+' м · под плинтус '+rub(m.run)+' м · углы '+m.corners+' внутр., '+m.outer+' наруж.':
      'Клетка '+step+' см. '+(!p.length?'Отметьте первый угол.':'Отмечайте углы по порядку. Завершите в оранжевой точке.');
    find('.draw-tools').hidden=!!m;
    find('.add-opening').hidden=!m;
    find('.close-plan').disabled=p.length<4;
    find('.undo-plan').disabled=!p.length;
    find('.example-plan').hidden=!!p.length;
    const list=find('.openings');
    list.replaceChildren();
    doors.forEach(([j,off,width],i)=>{
      const row=document.createElement('div');
      row.textContent='Стена '+(j+1)+' · отступ '+off+' см · проём '+width+' см ';
      if (!VIEWER) {
        const remove=document.createElement('button');
        remove.textContent='Убрать';
        remove.onclick=()=>{doors.splice(i,1);refresh();};
        row.append(remove);
      }
      list.append(row);
    });
  }
  function refresh(){paint();find('.live-plan').resetSketch();changed();}
  function add(a) {
    if (!a || !RoomPlan.valid([...p,a])) {
      status.textContent='Нужен прямой угол без пересечений. До 40 стен, координаты до 50 м.';
      return;
    }
    p.push(a);refresh();
  }
  paint();
  const host=find('.live-plan');
  mount(host,r,{
    current,skirting:()=>state.use.skirting?skirtingNow():null,
    floors:enabledDecors,trims:()=>catalog.skirting,viewer:VIEWER,
    texture:texFor,price:d=>rub(decorPrice(d)),pick:pickDecor,trim:chooseSkirting,
    changed:()=>{paint();changed()},
    direction:()=>el.querySelectorAll('.dirs button').forEach(b=>b.classList.toggle('on',b.dataset.v===r.dir)),
    axis:()=>lastResult?.plans[state.rooms.indexOf(r)]?.dir||r.dir,scheme:()=>lastResult?.plans[state.rooms.indexOf(r)]?.scheme||r.scheme,plan:()=>roomCuts(r)
  });
  if(VIEWER) return;
  svg.onclick=e=>{
    if(RoomPlan.closed(p)) return;
    const v=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const a=[left+Math.round(v.x/20)*step,top+Math.round(v.y/20)*step];
    const b=p.at(-1), c=p.at(-2);
    if(c) { const i=c[0]===b[0]?1:0; a[i]=b[i]; }
    else if(b) {const i=Math.abs(a[0]-b[0])>Math.abs(a[1]-b[1])?1:0;a[i]=b[i];}
    add(a);
  };
  find('.example-plan').onclick=()=>{p.push([0,0],[500,0],[500,300],[300,300],[300,400],[0,400],[0,0]);refresh();};
  find('.close-plan').onclick=()=>add(p[0]);
  find('.undo-plan').onclick=()=>{
    if(doors.length) doors.pop();
    else p.pop();
    refresh();
  };
  find('.reset-plan').onclick=()=>{
    if (p.length>2 && !confirm('Очистить контур и все проёмы этой комнаты?')) return;
    p.length=0;doors.length=0;refresh();
  };
  el.querySelectorAll('[data-move]').forEach(b=>b.onclick=()=>{
    const len=Number(find('.wall-size').value);
    if(!Number.isInteger(len)||len<=0||len>5000){status.textContent='Введите длину от 1 до 5000 см.';return;}
    if(!p.length) p.push([0,0]);
    add(b.dataset.move.split(',').map((d,i)=>p.at(-1)[i]+Number(d)*len));
  });
  find('.door-add').onclick=()=>{
    const o=[Number(wall.value),Number(find('.offset').value),Number(find('.opening-width').value)];
    if(!RoomPlan.measure(p,[...doors,o])) {status.textContent='Проверьте отступ и ширину в целых см. Оставьте место до углов и других дверей.';return;}
    doors.push(o);refresh();
  };
}



function renderRooms() {
  const box = $('#rooms');
  box.querySelectorAll('.live-plan').forEach(h=>h.release?.());
  box.innerHTML = '';
  state.rooms.forEach((r, i) => {
    const el = $('#roomTpl').content.firstElementChild.cloneNode(true);
    el.querySelector('.room-title').textContent = 'Комната ' + (i + 1);
    el.querySelector('.del').hidden = state.rooms.length === 1 || VIEWER;
    bindPlan(el,r);
    const len = el.querySelector('.len'), wid = el.querySelector('.wid');
    len.value = r.length; wid.value = r.width;
    len.oninput = () => { r.length = len.value; changed(); };
    wid.oninput = () => { r.width = wid.value; changed(); };
    el.querySelector('.doors').textContent = r.doors;
    el.querySelector('.minus').onclick = () => { r.doors = Math.max(0, r.doors - 1); renderRooms(); };
    el.querySelector('.plus').onclick = () => { r.doors = Math.min(9, r.doors + 1); renderRooms(); };
    for (const [cls, key] of [['.dirs', 'dir'], ['.schemes', 'scheme']])
      el.querySelectorAll(cls + ' button').forEach(b => {
        b.classList.toggle('on', b.dataset.v === (key==='dir'&&r.mode==='area'&&r.dir==='auto'?'long':r[key]));
        b.onclick = () => { r.keepScheme=false; r[key] = b.dataset.v; renderRooms(); };
      });
    el.querySelector('.del').onclick = () => {
      state.rooms.splice(i, 1);
      renderRooms();
    };
    if (VIEWER) el.querySelectorAll('input, button, select').forEach(x => x.disabled = true);
    box.appendChild(el);
  });
  changed();
}

function roomNums(r) {
  if (r.mode && r.mode!=='rect') {
    const n=RoomPlan.numbers(r);
    return n && {...n,points:r.points,openings:r.openings,mode:r.mode,diagonal:r.dir==='diag',dir:r.dir,scheme:r.scheme};
  }
  const l = parseNum(r.length), w = parseNum(r.width);
  if (!(l > 0 && l < 100 && w > 0 && w < 100)) return null;
  return { length: l, width: w, doors: r.doors, diagonal: r.dir === 'diag', dir: r.dir, scheme: r.scheme };
}

$('#addRoom').onclick = () => {
  state.rooms.push({ length: '', width: '', doors: 1, dir: 'auto', scheme: 'auto' });
  renderRooms();
  $$('.len')[state.rooms.length - 1].focus();
};

// ================= Гостиная =================
// Пол в гостиной: готовая картинка по декору (Blender + нейросеть, tools/interior). Нет картинки — показываем ближайший по тону.
// Комнаты: картинки в data/<комната>/<декор>.jpg, вечер — data/<комната>/night/ (index.json — список готовых)
const ROOMS = [['living', 'Гостиная'], ['kitchen', 'Кухня'], ['bedroom', 'Спальня'], ['nursery', 'Детская']];
const LISTS = {};       // комната → { day, night, xday, xnight } (x — укладка вдоль окна, data/<комната>/x/)
let LAY = '';           // '' — доски от окна, 'x/' — вдоль окна (повёрнуты на 90°)
let RDIR = 'living';    // какая комната показана
let ROOM = [];          // id декоров, для которых есть картинка в этой комнате
let NIGHT = [];         // то же для вечера
let evening = false;     // ползунок за серединой — миниатюры избранного вечерние
// Ближайший по тону декор, у которого есть картинка в списке
const nearest = (list, d) => list.includes(d.id) ? d.id
  : list.reduce((a, b) => Math.abs(lightness(byId(b)) - lightness(d)) < Math.abs(lightness(byId(a)) - lightness(d)) ? b : a);
const lay = () => LISTS[RDIR]?.xday.length ? LAY : '';   // папка укладки для показанной комнаты
const setSrc = (img, src) => { if (!img.src.endsWith(src)) img.src = src; };
function syncSkirting() {
  const item = state.use.skirting ? skirtingNow() : null;
  if(!$('#wallView').hidden) renderWall();
  paintProfile($('#chosenTrim'),item);
  updateSkirting(RDIR === 'living', VIEWER, current(), catalog.skirting, item, chooseSkirting);
}
function chooseSkirting(id) {
  if (VIEWER) return;
  state.sk = id;
  $('#pickSkirting').value = id;
  $('#initialSk').value = $('#installSk').value = id;
  syncSkirting();
  changed();
}
function photoFloor(d) {
  if (ROOM.length) setSrc($('#roomImg'), `data/${RDIR}/${lay()}${nearest(ROOM, d)}.jpg`);
  if (NIGHT.length) setSrc($('#roomNight'), `data/${RDIR}/${lay()}night/${nearest(NIGHT, d)}.jpg`);
  syncSkirting();
}
// День → вечер ползунком: вечерняя картинка (горят торшер и люстра) плавно проявляется поверх дневной
// Переключатель комнат: показываем только те, где есть картинки
function initFloorZoom() {
  const view = $('#floorView'), stage = $('#zoomStage'), picture = $('#zoomPicture');
  const day = $('#roomImg'), layer = $('#skLayer'), open = $('#floorZoom');
  const levels = [1, 1.5, 2, 3, 4, 5, 6];
  let index = 0, x = 0.5, y = 0.8, drag = null;
  const ready = () => { open.disabled = !day.complete || !day.naturalWidth; };
  day.addEventListener('load', ready);
  day.addEventListener('error', ready);
  ready();

  function paint() {
    if (!view.open) return;
    const w = stage.clientWidth, h = stage.clientHeight;
    const factor = Math.min(w/day.naturalWidth, h/day.naturalHeight) * levels[index];
    const width = day.naturalWidth * factor, height = day.naturalHeight * factor;
    // Центр в долях кадра сохраняет выбранную область при зуме и повороте экрана.
    const clamp = (v, size, frame) => {
      const margin = Math.min(0.5, frame/(2*size));
      return Math.max(margin, Math.min(1-margin, v));
    };
    if (width > w) x = clamp(x,width,w);
    if (height > h) y = clamp(y,height,h);
    const left = w/2 - width*clamp(x,width,w), top = h/2 - height*clamp(y,height,h);
    Object.assign(picture.style, {width:width+'px',height:height+'px',transform:'translate('+left+'px,'+top+'px)'});
    stage.classList.toggle('enlarged', index>0);
    $('#zoomLevel').value = levels[index].toLocaleString('ru-RU')+'×';
    $('#zoomOut').disabled = index===0;
    $('#zoomIn').disabled = index===levels.length-1;
    $('#zoomFit').textContent = index ? 'Весь кадр' : 'Пол крупно';
  }
  function focusFloor() {
    index = stage.clientHeight > stage.clientWidth ? 5 : 3;
    x = ({living:0.11, kitchen:0.44, bedroom:0.25, nursery:0.51})[RDIR] ?? 0.5;
    y = 1;
    paint();
  }
  function step(delta) {
    const keepBottom = picture.getBoundingClientRect().bottom <= stage.getBoundingClientRect().bottom+1;
    index = Math.max(0, Math.min(levels.length-1, index+delta));
    if (delta>0 && keepBottom) y=1;
    if (!index) { x=0.5; y=0.82; }
    paint();
  }
  open.onclick = () => {
    if (!day.complete || !day.naturalWidth) return;
    const d = current();
    $('#zoomTitle').textContent = d.name+' · '+d.id;
    const copy = img => {
      const node = img.cloneNode(false);
      node.removeAttribute('id');
      node.draggable = false;
      return node;
    };
    // Живой слой плинтуса обновится даже при открытии во время загрузки.
    picture.replaceChildren(copy(day),copy($('#roomNight')),layer);
    view.showModal();
    focusFloor();
  };
  $('#zoomClose').onclick = () => view.close();
  view.onclose = () => {
    open.before(layer);
    picture.replaceChildren();
    drag = null;
  };
  $('#zoomFit').onclick = () => index ? step(-index) : focusFloor();
  $('#zoomIn').onclick = () => step(1);
  $('#zoomOut').onclick = () => step(-1);
  stage.onpointerdown = e => {
    if (!index || !e.isPrimary || e.button!==0) return;
    stage.setPointerCapture(e.pointerId);
    drag = {id:e.pointerId,x:e.clientX,y:e.clientY};
  };
  stage.onpointermove = e => {
    if (drag?.id!==e.pointerId) return;
    x -= (e.clientX-drag.x)/picture.offsetWidth;
    y -= (e.clientY-drag.y)/picture.offsetHeight;
    drag.x=e.clientX; drag.y=e.clientY;
    if (picture.offsetWidth<=stage.clientWidth) x=0.5;
    if (picture.offsetHeight<=stage.clientHeight) y=0.82;
    paint();
  };
  stage.onlostpointercapture = () => { drag=null; };
  view.onkeydown = e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (['+','=','-'].includes(e.key)) step(e.key==='-'?-1:1);
    else if (e.key.startsWith('Arrow')) {
      if (e.key==='ArrowLeft') x-=0.08;
      if (e.key==='ArrowRight') x+=0.08;
      if (e.key==='ArrowUp') y-=0.08;
      if (e.key==='ArrowDown') y+=0.08;
      paint();
    } else return;
    e.preventDefault();
  };
  new ResizeObserver(paint).observe(stage);
}
initFloorZoom();

function renderRoomSw() {
  const have = ROOMS.filter(([r]) => LISTS[r]?.day.length);
  $('#roomSw').hidden = have.length < 2;
  $('#roomSw').innerHTML = have.map(([r, t]) => `<button data-r="${r}">${t}</button>`).join('');
  $$('#roomSw button').forEach(b => b.onclick = () => setRoom(b.dataset.r));
}
function setRoom(r, show = true) {
  RDIR = r;
  const L = LISTS[r], x = L.xday.length > 0 && LAY;       // выбор укладки помним; в комнате без поворота — от окна
  ROOM = x ? L.xday : L.day; NIGHT = x ? L.xnight : L.night;
  $('#laySw').hidden = !L.xday.length;
  $$('#laySw button').forEach(b => b.classList.toggle('on', b.dataset.l === LAY));
  $$('#roomSw button').forEach(b => b.classList.toggle('on', b.dataset.r === r));
  $('#dayNight').hidden = !NIGHT.length;
  $('#altPick').hidden = VIEWER || RDIR==='living';
  if (!NIGHT.length) { $('#dusk').value = 0; $('#roomNight').style.opacity = 0; evening = false; }
  if (show && current()) { photoFloor(current()); renderFav(); }
}
$$('#laySw button').forEach(b => b.onclick = () => { LAY = b.dataset.l; setRoom(RDIR); });
$('#dusk').oninput = () => {
  const k = $('#dusk').value / 100;
  $('#roomNight').style.opacity = k;
  changeLight();
  if ((k > 0.5) !== evening) { evening = k > 0.5; renderFav(); }
};
// ================= Избранное =================
// Понравившиеся полы: в этом телефоне (localStorage); ссылка ?f=id,id добавляет присланный список
let FAV = VIEWER ? [] : store.get('fav', []);               // получатель ссылки: только присланное, своё не подмешиваем
const saveFav = () => { if (!VIEWER) store.set('fav', FAV); };
const roomSrc = id => {
  const list = evening ? NIGHT : ROOM;
  return list.includes(id) ? `data/${RDIR}/${lay()}${evening ? 'night/' : ''}${id}.jpg` : '';
};
function renderFav() {
  const on = FAV.includes(state.decorId);
  $('#favBtn').textContent = on ? '♥' : '♡';
  $('#favBtn').classList.toggle('on', on);
  $('#favBtn').setAttribute('aria-label', on ? 'Убрать из избранного' : 'В избранное');
  const list = FAV.map(byId).filter(d => d.id);
  const canCompare=enabledDecors().filter(d=>ROOM.includes(d.id));
  $('#compareNow').disabled=canCompare.length<2||!ROOM.includes(state.decorId);
  $('#compareNow').title=$('#compareNow').disabled?'Для сравнения нужны два фото в этой комнате':'Сравнить два декора';
  $('#favs').hidden = !list.length;
  $('#cmpOpen').hidden = list.length < 2;
  $('#favCount').textContent = list.length ? `(${list.length})` : '';
  $('#favList').innerHTML = '';
  for (const d of list) {
    const t = document.createElement('div');
    t.className = 'fav' + (d.id === state.decorId ? ' on' : '');
    t.innerHTML = `<img src="${roomSrc(d.id)}" alt="" loading="lazy"><span class="tn">${esc(d.name)}</span>`
      + `<span class="tp">${rub(decorPrice(d))} руб/м²</span><button class="x" aria-label="Убрать">×</button>`;
    t.onclick = () => pickDecor(d.id);
    t.title=d.name+' · '+d.id;
    t.querySelector('.x').onclick = e => { e.stopPropagation(); FAV = FAV.filter(x => x !== d.id); saveFav(); renderFav(); };
    $('#favList').appendChild(t);
  }
}
$('#favBtn').onclick = () => {
  const id = state.decorId; if (!id) return;
  FAV = FAV.includes(id) ? FAV.filter(x => x !== id) : [...FAV, id];
  saveFav(); renderFav();
};
function comparePair() {
  return [$('#cmpLeft').value, $('#cmpRight').value];
}

function showComparison() {
  const pair = comparePair();
  $$('#comparePrices strong').forEach((el,i)=>el.textContent=pair[i]+' · '+rub(decorPrice(byId(pair[i])))+' руб./м²');
  const available = pair.every(id => ROOM.includes(id));
  $('#cmpPhoto').hidden = !available;
  $('#cmpMissing').hidden = available;
  $('#cmpLightRow').hidden = !pair.every(id => NIGHT.includes(id));
  if (!available) return;
  pair.forEach((id, index) => {
    const layer = $$('.cmp-layer')[index];
    const prefix = 'data/' + RDIR + '/' + lay();
    setSrc(layer.children[0], prefix + id + '.jpg');
    layer.children[1].hidden = $('#cmpLightRow').hidden;
    if (!layer.children[1].hidden) {
      setSrc(layer.children[1], prefix + 'night/' + id + '.jpg');
      layer.children[1].style.opacity = $('#cmpLight').value / 100;
    }
  });
}

function openComparison(split = 50, choices=FAV) {
  const ids = [...new Set(choices)].filter(id => byId(id).id);
  if (ids.length < 2) return;
  const selects = [$('#cmpLeft'), $('#cmpRight')];
  selects.forEach((select, i) => {
    select.replaceChildren(...ids.map(id => new Option(byId(id).name + ' · ' + id, id)));
    select.value = ids[i];
    select.onchange = () => {
      const other = selects[1 - i];
      if (select.value === other.value) other.value = select.dataset.previous;
      for (const input of selects) input.dataset.previous = input.value;
      showComparison();
    };
    select.dataset.previous = select.value;
  });
  $('#cmpLight').value = $('#dusk').value;
  $('#cmpSplit').value = split;
  $('#cmpSplit').oninput();
  showComparison();
  $('#cmpDialog').showModal();
}

$('#cmpOpen').onclick = () => openComparison();
$('#cmpClose').onclick = () => $('#cmpDialog').close();
$('#cmpSplit').oninput = () => $('#cmpPhoto').style.setProperty('--split', $('#cmpSplit').value + '%');
$('#cmpLight').oninput = showComparison;
$$('[data-choose-side]').forEach(button => button.onclick = () => {
  const id = comparePair()[Number(button.dataset.chooseSide)];
  $('#cmpDialog').close();
  if(!visibleDecors().some(x=>x.id===id))setBrowseFilter({color:null,cls:null,thick:null,water:false,sale:false,q:''});
  $('#dusk').value = $('#cmpLightRow').hidden ? 0 : $('#cmpLight').value;
  $('#dusk').oninput();
  pickDecor(id);
  $('#choiceShare').hidden = false;
  $('#choiceShare').focus({preventScroll:true});
  $('#roomImg').scrollIntoView({block: 'center'});
});
function addSkirting(url) {
  const item = state.use.skirting && skirtingNow();
  if (RDIR === 'living' && item) url.searchParams.set('sk', item.id);
}
$('#choiceShare').onclick = async () => {
  const decor = current();
  const url = new URL(location.pathname, location.origin);
  url.search = new URLSearchParams({ f: decor.id, choice: '1', room: RDIR,
    along: lay() ? '1' : '0', light: $('#dusk').value }).toString();
  addSkirting(url);
  const text = 'Выбрали ' + decor.name + ', ' + decor.id + '.';
  if (navigator.share) {
    try { await navigator.share({ text, url: url.href }); return; }
    catch (error) { if (error.name === 'AbortError') return; }
  }
  copyText(text + '\n' + url.href);
};
$('#cmpShare').onclick = async () => {
  const url = new URL(location.pathname, location.origin);
  url.search = new URLSearchParams({f: comparePair().join(','), compare: '1', room: RDIR,
    along: lay() ? '1' : '0', light: $('#cmpLightRow').hidden ? '0' : $('#cmpLight').value,
    split: $('#cmpSplit').value}).toString();
  addSkirting(url);
  if (navigator.share) {
    try { await navigator.share({title: 'Сравнение полов EGGER', url: url.href}); return; }
    catch (error) { if (error.name === 'AbortError') return; }
  }
  copyText(url.href);
};

$('#favShare').onclick = async () => {
  const url = new URL(location.pathname, location.origin);
  url.search = new URLSearchParams({
    f: FAV.join(','), room: RDIR, along: lay() ? '1' : '0', light: $('#dusk').value
  }).toString();
  addSkirting(url);
  const text = 'Понравившиеся полы EGGER:\n' + FAV.map(byId).filter(d => d.id).map(d => `• ${d.name} ${d.id} — ${rub(decorPrice(d))} руб/м²`).join('\n') + '\n\nПосмотреть в комнате: ' + url;
  if (navigator.share) { try { await navigator.share({ title: 'Избранные полы', text }); } catch (e) {} }
  else copyText(text);
};
const byId = id => catalog.decors.find(x => x.id === id) || {};
// Картинка для «Поделиться»
const photoBlob = () => RDIR === 'living' && state.use.skirting && skirtingNow() ? livingPhoto() : fetch($(evening ? '#roomNight' : '#roomImg').src).then(r => r.blob());
// ================= Расчёт =================
let lastResult = null;

function changed() {
  if (state.shared) { state.number = calcNumber(); state.shared = false; }
  update();
  syncFlow();
}

const fitKeys = ['corners','outer','joints','caps'];
const fitCounts = {}, fitPrices = {};
const legacyEstimate = VIEWER && !params.has('cut');
function setFitPrice(key, value) {
  const num = parseNum(value);
  if (/^\d{1,5}([.,]\d{1,2})?$/.test(value) && num > 0) fitPrices[key] = num;
  else delete fitPrices[key];
}
function setFit(key, value) {
  if (/^\d{1,4}$/.test(value)) fitCounts[key] = Number(value);
  else delete fitCounts[key];
}
function fittingNote(res) {
  if (res.missingRun) return 'Без плинтуса и фурнитуры. Укажите размеры или нарисуйте контур каждой комнаты.';
  if (res.missingParts) return 'В старой смете указана не вся фурнитура.';
  if (!res.fittings) return '';
  const note = [];
  if (legacyEstimate) note.push('Сохранённый расчёт по прежней методике.');
  if (res.partial) note.push('Совместимость фурнитуры не подтверждена. Позиции без цены в сумму не входят.');
  if (res.estimatedDoors) note.push('Двери по 90 см распределены от длинной стены. Для точного положения укажите их на рисунке.');
  if (res.skPlan) note.push('Количество соединителей по раскрою.');
  return note.join(' ');
}

function renderSkCuts(res) {
  const box=$('#fitBox'), plan=res.skPlan;
  box.hidden=!plan;
  if (!plan) return;
  const list=$('#fitFields');
  list.replaceChildren();
  const grouped=new Map();
  for(const cuts of plan.boards) {
    const key=cuts.map(c=>c.mm).join(' + ');
    grouped.set(key,(grouped.get(key)||0)+1);
  }
  for(const [key,count] of grouped){
    const row=document.createElement('li');
    row.textContent=count+' шт. × ('+key+') мм';
    list.append(row);
  }
  $('#fitSpare').textContent='Целых планок в запасе — '+(plan.qty-plan.boards.length)+'. Пропил между деталями 3 мм.';
}

function update() {
  document.querySelectorAll('.room').forEach((el, i) => {
    const r = state.rooms[i], n = roomNums(r);
    if (!r) return;
    el.querySelector('.room-area').textContent = n ? 'Площадь ' + rub(n.area ?? n.length * n.width) + ' м²' : '';
    el.querySelector('.len').classList.toggle('err', r.length !== '' && !(parseNum(r.length) > 0 && parseNum(r.length) < 100));
    el.querySelector('.wid').classList.toggle('err', r.width !== '' && !(parseNum(r.width) > 0 && parseNum(r.width) < 100));
  });

  const rooms = state.rooms.map(roomNums);
  const d = catalog && current();
  lastResult = null;
  $('#masterPdf').hidden=true;$('#pdfError').hidden=true;$('#jointInfo').hidden=true;
  if (!d || rooms.some(r => !r)) {
    $('#fitBox').hidden = $('#fitNote').hidden = true;
    $('#totalLabel').textContent='';
    $('#total').textContent = '—';
    $('#calcInfo').textContent = 'Проверьте размеры, площадь или контур каждой комнаты';
    $('#lines').innerHTML = ''; $('#layoutBox').innerHTML = '<p class="muted small">Заполните данные комнаты для расчёта.</p>';
    return;
  }

  const decor = { ...d, price_m2: decorPrice(d) };
  const underlayItem = underlayNow(), skirtingItem = skirtingNow();
  const underlay = UNDERLAY_ENABLED && state.use.underlay && underlayItem ? underlayItem : null;
  const skirting = state.use.skirting && skirtingItem ? { ...skirtingItem } : null;
  if (skirting) Object.assign(skirting,{fittings:state.use.accessories,legacy:legacyEstimate,
    counts:legacyEstimate ? fitCounts : undefined, manualPrices:legacyEstimate ? fitPrices : undefined});
  const waste = { straight: S.waste.straight / 100, diagonal: S.waste.diagonal / 100 };

  // Точная раскладка (прямая укладка): число досок по рядам; диагональ — по запасу в %
  const order=apartmentCuts(chooseOrder(rooms,d), VIEWER?params.get('joint')==='1':state.joint!==false);
  const plans=order.plans;
  if (hasBoard(d)) {
    const bm2 = d.board_len_mm * d.board_w_mm / 1e6;
    decor.board_m2 = bm2;
    decor.boards_floor = rooms.reduce((n, r, i) => n + (plans[i] ? plans[i].fresh : Math.ceil((r.area ?? r.length * r.width) * (1 + (r.diagonal ? waste.diagonal : waste.straight)) / bm2 - 1e-9)), 0);
    decor.boards_reserve = reserveNow(plans);
    decor.sell_by = S.sellBy;
  }
  const res = calculate(rooms, decor, underlay, skirting, waste);
  renderSkCuts(res);
  $('#fitNote').textContent = fittingNote(res);
  $('#fitNote').hidden = !fittingNote(res);
  lastResult = { res, decor, underlay, skirting, plans, rooms, order };
  renderLayouts(plans, rooms, decor, res.lines[0]);
  $('#masterPdf').hidden=!decor.boards_floor;
  const many=plans.filter(Boolean).length>1;
  $('#jointInfo').hidden=!many;
  $('#jointInfo').textContent=order.transfers.length?'Использовано остатков между комнатами — '+order.transfers.length+'. Расход до запаса меньше на '+order.transfers.length+' дос.':order.enabled?'Подходящих остатков для других комнат нет.':'Комнаты рассчитаны по отдельности.';
  $('#total').textContent = rub(res.total);
  $('#totalLabel').textContent=res.missingRun?'Без плинтуса':res.partial?'Неполная сумма':'';
  $('#calcInfo').textContent = (plans.some(p=>!p) ? 'Ламинат по площади с запасом · ' : '') + `Расчёт № ${state.number} · площадь ${rub(res.area)} м²` + (decor.price_date ? ' · ' + estimateNote(decor) : '');

  // Строки. Снятые галочкой — серым, чтобы можно было вернуть
  const lines = res.lines.slice();
  if (UNDERLAY_ENABLED && !state.use.underlay && underlayItem) lines.push({ key: 'underlay', off: true });
  if (skirting && !state.use.accessories) lines.push({ key: 'accessories', off: true });

  $('#lines').innerHTML = '';
  for (const l of lines) {
    const li = document.createElement('li');
    const toggle = ['laminate', 'skirting'].includes(l.key) ? null : (fitKeys.includes(l.key) ? 'accessories' : l.key);
    if (toggle && (!l.pack || l === lines.find(x => x.pack)) && !VIEWER) {
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = !l.off;
      cb.setAttribute('aria-label', toggle === 'accessories' ? 'Вся фурнитура плинтуса' : NAMES[toggle]);
      cb.onchange = () => { state.use[toggle] = cb.checked; changed(); };
      li.appendChild(cb);
    } else if (toggle && !VIEWER) {
      li.appendChild(Object.assign(document.createElement('span'), { style: 'width:24px' }));
    }
    const name = document.createElement('span');
    name.className = 'name';
    if (l.off) {
      if (VIEWER) continue;
      name.textContent = l.key === 'accessories' ? 'Вся фурнитура плинтуса' : NAMES[l.key];
      li.classList.add('off');
      li.appendChild(name);
    } else {
      name.innerHTML = `<b>${NAMES[l.key]}</b><br><span class="muted small">${esc(lineDetail(l, decor, underlay, skirting))}</span>`;
      li.appendChild(name);
      li.appendChild(Object.assign(document.createElement('span'), { className: 'sum', textContent: l.sum == null ? 'Нет цены' : rub(l.sum) }));
    }
    $('#lines').appendChild(li);
  }
}

// 1 доска, 2 доски, 5 досок
const pl = (n, a, b, c) => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c);

const hasBoard = d => d.board_len_mm > 0 && d.board_w_mm > 0;
const anyDiag = plans => state.rooms.some((r,i) => (plans?.[i]?.dir||r.dir)==='diag');
// Запас досок: в этом расчёте, иначе из настроек (+3, если есть диагональ)
const reserveNow = (plans=lastResult?.plans) => state.reserve ?? (anyDiag(plans) ? S.reserve.diag : S.reserve.straight);

// План раскладки комнаты; перебор вариантов дорогой — запоминаем по входным данным
const planCache = new Map();
function planFor(r, d, skipHint=VIEWER) {
  if (!hasBoard(d)) return null;
  if(r.mode==='draw' && (!VIEWER || params.get('shape')==='1')){
    const key=JSON.stringify([r.points,r.openings,r.dir,r.scheme,d.board_len_mm,d.board_w_mm]);
    if(!planCache.has(key)){
      if(planCache.size>100)planCache.clear();
      planCache.set(key,contourPlan(r,d));
    }
    return planCache.get(key);
  }
  if(r.mode)return null;
  const key = [skipHint,r.length, r.width, r.dir, r.scheme, d.board_len_mm, d.board_w_mm].join('|');
  if (!planCache.has(key)) {
    if (planCache.size > 200) planCache.clear();
    planCache.set(key, bestLayout({ skipHint, legacyRows:VIEWER && !params.has('rows'), L: Math.round(r.length * 1000), W: Math.round(r.width * 1000),
      boardLen: d.board_len_mm, boardW: d.board_w_mm,
      dir: r.dir, scheme: r.scheme }));
  }
  return planCache.get(key);
}

// Текстура декора для картинки: грузим один раз, доски на фото находим один раз
const texCache = new Map();
function texFor(d) {
  if (!d.texture) return Promise.resolve(null);
  if (!texCache.has(d.id)) texCache.set(d.id, new Promise(ok => {
    const img = new Image();
    img.onload = () => { try { ok({ img, seg: textureSegments(img, d) }); } catch (e) { ok(null); } };
    img.onerror = () => ok(null);
    img.src = 'data/' + d.texture;
  }));
  return texCache.get(d.id);
}

const DIR_NAMES = { long: 'вдоль длинной стены', cross: 'поперёк', diag: 'по диагонали' };
const SCHEME_NAMES = { deck: 'хаотично', half: 'смещение 1/2', third: 'смещение 1/3' };

// Итог в досках, подсказка, картинки раскладки и список резов
let layoutCanvases = [];
function purchaseText(line) {
  if (line.pcs != null) return pl(line.qty, 'упаковку', 'упаковки', 'упаковок') + ' (' + pl(line.pcs, 'доска', 'доски', 'досок') + ')';
  return pl(line.qty, 'доску', 'доски', 'досок');
}

function renderLayouts(plans, rooms, decor, laminate) {
  $$('#layoutBox .mapPreview,#installRooms .mapPreview').forEach(h=>h.release?.());
  const box = $('#layoutBox');
  box.innerHTML = '';
  layoutCanvases = [];
  if (!decor.boards_floor) return;
  const floor = decor.boards_floor, res = decor.boards_reserve;
  const need = document.createElement('div');
  need.className = 'need';
  need.innerHTML = `<div class="need-total">К покупке · ${purchaseText(laminate)}</div>
    <p>${pl(floor, 'доска уйдёт', 'доски уйдут', 'досок уйдёт')} на пол, ещё ${res} — в запас.</p>
    ${laminate.spare ? `<p>Сверх запаса останется ${pl(laminate.spare, 'доска', 'доски', 'досок')}.</p>` : ''}
    ${VIEWER ? '' : `<div class="res-row"><span class="muted small">Запас, досок</span><span class="stepper"><button class="minus">−</button><b>${res}</b><button class="plus">+</button></span></div>`}`;
  if (!VIEWER) {
    need.querySelector('.minus').onclick = () => { state.reserve = Math.max(0, res - 1); changed(); };
    need.querySelector('.plus').onclick = () => { state.reserve = Math.min(50, res + 1); changed(); };
  }
  if(plans.filter(Boolean).length>1){
    const order=lastResult.order;
    const panel=document.createElement('div');panel.className='orderCuts';
    if(!VIEWER){
      const label=document.createElement('label'),cb=document.createElement('input');
      cb.type='checkbox';cb.id='jointCuts';cb.checked=order.enabled;
      cb.onchange=()=>{state.joint=cb.checked;changed()};
      label.append(cb,'Использовать остатки между комнатами');panel.append(label);
    }
    const note=document.createElement('div');
    if(order.transfers.length){
      const details=document.createElement('details'),summary=document.createElement('summary');
      summary.textContent='Какие остатки отложить · '+order.transfers.length;
      details.append(summary);
      for(const t of order.transfers){
        const line=document.createElement('p');line.textContent=transferText(t);details.append(line);
      }
      panel.append(details);
    }else if(order.enabled)note.textContent='Подходящих остатков для других комнат нет.';
    panel.append(note);need.append(panel);
  }
  box.appendChild(need);

  plans.forEach((p, i) => {
    const r = rooms[i], el = document.createElement('div');
    el.className = 'layout';
    const title = rooms.length > 1 ? `Комната ${i + 1}` : 'Раскладка';
    if (r.mode && !p) {
      const rate=r.diagonal?S.waste.diagonal:S.waste.straight;
      el.innerHTML = '<div class="layout-head"><b>Комната '+(i+1)+'</b></div><p class="muted small">По площади '+rub(r.area)+' м² + '+rate+'% на подрезку. Без схемы раскроя.</p>';
      if(r.mode==='draw') el.append(planPreview(state.rooms[i]));
      box.appendChild(el);
      return;
    }
    if (!p) {
      el.innerHTML = `<div class="layout-head"><b>${title}</b></div><p class="muted small">Для этой комнаты схему построить не удалось — досок посчитано по площади с запасом.</p>`;
      box.appendChild(el);
      return;
    }
    const how = `${pl(p.boards, 'доска', 'доски', 'досок')} · ${p.contour&&p.dir!=='diag'?(p.dir==='cross'?'по высоте':'по ширине'):DIR_NAMES[p.dir]}, ${SCHEME_NAMES[p.scheme]}`;
    const hint = !VIEWER && p.hint
      ? `<div class="hint">Если класть ${DIR_NAMES[p.hint.dir]}, ${SCHEME_NAMES[p.hint.scheme]}, хватит ${pl(p.hint.boards, 'доски', 'досок', 'досок')}. <button class="link apply">Так и сделать</button></div>` : '';
    el.innerHTML = `<div class="layout-head"><b>${title}</b><span class="muted small">${how}</span></div>${hint}
      <div class="seg view-sw"><button data-v="look">Вид сверху</button><button data-v="plan">Чертёж</button></div>
      <div class="lay-pic"></div><p class="muted small lay-legend"></p>
      <details class="cuts"><summary>Резы для мастера</summary><ol>${cutList(p).map(t => `<li>${esc(t)}</li>`).join('')}</ol></details>`;
    if(p.shared){
      const info=document.createElement('p');info.className='roomBalance';
      info.textContent='Новых досок — '+p.fresh+' · остатков из других комнат — '+(p.boards-p.fresh);
      el.querySelector('.view-sw').before(info);
    }
    if(p.autoChoice)explainChoice(el,p,i);
    if(p.deviations||p.warnings.length){
      const alert=document.createElement('p');alert.className='hint cutAlert';
      const text=[];
      if(p.deviations){
        text.push('Смещение скорректировано на '+p.deviations+' из '+p.rows.length+(p.rows.some(row=>row.part)?' участков.':' рядов.'));
      }
      if(p.warnings.length)text.push('Проверьте короткие детали и стыки в рядах '+[...new Set(p.warnings.map(i=>(p.rows[i].band??i)+1))].join(', ')+'.');
      alert.textContent=text.join(' ');
      el.querySelector('.view-sw').before(alert);
    }
    if(p.contour){
      const note=document.createElement('p');note.className='muted small';
      note.textContent='По контуру · '+rub(r.area)+' м² · '+(p.rows.at(-1).band+1)+' рядов. Зазор 10 мм, пропил 3 мм. В списке указаны заготовки до подгонки по стенам. Выступы и углы перенесите по месту.'+(p.warnings.length?' Проверьте отмеченные участки в списке резов.':'');
      el.querySelector('.cuts').before(note);
      el.querySelector('.cuts').classList.add('contourCuts');
      el.querySelector('.cuts summary').textContent='Раскрой по рядам · '+p.boards+' досок';
    }
    if (hint) el.querySelector('.apply').onclick = () => { state.rooms[i].keepScheme=false;state.rooms[i].dir = p.hint.dir; state.rooms[i].scheme = p.hint.scheme; renderRooms(); };
    const pic = el.querySelector('.lay-pic'), legend = el.querySelector('.lay-legend');
    el._draw = () => {
      el.querySelectorAll('.view-sw button').forEach(b => b.classList.toggle('on', b.dataset.v === state.view));
      legend.textContent = p.contour ?
        (state.view==='plan'?'Целые доски — коричневые, подрезанные — жёлтые, остатки — оранжевые. ':'Штриховка показывает повторно использованные обрезки. ')+
        'На схеме длины округлены до см. В списке ниже — размеры в мм и номер исходной доски.'+
        (p.dir==='diag'?' Ряды по диагонали, размеры заготовок до угловой подрезки.':p.dir==='cross'?' Ряды слева направо, участки сверху вниз.':' Ряды сверху вниз, участки слева направо.'):
        LAY_LEGEND[state.view];
      texFor(decor).then(tex => {
        if(!el.isConnected)return;
        if(p.contour)p.trim=lastResult?.skirting?.color;
        const look = drawLayout(p, 'look', tex), plan = drawLayout(p, 'plan', null);
        if(!p.contour && lastResult?.skirting) trimOnRect(look,r,lastResult.skirting);
        layoutCanvases[i] = { look, plan };
        pic.innerHTML = '';
        pic.appendChild(state.view === 'look' ? look : plan);
      });
    };
    el.querySelectorAll('.view-sw button').forEach(b => b.onclick = () => { state.view = b.dataset.v; $$('#layoutBox .layout').forEach(x => x._draw?.()); });
    el._draw();
    box.appendChild(el);
  });
}

function underlayNow() {
  const id = state.ul || S.underlay;
  return catalog.underlay.find(u => u.id === id) || catalog.underlay[0];
}
function skirtingNow() {
  const id = VIEWER ? state.sk : state.sk ?? S.skirting;
  return catalog.skirting.find(u => u.id === id);
}

// Выбор подложки и плинтуса прямо в расчёте
function fillPicks() {
  // по сериям (первое слово названия), чтобы длинный список было легко листать
  const opt = (list, cur) => {
    const groups = {};
    list.forEach(u => (groups[u.name.split(' ')[0]] ||= []).push(u));
    return Object.entries(groups).map(([g, items]) => `<optgroup label="${esc(g)}">` + items.map(u =>
      `<option value="${u.id}"${u.id === cur?.id ? ' selected' : ''}>${esc(u.name)} — ${rub(u.price)} руб.</option>`).join('') + '</optgroup>').join('');
  };
  $('#pickUnderlay').innerHTML = opt(catalog.underlay, underlayNow());
  $('#pickUnderlay').parentElement.hidden = $('#setUnderlay').parentElement.hidden = !UNDERLAY_ENABLED || !catalog.underlay.length;
  $('#pickSkirting').innerHTML = '<option value="">Без плинтуса</option>' + opt(catalog.skirting, skirtingNow());
  for (const id of ['#initialSk','#installSk']){
    $(id).innerHTML=$('#pickSkirting').innerHTML;
    $(id).value=$('#pickSkirting').value;
    $(id).onchange=e=>chooseSkirting(e.target.value);
  }
  if (current()) syncSkirting();
  $('#picks').hidden = !catalog.skirting.length && (!UNDERLAY_ENABLED || !catalog.underlay.length);
}
$('#pickUnderlay').onchange = e => { state.ul = e.target.value; changed(); };
$('#pickSkirting').onchange = e => chooseSkirting(e.target.value);

function lineDetail(l, decor, underlay, skirting) {
  let s = `${l.qty} ${l.unit}`;
  if (l.key === 'laminate' && l.unit === 'дос.') s = `${pl(l.qty, 'доска', 'доски', 'досок')} (${rub(l.m2)} м²) · ${decor.name} ${decor.id}`;
  else if (l.key === 'laminate' && l.spare != null) s += ` (${l.pcs} шт., останется ${l.spare}) · ${decor.name} ${decor.id}`;
  else if (l.key === 'laminate') s += ` (${rub(l.m2)} м²) · ${decor.name} ${decor.id}`;
  if (l.key === 'underlay') s += ` · ${underlay.name}`;
  if (l.key === 'skirting') s += ` по ${rub(skirting.length_m)} м · ${skirting.name} · с запасом 5% нужно ${rub(l.len)} м`;
  if (l.pack === 1 && l.price != null) s += ' × ' + rub(l.price) + ' руб.';
  if (l.pack === 2) s += ' · ' + l.packs + ' уп. ' + (l.key === 'caps' ? '(Л+П)' : 'по 2 шт.') + ' × ' + rub(l.price) + ' руб.' + (l.pending ? ' · ожидается поставка' : '');
  return s;
}

// ================= Отправка =================
// Все параметры расчёта — в адресе ссылки, сервер не нужен
function shareUrl() {
  const p = new URLSearchParams();
  p.set('d', state.decorId);
  if(lastResult?.order.enabled&&lastResult.plans.filter(Boolean).length>1)p.set('joint','1');
  p.set('pm', decorPrice(current()));
  if(!VIEWER||params.has('rows'))p.set('rows','2');
  p.set('room', RDIR);
  p.set('along', lay() ? '1' : '0');
  p.set('light', $('#dusk').value);
  if (!legacyEstimate) p.set('cut','1');
  if(state.rooms.some(r=>r.mode==='draw')&&(!VIEWER||params.get('shape')==='1'))p.set('shape','1');
  p.set('r', state.rooms.map((r,i)=>RoomPlan.encode({...r,dir:lastResult?.plans[i]?.dir||(r.dir==='auto'?'long':r.dir),scheme:lastResult?.plans[i]?.scheme||(r.scheme==='auto'?'deck':r.scheme)})).join(';'));
  p.set('u', [!!lastResult?.underlay, !!lastResult?.skirting, state.use.accessories].map(Number).join(''));
  if (lastResult?.underlay) p.set('ul', lastResult.underlay.id);
  if (lastResult?.skirting) p.set('sk', lastResult.skirting.id);
  if (lastResult?.res.fittings && Object.keys(fitCounts).length) p.set('fc', fitKeys.map(k => fitCounts[k] ?? '').join(','));
  if (lastResult?.res.fittings && Object.keys(fitPrices).length) p.set('fp', fitKeys.map(k => fitPrices[k] ?? '').join(','));
  p.set('w', S.waste.straight + ',' + S.waste.diagonal);
  p.set('rs', reserveNow() + ',' + (S.sellBy === 'pack' ? 1 : 0));
  p.set('n', state.number);
  if (FAV.length) p.set('f', FAV.join(','));               // получатель увидит только этот декор и избранное
  if (S.name) p.set('pn', S.name);
  if (S.phone) p.set('pp', S.phone);
  return location.origin + location.pathname + '?' + p.toString();
}

function shareText() {
  const { res, decor, underlay, skirting } = lastResult;
  const out = [`Расчёт пола № ${state.number}`, `Ламинат EGGER: ${decor.name} (${decor.id})`,
    `Площадь: ${rub(res.area)} м²`, ''];
  state.rooms.forEach((room,i)=>{
    const r=roomNums(room);
    const actual=lastResult.plans[i];
    if(actual)out.push('Укладка в комнате '+(i+1)+' — '+actualDirection(actual)+', '+SCHEME_NAMES[actual.scheme]+(actual.requested?' (автозамена)':''));
    if(actual)out.push('Комната '+(i+1)+' · '+rub(r.area??r.length*r.width)+' м² · новых досок '+actual.fresh+' · остатков из других комнат '+(actual.boards-actual.fresh));
    else if(r?.mode) out.push('Комната '+(i+1)+' · '+rub(r.area)+' м² + '+(r.diagonal?S.waste.diagonal:S.waste.straight)+'% на подрезку'+(r.run?' · под плинтус '+rub(r.run)+' м':''));
  });
  if(lastResult.order.transfers.length)out.push($('#jointInfo').textContent);
  if (res.boards) out.push(`Нужно купить ${purchaseText(res.lines[0])}: ${pl(decor.boards_floor, 'доска уйдёт', 'доски уйдут', 'досок уйдёт')} на пол, ещё ${decor.boards_reserve} — запас на случай скола или ошибки при резке.`, '');
  for (const l of res.lines) out.push(`${NAMES[l.key]}: ${lineDetail(l, decor, underlay, skirting)} — ${l.sum == null ? 'цена не учтена' : rub(l.sum) + ' руб.'}`);
  if (fittingNote(res)) out.push(fittingNote(res));
  out.push('', `${res.partial ? 'ПРОМЕЖУТОЧНАЯ СУММА' : 'ИТОГО'}: ${rub(res.total)} руб.`, `Цена ламината в «Материке» на ${$('#updated').textContent}.`);
  if (decor.price_date) out.push(estimateNote(decor));
  if (S.name || S.phone) out.push(`Консультант EGGER: ${[S.name, S.phone].filter(Boolean).join(', ')}`);
  out.push('', 'Посмотреть расчёт и пол в комнате:', shareUrl());
  return out.join('\n');
}

// Запись в журнал (для «Итогов»). Один номер — одна запись
function logCalc() {
  if (!lastResult || LOG.some(x => x.n === state.number)) return;
  LOG.push({ t: Date.now(), n: state.number, d: state.decorId, a: +lastResult.res.area.toFixed(2), s: lastResult.res.total, b: false });
  if (LOG.length > 2000) LOG = LOG.slice(-2000);
  saveLog();
}

function needResult() {
  if (lastResult) return true;
  alert('Сначала введите размеры комнаты');
  return false;
}

$('#share').onclick = async () => {
  if (!needResult()) return;
  const text = shareText();
  logCalc(); state.shared = true;
  if (navigator.share) {
    const data = { title: 'Расчёт пола ' + state.number, text };
    // картинка комнаты с выбранным полом — если телефон умеет отправлять файлы
    const blob = await photoBlob().catch(() => null);
    const file = blob && new File([blob], `pol-${state.number}.jpg`, { type: 'image/jpeg' });
    // схемы раскладки: как будет выглядеть и чертёж
    const pics = await Promise.all(layoutCanvases.flatMap((c, i) => !c ? [] : ['look', 'plan'].map(m =>
      new Promise(ok => c[m].toBlob(b => ok(b && new File([b], `raskladka-${i + 1}-${m === 'look' ? 'vid' : 'chertezh'}.png`, { type: 'image/png' })))))));
    const files = [file, ...pics].filter(Boolean);
    if (files.length && navigator.canShare?.({ files })) data.files = files;
    else if (file && navigator.canShare?.({ files: [file] })) data.files = [file];
    try { await navigator.share(data); } catch (e) {
      // если с картинкой не вышло (кроме «закрыли меню») — отправляем только текст
      if (data.files && e.name !== 'AbortError') { delete data.files; try { await navigator.share(data); } catch (e2) {} }
    }
  } else {
    copyText(text);
  }
};
$('#copy').onclick = () => { if (needResult()) { copyText(shareText()); logCalc(); state.shared = true; } };
function copyText(text) {
  const ok = () => toast('Текст скопирован — вставьте его в Viber или Telegram');
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(ok, () => fallbackCopy(text, ok));
  else fallbackCopy(text, ok);
}
function fallbackCopy(text, ok) {
  const t = document.createElement('textarea');
  t.value = text; document.body.appendChild(t); t.select();
  try { document.execCommand('copy'); ok(); } catch (e) { alert(text); }
  t.remove();
}
$('#qr').onclick = () => {
  if (!needResult()) return;
  logCalc(); state.shared = true;
  const q = qrcode(0, 'M');
  q.addData(shareUrl(), 'Byte');
  try { q.make(); } catch { toast('Для QR слишком много стен. Отправьте расчёт ссылкой.'); return; }
  $('#qrBox').innerHTML = q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  $('#qrDlg').showModal();
};

function toast(msg) {
  const t = Object.assign(document.createElement('div'), { className: 'toast', textContent: msg });
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2500);
}

// ================= Меню промоутера =================
// Вход: долгое нажатие на логотип (0,8 с) + PIN
let pressTimer;
$('#logo').addEventListener('pointerdown', () => { pressTimer = setTimeout(askPin, 800); });
['pointerup', 'pointerleave', 'pointercancel'].forEach(e => $('#logo').addEventListener(e, () => clearTimeout(pressTimer)));
$('#logo').addEventListener('contextmenu', e => e.preventDefault());

// Роли: владелец (S.pin) — всё; доверенное лицо (S.pin2) — итоги, декоры, цены, свои контакты;
// получатель ссылки (VIEWER) — только смотрит, меню не открывается.
let ROLE = null;
function pinDialog(msg, onPin) {
  $('#pinMsg').textContent = msg;
  $('#pinInp').value = '';
  $('#pinDlg').showModal();
  $('#pinInp').focus();
  $('#pinOk').onclick = () => {
    const v = $('#pinInp').value.trim();
    if (!/^\d{4}$/.test(v)) { $('#pinMsg').textContent = 'Нужно ровно 4 цифры'; return; }
    if (onPin(v) === false) { $('#pinMsg').textContent = 'Неверный PIN'; $('#pinInp').value = ''; return; }
    $('#pinDlg').close();
  };
}
function askPin() {
  if (VIEWER) return;
  if (!S.pin) return pinDialog('Придумайте PIN владельца из 4 цифр', v => { S.pin = v; saveSettings(); openPromo('owner'); });
  pinDialog('Введите PIN', v => {
    if (v === S.pin) return openPromo('owner');
    if (S.pin2 && v === S.pin2) return openPromo('trusted');
    return false;
  });
}
$('#pinCancel').onclick = () => $('#pinDlg').close();
$('#pinInp').onkeydown = e => { if (e.key === 'Enter') $('#pinOk').click(); };
$('#pinReset').onclick = () => { if (ROLE !== 'owner') return; closeInvites(); ROLE = null; S.pin = null; saveSettings(); $('#promo').hidden = true; askPin(); };
$('#pin2Set').onclick = () => {
  if (ROLE !== 'owner') return;
  pinDialog('PIN для доверенного лица (4 цифры)', v => {
    if (v === S.pin) { toast('Должен отличаться от вашего PIN'); return; }
    S.pin2 = v; saveSettings(); toast('Доступ доверенному лицу выдан');
  });
};
$('#pin2Del').onclick = () => { if (ROLE !== 'owner') return; S.pin2 = null; saveSettings(); toast('Доступ доверенного лица убран'); };

const inviteDialog = $('#inviteDialog');
function closeInvites() {
  $('#invitePanel').replaceChildren();
  inviteDialog.close();
}
$('#inviteOpen').onclick = () => {
  if (VIEWER || ROLE !== 'owner' || $('#promo').hidden) return;
  if(location.hostname==='127.0.0.1'||location.hostname==='localhost'){
    window.open('https://pol-private-demo.private-demo.workers.dev/admin','_blank','noopener,noreferrer');
    return;
  }
  const panel = document.createElement('iframe');
  panel.title = 'Управление приглашениями';
  panel.src = 'https://pol-private-demo.private-demo.workers.dev/invite-panel';
  panel.referrerPolicy = 'no-referrer';
  panel.allow = 'clipboard-write';
  $('#invitePanel').replaceChildren(panel);
  inviteDialog.showModal();
};
$('#inviteClose').onclick = closeInvites;
inviteDialog.onclose = () => $('#invitePanel').replaceChildren();
window.addEventListener('pagehide', closeInvites);

function openPromo(role) {
  closeInvites();
  ROLE = role;
  $$('#promo .owner-only').forEach(el => el.hidden = role !== 'owner');
  $('#promoTitle').textContent = role === 'owner' ? 'Меню владельца' : 'Меню промоутера';
  $('#pin2Del').disabled = !S.pin2;
  $('#promo').hidden = false;
  document.body.style.overflow = 'hidden';
  $('#hideOut').checked = S.hideOut;
  $('#setUnderlay').innerHTML = catalog.underlay.map(u => `<option value="${u.id}">${esc(u.name)} — ${rub(u.price)} руб.</option>`).join('');
  $('#setUnderlay').value = S.underlay || catalog.underlay[0]?.id;
  $('#setSkirting').innerHTML = '<option value="">Без плинтуса</option>' + catalog.skirting.map(u => `<option value="${u.id}">${esc(u.name)} — ${rub(u.price)} руб.</option>`).join('');
  $('#setSkirting').value = S.skirting || '';
  $('#wasteS').value = S.waste.straight;
  $('#wasteD').value = S.waste.diagonal;
  $('#resS').value = S.reserve.straight;
  $('#resD').value = S.reserve.diag;
  $('#sellBy').value = S.sellBy;
  $('#pName').value = S.name;
  $('#pPhone').value = S.phone;
  renderDecorAdmin();
  renderStats();
}
$('#promoClose').onclick = () => {
  closeInvites();
  ROLE = null;
  $('#promo').hidden = true;
  document.body.style.overflow = '';
  renderFilters(); renderRibbon(); changed();
};

// Сохраняем сразу при изменении
$('#hideOut').onchange = e => { S.hideOut = e.target.checked; saveSettings(); renderDecorAdmin(); };
$('#setUnderlay').onchange = e => { S.underlay = e.target.value; saveSettings(); fillPicks(); changed(); };
$('#setSkirting').onchange = e => { S.skirting = e.target.value; state.sk = null; saveSettings(); fillPicks(); changed(); };
$('#wasteS').onchange = e => { const v = parseNum(e.target.value); if (v >= 0 && v < 50) S.waste.straight = v; e.target.value = S.waste.straight; saveSettings(); };
$('#resS').onchange = e => { const v = Math.round(parseNum(e.target.value)); if (v >= 0 && v <= 50) S.reserve = { ...S.reserve, straight: v }; e.target.value = S.reserve.straight; saveSettings(); changed(); };
$('#resD').onchange = e => { const v = Math.round(parseNum(e.target.value)); if (v >= 0 && v <= 50) S.reserve = { ...S.reserve, diag: v }; e.target.value = S.reserve.diag; saveSettings(); changed(); };
$('#sellBy').onchange = e => { S.sellBy = e.target.value; saveSettings(); changed(); };
$('#wasteD').onchange = e => { const v = parseNum(e.target.value); if (v >= 0 && v < 50) S.waste.diagonal = v; e.target.value = S.waste.diagonal; saveSettings(); };
$('#pName').oninput = e => { S.name = e.target.value.trim(); saveSettings(); };
$('#pPhone').oninput = e => { S.phone = e.target.value.trim(); saveSettings(); };

// Список декоров: вкл/выкл, порядок, значок, цена, по умолчанию
function orderedAll() {
  const pos = id => { const i = S.order.indexOf(id); return i < 0 ? 1e6 + catalog.decors.findIndex(d => d.id === id) : i; };
  return catalog.decors.slice().sort((a, b) => pos(a.id) - pos(b.id));
}
function renderDecorAdmin() {
  const box = $('#decorAdmin');
  box.innerHTML = '';
  const all = orderedAll();
  S.order = all.map(d => d.id);
  all.forEach((d, i) => {
    const cfg = S.decors[d.id] || (S.decors[d.id] = {});
    const row = document.createElement('div');
    const hidden = S.hideOut && !d.in_stock;
    row.className = 'adm' + (cfg.off || hidden ? ' off' : '');
    row.innerHTML = `
      <input type="checkbox" class="on" ${cfg.off ? '' : 'checked'} title="Показывать">
      <span class="sw" style="${swatchStyle(d)}"></span>
      <div class="adm-name"><b>${esc(d.name)}</b><span class="muted small">${d.id} · ${d.in_stock ? 'в наличии' : 'нет в наличии'}${hidden ? ' (скрыт)' : ''}</span>
        <div class="adm-ctl">
          <select class="bdg"><option value="">без значка</option>${Object.entries(BADGES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
          <input class="pr" inputmode="decimal" placeholder="${rub(d.price_m2)}" title="Своя цена за м²">
          <button class="def ${S.defaultDecor === d.id ? 'is' : ''}" title="При открытии">●</button>
        </div>
      </div>
      <div class="arrows"><button class="up" ${i ? '' : 'disabled'}>▲</button><button class="dn" ${i < all.length - 1 ? '' : 'disabled'}>▼</button></div>`;
    row.querySelector('.bdg').value = cfg.badge || '';
    row.querySelector('.pr').value = cfg.price || '';
    row.querySelector('.on').onchange = e => { cfg.off = !e.target.checked; saveSettings(); renderDecorAdmin(); };
    row.querySelector('.bdg').onchange = e => { cfg.badge = e.target.value || undefined; saveSettings(); };
    row.querySelector('.pr').onchange = e => {
      const v = parseNum(e.target.value);
      cfg.price = v > 0 ? v : undefined; e.target.value = cfg.price || ''; saveSettings();
    };
    row.querySelector('.def').onclick = () => { S.defaultDecor = d.id; saveSettings(); renderDecorAdmin(); };
    const move = k => { const o = S.order; [o[i], o[i + k]] = [o[i + k], o[i]]; saveSettings(); renderDecorAdmin(); };
    row.querySelector('.up').onclick = () => move(-1);
    row.querySelector('.dn').onclick = () => move(1);
    box.appendChild(row);
  });
  saveSettings();
}

// Итоги за период
let statDays = 1;
$$('#statPeriod button').forEach(b => b.onclick = () => {
  $$('#statPeriod button').forEach(x => x.classList.toggle('on', x === b));
  statDays = +b.dataset.p; renderStats();
});
function renderStats() {
  const from = statDays ? new Date().setHours(0, 0, 0, 0) - (statDays - 1) * 864e5 : 0;
  const rows = LOG.filter(x => x.t >= from);
  const sum = rows.reduce((s, x) => s + x.s, 0);
  const top = {};
  rows.forEach(x => top[x.d] = (top[x.d] || 0) + 1);
  const topList = Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([id, n]) => `${esc(catalog.decors.find(d => d.id === id)?.name || id)} (${id}) — ${n}`);
  const bought = rows.filter(x => x.b).length;
  $('#stats').innerHTML = `
    <div class="kpi"><div><b>${rows.length}</b><span>расчётов</span></div>
      <div><b>${rows.length ? rub(sum / rows.length) : '—'}</b><span>средний чек, руб.</span></div>
      <div><b>${bought}</b><span>купили</span></div></div>
    ${topList.length ? '<p class="small"><b>Чаще всего:</b><br>' + topList.join('<br>') + '</p>' : '<p class="muted small">Пока нет расчётов за период</p>'}
    <ul class="log">${rows.slice(-30).reverse().map(x => `
      <li><span>${new Date(x.t).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
        · ${x.n} · ${x.d} · ${rub(x.a)} м² · <b>${rub(x.s)}</b></span>
        <label><input type="checkbox" data-n="${x.n}" ${x.b ? 'checked' : ''}> купил</label></li>`).join('')}</ul>`;
  $$('#stats .log input').forEach(cb => cb.onchange = () => {
    const x = LOG.find(r => r.n === cb.dataset.n);
    if (x) { x.b = cb.checked; saveLog(); renderStats(); }
  });
}

// Экспорт / импорт настроек файлом
$('#exportBtn').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ settings: S, log: LOG }, null, 1)], { type: 'application/json' }));
  a.download = 'pol-za-minutu-nastroyki.json';
  a.click();
};
$('#importBtn').onclick = () => $('#importFile').click();
$('#importFile').onchange = async e => {
  try {
    const data = JSON.parse(await e.target.files[0].text());
    if (!data.settings) throw new Error();
    S = { ...DEFAULTS, ...data.settings };
    if (Array.isArray(data.log)) LOG = data.log;
    saveSettings(); saveLog(); openPromo();
    toast('Настройки загружены');
  } catch (err) { alert('Не получилось прочитать файл настроек'); }
  e.target.value = '';
};

// ================= Режим просмотра по ссылке =================
function applyViewerParams() {
  document.body.classList.add('viewer');
  if (params.get('sk')) state.sk = params.get('sk');
  const fp = (params.get('fp') || '').split(',');
  if (fp.length === 4) fitKeys.forEach((key,i) => setFitPrice(key, fp[i]));
  const fc = (params.get('fc') || '').split(',');
  if (fc.length === 4) fitKeys.forEach((key,i) => setFit(key, fc[i]));
  if (!params.has('d')) {                                  // ссылка «избранное»: только подборка полов
    $('#viewerBar').hidden = false;
    $('#viewerBar').textContent = params.get('choice') === '1' && SENT.size === 1 ? 'Выбранный пол' : 'Подборка полов для вас';
    return;
  }
  const rooms = (params.get('r') || '').split(';').map(s => s.split(',')).filter(a => a.length >= 4)
    .map(RoomPlan.decode);
  if (rooms.length) state.rooms = rooms;
  const u = params.get('u') || '111';
  state.use = { underlay: u[0] === '1', skirting: u[1] === '1', accessories: u[2] === '1' };
  const [ws, wd] = (params.get('w') || '').split(',').map(parseNum);
  if (ws >= 0 && wd >= 0) S.waste = { straight: ws, diagonal: wd };
  const [rs, pk] = (params.get('rs') || '').split(',');
  if (rs !== undefined && rs !== '' && +rs >= 0) state.reserve = +rs;
  if (pk) S.sellBy = pk === '1' ? 'pack' : 'pcs';
  if (params.get('ul')) S.underlay = state.ul = params.get('ul');
  state.number = params.get('n') || state.number;
  state.decorId = catalog.decors.some(x => x.id === params.get('d')) ? params.get('d') : null;   // левый код в ссылке — не пустой декор
  // Цена — та, что была в расчёте у промоутера
  const pm = parseNum(params.get('pm'));
  S.decors = {}; S.hideOut = false; S.order = [];
  if (pm > 0) S.decors[state.decorId] = { price: pm };
  document.body.classList.add('viewer');
  const name = params.get('pn'), phone = params.get('pp');
  $('#viewerBar').hidden = false;
  $('#viewerBar').textContent = `Ваш расчёт № ${state.number}`;
  if (name || phone) {
    $('#contact').hidden = false;
    $('#contact').innerHTML = `Консультант EGGER: <b>${esc(name || '')}</b> `
      + (phone ? `<a href="tel:${esc(phone.replace(/[^\d+]/g, ''))}">${esc(phone)}</a>` : '');
  }
  $('#addRoom').hidden = true;
}

// ================= Запуск =================
Promise.all([
  fetch('data/catalog.json', { cache: 'no-cache' }).then(r => r.json()),
  fetch('data/rooms.json', { cache: 'no-cache' }).then(r => r.json()).catch(() => ({ living: [true, true, true, true] }))
    .then(have => Promise.all(ROOMS.flatMap(([r]) => ['', 'night/', 'x/', 'x/night/'].map((n, k) => have[r]?.[k]
      ? fetch(`data/${r}/${n}index.json`, { cache: 'no-cache' }).then(x => x.json()).catch(() => []) : [])))),
])
  .then(([c, lists]) => {
    ROOMS.forEach(([r], i) => { const [day, night, xday, xnight] = lists.slice(4 * i, 4 * i + 4); LISTS[r] = { day, night, xday, xnight }; });
    renderRoomSw();
    const selected = VIEWER && ROOMS.find(([id]) => id === params.get('room') && LISTS[id].day.length);
    const room = selected ? selected[0] : 'living';
    LAY = VIEWER && params.get('along') === '1' && LISTS[room].xday.length ? 'x/' : '';
    setRoom(room, false);
    if (VIEWER && NIGHT.length) {
      const light = Number(params.get('light'));
      $('#dusk').value = Number.isFinite(light) ? Math.max(0, Math.min(100, light)) : 0;
      $('#roomNight').style.opacity = $('#dusk').value / 100;
      evening = $('#dusk').value > 50;
    }
    const sent = (params.get('f') || '').split(',').filter(id => c.decors.some(d => d.id === id));
    if (sent.length) { FAV = VIEWER ? sent : [...new Set([...FAV, ...sent])]; saveFav(); }
    catalog = c;
    $('#updated').textContent = new Date(c.updated).toLocaleDateString('ru-RU');
    if (VIEWER) applyViewerParams();
    renderFilters();
    state.decorId = state.decorId || S.defaultDecor;
    renderRibbon();
    renderRooms();
    fillPicks();
    if (params.get('compare') === '1' && !params.has('d') && sent.length >= 2) openComparison(params.get('split') ?? 50);
  })
  .catch(err => {
    console.error(err);
    $('#calcInfo').textContent = 'Не удалось загрузить каталог (data/catalog.json)';
  });

// Работа без интернета: сохраняем файлы сайта в телефоне
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Размер комнаты всегда с нуля: браузер при «назад»/обновлении подставлял прошлые цифры
addEventListener('pageshow', e => {
  if (VIEWER) return;

  state.rooms = [{ length: '', width: '', doors: 1, dir: 'auto', scheme: 'auto' }]; state.reserve = null;
  if (catalog) renderRooms();
});

// Один расчёт на три шага и на сводное представление.
function roomCuts(r){
 const plan=lastResult?.res.skPlan;
 if(!plan)return null;
 let first=0;
 for(const other of state.rooms){
   if(other===r)break;
   first+=skirtingSpans(roomNums(other)).filter(x=>Math.round(x*1000)>0).length;
 }
 const count=skirtingSpans(roomNums(r)).filter(x=>Math.round(x*1000)>0).length;
 const boards=plan.boards.map(b=>b.filter(c=>c.span>=first&&c.span<first+count)
   .map(c=>({...c,span:c.span-first}))).filter(b=>b.length);
 return {boards,joints:boards.flat().length-count};
}
const stages=['pick','plan','lay','cost'];
function planPreview(r){
 const h=document.createElement('div');h.className='mapPreview live-plan';
 mount(h,r,{current,viewer:true,preview:true,skirting:()=>lastResult?.skirting,texture:texFor,axis:()=>lastResult?.plans[state.rooms.indexOf(r)]?.dir||r.dir,scheme:()=>lastResult?.plans[state.rooms.indexOf(r)]?.scheme||r.scheme,plan:()=>roomCuts(r)});
 return h;
}
function trimOnRect(canvas,r,item){
 const g=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
 const a=Math.max(r.length,r.width),b=Math.min(r.length,r.width);
 let doors=r.doors;
 g.save();g.lineWidth=12;g.strokeStyle=item.color;g.shadowColor='#432b1a';g.shadowBlur=4;
 for(const [x,y,dx,dy,len] of [[0,0,w,0,a],[0,h,w,0,a],[0,0,0,h,b],[w,0,0,h,b]]){
  const n=Math.min(doors,Math.floor(len/.9+1e-9)),run=(len-n*.9)/(n+1);doors-=n;
  for(let j=0;j<=n;j++){
   const t=j*(run+.9)/len,u=t+run/len;
   g.beginPath();g.moveTo(x+dx*t,y+dy*t);g.lineTo(x+dx*u,y+dy*u);g.stroke();
  }
 }
 g.restore();
}
function install(){
 const box=$('#installRooms');
 if($('#layoutBox').parentNode!==box)box.append($('#layoutBox'));
 box.querySelectorAll('.roomSettings').forEach(el=>el.remove());
 if(!lastResult)return;
 const {rooms,decor,skirting,res}=lastResult;
 $('#layProduct').textContent=decor.name+' · '+decor.board_len_mm+' × '+decor.board_w_mm+' мм';
 rooms.forEach((r,i)=>{
  const card=document.createElement('div');card.className='roomSettings';
  const layout=box.querySelectorAll('.layout')[i];
  if(layout)layout.prepend(card);else box.append(card);
  card.innerHTML='<h3>Комната '+(i+1)+' · '+rub(r.area??r.length*r.width)+' м²</h3>';
  for(const cls of ['dirs','schemes']){
   const source=$$('.room')[i].querySelector('.'+cls);
   if(source.hidden)continue;
   const control=source.cloneNode(true);
   control.querySelectorAll('button').forEach(b=>b.onclick=()=>source.querySelector('[data-v="'+b.dataset.v+'"]').click());
   card.append(source.previousElementSibling.cloneNode(true),control);
  }
 });
 $('#spareCount').textContent=reserveNow();
 $('#includeParts').hidden=!skirting||!!res.missingRun;
 $('#withParts').checked=state.use.accessories;
 $('#trimInfo').textContent=res.missingRun?'Для плинтуса нужны размеры стен.':skirting?skirting.name+' · '+res.skPlan?.qty+' планок. '+fittingNote(res):'Без плинтуса';
}
$('#less').onclick=()=>{state.reserve=Math.max(0,reserveNow()-1);changed()};
$('#more').onclick=()=>{state.reserve=Math.min(50,reserveNow()+1);changed()};
$('#withParts').onchange=e=>{state.use.accessories=e.target.checked;changed()};
function cutChecklist(stage){
 if(VIEWER)return;
 $$('.cutCheck').forEach(el=>el.remove());
 if(!['plan','lay','all'].includes(stage))return;
 const decor=catalog&&current(),boards=!!decor&&hasBoard(decor);
 state.rooms.forEach((room,i)=>{
  const parent=stage==='lay'?$$('#installRooms .roomSettings')[i]:$$('#rooms .room')[i];
  if(!parent)return;
  const n=roomNums(room),draw=room.mode==='draw',area=room.mode==='area',rect=!area&&!draw;
  const ready=!!lastResult?.plans[i];
  const box=document.createElement('details');box.className='cutCheck';
  box.open=!ready&&(area||draw||!!room.width||!!room.length);
  const title=document.createElement('summary');title.textContent=ready?'✓ Раскрой досок готов':'Что нужно для раскроя досок';
  box.append(title);
  function line(ok,text){
   const el=document.createElement('div');el.className=ok?'done':'todo';
   el.textContent=(ok?'✓  ':'○  ')+text;box.append(el);
  }
  function action(label,fn){
   const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;box.append(b);
  }
  line(boards,boards?'Доска '+decor.board_len_mm+' × '+decor.board_w_mm+' мм':'Выберите ламинат с размерами доски');
  if(draw){
    line(!!n,n?'Контур замкнут · '+rub(n.area)+' м²':'Замкните контур без пересечений');
    if(n)line(ready,ready?'По контуру · '+lastResult.plans[i].boards+' досок без запаса':'Проверка раскроя по стенам');
  }else{
    line(rect,'Выбран ввод по длине и ширине');
  line(rect&&n,rect&&n?'Длина '+n.length+' м, ширина '+n.width+' м':'Укажите длину и ширину в метрах');
  }
  if(ready){
   action('Открыть чертёж',()=>{
    setStep('lay');
    const el=$$('#layoutBox .layout')[i];
    el.querySelector('.view-sw [data-v=plan]').click();
    el.scrollIntoView({block:'center'});
   });
  }else{
   const hint=document.createElement('p');
   hint.textContent=draw?(!n?'Проверьте стены и дверные проёмы.':!lastResult?'Завершите замеры остальных комнат.':'Проверьте узкие проходы и зазоры. Сейчас доски рассчитаны по площади.'):area?'Одной площади недостаточно. Для прямоугольной комнаты введите обе стороны.':!n?'Каждая сторона должна быть больше 0 и меньше 100 м.':!lastResult?'Завершите замеры остальных комнат.':boards?'Для этих размеров схема не построена. Проверьте замеры и направление укладки.':'';
   if(hint.textContent)box.append(hint);
   if(!boards)action('Выбрать ламинат',()=>setStep('pick'));
   else if(draw)action('К рисунку',()=>{setStep('plan');$$('#rooms .room')[i].querySelector('.sketch').scrollIntoView({block:'center'})});
   else if(!rect||(!n&&stage!=='plan'))action('К размерам',()=>{
    setStep('plan');
    if(!rect)$$('#rooms .room')[i].querySelector('[data-mode=rect]').click();
    const el=$$('#rooms .room')[i];
    el.scrollIntoView({block:'center'});
    el.querySelector(room.length&&!room.width?'.wid':'.len').focus({preventScroll:true});
   });
  }
  parent.append(box);
 });
}
function syncFlow(){
 $$('#rooms .live-plan').forEach(h=>h.sync?.());
 $$('#rooms .room').forEach((el,i)=>{
   const p=lastResult?.plans[i];
   const selected=p?.requested?'auto':state.rooms[i]?.scheme;
   el.querySelectorAll('.schemes button').forEach(b=>{
     b.classList.toggle('on',b.dataset.v===selected);
     b.setAttribute('aria-pressed',String(b.dataset.v===selected));
   });
 });
 const stage=document.body.dataset.step,i=stages.indexOf(stage),res=lastResult?.res,d=catalog&&current();
 if(stage==='lay')install();
 else if($('#installRooms').contains($('#layoutBox')))$('#layoutCard').append($('#layoutBox'));
 cutChecklist(stage);
 renderStudio(stage,d);
 $('#skMap').hidden=!res?.skPlan;
 if(res?.skPlan){
  $('#mapInfo').textContent=lastResult.skirting.name+' · '+res.skPlan.qty+' планок · стыков '+res.skPlan.joints;
  $('#mapSections').innerHTML=res.skPlan.boards.map((cuts,j)=>'<div>№ '+(j+1)+' · '+cuts.map(c=>c.mm).join(' + ')+' мм</div>').join('')+'<p>'+$('#fitSpare').textContent+'</p>';
 }
 $('#backPlan').hidden=!!res||VIEWER;
 $('#dockNote').textContent=stage==='pick'?d?.name||'Подбор':res?(res.partial?'Неполная сумма':'Всего · '+rub(res.area)+' м²'):'Для расчёта';
 $('#dockValue').textContent=stage==='pick'?(d?rub(decorPrice(d))+' руб./м²':''):res?rub(res.total)+' руб.':'Укажите размеры';
 $('#prevStep').hidden=i<=0;
 $('#advance').textContent=['К комнате →','К укладке →','К смете →','Отправить'][i]||'';
 $('#advance').disabled=i>0&&!res;
 $$('#steps button').forEach((b,j)=>b.disabled=j>1&&b.dataset.step!=='all'&&!res);
}
function setStep(step){
 document.body.dataset.step=step;
 if(step==='pick'&&!VIEWER){
   $('body>header.top').append($('#viewPlace'));
   $('.visuals').append($('#dayNight'));
 }else{
   $('.col-left').prepend($('#viewPlace'));
   $('#altPick').before($('#dayNight'));
 }
 if(step==='pick'&&!VIEWER){
   $('#floorPanel .browseActions').after($('#ribbon'));$('#floorPanel').after($('#laySw'));$('#laySw').after($('.col-left .note'));
 }else{
   $('#q').after($('#ribbon'));$('#dayNight').after($('#laySw'));$('#floorPanel').before($('.col-left .note'));
 }
 $$('#steps button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.step===step)));
 scrollTo(0,0);if(catalog)syncFlow();
}
$$('#steps button').forEach(b=>b.onclick=()=>setStep(b.dataset.step));
$('#advance').onclick=()=>setStep(stages[stages.indexOf(document.body.dataset.step)+1]);
$('#prevStep').onclick=()=>setStep(stages[stages.indexOf(document.body.dataset.step)-1]);
$('#backPlan').onclick=()=>setStep('plan');
if(VIEWER&&!params.has('d')){$('#steps').hidden=$('#whole').hidden=true;setStep('pick')}
else setStep(VIEWER?'all':'pick');


import {samples as wallSamples} from './sk-data.js?v=103';
function renderWall(){
 const d=current(),item=state.use.skirting && skirtingNow(),sample=wallSamples[item?.id];
 const c=$('#wallTrim'),caption=$('#wallCaption');
 $('#wallFloor').style.cssText=swatchStyle(d);
 c.hidden=!item;
 c.dataset.profile=item?.id||'';
 caption.textContent=item?item.name+' · '+item.height_mm+' мм':'Без плинтуса';
 if(!item)return;
 c.height=Math.round(item.height_mm*1.6);
 const ctx=c.getContext('2d');
 ctx.fillStyle=item.color||'#ddd6cc';ctx.fillRect(0,0,c.width,c.height);
 const fallback=()=>{if(c.dataset.profile===item.id)caption.textContent+=' · условный цвет, нет фото'};
 if(!sample)return fallback();
 const img=new Image();
 img.onerror=fallback;
 img.onload=()=>{
  if(c.dataset.profile!==item.id)return;
  const [x,y,z,X,Y,Z]=sample.rect;
  for(let i=0;i<c.width;i++){
   const u=1-Math.abs(1-(i/400)%2);
   ctx.drawImage(img,(x+u*(X-x))*img.width/100,(y+u*(Y-y))*img.height/100,
    Math.max(1,(X-x)*img.width/40000),((z-y)+u*(Z-Y-z+y))*img.height/100,i,0,1,c.height);
  }
  const shade=ctx.createLinearGradient(0,0,0,c.height);
  shade.addColorStop(0,'#ffffff50');shade.addColorStop(.12,'#fff0');shade.addColorStop(.87,'#29170b00');shade.addColorStop(1,'#29170b33');
  ctx.fillStyle=shade;ctx.fillRect(0,0,c.width,c.height);
 };
 img.src='data/skirting/'+sample.file;
}
const places=$$('#viewPlace button');
places.forEach((b,i)=>b.onclick=()=>{
 $('.col-left').classList.toggle('atWall',!!i);
 $('#wallView').hidden=!i;
 places.forEach(el=>{el.classList.toggle('on',el===b);el.setAttribute('aria-pressed',String(el===b))});
 if(i&&catalog&&current())renderWall();
});
const palette=document.createElement('div');
palette.id='wallColors';
palette.setAttribute('role','group');
palette.setAttribute('aria-label','Цвет стены');
palette.textContent='Стена';
$('#wallView').before(palette);
for(const [name,color] of [['Белая','#ffffff'],['Бежевая','#ebe6db'],['Серая','#a5a6a7'],['Шалфейная','#82917e'],['Синяя','#475e76'],['Графитовая','#303135']]){
 const b=document.createElement('button');
 b.type='button';b.title=name;b.setAttribute('aria-label',name);
 b.style.setProperty('--swatch',color);
 b.setAttribute('aria-pressed',String(name==='Бежевая'));
 b.onclick=()=>{
  $('#wallView').style.background=name==='Бежевая'?'':'linear-gradient(115deg,#ffffff10,#00000014),'+color;
  for(const btn of palette.children)btn.setAttribute('aria-pressed',String(btn===b));
 };
 palette.append(b);
}

function chooseLayout(r,d,room){
  if(VIEWER||r.mode==='area'||!hasBoard(d))return null;
  return selectLayout(r,d,room,planFor);
}
function chooseOrder(rooms,d){
  const plans=rooms.map((r,i)=>VIEWER?planFor(r,d):chooseLayout(r,d,state.rooms[i]));
  // Запас берётся один раз на заказ. Сравниваем с вариантом без диагонали.
  const diag=plans.filter(p=>p?.dir==='diag');
  if(state.reserve==null&&diag.length&&!rooms.some(r=>r.dir==='diag')&&diag.every(p=>p.straightAlternative)){
    const extra=diag.reduce((n,p)=>n+p.straightAlternative.boards-p.boards,0);
    if(extra+S.reserve.straight<=S.reserve.diag)
      return plans.map(p=>p?.straightAlternative||p);
  }
  return plans;
}
const actualDirection=p=>p.contour&&p.dir!=='diag'?(p.dir==='cross'?'по высоте':'по ширине'):DIR_NAMES[p.dir];
function explainChoice(el,p,i){
  const prior=p.requested;
  const label={deck:'хаотичная укладка',half:'смещение ½',third:'смещение ⅓'};
  const note=document.createElement('div');
  note.className=prior?'hint autoChoice':'muted small autoChoice';
  if(prior){
    const reason=prior.warnings.length?'есть короткие детали или близкие стыки':
      'пришлось бы изменить '+prior.deviations+' из '+prior.rows.length+(prior.rows.some(row=>row.part)?' участков':' рядов');
    note.textContent='Для варианта «'+label[prior.scheme]+'» '+reason+'. Выбрано автоматически — '+label[p.scheme]+'. Расход без запаса — '+p.boards+' вместо '+prior.boards+' досок. ';
    if(prior.boards===p.boards)note.textContent=note.textContent.split('Расход без запаса')[0]+'Количество досок не изменилось. ';
    const keep=document.createElement('button');
    keep.className='link';keep.textContent='Вернуть мой вариант';
    keep.onclick=()=>{state.rooms[i].keepScheme=true;renderRooms()};
    note.append(keep);
  }else{
    note.textContent=p.autoDir?(p.variants===9?'Сравнили 9 вариантов — три направления и три схемы смещения.':'Сравнили три направления с выбранным смещением.'):'Сравнили три схемы в выбранном направлении.';
  }
  el.querySelector('.view-sw').before(note);
}

// Каждый номер соответствует одной заводской доске. Сначала торцуем, затем распускаем вдоль.
function apartmentCuts(source,enabled=true){
  const pool=[], transfers=[];
  let serial=0;
  const plans=source.map((plan,index)=>{
    if(!plan)return null;
    const rows=plan.rows.map(r=>({...r,pieces:r.pieces.map(q=>({...q}))}));
    const boards=new Map();
    for(const row of rows)for(const piece of row.pieces){
      if(!boards.has(piece.board))boards.set(piece.board,[]);
      boards.get(piece.board).push({piece,row:row.band+1,part:row.part||0,room:index+1});
    }
    const start=serial, pending=[];
    const candidates=[...boards.values()];
    // Более длинные заготовки имеют меньше подходящих остатков.
    const reuse=new Map();
    const singles=candidates.filter(g=>g.length===1&&g[0].piece.len+3<=plan.boardLen)
      .sort((a,b)=>Number(a[0].piece.end==='only')-Number(b[0].piece.end==='only')||b[0].piece.len-a[0].piece.len);
    if(enabled)for(const group of singles){
      const q=group[0].piece;
      const i=pool.findIndex(a=>a.length===plan.boardLen&&a.width===plan.boardW&&
        a.free>=q.len-1e-6&&(a.end==='only'||q.end==='only'||a.end!==q.end));
      if(i>=0)reuse.set(group,pool.splice(i,1)[0]);
    }
    for(const group of candidates){
      const target=group[0],q=target.piece,from=reuse.get(group);
      if(from){
        q.board=from.number;q.src='spare';q.fromRoom=from.source.room;
        transfers.push({board:q.board,from:from.source,to:target});
      }else{
        const number=++serial;
        for(const entry of group)entry.piece.board=number;
        if(group.length===1&&q.len+3<plan.boardLen)pending.push({
          number,source:target,end:q.end,free:plan.boardLen-q.len-3,
          length:plan.boardLen,width:plan.boardW
        });
      }
    }
    pool.push(...pending);pool.sort((a,b)=>a.free-b.free);
    return {...plan,rows,fresh:serial-start,shared:source.length>1};
  });
  return {plans,transfers,serial,enabled};
}
const mmText=n=>String(Math.round(n*10)/10).replace('.',',');
function transferText(t){
  const where=q=>'комн. '+q.room+', ряд '+q.row+(q.part?' / '+q.part:'')+' ('+mmText(q.piece.len)+' мм)';
  return '№'+t.board+'   '+where(t.from)+' → '+where(t.to);
}
if(typeof module!=='undefined')module.exports={apartmentCuts};

// Одностраничные изображения A4 упаковываются в PDF локально, без отправки замеров.
function pdfPages(images){
  const enc=new TextEncoder(), chunks=[], offsets=[0];let size=0;
  function put(x){const buf=typeof x==='string'?enc.encode(x):x;chunks.push(buf);size+=buf.length}
  function obj(id,head,data){
    offsets[id]=size;put(id+' 0 obj\n<< '+head+(data?' /Length '+data.length:'')+' >>\n');
    if(data){put('stream\n');put(data);put('\nendstream\n')}
    put('endobj\n');
  }
  put('%PDF-1.4\n%âãÏÓ\n');
  obj(1,'/Type /Catalog /Pages 2 0 R');
  obj(2,'/Type /Pages /Count '+images.length+' /Kids ['+images.map((_,i)=>(3+3*i)+' 0 R').join(' ')+']');
  images.forEach((img,i)=>{
    const n=3+3*i;
    obj(n,'/Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Document '+(n+1)+' 0 R >> >> /Contents '+(n+2)+' 0 R');
    obj(n+1,'/Type /XObject /Subtype /Image /Width 1488 /Height 2105 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',img);
    obj(n+2,'',enc.encode('q 595 0 0 842 0 0 cm /Document Do Q'));
  });
  const start=size;
  put('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
  offsets.slice(1).forEach(n=>put(String(n).padStart(10,'0')+' 00000 n \n'));
  put('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n');
  return new Blob(chunks,{type:'application/pdf'});
}
function masterReport(result,number){
  const {decor,underlay,skirting,rooms,plans,res,order}=result;
  const paper=Object.assign(document.createElement('canvas'),{width:1488,height:2105});
  const g=paper.getContext('2d',{alpha:false}),pages=[];
  const ink='#1d312d',accent='#92492b',muted='#465d57',wash='#eef3ef';
  let y=0,title='',section='';
  g.scale(2.5,2.5);
  function rect(x,y,w,h,color){g.fillStyle=color;g.fillRect(x,y,w,h)}
  function font(n,bold){g.font=(bold?'bold ':'')+n+'px Arial, sans-serif'}
  function text(s,x,y,n=10,color=ink,bold=false,max=515){
    font(n,bold);g.fillStyle=color;g.fillText(String(s),x,y,max);
  }
  function finish(){
    text('Пол за минуту    /    Расчёт № '+number,40,816,9,muted);
    text('Лист '+(pages.length+1),501,816,9,muted,true);
    const raw=atob(paper.toDataURL('image/jpeg',.94).split(',')[1]);
    pages.push(Uint8Array.from(raw,c=>c.charCodeAt(0)));
  }
  function page(label,head){
    if(title)finish();
    section=label;title=head;
    rect(0,0,596,843,'white');rect(40,34,515,2,accent);
    text(section,40,56,10,accent,true);
    text(head,40,87,22,ink,true);
    text(decor.id+'   /   '+decor.name+'   /   '+decor.board_len_mm+' × '+decor.board_w_mm+' мм',40,108,10,muted);
    y=128;
  }
  function space(h){if(y+h>790)page(section,title)}
  function block(head){space(58);y+=6;text(head,40,y+14,13,accent,true);y+=24}
  function lines(s,width,size){
    font(size);const list=[];let line='';
    for(const word of String(s).split(/\s+/)){
      if(line&&g.measureText(line+' '+word).width>width){list.push(line);line=''}
      line+=(line?' ':'')+word;
    }
    return [...list,line];
  }
  function para(s,color=muted){
    for(const line of lines(s,510,10)){space(15);text(line,40,y+10,10,color);y+=14}
    y+=5;
  }
  function row(label,value,amount=''){
    const a=lines(value,amount?307:395,10),h=a.length*14+12;
    space(h);rect(40,y,515,.6,'#ccd8d1');
    text(label,41,y+16,10,ink,true,105);
    a.forEach((line,i)=>text(line,153,y+16+i*14,10,ink,false,amount?307:395));
    if(amount){g.textAlign='right';text(amount,553,y+16,10,ink,true,86);g.textAlign='left'}
    y+=h;
  }
  page('01    /    ЗАКАЗ','Материалы и смета');
  rect(40,y,515,56,wash);
  const metrics=[['Площадь',rub(res.area)+' м²'],['На пол',decor.boards_floor+' дос.'],['Запас',decor.boards_reserve+' дос.'],[res.partial?'Неполная сумма':'Итого',rub(res.total)+' руб.']];
  metrics.forEach(([a,b],i)=>{const x=50+i*124;text(a,x,y+18,9,muted);text(b,x,y+40,14,ink,true,120)});
  y+=66;
  block('Что купить');
  for(const l of res.lines)row(NAMES[l.key],lineDetail(l,decor,underlay,skirting),l.sum==null?'нет цены':rub(l.sum)+' руб.');
  para('Цены на '+$('#updated').textContent+'. Перед покупкой уточните стоимость и наличие.');
  if(fittingNote(res))para(fittingNote(res));
  block('Расход по комнатам');
  rooms.forEach((r,i)=>{
    const p=plans[i];
    row('Комната '+(i+1),rub(r.area??r.length*r.width)+' м² · '+(p?actualDirection(p)+', '+SCHEME_NAMES[p.scheme]+' · новых досок '+p.fresh+(p.fresh<p.boards?' · остатков из других комнат '+(p.boards-p.fresh):''):'оценка по площади без схемы раскроя'));
  });
  if(order.transfers.length)para('Общий раскрой уменьшил расход на '+pl(order.transfers.length,'доску','доски','досок')+' до запаса и округления до упаковок.',accent);
  block('Перед укладкой');
  para('Размеры заготовок и ширина рядов указаны в мм. Зазор по периметру 10 мм. Пропил между деталями 3 мм. Сверьте замеры, зазоры и требования к замкам с инструкцией производителя.');
  para('Сначала отрежьте заготовки поперёк, затем подгоните ширину. Сохраняйте заводской торец со стороны стыка. Углы и вырезы разметьте на месте.');
  if(order.transfers.length){
    block('Какие остатки отложить');
    order.transfers.forEach(t=>row('Доска №'+t.board,transferText(t).split('   ')[1]));
  }
  plans.forEach((p,i)=>{
    if(!p)return;
    const r=rooms[i],head='Комната '+(i+1)+'   /   '+rub(r.area??r.length*r.width)+' м²';
    page('02    /    ЧЕРТЁЖ',head);
    para(actualDirection(p)+' · '+SCHEME_NAMES[p.scheme]+' · '+(r.mode?'по контуру':rub(r.length)+' × '+rub(r.width)+' м')+' · новых досок '+p.fresh);
    if(p.contour)para('Начало обхода стен от левого верхнего угла габаритного прямоугольника, мм. Вправо '+p.contour.wall[0][0]+', вниз '+p.contour.wall[0][1]+'.');
    if(p.deviations)para('Смещение скорректировано на '+p.deviations+' участках.',accent);
    if(p.warnings.length)para('Проверьте длины деталей и стыки в отмеченных рядах.',accent);
    const diagram=drawLayout(p,'plan',null),k=Math.min(515/diagram.width,405/diagram.height);
    g.drawImage(diagram,(595-k*diagram.width)/2,y,k*diagram.width,k*diagram.height);
    y+=diagram.height*k+12;
    para('На чертеже длины округлены до см. Жёлтые детали подрезаются, оранжевые берутся из остатков. Для резки используйте таблицу в мм.');
    if(p.contour){
      para('Стены по порядку от начальной точки рисунка, мм. '+p.contour.wall.map(([x,y],j,a)=>{const [X,Y]=a[(j+1)%a.length];return (j+1)+') '+(X>x?'→':X<x?'←':Y>y?'↓':'↑')+Math.hypot(X-x,Y-y)}).join(' · '));
      for(const [j,o,w] of p.contour.openings)para('Проём на стене '+(j+1)+' · отступ '+o*10+' мм · ширина '+w*10+' мм');
    }
    page('03    /    РАСКРОЙ ЛАМИНАТА',head);
    para('Порядок деталей по ходу ряда. После номера доски указана длина заготовки в мм. Звёздочка означает остаток. Повторный номер — та же доска.');
    para(p.dir==='diag'?(p.rows[0].y>p.rows.at(-1).y?'Ряды от левого нижнего угла. ':'Ряды от правого верхнего угла. ')+'Края у стен подрезаются под 45°.':p.dir==='cross'?'Ряды слева направо, детали сверху вниз.':'Ряды сверху вниз, детали слева направо.');
    p.rows.forEach(r=>{
      const list=r.pieces.map(q=>'№'+q.board+(q.src==='spare'?'*':'')+' × '+mmText(q.len));
      if(r.warn)list.push('проверить стыки и длину');
      if(r.notch)list.push('вырез по стене');
      if(r.deviated)list.push('смещение изменено');
      row('Ряд '+(r.band+1)+(r.part?'.'+r.part:'')+' / '+mmText(r.w)+' мм',list.join('   ·   '));
    });
  });
  if(res.skPlan){
    const sk=res.skPlan;
    page('04    /    РАСКРОЙ ПЛИНТУСА',skirting.name);
    para('Планок к покупке '+sk.qty+' по '+rub(skirting.length_m)+' м. В раскрое '+sk.boards.length+', в запасе '+(sk.qty-sk.boards.length)+'. Соединителей '+sk.joints+'.');
    const ids=rooms.flatMap((r,i)=>skirtingSpans(r).filter(x=>Math.round(x*1000)>0).map((_,j)=>'К'+(i+1)+' / уч. '+(j+1)));
    para('К — комната. Участки нумеруются между углами и дверными проёмами. Размеры в мм. Пропил 3 мм.');
    if(res.estimatedDoors)para('Для прямоугольников положение дверей условное. Сверьте длины участков до резки.',accent);
    sk.boards.forEach((cuts,j)=>row('Планка '+(j+1),cuts.map(c=>c.mm+' ('+ids[c.span]+')').join(' + ')));
  }
  finish();return pdfPages(pages);
}
$('#masterPdf').onclick=()=>{
  if(!lastResult)return;
  const button=$('#masterPdf');button.disabled=true;
  try{
    const url=URL.createObjectURL(masterReport(lastResult,state.number));
    const a=document.createElement('a');a.href=url;a.download='Pol-'+state.number+'.pdf';
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),90000);
  }catch(e){console.error(e);$('#pdfError').hidden=false}
  finally{button.disabled=false}
};

function roomModel(c,L,W,tex,plan,trim,doors,flip){
 const g=c.getContext('2d'),k=470/(L+W),a=L*k,b=W*k,h=94;
 c.width=1500;c.height=1000;g.scale(2.5,2.5);
 const project=(x,y,z=0)=>[65+b+x-y,116+(x+y)*.452-z];
 function poly(points,color){
   g.beginPath();points.forEach((v,i)=>i?g.lineTo(...project(...v)):g.moveTo(...project(...v)));g.closePath();g.fillStyle=color;g.fill();
 }
 function flat(x,y,w,d,z,color){poly([[x,y,z],[x+w,y,z],[x+w,y+d,z],[x,y+d,z]],color)}
 function side(x,y,w,z,t,color){poly([[x,y,z],[x+w,y,z],[x+w,y,t],[x,y,t]],color)}
 function left(x,y,d,z,t,color){poly([[x,y,z],[x,y+d,z],[x,y+d,t],[x,y,t]],color)}
 function block(x,y,z,w,d,t,top,front,end){
   side(x,y+d,w,z,z+t,front);left(x+w,y,d,z,z+t,end);flat(x,y,w,d,z+t,top);
 }
 const gradient=(x,y,X,Y,...colors)=>{const f=g.createLinearGradient(x,y,X,Y);colors.forEach((v,i)=>f.addColorStop(i/(colors.length-1),v));return f};
 g.save();g.shadowColor='#172e285e';g.shadowBlur=46;g.shadowOffsetY=30;flat(-5,-5,a+10,b+10,-5,'#5e7367');g.restore();
 block(-5,-5,-11,a+10,b+10,10,'#fffdfa','#c2b9a7','#9ea49b');
 const floor=plan&&tex?drawLayout(plan,'studio',tex):tex?.img;
 flat(0,0,a,b,0,'#cfbca3');
 if(floor){
   g.save();g.translate(...project(0,0));g.transform(1,.452,-1,.452,0,0);
   if(flip)g.transform(0,1,1,0,0,0);
   g.drawImage(floor,0,0,flip?b:a,flip?a:b);g.restore();
 }
 flat(0,0,a,b,.1,gradient(300,120,300,314,'#33241444','#fff2','#bf762014'));
 const doorW=Math.min(a, .9*k),n=Math.min(doors,Math.floor(a/doorW+1e-6)),segment=(a-n*doorW)/(n+1);
 const wall=gradient(0,106,0,270,'#e1e9de','#b3c5b8');
 left(0,-5,b+5,0,h,gradient(0,40,0,226,'#fbf8ee','#ddd6c9'));
 flat(-6,-6,6,b+6,h,'#fffdf9');side(-6,b,6,0,h,'#c7c3b9');
 if(trim)left(0,0,b,0,Math.max(3,k*trim.height_mm/1000),trim.color);
 for(let i=0;i<=n;i++){
   const x=i*(segment+doorW);
   side(x,0,segment,0,h,wall);
   if(trim)side(x,0,segment,0,Math.max(3,k*trim.height_mm/1000),trim.color);
   if(i<n){
    const u=x+segment;
    side(u,0,doorW,75,h,wall);
    side(u,0,doorW,0,75,'#667e73');
    side(u+2,0,doorW-4,0,73,'#f8f6ea');
    side(u+4,0,doorW-8,0,70,'#e6e5d9');
    side(u+doorW*.7,-0,doorW*.18,33,36,'#4e6056');
   }
 }
 flat(0,-6,a,6,h,'#fff');left(a,-6,6,0,h,'#9baca2');
 if(b>48){
   const y=b*.23,w=b*.54;
   left(.4,y-4,w+8,26,83,'#b7b3a5');
   left(1,y-2,w+4,27,82,'#fff');
   left(1,y,w,30,79,gradient(0,56,0,187,'#b0d5df','#e3f2f1','#faffff'));
   for(let j=1;j<=2;j++)left(1,y+w*j/3-1.6,3.2,29,81,'#fffffc');
   left(1,y,w,64,67,'#fffffc');block(0,y-5,25,7,w+10,3,'white','#e1dfd5','#cbc8c0');
   for(let j=0;j<3;j++)poly([[0,y+w*j/3,0],[a*.66,y+w*j/3-b*.11,0],[a*.66,y+w*(j+.92)/3-b*.11,0],[0,y+w*(j+.92)/3,0]],'#fff9d939');
 }
 if(a>99&&b>80){
   const [X,Y]=project(a*.13,b*.18);
   g.save();g.translate(X,Y);
   function ellipse(x,y,rx,ry,c,angle=0){g.beginPath();g.ellipse(x,y,rx,ry,angle,0,Math.PI*2);g.fillStyle=c;g.fill()}
   ellipse(3,2,22,9,'#171f1938');
   g.fillStyle=gradient(-14,0,14,0,'#fff9e8','#e7d8c0','#b89c7a');g.beginPath();g.moveTo(-14,-24);g.lineTo(-10,0);g.quadraticCurveTo(0,8,10,0);g.lineTo(14,-24);g.fill();
   ellipse(0,-24,14,6,'#f9efe0');ellipse(0,-24,12,4,'#604533');
   for(let j=0;j<22;j++){
    const dx=Math.cos(2.4*j)*(10+(j*13)%17),dy=-30-(j*19)%37;
    g.strokeStyle='#415d36';g.beginPath();g.moveTo(0,-23);g.lineTo(dx,dy);g.stroke();
    ellipse(dx,dy,11,5,['#3d6748','#66854d','#2d513d','#88a366'][j%4],Math.atan2(dy+39,dx));
   }
   g.restore();
 }
 function dim(p,q,num,angle){
   const [x,y]=p,[X,Y]=q;
   g.save();g.translate((x+X)/2,(y+Y)/2);g.rotate(angle);g.strokeStyle='#87a099';g.lineWidth=1.2;
   const len=Math.hypot(X-x,Y-y)/2;
   g.font='600 21px Segoe UI, sans-serif';g.textAlign='center';g.fillStyle='#254f45';
   const label=Number(num.toFixed(3)).toLocaleString('ru-RU')+' м',gap=g.measureText(label).width/2+8;
   if(len>gap+5)for(const j of [-1,1]){g.beginPath();g.moveTo(j*gap,0);g.lineTo(j*len,0);g.moveTo(j*len,-5);g.lineTo(j*len,5);g.stroke()}
   g.fillText(label,0,6);g.restore();
 }
 dim(project(0,b+25,-17),project(a,b+25,-17),L,Math.atan(.452));
 dim(project(a+25,b,-17),project(a+25,0,-17),W,-Math.atan(.452));
}
function renderStudio(stage,d){
 if(!d)return;
 if(stage==='plan'){
  $$('#rooms .room').forEach((el,i)=>{
   const room=state.rooms[i],mode=room.mode||'rect';
   if(mode==='draw')return;
   let panel=el.querySelector('.model');
   if(!panel){
     panel=document.createElement('figure');panel.className='model';
     panel.innerHTML='<canvas aria-label="Объёмный эскиз комнаты"></canvas><figcaption><span></span><strong></strong></figcaption>';
     el.querySelector('.modes').after(panel);
   }
   const n=roomNums(room),area=mode==='area',L=n&&!area?n.length:5,W=n&&!area?n.width:4;
   const caption=panel.querySelector('span'),size=panel.querySelector('strong');
   caption.textContent=area?'Без привязки к форме':n?'Эскиз · проёмы условно':'Пример · 5 × 4 м';
   size.textContent=n?rub(n.area??L*W)+' м²':'';
   panel.classList.toggle('areaModel',area);
   const rev=panel.rev=(panel.rev||0)+1;
   const canvas=panel.querySelector('canvas'),p=lastResult?.plans[i];
   texFor(d).then(tex=>{
     if(!panel.isConnected||panel.rev!==rev)return;
     if(area){panel.style.backgroundImage='url("'+$('#roomImg').src+'")';return}
     roomModel(canvas,L,W,tex,p,state.use.skirting&&skirtingNow(),room.doors,W>L);
     canvas.setAttribute('aria-label',(n?'Эскиз':'Пример')+' '+L+' × '+W+' м, '+d.name);
   });
  });
 }
 let box=$('#orderPreview');
 if(stage!=='cost'||!lastResult){if(box)box.hidden=true;return}
 if(!box){
   box=document.createElement('aside');box.id='orderPreview';
   box.innerHTML='<div class="orderPhoto"><canvas></canvas><div><small>Ваш выбор</small><b></b></div></div><div class="chosenMaterials"></div><button class="btn ghost">Изменить подбор</button>';
   $('#result').before(box);box.querySelector('button').onclick=()=>setStep('pick');
 }
 box.hidden=false;
 const {skirting}=lastResult;
 box.querySelector('.orderPhoto b').textContent=d.name;
 box.querySelector('.orderPhoto small').textContent=skirting&&(RDIR!=='living'||!wallSamples[skirting.id])?'Фото без выбранного плинтуса':'Ваш выбор';
 const list=box.querySelector('.chosenMaterials');list.replaceChildren();
 for(const item of [d,skirting].filter(Boolean)){
   const row=document.createElement('div'),chip=document.createElement('i'),label=document.createElement('span');
   if(item===d)chip.style.cssText=swatchStyle(d);else paintProfile(chip,item);
   label.textContent=item===d?'Ламинат · '+d.id:'Плинтус · '+item.height_mm+' мм';
   const name=document.createElement('b');name.textContent=item.name;label.append(name);row.append(chip,label);list.append(row);
 }
 const day=$('#roomImg'),night=$('#roomNight'),layer=$('#skLayer'),c=box.querySelector('canvas');
 const rev=box.rev=(box.rev||0)+1;
 Promise.allSettled([day.decode(),night.decode(),RDIR==='living'&&skirting?livingPhoto():null]).then(()=>{
  if(box.rev!==rev||!day.naturalWidth)return;
  c.width=1080;c.height=Math.round(1080*day.naturalHeight/day.naturalWidth);
  const g=c.getContext('2d');g.drawImage(day,0,0,c.width,c.height);
  if(night.naturalWidth){g.globalAlpha=Number(night.style.opacity||0);g.drawImage(night,0,0,c.width,c.height);g.globalAlpha=1}
  if(!layer.hidden&&RDIR==='living'&&skirting)g.drawImage(layer,0,0,c.width,c.height);
 });
}

const gallery=$('#gallery'), galleryList=$('#galleryList');
let returnPoints=[],beforeFilter;
function setBrowseFilter(next){
 state.filter=next;
 $('#q').value=next.q;$('#saleOnly').checked=next.sale;$('#waterOnly').checked=next.water;
 renderFilters();renderRibbon();
}
function galleryCount(){
 const trim=gallery.dataset.type==='trim';
 $('#found').textContent=trim?'С фото · '+$('#skRibbon').childElementCount:
   'Найдено '+visibleDecors().length+' из '+enabledDecors().length;
 $('#resetGallery').hidden=trim||!Object.values(state.filter).some(Boolean);
}
function displayGallery(trim){
 beforeFilter={...state.filter};
 gallery.dataset.type=trim?'trim':'floor';
 $('#galleryTitle').textContent=trim?'Плинтусы':'Ламинат';
 const nodes=trim?[$('#skRibbon')]:[$('#q'),$('#colorFilter'),$('#floorPanel .more'),$('#ribbon')];
 returnPoints=nodes.map(node=>{
   const mark=document.createComment('catalog');node.before(mark);galleryList.append(node);
   return [mark,node];
 });
 galleryCount();gallery.showModal();galleryList.scrollTop=0;
}
$('#gridOpen').onclick=()=>displayGallery(false);
$('#trimOpen').onclick=()=>displayGallery(true);
$('#closeGallery').onclick=()=>gallery.close();
gallery.addEventListener('click',e=>{if(e.target===gallery&&e.target.getBoundingClientRect().top>e.clientY)gallery.close()});
galleryList.addEventListener('click',e=>{
 if(e.target.closest('.tile'))gallery.close('picked');
});
gallery.addEventListener('close',()=>{
 const picked=gallery.returnValue==='picked';
 gallery.returnValue='';
 for(const [mark,node] of returnPoints)mark.replaceWith(node);
 returnPoints=[];
 if(!picked&&gallery.dataset.type==='floor')setBrowseFilter(beforeFilter);
 const ribbon=gallery.dataset.type==='trim'?$('#skRibbon'):$('#ribbon');
 const active=ribbon.querySelector('.tile.on');
 if(active)ribbon.scrollLeft+=active.getBoundingClientRect().left-ribbon.getBoundingClientRect().left+(active.offsetWidth-ribbon.clientWidth)/2;
 if(picked&&document.body.dataset.step==='pick')window.scrollTo({top:0,behavior:'instant'});
});
$('#resetGallery').onclick=()=>{
 setBrowseFilter({color:null,cls:null,thick:null,water:false,sale:false,q:''});
 galleryList.scrollTop=0;
};
$('#compareNow').onclick=()=>{
 const valid=new Set(enabledDecors().map(d=>d.id).filter(id=>ROOM.includes(id)));
 const ids=[state.decorId,...FAV,...visibleDecors().map(d=>d.id),...valid].filter(id=>valid.has(id));
 openComparison(50,ids);
};
const divider=$('#cmpSplit');
function dragComparison(e){
 const b=$('#cmpPhoto').getBoundingClientRect();
 divider.value=Math.round((e.clientX-b.left)*100/b.width);
 divider.oninput();
}
divider.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||e.button!==0)return;
 e.preventDefault();divider.setPointerCapture(e.pointerId);dragComparison(e);
});
divider.addEventListener('pointermove',e=>{if(divider.hasPointerCapture(e.pointerId))dragComparison(e)});
divider.addEventListener('pointerup',e=>{if(divider.hasPointerCapture(e.pointerId)){dragComparison(e);divider.releasePointerCapture(e.pointerId)}});

function paintProfile(node,item){
 if(node.dataset.active===(item?.id||''))return;
 node.dataset.active=item?.id||'';
 node.style.background=item?.color||'transparent';
 const sample=wallSamples[item?.id];
 if(!sample)return;
 const img=new Image();
 img.onload=()=>{
   if(node.dataset.active!==item.id)return;
   const c=document.createElement('canvas');c.width=140;c.height=140;
   const g=c.getContext('2d'),[x,y,z,X,Y,Z]=sample.rect;
   for(let i=0;i<140;i++){
     const f=i/140;
     g.drawImage(img,(x+f*(X-x))*img.width/100,(y+f*(Y-y))*img.height/100,
       Math.max(1,(X-x)*img.width/14000),((z-y)+f*(Z-Y-z+y))*img.height/100,i,0,1,140);
   }
   node.style.backgroundImage='url('+c.toDataURL('image/jpeg',.9)+')';node.style.backgroundSize='cover';
 };
 img.src='data/skirting/'+sample.file;
}

import { samples, edges, tones } from './sk-data.js?v=101';

const $ = s => document.querySelector(s);
const layer = $('#skLayer'), day = $('#roomImg'), night = $('#roomNight');
const panel = $('#skPanel'), dialog = $('#skDialog'), all = $('#skAll');
const src = s => 'data/skirting/' + s.file;
let active = false, living = false, selected, list, pick, rendered, floorID;
let pending = Promise.resolve(), generation = 0;
const mix = () => +$('#dusk').value / 100;
const available = () => living && selected && samples[selected.id];

function switchTab(open) {
  active = open && living && !document.body.classList.contains('viewer');
  panel.hidden = !active;
  $('#floorPanel').hidden = active;
  for (const [id,on] of [['#skTab',active],['#floorTab',!active]]) {
    $(id).classList.toggle('on',on);
    $(id).setAttribute('aria-pressed',String(on));
  }
  if (active) {
    if (!$('#skRibbon').childElementCount) fillRibbon();
    mark();
  }
}
$('#skTab').onclick = () => switchTab(true);
$('#floorTab').onclick = () => switchTab(false);
$('#skClear').onclick = () => pick('');
all.onchange = () => pick(all.value);

// Тон подбираем по лицевой части профиля, без белого фона и крепления.
function suggestions() {
  const [r,g,b] = tones[floorID] || [175,155,135];
  const distance = id => {
    const [x,y,z] = samples[id].rgb;
    return (x-r)**2 + (y-g)**2 + (z-b)**2 + 2*((x-z)-(r-b))**2;
  };
  const ids = list.filter(x => samples[x.id]).map(x => x.id);
  const contrast = (r+g+b)/3 > 145 ? '55.007' : '55.230';
  const near = ids.filter(k => !['70.001',contrast].includes(k)).sort((a,b)=>distance(a)-distance(b))[0];
  const quick = $('#skQuick');
  quick.replaceChildren();
  for (const [label,id] of [['В тон',near],['Белый','70.001'],['Контраст',contrast]]) {
    if (!ids.includes(id)) continue;
    const btn = document.createElement('button');
    btn.textContent = label;
    btn.dataset.sk = id;
    btn.title = list.find(x=>x.id===id).name;
    btn.onclick = () => pick(id);
    quick.append(btn);
  }
}

function fillRibbon() {
  const ribbon = $('#skRibbon');
  for (const item of list.filter(x=>samples[x.id])) {
    const s = samples[item.id], btn = document.createElement('button');
    btn.className = 'tile';
    btn.dataset.sk = item.id;
    btn.setAttribute('aria-label',item.name + ', ' + item.height_mm + ' мм');
    const sw = document.createElement('canvas');
    sw.width=216; sw.height=106;
    sw.style.backgroundColor = 'rgb(' + s.rgb.join(',') + ')';
    const img = new Image();
    img.onload = () => {
      const c = sw.getContext('2d');
      for (let x=0;x<sw.width;x++) stripe(c,img,s,x,x/sw.width,0,sw.height,sw.width);
    };
    img.src=src(s);
    const title=document.createElement('span'), price=document.createElement('span');
    title.className='tn'; price.className='tp';
    title.textContent=item.name.replace(/^(IDEAL (Классик |Деконика 70 )|COMFORT Классик Софт |INDO 70 |INTEGRA |White Design VEGA )/,'');
    price.textContent=item.height_mm + ' мм · ' + item.price.toFixed(2).replace('.',',') + ' р.';
    btn.append(sw,title,price);
    btn.onclick=()=>pick(item.id);
    ribbon.append(btn);
  }
}

function mark() {
  for (const b of panel.querySelectorAll('[data-sk]')) {
    const on=b.dataset.sk===selected?.id;
    b.classList.toggle('on',on);
    b.setAttribute('aria-pressed',String(on));
    if (active && on && b.classList.contains('tile')) {
      const row=$('#skRibbon');
      row.scrollLeft=b.offsetLeft-row.offsetLeft-(row.clientWidth-b.clientWidth)/2;
    }
  }
}

function stripe(ctx,img,s,x,a,t,height,width) {
  const [x0,y0,z0,x1,y1,z1]=s.rect;
  const sy=y0+(y1-y0)*a,sz=z0+(z1-z0)*a;
  ctx.drawImage(img,(x0+(x1-x0)*a)*img.width/100,sy*img.height/100,
    Math.max(1,img.width*(x1-x0)/100/width),(sz-sy)*img.height/100,x,t,1,height);
}
function edge(rows,z){
 let i=Math.floor(z/2),k=z/2-i;
 return rows[i].slice(0,2).map((p,j)=>p.map((a,b)=>a+(rows[i+1][j][b]-a)*k))
}
function yAt(line,x){let [[a,b],[c,d]]=line;return b+(x-a)*(d-b)/(c-a)}
function wall(target,side,s,img,room,dark){
 const surface=document.createElement('canvas');surface.width=1600;surface.height=320;
 const ctx=surface.getContext('2d');ctx.translate(0,-600);
 const rows=edges[side],h=s.h,base=edge(rows,0),top=edge(rows,h),back=edge(rows,89);
 const L=Math.floor(Math.max(0,Math.min(base[0][0],top[0][0]))),R=Math.ceil(Math.max(base[1][0],top[1][0]));

 function gradient(colors){
  let g=ctx.createLinearGradient(L,0,R,0);colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g
 }
 if(h<88&&side!=='window'){
  target.save();target.beginPath();for(let z=0;z<=90;z+=2)target.lineTo(...edge(rows,z)[0]);for(let z=90;z>=0;z-=2)target.lineTo(...edge(rows,z)[1]);target.closePath();target.clip();
  if(room.naturalWidth)for(let x=L;x<R;x++){let y=yAt(back,x);target.drawImage(room,x,y-4,1,2,x,y-1,1,18)}
  target.restore()
 }
 ctx.save();
 const shade=dark ? gradient(side==='window'?['#816246','#654932','#433020']:side==='plant'?['#846044','#ac937a','#b29880']:['#443320','#493721','#524126']) : gradient(side==='window'?['#a28b77','#9e8876','#907b6a','#826d5c','#614a38']:side==='plant'?['#9e7f67','#c7aa8e','#d1ad8c']:['#4a3e34','#524539','#5a493a']);
 for(let x=L;x<R;x++){
  let b=yAt(base,x),t=yAt(top,x),height=b-t;
  let u=(x-L)/(R-L),v=side==='window'?u*.82/(1-.18*u):u;
  let n=v*(R-L)/(height*(s.flat?2.3:3.1)),a=1-Math.abs(1-n%2);
  stripe(ctx,img,s,x,a,t-2,height+4,height*2.7);
 }
 ctx.globalCompositeOperation='multiply';ctx.fillStyle=shade;ctx.fillRect(L,600,R-L,310);ctx.globalCompositeOperation='source-over';
 for(let x=L;x<R;x++){
  let b=yAt(base,x),t=yAt(top,x),g=ctx.createLinearGradient(0,t,0,b);
  for(let [k,c] of [[0,'#fff0d844'],[.075,'#fff2dc26'],[.12,'#20140826'],[.22,'#1f120a04'],[.8,'#180b0404'],[.95,'#140b0330'],[1,'#0d080554']])g.addColorStop(k,c);
  ctx.fillStyle=g;ctx.fillRect(x,t-1,1,b-t+2)
 }
 ctx.restore()
 target.save();const clip=target;
 clip.beginPath();for(let z=0;z<h;z+=2)clip.lineTo(...edge(rows,z)[0]);clip.lineTo(...top[0]);clip.lineTo(...top[1]);for(let z=h-2;z>0;z-=2)clip.lineTo(...edge(rows,z)[1]);clip.lineTo(...base[1]);clip.closePath();clip.clip();
 target.drawImage(surface,0,600);target.restore()
}

function surface() {
  const c=document.createElement('canvas');
  c.width=1600; c.height=1067;
  return c;
}
function blend(ctx,a,b,k) {
  ctx.drawImage(a,0,0);
  if (k && b) {
    ctx.globalAlpha=k;
    ctx.drawImage(b,0,0);
    ctx.globalAlpha=1;
  }
}
function compose() {
  const c=surface(), ctx=c.getContext('2d');
  blend(ctx,day,night,mix());
  ctx.drawImage(layer,0,0);
  return c;
}
export function changeLight() {
  if (!rendered) return;
  const ctx=layer.getContext('2d');
  ctx.clearRect(0,0,1600,1067);
  blend(ctx,rendered[0],rendered[1],mix());
}
function zoom(side) {
  if (!rendered) return;
  const [x,y,title] = side==='plant' ? [466,618,'У кресла'] :
    side==='sofa' ? [1330,778,'У дивана'] : [0,692,'Под окном'];
  $('#skDialog strong').textContent=title;
  $('#skCloseup').getContext('2d').drawImage(compose(),x,y,270,111,0,0,690,284);
  $('#skCaption').textContent=selected.name+' · '+selected.height_mm+' мм';
  dialog.showModal();
}
$('#skZoom').onclick=()=>zoom('window');
day.addEventListener('click',e=>{
  if (!rendered) return;
  const r=day.getBoundingClientRect(), scale=Math.min(r.width/1600,r.height/1067);
  const x=(e.clientX-r.left-r.width/2)/scale+800;
  const y=(e.clientY-r.top-r.height/2)/scale+533.5;
  const hit=Object.keys(edges).find(side=>{
    const rows=edges[side];
    const [[a],[b]]=rows[0];
    const bottom=yAt(rows[0],x);
    return x>=a-18 && x<=b+18 && y>bottom-56 && y<bottom+20;
  });
  if (hit) zoom(hit);
});

export function updateSkirting(isLiving,viewer,decor,items,item,choose) {
  living=isLiving;
  list=items;
  selected=item;
  pick=choose;
  $('#materialTabs').hidden=!living || viewer;
  if (!living && active) switchTab(false);
  if (!all.options.length && $('#pickSkirting').options.length>1) {
    all.innerHTML=$('#pickSkirting').innerHTML;
    for (const opt of all.options) if (opt.value && !samples[opt.value]) opt.textContent+=' · без фото';
  }
  all.value=item?.id||'';
  if (decor.id!==floorID) {
    floorID=decor.id;
    suggestions();
  }
  mark();
  $('#skStatus').hidden=!living || !item;
  const label=$('#skLabel');
  label.textContent=item ? item.name+' · '+item.height_mm+' мм · '+item.price.toFixed(2).replace('.',',')+' руб./шт.' : '';
  const token=++generation;
  if (dialog.open) dialog.close();
  rendered=null;
  layer.hidden=$('#skZoom').hidden=true;
  const sample=available();
  if (!sample) {
    if (item) label.textContent+=' · только в расчёте';
    return;
  }
  const img=new Image();
  img.src=src(sample);
  pending=Promise.all([day.decode(),night.decode().catch(()=>null),img.decode()]).then(()=>{
    if (token!==generation) return;
    rendered=[day,night].map((room,i)=>{
      if (!room.naturalWidth) return null;
      const c=surface();
      for (const side in edges) wall(c.getContext('2d'),side,{...sample,h:item.height_mm},img,room,i===1);
      return c;
    });
    changeLight();
    layer.hidden=$('#skZoom').hidden=false;
  }).catch(()=>{
    if (token===generation) label.textContent+=' · фото недоступно';
  });
}

export async function livingPhoto() {
  const token=generation;
  await pending;
  if (!rendered || token!==generation) return null;
  return new Promise(resolve=>compose().toBlob(resolve,'image/jpeg',.94));
}

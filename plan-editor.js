// Полноценный расчёт остаётся в app.js. Компонент редактирует геометрию одной комнаты.
export function mount(host,room,api){
 const root=host.attachShadow({mode:'open'});
 root.innerHTML="<style>\n*{box-sizing:border-box}body{margin:0;color:#29231e;background:#e8e4de;font:16px/1.35 -apple-system,BlinkMacSystemFont,\"Segoe UI\",sans-serif}main{max-width:520px;min-height:100dvh;background:#fdfbf8;margin:auto;display:flex;flex-direction:column;padding:14px 16px 0;gap:14px}\nh1,h2,p{margin:0}h1{font-size:25px;letter-spacing:-.7px}h2{font-size:19px;letter-spacing:-.35px}small,.hint{color:#72675c;font-size:14px}button,input,select{background:white;border:1px solid #ded7ce;border-radius:13px;font:inherit;color:inherit;padding:9px 13px;min-height:46px;cursor:pointer;touch-action:manipulation}button{font-weight:550;font-size:15px}button:disabled{opacity:.42;cursor:default}button:focus-visible{outline:3px solid #c86a23}\nnav,header,footer,.row{display:flex;align-items:center;justify-content:space-between;gap:8px}header{font-weight:700;font-size:16px;color:#693f2c}header small{font-weight:400;font-size:12px}\nnav button{background:none;flex:1;padding:4px 0;font-size:14px;color:#736a62;border:0;border-bottom:3px solid #e8dfd6;border-radius:0;min-height:38px}nav button.on{border-color:#9c4b26;color:#6b3924}\nsection{display:flex;flex-direction:column;gap:14px;flex:1}footer{margin-top:auto;background:#fdfbf8;position:sticky;bottom:0;padding:10px 0 max(14px,env(safe-area-inset-bottom));border-top:1px solid #ece3d9}\nfooter b{display:block;font-size:18px}footer small{font-size:12px}.primary{padding:12px 19px;background:#783d24;color:#fff;border:0;min-height:50px}\n[hidden]{display:none!important}#hero{width:100%;border-radius:20px;aspect-ratio:1.5;display:block;object-fit:cover}#choices{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}#choices button{padding:3px;line-height:0;border:2px solid transparent;background:none}#choices button.on{border-color:#884424}#choices img{border-radius:9px;width:100%;height:80px;object-fit:cover;object-position:bottom}\nlabel{display:flex;flex-direction:column;gap:6px;color:#635446;font-size:14px}select,input{font-size:16px;color:#27211b}#sk{width:100%}#board{width:100%;height:100%;display:block;position:absolute;inset:0;touch-action:none;user-select:none;cursor:crosshair}\n#surface{flex:1;min-height:275px;position:relative;background:radial-gradient(#d9d3ca 1px,transparent 1.1px) 7px 7px/18px 18px;border-radius:18px;border:1px solid #e6ded4;background-color:#f8f6f1;overflow:hidden}\n#board text{paint-order:stroke;stroke:#fdfbf8;stroke-width:5px;stroke-linejoin:round;fill:#3a312a;font-size:15px;font-weight:600;text-anchor:middle;dominant-baseline:central}\n#tip{position:absolute;left:8px;top:8px;border-radius:10px;background:#382b21;color:white;padding:7px 10px;pointer-events:none}\n#empty{position:absolute;top:48%;left:50%;transform:translate(-50%,-50%);pointer-events:none;text-align:center;width:92%;color:#765238}\n#empty svg{display:block;margin:auto;margin-bottom:10px}\n#draw{gap:9px}#help{min-height:38px;font-size:14px}#toolbar{gap:5px}#toolbar button{font-size:14px;padding:8px}#info{background:#f3eee6;padding:12px;border-radius:14px}#info b{display:block;margin-bottom:5px}\ndialog{background:#fdfbf8;border:0;margin:auto auto max(10px,env(safe-area-inset-bottom));border-radius:22px;width:min(96vw,490px);color:inherit;padding:20px}dialog::backdrop{background:#251b1460}form,#fields{display:grid;gap:14px}#fields label{font-size:15px}#fields input{width:100%;accent-color:#974721}#fields input[type=range]{padding:0;margin:0}#error{color:#a13416;font-size:14px}#error:empty{display:none}\n#list .row{padding:12px 0;border-bottom:1px solid #e5dfd8;font-size:15px}#list .row b{white-space:nowrap}#list small{display:block;margin-top:3px}#total{font-size:27px;font-weight:700}#bill .row img{width:88px;border-radius:12px}summary{cursor:pointer;padding:9px 0;color:#743922}\n@media(max-height:760px){main{gap:8px;padding:8px 12px 0}section{gap:10px}h1{font-size:22px}#choices img{height:48px}footer{padding:7px 0}#info{padding:8px}}@media(max-width:350px){footer button.primary{font-size:14px;padding:10px}nav button{font-size:13px}#toolbar button{font-size:13px;padding:6px}}\n\n#floor{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}\n#finishes{display:grid;grid-template-columns:1.15fr 1fr;gap:6px}\n#finishes button,.material{display:flex;align-items:center;text-align:left;gap:8px;min-width:0;padding:7px;line-height:1.3}\n#finishes span,.material span{min-width:0}\n#finishes b,#finishes small,.material small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n#finishes b{font-size:14px}#finishes small{font-size:12px}\n#finishes i,.material i{flex:none;width:32px;height:36px;border-radius:8px;background-size:cover;box-shadow:inset 0 0 0 1px #0001}\n.material i{width:53px;height:44px}.material.selected{box-shadow:0 0 0 2px #884424}\n#heading{font-size:20px}#sheet{max-height:92dvh}#fields:has(.material){gap:7px}\n#fields:has(.material)+#error+button{display:none}\n#rotate,#enlarge{font-size:14px;padding:7px 10px}\n#rotate{margin-left:auto}\n#zoomTools{justify-content:center;gap:18px}\n#zoomTools button{font-size:23px;width:50px;padding:5px}\n.zoomed main{position:fixed;inset:0;max-width:none;padding-bottom:12px}\n.zoomed main>header,.zoomed nav,.zoomed footer,.zoomed #info,.zoomed #help,.zoomed #toolbar{display:none}\n.zoomed #surface{min-height:110px}\n.zoomed #board{cursor:grab}\n.zoomed #draw{min-height:0}\n#surface{min-height:236px}\n#choices{grid-template-columns:repeat(5,minmax(0,1fr));gap:4px}#choices img{height:60px}\n#help{min-height:38px}\n@media(min-width:740px){.zoomed #finishes{width:480px;align-self:center}}\n@media(max-width:375px){#draw{gap:6px}#title{font-size:19px}#finishes button{gap:5px}#finishes i{width:24px}#finishes b{font-size:13px}}\n@media(max-height:500px){.zoomed #finishes{display:none}.zoomed #draw{gap:4px}}\n\n:host{display:block;color:#29231e;font:16px/1.35 system-ui}\n#draw{gap:9px}\n#surface{flex:none;height:clamp(280px,44dvh,500px)}\n#title{font-size:19px}\n#help{font-size:14px}\n#toolbar{flex-wrap:wrap}\n#toolbar button{min-height:44px}\n#sheet{margin:auto auto 12px;width:min(94vw,480px)}\n:host(.big) #draw{background:#fdfbf8;position:fixed;inset:0;z-index:110;padding:14px}\n:host(.big) #surface{flex:1;height:auto;min-height:90px}\n:host(.big) #toolbar,:host(.big) #info,:host(.big) #help,:host(.big) #end{display:none}\n@media(max-height:500px){:host(.big) #finishes{display:none}}\n#search{width:100%;margin-bottom:6px}\n#variants{max-height:53dvh;overflow:auto;display:grid;gap:7px}\n#variants button{text-align:left}\n#sheet:has(#variants) .primary{display:none}\n#fields .material span{overflow:hidden;text-overflow:ellipsis}\n#variants button small{font-size:13px}\n#info{font-size:14px}\n#finishes button{font-weight:500}\n#finishes button:disabled{opacity:1}\n</style><section id=\"draw\"><div class=\"row\"><h1 id=\"title\">Нарисуйте комнату</h1><button id=\"rotate\" hidden aria-label=\"Повернуть доски на 90 градусов\">↻ 90°</button><button id=\"enlarge\" hidden>Крупно</button><button id=\"sample\">Пример</button></div>\n<div class=\"row\" id=\"finishes\" hidden><button id=\"changeFloor\"><i id=\"grain\"></i><span><b id=\"floorName\"></b><small id=\"floorDims\"></small></span></button><button id=\"changeTrim\"><i id=\"trim\"></i><span><b id=\"trimName\"></b><small id=\"trimDims\"></small></span></button></div>\n<div id=\"surface\"><canvas id=\"floor\" hidden></canvas><div id=\"empty\"><svg width=\"124\" height=\"90\" viewBox=\"0 0 124 90\"><path d=\"M15 73V13H105V44H75V73H15\" fill=\"#eadac880\" stroke=\"#98512c\" stroke-dasharray=\"6 6\" stroke-width=\"3\"/><circle cx=\"15\" cy=\"73\" r=\"6\" fill=\"#98512c\"/><path d=\"M7 36L15 26L23 36\" stroke=\"#98512c\" stroke-width=\"3\" fill=\"none\"/></svg><b>Проведите первую стену</b><br><small>Один жест — одна стена</small></div><svg id=\"board\" aria-label=\"Рисунок комнаты\"></svg><div id=\"tip\" hidden></div></div>\n<div class=\"row\" id=\"zoomTools\" hidden><button id=\"zout\" aria-label=\"Уменьшить\">−</button><strong id=\"magnification\">1×</strong><button id=\"zin\" aria-label=\"Увеличить\">+</button></div>\n<div class=\"row\" id=\"toolbar\"><button id=\"undo\">↶ Назад</button><button id=\"door\">＋ Дверь</button><button id=\"reset\">Очистить</button></div>\n<div id=\"help\" class=\"hint\" role=\"status\"></div>\n<button id=\"end\" class=\"primary\">Замкнуть контур</button><div id=\"info\" hidden></div></section>\n<dialog id=\"sheet\"><form id=\"form\"><div class=\"row\"><h2 id=\"heading\"></h2><button id=\"cancel\" type=\"button\" aria-label=\"Закрыть\">✕</button></div><div id=\"fields\"></div><div id=\"error\" role=\"alert\"></div><button class=\"primary\">Готово</button></form></dialog>\n";
 const $=id=>root.getElementById(id),fmt=x=>Number(x.toFixed(2)).toLocaleString('ru-RU');
 const step=1,svg=$('board'), clone=structuredClone, ready=()=>RoomPlan.closed(p), dist=RoomPlan.distance;
 let p=room.points,doors=room.openings,historyList=[],stroke=null,adding=false,preview=null,view=null,answer=null;
 let across=(api.axis?.()||room.dir)==='cross',zoomed=false, zoom=1, panX=0,panY=0,drag=null;
 let d,item,texture={},texKey;
 function keep(){historyList.push(clone({p,doors}));if(historyList.length>60)historyList.shift()}
 function fetchTexture(){
   if(texKey===d.id)return;
   const key=texKey=d.id;
   texture={};
   api.texture(d).then(result=>{
     if(!host.isConnected || texKey!==key)return;
     if(!result){$('help').textContent='Текстура не загрузилась, показан только контур.';return}
     const {img,seg}=result;
   const usable=seg.bands.flatMap(b=>b.segs.map(([a,z])=>({a,w:z-a,y:b.y0,h:b.y1-b.y0})));
   const max=Math.max(...usable.map(t=>t.w));
   texture={img,ppm:seg.pxPerM,strips:usable.filter(t=>t.w>=Math.min(max*.7,d.board_len_mm/1000*seg.pxPerM*.65))};
     render();
   });
 }
function flooring(v,k,openings,W,H){
 const canvas=$('floor'),scale=Math.min(3,Math.max(2,window.devicePixelRatio||1));
 const g=canvas.getContext('2d');
 if(canvas.width!==Math.round(W*scale)||canvas.height!==Math.round(H*scale)){
   canvas.width=Math.round(W*scale);canvas.height=Math.round(H*scale);
 }
 g.setTransform(scale,0,0,scale,0,0);
 g.clearRect(0,0,W,H);
 const t=texture,diag=(api.axis?.()||room.dir)==='diag';
 const outline=new Path2D();
 outline.moveTo(...v[0]);v.slice(1).forEach(pt=>outline.lineTo(...pt));outline.closePath();
 const xx=v.map(a=>a[0]),yy=v.map(a=>a[1]);
 const x=Math.min(...xx),y=Math.min(...yy),w=Math.max(...xx)-x,h=Math.max(...yy)-y;
 const L=d.board_len_mm*k/10, B=d.board_w_mm*k/10;
 g.save();
 g.fillStyle='#d5c3a9';g.fill(outline);g.clip(outline);
 g.save();g.translate(x,y);
 if(diag){g.translate(w/2,h/2);g.rotate(Math.PI/4);g.translate(-(w+h)/2,-(w+h)/2)} else if(across){g.translate(w,0);g.rotate(Math.PI/2)}
 const length=diag?w+h:across?h:w,width=diag?w+h:across?w:h;
 // Ряды и торцевые стыки в масштабе доски. Смещение на треть длины.
 if(t.strips?.length && B>=.65){
   g.imageSmoothingQuality='high';
   const gap=Math.min(.72,B*.062);
   for(let i=0;i*B<width;i++){
     const selected=api.scheme?.()||room.scheme;const off=selected==='half'?(i%2)*L/2:selected==='third'?(i%3)*L/3:[0,.42,.8,.2,.62][i%5]*L;
     if(!diag && !across && (y+i*B>H || y+(i+1)*B<0))continue;
     if(!diag && across && (x+w-i*B<0 || x+w-(i+1)*B>W))continue;
     for(let j=0;j*L-off<length;j++){
       const left=j*L-off,top=i*B;
       const band=t.strips[Math.floor(rnd(i+5,j+7)*t.strips.length)];
       const sw=Math.min(band.w,t.ppm*d.board_len_mm/1000);
       const sx=band.a+rnd(i+12,j+9)*(band.w-sw);
       g.save();g.translate(left,top);
       if(rnd(i+99,j+27)>.5){g.translate(L,B);g.rotate(Math.PI)}
       g.drawImage(t.img,sx,band.y,sw,band.h,0,0,L+.25,B+.25);
       g.restore();
       g.fillStyle='rgba(48,28,10,.23)';g.fillRect(left,top,L,gap);g.fillRect(left,top,gap,B);
       g.fillStyle='rgba(255,255,255,.32)';g.fillRect(left,top+gap,L,gap*.65);
     }
   }
 }
 g.restore();
 // Прерываем линию на каждом проёме, включая несколько дверей на одной стене.
 if(!item){g.restore();g.strokeStyle='#69432d';g.lineWidth=1.6;g.stroke(outline);return}
 const rail=new Path2D();

 for(let i=0;i<v.length-1;i++){
   const a=v[i],b=v[i+1],n=dist(p[i],p[i+1]),at=z=>a.map((u,j)=>u+(b[j]-u)*z/n);
   let from=0;
   for(const [,o,dw] of [...openings.filter(o=>o[0]===i).sort((a,b)=>a[1]-b[1]),[i,n,0]]){
     const u=at(from),z=at(o);
     rail.moveTo(...u);rail.lineTo(...z);
     from=o+dw;
   }
 }
 // Внутренние и наружные повороты соединяем в ус.
 for(let i=0;i<v.length-1;i++){
   const a=v[i],prev=v[(i+v.length-2)%(v.length-1)],next=v[i+1];
   const toe=b=>a.map((z,j)=>z+Math.sign(b[j]-z)*Math.min(.3,k*.5));
   rail.moveTo(...toe(prev));rail.lineTo(...a);rail.lineTo(...toe(next));
 }
 const edge=Math.max(4,Math.min(16,k*item.height_mm/10+1.6));
 g.lineCap='butt';
 g.shadowColor='#38200c80';g.shadowBlur=scale*edge*.95;g.strokeStyle='#483628';g.lineWidth=edge*2;g.stroke(rail);
 g.shadowColor='transparent';
 g.strokeStyle=item.color;g.lineWidth=edge*2-1.6;g.stroke(rail);
 g.strokeStyle='rgba(255,255,255,.38)';g.lineWidth=edge*2-3;g.stroke(rail);
 g.strokeStyle=item.color;g.lineWidth=edge*2-4.6;g.stroke(rail);
 g.strokeStyle='rgba(31,15,2,.22)';g.lineWidth=.8;g.stroke(rail);
 g.restore();
 // Контуры с обеих сторон поворота сходятся в уголке.
 g.save();
 g.strokeStyle='#543c2866';g.lineWidth=.85;g.stroke(rail);
 for(let i=0;i<v.length-1;i++){
   const a=v[i],b=v[(i+v.length-2)%(v.length-1)],c=v[i+1];
   const inset=edge*.83;
   const dest=a.map((z,j)=>z+Math.sign(b[j]+c[j]-2*z)*inset);
   if(!g.isPointInPath(outline,dest[0]*scale,dest[1]*scale)){
     dest[0]=2*a[0]-dest[0];dest[1]=2*a[1]-dest[1];
   }
   g.beginPath();g.moveTo(...a);g.lineTo(...dest);g.stroke();
 }
 g.restore();
}

function materials(floor){
 const options=floor?api.floors():[null,...api.trims()];
 dialog(floor?'Выбрать ламинат':'Выбрать плинтус','<input id="search" type="search" placeholder="Название или артикул"><div id="variants"></div>',()=>$('sheet').close());
 function fill(){
  const q=$('search').value.toLowerCase().trim();
  const box=$('variants');box.replaceChildren();
  for(const z of options){
    const name=z?.name||'Без плинтуса';
    if(!(name+' '+(z?.id||'')).toLowerCase().includes(q))continue;
    const b=document.createElement('button');b.type='button';
    b.className='material'+(z?.id===(floor?d:item)?.id?' selected':'');
    const icon=document.createElement('i'),text=document.createElement('span'),note=document.createElement('small');
    if(floor)icon.style.backgroundImage='url("data/'+z.texture+'")';
    else icon.style.backgroundColor=z?.color||'transparent';
    text.textContent=name;
    if(z)note.textContent=z.id+' · '+(floor?api.price(z)+' р./м²':z.height_mm+' мм · '+fmt(z.price)+' р.');
    text.append(note);b.append(icon,text);box.append(b);
    b.onclick=()=>{$('sheet').close(); if(floor)api.pick(z.id);else api.trim(z?.id||'')};
  }
  if(!box.children.length)box.textContent='Ничего не найдено';
 }
 $('search').oninput=fill;fill();
}
$('changeFloor').onclick=()=>materials(true);
$('changeTrim').onclick=()=>materials(false);
$('rotate').onclick=()=>{room.keepScheme=false;room.dir=(api.axis?.()||room.dir)==='long'?'cross':'long';api.direction();api.changed()};
function zoomTo(z){
 zoom=Math.min(4,Math.max(1,z));panX=panY=0;
 $('zout').disabled=zoom===1;$('zin').disabled=zoom===4;
 $('magnification').textContent=zoom+'×';render();
}
function enlarge(flag){
 zoomed=flag;host.classList.toggle('big',flag);
 $('zoomTools').hidden=!flag;
 $('enlarge').textContent=flag?'Готово':'Крупно';
 $('enlarge').setAttribute('aria-pressed',String(flag));
 zoomTo(1);
}
$('enlarge').onclick=()=>enlarge(!zoomed);
$('zout').onclick=()=>zoomTo(zoom-1);
$('zin').onclick=()=>zoomTo(zoom+1);

root.addEventListener('keydown',e=>{if(zoomed&&!$('sheet').open&&e.key==='Escape')enlarge(false)});
function refresh(){
 room.points.splice(0,room.points.length,...p);
 room.openings.splice(0,room.openings.length,...doors);
 p=room.points;doors=room.openings;
 adding=false;preview=null;api.changed();
}
function sync(){
 const r=RoomPlan.measure(p,doors);
 d=api.current();item=api.skirting();across=(api.axis?.()||room.dir)==='cross';
 if(!d)return;
 const plan=r&&item?api.plan():null;
 answer=r?{r:{skPlan:plan}}:null;
 $('title').textContent=r?fmt(r.area)+' м²':p.length?'Контур':'Нарисуйте комнату';
 $('finishes').hidden=$('enlarge').hidden=!r;
 $('rotate').hidden=!r||api.viewer;
 $('rotate').textContent=(api.axis?.()||room.dir)==='diag'?'Прямо':'↻ 90°';
 $('grain').style.backgroundImage='url("data/'+d.texture+'")';
 $('trim').style.backgroundColor=item?.color||'transparent';
 $('floorName').textContent=d.name;
 $('floorDims').textContent=d.board_len_mm+' × '+d.board_w_mm+' мм';
 $('trimName').textContent=item?.name.replace(/^IDEAL (Классик|Деконика 70) |^INDO 70 /,'')||'Без плинтуса';
 $('trimDims').textContent=item?'Плинтус '+item.height_mm+' мм':'Выбрать';
 $('sample').hidden=p.length>0||api.viewer;
 $('end').hidden=!!r||p.length<3||api.viewer;
 $('undo').disabled=!historyList.length;
 $('door').disabled=!r;
 $('reset').disabled=!p.length;
 $('toolbar').hidden=api.viewer;
 $('changeFloor').disabled=$('changeTrim').disabled=api.viewer;
 $('help').textContent=api.viewer?'План комнаты по замерам':r?'Нажмите на стену для правки. Оранжевый — дверь, зелёные точки — стыки.':'Чтобы повернуть, отпустите палец и проведите следующую стену.';
 if(api.preview){
   $('finishes').hidden=true;$('help').hidden=true;
   $('info').hidden=true;
   $('title').textContent=fmt(r.area)+' м² · '+((api.axis?.()||room.dir)==='diag'?'диагональ':across?'вертикально':'горизонтально');
 }else $('info').hidden=!r;
 if(r)$('info').textContent='Периметр '+fmt(r.perimeter)+' м · под плинтус '+fmt(r.run)+' м'+(plan?' · стыков '+plan.joints:'');
 if(r)fetchTexture();
 render();
}
host.sync=sync;
host.resetSketch=()=>{p=room.points;doors=room.openings;historyList=[];sync()};
$('end').onclick=()=>closeShape();
$('sample').onclick=()=>{keep();p=[[0,0],[500,0],[500,300],[300,300],[300,400],[0,400],[0,0]];doors=[[0,10,90]];refresh()};
$('reset').onclick=()=>{keep();p=[];doors=[];refresh()};
$('undo').onclick=()=>{const last=historyList.pop();if(last){p=last.p;doors=last.doors;refresh()}};
$('door').onclick=()=>{adding=!adding;$('help').textContent=adding?'Коснитесь нужного места на стене.':'Нажмите на стену, чтобы уточнить её длину.'};
function render(){
 if(step!==1||!svg.clientWidth)return;
 const W=svg.clientWidth,H=svg.clientHeight;
 let pts=stroke?.pts||p,op=preview||doors;
 $('empty').hidden=!!pts.length;
 if(!stroke){
   const X=p.map(a=>a[0]),Y=p.map(a=>a[1]);
   const w=Math.max(...X)-Math.min(...X),h=Math.max(...Y)-Math.min(...Y);
   const k=ready()?(zoomed?zoom*Math.min((W-30)/w,(H-30)/h):Math.min((W-70)/w,(H-78)/h)):.36;
   const clamp=(n,m)=>Math.sign(n)*Math.min(Math.abs(n),Math.max(0,m/2+12));
   panX=clamp(panX,w*k-W);panY=clamp(panY,h*k-H);
   view=ready()?{x:(W-w*k)/2-Math.min(...X)*k+panX,y:(H-h*k)/2-Math.min(...Y)*k+panY,k}:{x:16,y:16,k};
 }
 const {x,y,k}=view,map=a=>[x+a[0]*k,y+a[1]*k],v=pts.map(map);
 $('floor').hidden=!ready();
 if(ready())flooring(v,k,op,W,H);
 if(zoomed){svg.innerHTML='';return}
 let art='';
 const circ=(a,r,c)=>'<circle cx="'+a[0]+'" cy="'+a[1]+'" r="'+r+'" fill="'+c+'" stroke="white" stroke-width="1.5"/>';
 if(!ready())art+='<polyline points="'+v.join(' ')+'" fill="none" stroke="#613b28" stroke-width="4" stroke-linejoin="round"/>';
 const cuts=preview?null:answer?.r.skPlan;
 const bySpan=[];
 if(cuts)for(const board of cuts.boards)for(const c of board)(bySpan[c.span]??=[]).push(c.mm);
 let span=0;
 for(let i=0;i<pts.length-1;i++){
   const a=v[i],b=v[i+1],n=dist(pts[i],pts[i+1]);if(!n)continue;
   const at=z=>a.map((u,j)=>u+(b[j]-u)*z/n);
   const vertical=a[0]===b[0],cx=(a[0]+b[0])/2+(vertical?(a[0]>W/2?19:-19):0),cy=(a[1]+b[1])/2+(vertical?0:(a[1]>H/2?18:-18));
   if(n*k>=30)art+='<text transform="translate('+Math.max(11,Math.min(W-11,cx))+' '+Math.max(11,Math.min(H-11,cy))+') rotate('+(vertical?-90:0)+')">'+fmt(n/100)+' м'+'</text>';
   if(!ready())continue;
   let start=0;
   for(const [,off,width] of [...op.filter(o=>o[0]===i).sort((a,b)=>a[1]-b[1]),[i,n,0]]){
     let z=start;
     for(const mm of (bySpan[span++]||[]).slice(0,-1)){z+=mm/10;art+=circ(at(z),5,'#0c806a')}
     if(width)art+='<polyline points="'+at(off)+' '+at(off+width)+'" stroke="#dd6819" stroke-width="9"/>'+circ(at(off),4,'#dd6819')+circ(at(off+width),4,'#dd6819');
     start=off+width;
   }
 }
 if(!ready()&&v.length)art+=circ(v[0],9,'#c45b1a')+circ(v.at(-1),6,'#673723');
 svg.innerHTML=art;
}
function xy(e){
 const r=svg.getBoundingClientRect();return [(e.clientX-r.left-view.x)/view.k,(e.clientY-r.top-view.y)/view.k];
}
const snap=a=>a.map(x=>Math.round(x/10)*10);
function closePath(q){
 if(q.length<3)return null;
 const a=q[0],b=q.at(-1),c=q.at(-2);
 if(RoomPlan.closed(q))return RoomPlan.valid(q)?q:null;
 if(q.length>=5 && dist(a,b)<=80){
   const hit=clone(q),axis=c[0]===b[0]?0:1;
   hit[hit.length-2][axis]=a[axis];
   hit[hit.length-1]=a.slice();
   if(RoomPlan.valid(hit))return hit;
 }
 const lastAxis=c[0]===b[0]?1:0,finish=q.slice();
 if(Math.abs(b[lastAxis]-a[lastAxis])<60){
   const end=b.slice();end[lastAxis]=a[lastAxis];finish[finish.length-1]=end;
   if(!RoomPlan.closed(finish))finish.push(a);
   if(RoomPlan.valid(finish))return finish;
 }
 const elbow=b.slice();elbow[1-lastAxis]=a[1-lastAxis];
 const out=elbow[1-lastAxis]===b[1-lastAxis]?[...q,a]:[...q,elbow,a];
 return RoomPlan.valid(out)?out:null;
}
function closeShape(){
 const out=closePath(p);
 if(!out){$('help').textContent='Линии пересекаются. Отмените последний участок и повторите.';return}
 keep();p=out;refresh();
}
function move(e){
 if(!stroke||stroke.id!==e.pointerId)return;
 const cursor=xy(e), delta=cursor.map((v,j)=>v-stroke.start[j]);
 if(stroke.axis==null){
   // Не выбирать направление из-за дрожания при касании.
   if(Math.max(...delta.map(Math.abs))*view.k<9)return;
   stroke.axis=Math.abs(delta[0])>=Math.abs(delta[1])?0:1;
 }
 const axis=stroke.axis, origin=stroke.origin;
 const q=stroke.pts=stroke.base.slice(),end=origin.slice();
 end[axis]=Math.round((origin[axis]+delta[axis])/10)*10;
 const prev=q.at(-2);
 if(prev && prev[1-axis]===origin[1-axis]){
   // Продолжение по прямой не создаёт лишний угол.
   if((end[axis]-prev[axis])*(origin[axis]-prev[axis])>0) q[q.length-1]=end;
 }else if(end[axis]!==origin[axis])q.push(end);
 $('tip').hidden=q.length<2;
 if(q.length>=2)$('tip').textContent=fmt(dist(q.at(-2),q.at(-1))/100)+' м';
 render();
}
svg.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0||stroke)return;
 if(zoomed){svg.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY];return}
 if(api.viewer)return;
 if(ready()){editAt(xy(e));return}
 svg.setPointerCapture(e.pointerId);
 const start=xy(e),base=p.length?clone(p):[snap(start)];
 stroke={id:e.pointerId,base,start,origin:base.at(-1),pts:base,axis:null};render();
};
svg.onpointermove=e=>{
 if(zoomed&&drag&&e.isPrimary){panX+=e.clientX-drag[0];panY+=e.clientY-drag[1];drag=[e.clientX,e.clientY];render();return}
 move(e);
};
svg.onlostpointercapture=()=>{drag=null};
svg.onpointercancel=e=>{if(stroke?.id===e.pointerId){stroke=null;$('tip').hidden=true;render()}};
svg.onpointerup=e=>{
 if(!stroke||stroke.id!==e.pointerId)return;
 move(e);let q=stroke.pts;stroke=null;$('tip').hidden=true;
 if(q.length>=4 && q.length>p.length){
   // Притягиваем только конец текущей стены, сохраняя все предыдущие.
   const end=q.at(-1),axis=end[0]===q.at(-2)[0]?1:0;
   if(Math.abs(end[axis]-q[0][axis])*view.k<=14){
     const snapped=end.slice();snapped[axis]=q[0][axis];
     if(RoomPlan.valid([...q.slice(0,-1),snapped]))q[q.length-1]=snapped;
   }
 }
 if(!RoomPlan.valid(q)){render();$('help').textContent='Контур пересёкся. Попробуйте провести стену заново.';return}
 if(q.length!==p.length||dist(q.at(-1),p.at(-1))) {keep();p=q}
 refresh();
};
function dialog(title,html,save){
 $('heading').textContent=title;$('fields').innerHTML=html;$('error').textContent='';
 $('form').onsubmit=e=>{e.preventDefault();save()};$('sheet').showModal();
}
function commit(pts,op){
 const r=RoomPlan.measure(pts,op);
 if(!r||r.area>10000){$('error').textContent='Размеры не подходят. Проверьте углы и положение дверей.';return}
 keep();p=pts;doors=op;$('sheet').close();refresh();
}
function editAt(t){
 let i=-1,best=Infinity,at=0;
 for(let j=0;j<p.length-1;j++){
  const a=p[j],b=p[j+1],k=a[0]===b[0]?1:0,offset=Math.max(0,Math.min(dist(a,b),(t[k]-a[k])*Math.sign(b[k]-a[k])));
  const delta=Math.hypot(t[1-k]-a[1-k],(t[k]-a[k])*Math.sign(b[k]-a[k])-offset);
  if(delta<best){best=delta;i=j;at=offset}
 }
 if(best*view.k>38){$('help').textContent='Нажмите на линию стены или её размер.';return}
 const a=p[i],b=p[i+1],n=dist(a,b),found=doors.findIndex(([j,d,w])=>i===j&&at>=d&&at<=d+w);
 if(adding||found>=0){
  if(n<42){$('help').textContent='Стена слишком короткая для проёма.';return}
  const index=adding?-1:found,w=index<0?Math.min(90,n-2):doors[index][2],off=index<0?Math.max(1,Math.min(n-w-1,Math.round(at-w/2))):doors[index][1];
  dialog('Дверной проём','<label>Ширина, см<input type="number" id="width" min="40" max="'+(n-2)+'" value="'+w+'" required></label><label>Отступ от '+(a[0]===b[0]?(b[1]>a[1]?'верхнего':'нижнего'):(b[0]>a[0]?'левого':'правого'))+' угла, см<input type="number" id="off" min="1" value="'+off+'" required></label><input id="slide" aria-label="Сдвинуть дверь" type="range" min="1" max="'+(n-w-1)+'" value="'+off+'"><button id="center" type="button">По центру стены</button>'+(index<0?'':'<button id="remove" type="button">Убрать дверь</button>'),()=>commit(p,nextDoors()));
  function nextDoors(){const op=clone(doors);op[index<0?op.length:index]=[i,+$('off').value,+$('width').value];return op}
  $('slide').oninput=()=>{$('off').value=$('slide').value;update()};
  function update(){
    $('slide').max=Math.max(1,n-1-Number($('width').value));$('slide').value=$('off').value;
    preview=RoomPlan.measure(p,nextDoors())?nextDoors():null;render();
  }
  $('width').oninput=$('off').oninput=update;
  $('center').onclick=()=>{$('off').value=Math.floor((n-$('width').value)/2);update()};
  if(index>=0)$('remove').onclick=()=>commit(p,doors.filter((o,j)=>j!==index));
  update();return;
 }
 dialog('Длина стены','<label>По замеру, см<input id="length" type="number" min="10" max="5000" value="'+n+'" required></label><small>Соседняя стена сдвинется, контур останется замкнутым.</small><button type="button" id="add">＋ Дверь на этой стене</button>',()=>{
  const q=clone(p),k=a[0]===b[0]?1:0,delta=(+$('length').value-n)*Math.sign(b[k]-a[k]);
  for(const j of [i+1,i+2])q[j%(p.length-1)][k]+=delta;
  q[q.length-1]=q[0].slice();commit(q,doors);
 });
 $('length').select();
 $('add').onclick=()=>{$('sheet').close();adding=true;editAt(t)};
}
$('cancel').onclick=()=>$('sheet').close();
$('sheet').onclose=()=>{if(!$('sheet').open){preview=null;adding=false;render()}};

if(api.preview){
 const sheet=document.createElement('style');sheet.textContent='#surface{height:clamp(240px,36dvh,370px)} #title{font-size:15px} #board{cursor:default}';root.append(sheet);
}
const theme=document.createElement('style');
theme.textContent=':host{color:#19342f}button{border-color:#dbe5e1;color:#204e45;border-radius:12px}#surface{border-radius:16px;border-color:#dbe5e1}#end,#sample,#ok{background:#116454;color:white}#title{letter-spacing:-.3px}';
root.append(theme);
const observer=new ResizeObserver(render);observer.observe(svg);
host.release=()=>observer.disconnect();
sync();
}

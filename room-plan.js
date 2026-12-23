// Координаты и размеры проёмов в сантиметрах. Первая точка повторяется при замыкании.
const RoomPlan = (() => {
  const equal = (a,b) => a[0] === b[0] && a[1] === b[1];
  const distance = (a,b) => Math.abs(a[0]-b[0]) + Math.abs(a[1]-b[1]);
  const turn = (a,b,c) => (b[0]-a[0])*(c[1]-b[1]) - (b[1]-a[1])*(c[0]-b[0]);
  const overlaps = (a,b,c,d) => [0,1].every(i =>
    Math.max(Math.min(a[i],b[i]),Math.min(c[i],d[i])) <= Math.min(Math.max(a[i],b[i]),Math.max(c[i],d[i])));
  const closed = p => p.length > 1 && equal(p[0],p.at(-1));
  function valid(p) {
    if (!Array.isArray(p) || p.length > 41 || !p.every(a => Array.isArray(a) && a.length === 2 &&
        a.every(x => Number.isInteger(x) && Math.abs(x) <= 5000))) return false;
    for (let i=1; i<p.length; i++) {
      const a=p[i-1], b=p[i];
      if ((a[0]===b[0]) === (a[1]===b[1]) || (i>1 && !turn(p[i-2],a,b))) return false;
      for (let j=1; j<i-1; j++) {
        if (j===1 && i===p.length-1 && closed(p)) continue;
        if (overlaps(a,b,p[j-1],p[j])) return false;
      }
    }
    return !closed(p) || (p.length>=5 && !!turn(p.at(-2),p[0],p[1]));
  }
  function measure(p, openings=[]) {
    if (!valid(p) || !closed(p) || !Array.isArray(openings) || openings.length>30) return null;
    const n=p.length-1, walls=p.slice(0,n).map((a,i)=>distance(a,p[i+1]));
    if (!openings.every(o=>Array.isArray(o) && o.length===3 && o.every(Number.isInteger) &&
      o[0]>=0 && o[0]<n && o[1]>0 && o[2]>0 && o[1]+o[2]<walls[o[0]])) return null;
    let twice=0, corners=0;
    const spans=[];
    for (let i=0;i<n;i++) {
      twice+=p[i][0]*p[i+1][1]-p[i+1][0]*p[i][1];
      let start=0;
      for (const [,offset,width] of openings.filter(o=>o[0]===i).sort((a,b)=>a[1]-b[1])) {
        if (offset<=start) return null;
        spans.push((offset-start)/100);
        start=offset+width;
      }
      spans.push((walls[i]-start)/100);
    }
    for (let i=0;i<n;i++) if (turn(p[(i+n-1)%n],p[i],p[i+1])*twice>0) corners++;
    return {area:Math.abs(twice)/20000, perimeter:walls.reduce((s,x)=>s+x,0)/100,
      run:spans.reduce((s,x)=>s+x,0), corners, outer:n-corners, spans, doors:openings.length};
  }
  function numbers(r) {
    if (r.invalid) return null;
    if (r.mode==='draw') return measure(r.points,r.openings);
    const area=parseNum(r.area), run=parseNum(r.run);
    if (!(area>0 && area<=10000) || (r.run && !(run>0 && run<=10000))) return null;
    const parts=Array.from(r.parts || [],x=>/^\d{1,4}$/.test(x)?+x:null);
    return {area,run:run||0,doors:0,corners:parts[0]??0,outer:parts[1]??0,joints:parts[2]??0,caps:parts[3]??0,
      missingParts:parts.length!==4 || parts.includes(null)};
  }
  function encode(r) {
    const tail=[r.dir==='diag'?1:0,r.dir,r.scheme];
    if (r.mode==='draw') return ['D',r.points.flat().join('_'),r.openings.flat().join('_'),...tail].join(',');
    if (r.mode==='area') return ['A',parseNum(r.area),parseNum(r.run)||'',...tail,...(r.parts||[])].join(',');
    return [parseNum(r.length),parseNum(r.width),r.doors,...tail].join(',');
  }
  function decode([l,w,dr,dg,dir,sc,...parts]) {
    const base={length:'',width:'',doors:1,dir:['long','cross','diag'].includes(dir)?dir:(dg==='1'?'diag':'long'),
      scheme:['deck','half','third'].includes(sc)?sc:'deck'};
    if (l==='A') return {...base,mode:'area',area:w,run:dr,parts:parts.slice(0,4)};
    if (l==='D') {
      const unpack=(s,n)=> {
        if (!s || s.length>800) return [];
        const values=s.split('_').map(Number);
        return Array.from({length:Math.ceil(values.length/n)},(_,i)=>values.slice(i*n,i*n+n));
      };
      const points=unpack(w,2), openings=unpack(dr,3);
      return { ...base,mode:'draw',points:valid(points)?points:[],openings:measure(points,openings)?openings:[],invalid:!measure(points,openings) };
    }
    return {...base,length:l,width:w,doors:Math.min(9,Math.max(0,Math.floor(+dr||0)))};
  }
  return {measure,numbers,valid,closed,distance,encode,decode};
})();
if (typeof module!=='undefined') module.exports=RoomPlan;

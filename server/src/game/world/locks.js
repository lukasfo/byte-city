const roll = n => Math.floor(Math.random()*n);
const list = (n, fn) => Array.from({length:n}, (_,i)=>fn(i));
const rotate = x => (x*2 & 15) | (x>>3);
const dirs = [-1,0,1,0];
function neighbour(i,d,n) {
  const y=Math.floor(i/n)+dirs[d], x=i%n+dirs[(d+1)%4];
  return x<0 || x>=n || y<0 || y>=n ? -1 : y*n+x;
}
export function connected({tiles,n}) {
  if (!(tiles[0]&8)) return false;
  const seen=new Set([0]);
  for (const i of seen) for(let d=0;d<4;d++){
    const j=neighbour(i,d,n);
    if ((tiles[i] & (1<<d)) && (tiles[j] & (1<<((d+2)%4)))) seen.add(j);
  }
  return seen.has(n*n-1) && !!(tiles.at(-1)&2);
}
function circuit(n,hard) {
  const tiles=list(n*n,()=>[3,6,9,12,5,10][roll(6)]);
  let i=0, incoming=8;
  while(true){
    const d=i%n===n-1 ? 2 : i>=n*(n-1) ? 1 : 1+roll(2);
    if(i===n*n-1){tiles[i]=incoming|2;break;}
    tiles[i]=incoming|(1<<d);
    incoming=1<<((d+2)%4);
    i=neighbour(i,d,n);
  }
  const fixed=hard?[1+roll(n*n-2)]:[];
  tiles.forEach((v,j)=>{if(!fixed.includes(j)) for(let r=roll(4);r;r--) tiles[j]=rotate(tiles[j]);});
  if(connected({tiles,n})) tiles[0]=rotate(tiles[0]);
  return {tiles,fixed,n};
}
export function createRun({level,kind,fw=0,iso=false,slow=false,extra=0,shield=false,jokers=1},now){
  const count=Math.max(2,Math.min(5,level+2+(kind==='phish'?1:kind==='deface'?-1:0)));
  const pool=['wire','code','fire'], route=[];
  while(route.length<count){
    if(!pool.length) pool.push('wire','code','fire');
    route.push(pool.splice(roll(pool.length),1)[0]);
  }
  if(fw&&!route.includes('fire')) route[0]='fire';
  if(iso) route.splice(Math.min(4,route.length),route.length===5?1:0,'factor');
  if(route[0]==='fire' && route.length>1) [route[0],route[1]]=[route[1],route[0]];
  if(kind==='ddos') route.push('load');
  const locks=route.map(type=>{
    if(type==='wire') return circuit([3,4,4,5][level],level>=2);
    if(type==='fire') return {seq:list(4+level+Math.max(0,fw-1),()=>roll(9)),beat:650-level*60};
    if(type==='load') return {hits:0};
    const size=[3,4,4,5][level], colors=[4,5,6,6][level];
    return {answer:list(size,()=>roll(colors)),colors,history:[],limit:8-level};
  });
  return {kind,route,locks,start:now,since:now,index:0,jokers,penalty:0,fee:shield?10:6,
    duration:1000*([90,75,70,60][level]-extra+(slow?6:0)),rev:0};
}
export function snapshot(s,now){
  const {kind,route,index,jokers,rev,duration}=s;
  // Vor dem ersten Lichtsignal läuft nur das absolute Sitzungslimit.
  const current=s.locks[index];
  const waiting=!!current?.seq && !current.started;
  const active=(waiting?s.since:now)-s.start-(s.paused||0);
  const trace=Math.min(100,s.penalty+100*Math.max(0,active)/duration);
  const {answer,...p}=s.locks[index]||{};
  if(answer) p.size=answer.length;
  if(waiting){delete p.seq;p.waiting=true;}
  return {kind,route,index,jokers,rev,duration,trace,p,age:now-s.since,id:s.id,remaining:Math.max(0,180000-now+s.start)};
}
export function move(s,{op,value},now){
  const {trace,age}=snapshot(s,now);
  const p=s.locks[s.index];
  if(now-s.start>=180000) return 'quit';
  if(trace>=100) return 'out';
  
  if(p.hits!==undefined && age>=10000) {if(!p.hits)return 'out';s.index++;return 'won';}
  if(p.seq && !p.started){
    if(op==='reveal'||op==='joker'||op==='quit'){
      s.paused=(s.paused||0)+Math.max(0,now-s.since);
      s.since=now;
      if(op==='reveal'){p.started=true;s.rev++;return 'play';}
    }else if(op!=='sync')return 'invalid';
  }
  if(op==='quit') return 'quit';
  if(op==='sync') return 'play';
  let solved=false;
  if(op==='joker' && s.jokers && p.hits===undefined){
    s.jokers--; solved=true;
  } else if(op==='tap' && p.hits!==undefined ){
    if(age<100 || now-(p.last||0)<100) return 'play';
    p.last=now; solved=++p.hits>=6;
  } else if(op==='turn' && p.tiles && Number.isInteger(value) && value>=0 && value<p.tiles.length && !p.fixed.includes(value)){
    p.tiles[value]=rotate(p.tiles[value]); solved=connected(p);
  } else if(op==='check' && Array.isArray(value) && value.length===(p.answer||p.seq)?.length &&
    value.every(x=>Number.isInteger(x)&&x>=0&&x<(p.colors||9))){
    if(p.seq && age<p.beat*p.seq.length) return 'invalid';
    const target=p.answer||p.seq;
    const marks=target.map((x,i)=>value[i]===x?2:0);
    const rest=target.filter((_,i)=>!marks[i]);
    value.forEach((x,i)=>{
      const j=rest.indexOf(x);
      if(!marks[i]&&j>=0){marks[i]=1;rest.splice(j,1);}
    });
    solved=marks.every(x=>x===2);
    if(!solved){
      s.penalty+=s.fee;
      if(p.seq){s.since=now;p.started=false;}
      else if(p.history.push({value,marks})>=p.limit) return 'out';
      if(trace+s.fee>=100) return 'out';
    }
  } else return 'invalid';
  s.rev++;
  if(solved){s.index++;s.since=now;}
  return s.index===s.route.length?'won':'play';
}

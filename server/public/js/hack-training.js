// Lokales Training. Kein Zugriff auf Konten, API oder Spielstand.
(() => {
'use strict';

// Die Rätsel werden im Browser erzeugt und ausgewertet.
const roll = n => Math.floor(Math.random()*n);
const list = (n, fn) => Array.from({length:n}, (_,i)=>fn(i));
const rotate = x => (x*2 & 15) | (x>>3);
const dirs = [-1,0,1,0];
function neighbour(i,d,n) {
  const y=Math.floor(i/n)+dirs[d], x=i%n+dirs[(d+1)%4];
  return x<0 || x>=n || y<0 || y>=n ? -1 : y*n+x;
}
function connected({tiles,n}) {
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
function createRun({level,kind,fw=0,iso=false,slow=false,extra=0,shield=false,jokers=1},now){
  const count=Math.max(2,Math.min(5,level+2+(kind==='phish'?1:kind==='deface'?-1:0)));
  const pool=['wire','code','fire'], route=[];
  while(route.length<count){
    if(!pool.length) pool.push('wire','code','fire');
    route.push(pool.splice(roll(pool.length),1)[0]);
  }
  if(fw&&!route.includes('fire')) route[0]='fire';
  if(iso) route.splice(Math.min(4,route.length),route.length===5?1:0,'factor');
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
function snapshot(s,now){
  const {kind,route,index,jokers,rev,duration}=s;
  const trace=Math.min(100,s.penalty+100*Math.max(0,now-s.start)/duration);
  const {answer,...p}=s.locks[index]||{};
  if(answer) p.size=answer.length;
  return {kind,route,index,jokers,rev,duration,trace,p,age:now-s.since};
}
function move(s,{op,value},now){
  const {trace,age}=snapshot(s,now);
  const p=s.locks[s.index];
  if(now-s.start>=180000) return 'quit';
  if(trace>=100) return 'out';
  if(op==='quit') return 'quit';
  if(p.hits!==undefined && age>=10000) return p.hits?'won':'out';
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
      if(p.seq) s.since=now;
      else if(p.history.push({value,marks})>=p.limit) return 'out';
      if(trace+s.fee>=100) return 'out';
    }
  } else return 'invalid';
  s.rev++;
  if(solved){s.index++;s.since=now;}
  return s.index===s.route.length?'won':'play';
}
function openBreakin({name,kind,send,close}) {
  if(document.querySelector('#bc-breakin')) return;
  const host=document.createElement('div');
  host.id='bc-breakin';
  document.body.append(host);
  const root=host.attachShadow({mode:'open'});
  root.innerHTML=`<style>
  *{box-sizing:border-box}
  dialog{background:radial-gradient(ellipse at 50% 40%,#203b33e8,#101f1bf9 78%);color:#effbf4;border:none;width:100%;height:100dvh;max-width:none;max-height:none;padding:0;margin:0;font:600 15px Nunito,system-ui,sans-serif}
  dialog::backdrop{background:#12221baa;backdrop-filter:blur(7px)}
  section{width:min(100%,450px);min-height:100%;margin:auto;display:flex;flex-direction:column;justify-content:center;gap:16px;padding:max(18px,env(safe-area-inset-top)) 19px max(18px,env(safe-area-inset-bottom))}
  header,footer,.row{display:flex;align-items:center;justify-content:space-between;gap:10px}
  header{margin-bottom:5px}small,label{color:#aac2b8;font-size:14px}
  label{font-size:11px;font-weight:900;letter-spacing:1.9px;color:#dab0ff;text-transform:uppercase}
  h1,h2,p{margin:0}h1{font-size:21px;overflow-wrap:anywhere}h2{font-size:25px;letter-spacing:-.6px}
  p{color:#bed0c8;line-height:1.45;margin:6px auto 16px}
  button{font:inherit;font-weight:800;min-height:48px;color:inherit;background:#2c443b;border:1px solid #ffffff15;border-radius:15px;padding:10px 14px;cursor:pointer;touch-action:manipulation}
  button:active{transform:scale(.96)}button:disabled{opacity:.52;cursor:default}
  .primary{background:linear-gradient(110deg,#9147cb,#b64fc4);color:white;box-shadow:0 6px 22px #b15aec20;flex:1}
  .box{background:#101f1d99;border:1px solid #ffffff17;padding:17px;border-radius:22px;text-align:left}
  .track{height:9px;border-radius:8px;background:#ffffff1a;overflow:hidden;margin-top:8px}
  .track div{height:100%;background:currentColor;border-radius:8px}
  nav{display:flex;justify-content:center;align-items:center;margin:10px 0}
  nav i{flex:1;height:2px;background:#51655d}
  em{display:grid;place-items:center;width:clamp(32px,10vw,44px);aspect-ratio:1;border-radius:13px;font:700 19px system-ui;background:#2a4039;color:#92a9a0;border:1px solid #ffffff16}
  .active{color:#f3d9ff;background:#54316a;border-color:#d395ff;box-shadow:0 0 18px #b567ef55}
  .done{background:#195345;color:#81f1c3}
  main{text-align:center;margin:auto 0;padding:8px 0}
  .grid{display:grid;gap:5px;margin:12px auto;width:min(100%,38dvh,332px);position:relative}
  .grid button{aspect-ratio:1;padding:0;min-height:0;border-radius:12px;font-size:22px;display:grid;place-items:center;position:relative}
  .grid button.lit{background:#be73ed;box-shadow:0 0 25px #bf65ed55;color:white}
  .grid svg{width:100%;display:block}
  .wire:before,.wire:after{content:"➜";position:absolute;color:#79f4bf;font-size:18px;left:-18px;top:calc(50% / var(--n));transform:translateY(-50%)}
  .wire:after{left:100%;top:calc(100% - 50% / var(--n));color:#d698ff}
  .keys,.slots{display:flex;justify-content:center;gap:5px;margin:9px 0}
  .slots b,.keys button{display:grid;place-items:center;font-size:21px;flex:1;max-width:52px;padding:0;border-radius:12px}
  .slots b{background:#172a25;height:42px;border:1px solid #ffffff1a}
  .slots .m2{color:#71f1be;background:#195344}.slots .m1{color:#ffdc81;background:#5d4b28}.slots .m0{color:#95aaa3}
  .hero{margin:0 auto 18px;width:78px;border-radius:24px;color:#e3b2ff;background:#462f55;display:grid;place-items:center;aspect-ratio:1;box-shadow:0 0 48px #cc71ff20;font-size:40px;animation:pop .36s ease-out}
  @keyframes pop{from{transform:scale(.7);opacity:.2}}
  footer button{flex:1} .quiet{background:transparent;color:#bbccc5}
  @media(max-height:700px){section{gap:8px;padding-block:10px}.grid{width:min(100%,36dvh)}nav{margin:2px 0}main{padding:0}p{margin:4px 0 8px}h2{font-size:21px}}
  .picked{outline:2px solid #bd8cea}
  .grid button:hover:enabled,.keys button:hover{border-color:#c3a0ef}
  #history{scrollbar-width:thin}
  dialog{overscroll-behavior:contain}
  @media(min-width:760px) and (min-height:510px){
    dialog{margin:auto;width:min(94vw,920px);height:min(92dvh,670px);border:1px solid #ffffff20;border-radius:30px;box-shadow:0 20px 70px #0005}
    section.running{width:100%;padding:32px;display:grid;grid-template-columns: minmax(240px,36%) 1fr;grid-template-rows:auto auto 1fr auto;column-gap:32px;row-gap:24px}
    .running main{grid-column:2;grid-row:1/5;border-left:1px solid #ffffff1a;padding:12px 0 12px 32px}
    .running nav{align-self:start}.running em{width:36px}.running footer button{padding:10px 6px}
    .grid{width:min(100%,47dvh,364px)}
  }
  @media(max-height:509px) and (min-width:540px){
    section.running{display:grid;width:100%;grid-template-columns:38% 1fr;grid-template-rows:auto auto 1fr auto;gap:8px 18px}
    .running main{grid-area:1/2/5/3;margin:auto;width:100%}.grid{width:min(100%,59dvh)}.running em{width:28px;font-size:15px}
    .running h2{font-size:18px}.running p{font-size:13px}.running footer button{font-size:13px;padding:5px}
  }
  @media(max-width:390px){.running h2{font-size:22px}.running p{font-size:14px}.slots b{height:34px}}
  @media(max-width:539px) and (max-height:720px){
    section.running{gap:5px;padding:8px 16px}.running header{margin:0}.running h1{font-size:17px}
    .running main{padding:0}.running nav{margin:3px 0}.running em{width:30px}
    .running .grid{margin:8px auto;width:min(calc(100% - 14px),37dvh)}
    .running .grid button{border-radius:8px}.running .slots{margin:5px 0}
    .running p{font-size:13px;margin:4px 0 7px}.running #history{max-height:13dvh!important}
    .running h2{font-size:19px}
  }
  @media(min-width:760px) and (min-height:510px) and (max-height:680px){
    section.running{padding:16px;column-gap:16px}.running main{padding:0 0 0 16px}.running p{margin-bottom:6px}
    .running .grid{width:min(100%,48dvh);margin:8px auto}
  }
  </style><dialog><section></section></dialog>`;
  const q=x=>root.querySelector(x), dlg=q('dialog'), body=q('section');
  const icons={wire:'⌁',code:'✱',factor:'²',fire:'▦',load:'ϟ'};
  const titles={wire:'Leitungen verbinden',code:'Passwort knacken',factor:'Zweiter Faktor',fire:'Firewall-Muster',load:'Server überlasten'};
  const target={deface:'Webserver',ddos:'Rechenzentrum',phish:'Buchhaltung'}[kind];
  const symbols=['●','▲','■','◆','✚','★'];
  const button=(key,text,cls='',off=false)=>`<button data-key="${key}" class="${cls}" ${off?'disabled':''}>${text}</button>`;
  let s,at,busy=false,input=[],timer,error='',confirm=false;
  const header=`<header><div><label>Training · ${target}</label><h1></h1></div><em class="active">⌁</em></header>`;
  function show(html){body.classList.toggle("running",!!s && !s.outcome && !error);body.innerHTML=header+html;q('h1').textContent=name;}
  dlg.addEventListener('keydown',e=>e.stopPropagation());
  dlg.showModal();
  queueMicrotask(()=>request("start"));
  function exit(){clearInterval(timer);dlg.close();host.remove();close();}
  const elapsed=()=>performance.now()-at;
  function tick(){
    if(!s||s.outcome||error)return;
    const t=Math.min(100,s.trace+100*elapsed()/s.duration), a=s.age+elapsed();
    q('#meter').style.color=t>=80?'#ff808c':t>=50?'#ffd27d':'#73eabd';
    q('#bar').style.width=t+'%';q('#pct').textContent=Math.floor(t)+' %';
    if(s.p.seq){
      const {seq,beat}=s.p, pos=Math.floor(a/beat);
      root.querySelectorAll('.grid button').forEach((b,i)=>{
        b.classList.toggle('lit',seq[pos]===i && a%beat<beat*.75);
        b.disabled=pos<seq.length;
      });
      q('#cue').textContent=pos<seq.length?'Merken · '+(pos+1)+' / '+seq.length:'Jetzt nachtippen · '+input.length+' / '+seq.length;
    }
    if(s.p.hits!==undefined) q('#cue').textContent=Math.max(0,Math.ceil(10-a/1000))+' s · '+s.p.hits+' / 6 Treffer';
    if(!busy && (t>=100 || (s.p.hits!==undefined && a>=10000))) request('sync');
  }
  function puzzle(){
    const p=s.p, type=s.route[s.index];
    const grid=(n,fn)=>`<div class="grid ${p.tiles?'wire':''}" style="--n:${n};grid-template-columns:repeat(${n},1fr)">${Array.from({length:n*n},(_,i)=>fn(i)).join('')}</div>`;
    if(p.tiles) return `<p>Drehe die Kacheln und verbinde die beiden Pfeile. ${p.fixed.length?'Blasse Kacheln sind fest.':''}</p>`+grid(p.n,i=>{
      const path=['M25 25V0','M25 25H50','M25 25V50','M25 25H0'].filter((_,d)=>p.tiles[i]&(1<<d)).join('');
      return button('t'+i,`<svg viewBox="0 0 50 50" role="img" aria-label="Leitung ${i+1}"><path d="${path}" fill="none" stroke="#81e8c1" stroke-width="6" stroke-linecap="round"/><circle cx="25" cy="25" r="4" fill="#d4fff0"/></svg>`,'',p.fixed.includes(i));
    });
    if(p.seq) return '<p>Merke dir die Reihenfolge der Lichtsignale.</p><label id="cue"></label>'+grid(3,i=>button('s'+i,i+1));
    if(type==='load') return '<p>Tippe innerhalb von zehn Sekunden bis zu sechsmal auf den Server.</p><label id="cue"></label><br><br>'+button('tap','ϟ  Server','primary');
    const slots=(v,m=[])=>'<div class="slots">'+Array.from({length:p.size},(_,i)=>`<b class="m${m[i]}">${symbols[v[i]]||'·'}</b>`).join('')+'</div>';
    return `<p>Grün sitzt richtig, Gelb gehört woanders hin. Symbole dürfen sich wiederholen.</p><label>Versuch ${p.history.length+1} / ${p.limit}</label>
    <div style="max-height:19dvh;overflow:auto" id="history">${p.history.map(h=>slots(h.value,h.marks)).join('')}</div>${slots(input)}
    <div class="keys">${symbols.slice(0,p.colors).map((x,i)=>button('s'+i,x)).join('')}</div>
    <div class="row">${button('back','⌫')}${button('check','Prüfen','primary',input.length!==p.size)}</div>`;
  }
  function render(){
    if(s.outcome){
      clearInterval(timer);
      show(`<main><div class="hero">${s.outcome==='won'?{deface:'🐹',ddos:'ϟ',phish:'✉'}[kind]:'↩'}</div><h2>${{quit:'Zurückgezogen',won:'Ziel erreicht',out:'Abgewehrt'}[s.outcome]}</h2><p id="msg"></p><label>Spur · ${Math.floor(s.trace||0)} %</label></main>${button('exit','Zur Auswahl','primary')}`);
      q('#msg').textContent=s.msg;return;
    }
    const route=s.route.map((x,i)=>`<em class="${i<s.index?'done':i===s.index?'active':''}" title="${titles[x]}">${i<s.index?'✓':icons[x]}</em>`).join('<i></i>');
    show(`<div id="meter"><div class="row">Spur <b id="pct"></b></div><div class="track"><div id="bar"></div></div></div>
      <nav>${route}<i></i><em>⚑</em></nav><main><label>Station ${s.index+1} von ${s.route.length}</label><h2>${titles[s.route[s.index]]}</h2>${puzzle()}</main>
      <footer>${button('quit',confirm?'Wirklich raus?':'Rückzug','quiet')}${confirm?button('stay','Weiter','primary'):button('joker','✦ Joker · '+s.jokers,'primary',!s.jokers||s.p.hits!==undefined)}</footer>`);
    if(q("#history")) q("#history").scrollTop=q("#history").scrollHeight;
    if(s.p.seq) root.querySelectorAll('.grid button').forEach((b,i)=>b.classList.toggle('picked',i===input.at(-1)));
    tick();
  }
  async function request(op,value){
    if(busy)return;
    busy=true;confirm=false;error='';
    try{
      s=await send(op==='start'?{type:'hack',hack:kind}:{type:'hackMove',id:s.id,rev:s.rev,op,value});
      at=performance.now();input=[];render();
      if(!timer&&!s.outcome) timer=setInterval(tick,50);
    }catch(e){
      error=e.message||'Verbindung unterbrochen';
      show('<main><h2>Einbruch unterbrochen</h2><p></p></main>'+button('exit','Schließen'));
      q('p').textContent=error;
    }finally{busy=false;}
  }
  function cancel(){if(busy)return;if(!s||s.outcome||error)exit();else{confirm=!confirm;render();}}
  dlg.oncancel=e=>{e.preventDefault();cancel();};
  dlg.onclick=e=>{
    e.stopPropagation();
    const k=e.target.closest('button')?.dataset.key;
    if(!k||busy)return;
    if(k==='tap' && (s.age+elapsed()<100 || elapsed()<105))return;
    if(k==='exit')return exit();
    if(k==='stay'||(k==='quit'&&!confirm))return cancel();
    if(k==='start'||k==='joker'||k==='quit'||k==='tap')return request(k);
    if(k==='check')return request(k,input);
    if(k==='back'){input.pop();return render();}
    if(k[0]==='t')return request('turn',+k.slice(1));
    if(k[0]==='s'){
      if(input.length<(s.p.size||s.p.seq.length))input.push(+k.slice(1));
      if(s.p.seq && input.length===s.p.seq.length)return request('check',input);
      render();
    }
  };
};

window.BCHackTraining = function training(name='Nordlicht IT',selected='ddos'){
  if(document.querySelector('#bc-training,#bc-breakin'))return;
  const host=document.createElement('div');
  host.id='bc-training';
  document.body.append(host);
  const root=host.attachShadow({mode:'open'});
  const modes={
    deface:['Website','Webserver','2 Sperren','90 s',0,'M3 5h18v14H3zM3 10h18M6 7.5h2'],
    ddos:['Server lahmlegen','Rechenzentrum','3 Sperren + Last','75 s',1,'M3 4h18v6H3zM3 14h18v6H3zM6 7h3M6 17h3'],
    phish:['Phishing','Buchhaltung','5 Sperren','70 s',2,'M2 5h20v14H2zM2 6l10 8L22 6']
  };
  root.innerHTML=`<style>
  *{box-sizing:border-box}dialog{border:1px solid #ffffff26;border-radius:26px;background:linear-gradient(145deg,#233e35,#11231e);color:#effbf4;padding:clamp(16px,4vw,32px);width:min(92vw,510px);max-width:100%;max-height:94dvh;overscroll-behavior:contain;box-shadow:0 20px 70px #0005;font:600 16px Nunito,system-ui}
  dialog::backdrop{background:#0d221ba1;backdrop-filter:blur(6px)}
  h2{margin:4px 0;font-size:26px;overflow-wrap:anywhere}label{color:#dba7ff;font-size:12px;letter-spacing:1.75px;font-weight:900}p,small{color:#b6cdc1;font-size:14px;line-height:1.45;margin:6px 0 18px}
  button{font:inherit;color:inherit;cursor:pointer;touch-action:manipulation;border:1px solid #ffffff1a;border-radius:16px;background:#ffffff08;min-height:46px}
  .option{width:100%;display:flex;align-items:center;text-align:left;gap:12px;margin:9px 0;padding:13px}
  svg{width:26px;flex-shrink:0;color:#8ce5c0}.option span{flex:1}.option small{display:block;margin:2px 0 0;font-size:13px}
  .option:hover{background:#ffffff14}.option[aria-pressed=true]{border-color:#d295ff;background:#b078ff20}
  i{width:20px;height:20px;border:1px solid #ffffff45;border-radius:100%}
  [aria-pressed=true] i{background:#daa5ff;box-shadow:inset 0 0 0 4px #402f4e;border-color:#daa5ff}
  footer{display:flex;gap:10px;margin-top:18px}footer button{padding:10px 15px}#start{flex:1;font-weight:800;background:linear-gradient(110deg,#9147cb,#b64fc4)}
  @media(max-height:620px){dialog{padding:15px}.option{padding:8px;margin:5px 0}footer,p{margin:7px 0}h2{font-size:21px}}
  </style><dialog aria-label="Einbruch üben"><label>BYTE CITY · TRAINING</label><h2></h2>
  <p>Wähle dein Ziel und löse die Sperren, bevor die Spur voll ist. Zwei Joker helfen dir dabei.</p>
  ${Object.entries(modes).map(([k,[title,target,count,time,,path]])=>`<button class="option" data-mode="${k}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="${path}"/></svg><span>${title}<small>${target} · ${count} · ${time}</small></span><i></i></button>`).join('')}
  <small>Kostenlos und ohne Folgen für beide Firmen.</small>
  <footer><button id="leave">Zurück</button><button id="start">Training starten</button></footer></dialog>`;
  const q=x=>root.querySelector(x),dlg=q('dialog');
  q('h2').textContent=name;
  function select(kind){
    selected=kind;
    for(const btn of root.querySelectorAll('.option')){
      btn.setAttribute('aria-pressed',String(btn.dataset.mode===selected));
      btn.onclick=()=>select(btn.dataset.mode);
    }
  }
  select(selected);
  dlg.onkeydown=e=>e.stopPropagation();
  dlg.onclick=e=>e.stopPropagation();
  const exit=()=>{dlg.close();host.remove();};
  dlg.oncancel=e=>{e.preventDefault();exit();};
  q('#leave').onclick=exit;
  q('#start').onclick=()=>{
    exit();
    let run;
    const kind=selected, level=modes[kind][4];
    openBreakin({name,kind,close:()=>training(name,kind),send:a=>{
      const now=performance.now();
      if(a.type==='hack'){
        run=createRun({level,kind,jokers:2},now);
        // Mit einer sichtbaren Aufgabe beginnen, bevor ein Blinkmuster startet.
        const first=run.route.indexOf('wire');
        if(first>0)for(const arr of [run.route,run.locks]) [arr[0],arr[first]]=[arr[first],arr[0]];
      }else{
        const outcome=move(run,a,now);
        if(outcome==='invalid')return snapshot(run,now);
        if(outcome!=='play'){
          const trace=snapshot(run,now).trace;
          const msg=outcome==='won'?{deface:'Der Hamster hat die Startseite übernommen!',ddos:'Server offline! '+run.locks.at(-1).hits+' von 6 Treffern.',phish:'Die Rechnung ist durch. Du hast '+Math.floor(100-trace)+' % der Spur übrig.'}[kind]:outcome==='out'?'Dein Einbruch wurde entdeckt. Versuch es noch einmal.':'Du hast das Training beendet.';
          return {outcome,trace,msg};
        }
      }
      return snapshot(run,now);
    }});
  };
  dlg.showModal();
  q('#start').focus({preventScroll:true});
};

})();

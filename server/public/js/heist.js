window.BCHeist = function openBreakin({name,kind,guard,first,cost,fine,send,close}) {
  if(document.querySelector('#bc-breakin')) return;
  const host=document.createElement('div');
  host.id='bc-breakin';
  document.body.append(host);
  const root=host.attachShadow({mode:'open'});
  root.innerHTML=`<style>
  *{box-sizing:border-box}
  /* Die Spieloberfläche legt Spielerfarbe und Farbschema am Dokument fest. */
  dialog{--accent:light-dark(var(--youd),var(--you2));--tint:color-mix(in srgb,var(--you) 14%,var(--panel));
    --success:color-mix(in srgb,var(--good) 65%,var(--ink));--positive:color-mix(in srgb,var(--good) 14%,var(--panel));
    color-scheme:inherit;background:var(--panel);color:var(--ink);border:none;width:100%;height:100dvh;max-width:none;max-height:none;padding:0;margin:0;font:600 15px Nunito,system-ui,sans-serif}
  dialog::backdrop{background:rgba(10,20,14,.45);backdrop-filter:blur(3px)}
  section{width:100%;min-height:100%;margin:auto;display:flex;flex-direction:column;justify-content:center;gap:16px;padding:max(18px,env(safe-area-inset-top)) 19px max(18px,env(safe-area-inset-bottom))}
  header,footer,.row{display:flex;align-items:center;justify-content:space-between;gap:10px}
  header{margin-bottom:5px}small,label{color:var(--mute);font-size:14px}
  label{font-size:11px;font-weight:900;letter-spacing:1.9px;color:var(--accent);text-transform:uppercase}
  h1,h2,p{margin:0}h1,h2{font:600 1em/1.15 Fredoka,Nunito,sans-serif}h1{font-size:21px;overflow-wrap:anywhere}h2{font-size:25px;letter-spacing:-.6px}
  p{color:var(--mute);line-height:1.45;margin:6px auto 16px}
  button{font:700 14px Nunito,sans-serif;min-height:48px;color:var(--ink);background:var(--soft);border:1px solid var(--line);border-radius:12px;box-shadow:inset 0 -2px 0 var(--line);padding:10px 14px;cursor:pointer;touch-action:manipulation}
  button:active{transform:scale(.96)}button:disabled{opacity:.52;cursor:default}
  .primary,.grid button.lit{background:linear-gradient(180deg,var(--you2),var(--you));color:var(--on-you,#fff);border:0;box-shadow:inset 0 -3px 0 rgba(0,0,0,.14)}
  .box{background:var(--soft);border:1px solid var(--line);padding:17px;border-radius:16px;text-align:left}
  .track{height:9px;border-radius:8px;background:var(--line);overflow:hidden;margin-top:8px}
  .track div{height:100%;background:currentColor;border-radius:8px}
  nav{display:flex;justify-content:center;align-items:center;margin:10px 0}
  nav i{flex:1;height:2px;background:var(--line)}
  em{display:grid;place-items:center;width:clamp(32px,10vw,44px);aspect-ratio:1;border-radius:13px;font:700 19px system-ui;background:var(--soft);color:var(--mute);border:1px solid var(--line)}
  .active{color:var(--accent);background:var(--tint);border-color:var(--you)}
  .done{background:var(--positive);color:var(--success)}
  main{text-align:center;margin:auto 0;padding:8px 0}
  .grid{display:grid;gap:5px;margin:12px auto;width:min(100%,38dvh,332px);position:relative}
  .grid button{aspect-ratio:1;padding:0;min-height:0;border-radius:12px;font-size:22px;display:grid;place-items:center;position:relative}
  .running main:has(#cue) p{min-height:2.9em}
  #cue{display:grid;place-items:center;min-height:48px;color:var(--accent);font-weight:700}
  .grid button.lit{opacity:1;outline:2px solid var(--you)}
  .grid svg{width:100%;display:block}
  .wire:before,.wire:after{content:"➜";position:absolute;color:var(--accent);font-size:18px;left:-18px;top:calc(50% / var(--n));transform:translateY(-50%)}
  .wire:after{left:100%;top:calc(100% - 50% / var(--n));color:var(--accent)}
  .keys,.slots{display:flex;justify-content:center;gap:5px;margin:9px 0}
  .slots b,.keys button{display:grid;place-items:center;font-size:21px;flex:1;max-width:52px;padding:0;border-radius:12px}
  .code-symbol{display:block;width:24px;height:24px;fill:currentColor;pointer-events:none}
  .slots b{background:var(--soft);height:42px;border:1px solid var(--line)}
  .slots .m2{color:var(--success);background:var(--positive)}.slots .m1{color:light-dark(#815300,#ffdc81);background:color-mix(in srgb,#e0a020 16%,var(--panel))}.slots .m0{color:var(--mute)}
  .hero{margin:0 auto 18px;width:78px;border-radius:24px;color:var(--accent);background:var(--tint);display:grid;place-items:center;aspect-ratio:1;font-size:40px;animation:pop .36s ease-out}
  @keyframes pop{from{transform:scale(.7);opacity:.2}}
  footer button{flex:1}
  @media(max-height:700px){section{gap:8px;padding-block:10px}.grid{width:min(100%,36dvh)}nav{margin:2px 0}main{padding:0}p{margin:4px 0 8px}h2{font-size:21px}}
  .picked{outline:2px solid var(--you)}
  .grid button:hover:enabled,.keys button:hover{border-color:var(--you)}
  #history{scrollbar-width:thin}
  dialog{overscroll-behavior:contain}
  /* Der Rahmen und die Spalten bleiben beim Wechsel der Spielphase stehen. */
  @media(min-width:760px) and (min-height:510px), (min-width:540px) and (max-height:509px){
    section>footer,section>button{grid-column:1;grid-row:4}
    section>.link{grid-row:3;align-self:end}
    section>main{min-width:0}
  }
  @media(min-width:760px) and (min-height:510px){
    dialog{margin:auto;width:min(94vw,920px);height:min(92dvh,670px);border:1px solid var(--line);border-radius:24px;box-shadow:var(--shadow)}
    section{width:100%;padding:32px;display:grid;grid-template-columns: minmax(240px,36%) 1fr;grid-template-rows:auto auto 1fr auto;column-gap:32px;row-gap:24px}
    section main{grid-column:2;grid-row:1/5;border-left:1px solid var(--line);padding:12px 0 12px 32px}
    .running nav{align-self:start}section em{width:36px}footer button{padding:10px 6px}
    .grid{width:min(100%,47dvh,364px)}
  }
  @media(max-height:509px) and (min-width:540px){
    .compact main p{margin:4px 0 8px;font-size:13px}
    section{display:grid;width:100%;grid-template-columns:38% 1fr;grid-template-rows:auto auto 1fr auto;gap:8px 18px}
    section main{grid-area:1/2/5/3;margin:auto;width:100%}.grid{width:min(100%,59dvh)}.running em{width:28px;font-size:15px}
    .running h2{font-size:18px}.running p{font-size:13px}footer button{font-size:13px;padding:5px}
  }
  @media(max-width:390px){.running h2{font-size:22px}.running p{font-size:14px}.slots b{height:34px}}
  @media(max-width:539px) and (max-height:720px){
    section{gap:5px;padding:8px 16px}.running header{margin:0}.running h1{font-size:17px}
    section main{padding:0}.running nav{margin:3px 0}.running em{width:30px}
    .running .grid{margin:8px auto;width:min(calc(100% - 14px),37dvh)}
    .running .grid button{border-radius:8px}.running .slots{margin:5px 0}
    .running p{font-size:13px;margin:4px 0 7px}.running #history{max-height:13dvh!important}
    .running h2{font-size:19px}
  }
  @media(min-width:760px) and (min-height:510px) and (max-height:680px){
    section{padding:16px;column-gap:16px}section main{padding:0 0 0 16px}.running p{margin-bottom:6px}
    .running .grid{width:min(100%,48dvh);margin:8px auto}
  }
  dialog:focus{outline:none}
  .compact header{padding-bottom:14px;border-bottom:1px solid var(--line)}
  .compact h2{margin:6px 0 10px}
  .compact .hero{margin:15px auto;background:var(--tint);width:64px;border-radius:21px}
  @media(max-height:509px) and (min-width:540px){
    .compact main .hero{margin:4px auto;width:44px}
    .compact main .box{padding:10px}
  }
  .compact .hero svg{width:34px;height:34px}
  .compact .success{background:var(--positive);color:var(--success)}
  .compact .box{font-size:14px;padding:14px 16px;color:var(--ink)}
  .compact .box .row+.row,.compact .track+.row{margin-top:11px}
  .compact .box b{text-align:right}
  .compact .link{border:0;box-shadow:none;background:transparent;color:var(--accent);font-size:14px;min-height:40px;padding:5px}
  .compact .slots{margin:20px auto}
  .compact .primary, .running .primary{flex:0 1 auto;min-height:46px}
  footer button.primary{flex:1 1 0!important;height:48px;line-height:1.15}
  footer{flex:none}
  header em{flex:none}
  .running .row button.primary{flex:1}
  .running .grid button svg{max-height:100%}
  button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
  @media(max-width:370px){footer button{padding-inline:6px;font-size:14px}.compact h2{font-size:21px}}
  @media(prefers-reduced-motion:reduce){.hero{animation:none}}
  </style><dialog aria-label="Einbruch"><section></section></dialog>`;
  const q=x=>root.querySelector(x), dlg=q('dialog'), body=q('section');

  const titles={wire:'Leitungen verbinden',code:'Passwort knacken',factor:'Zweiter Faktor',fire:'Firewall-Muster',load:'Server überlasten'};
  const target={deface:'Webserver',ddos:'Rechenzentrum',phish:'Buchhaltung'}[kind];
  // Dieselbe Geometrie in Anleitung, Auswahl, Eingabe und Verlauf, unabhängig von der Systemschrift.
  const symbols=[
    ['Kreis','<circle cx="12" cy="12" r="9"/>'],
    ['Dreieck','<path d="M12 2 23 21H1Z"/>'],
    ['Quadrat','<rect x="3.5" y="3.5" width="17" height="17" rx="2"/>'],
    ['Raute','<path d="M12 1 23 12 12 23 1 12Z"/>'],
    ['Plus','<path d="M9 2h6v7h7v6h-7v7H9v-7H2V9h7Z"/>'],
    ['Stern','<path d="M12 1 15.4 8 23 9.1 17.5 14.5 18.8 22 12 18.4 5.2 22 6.5 14.5 1 9.1 8.6 8Z"/>'],
  ].map(([name,shape])=>`<svg class="code-symbol" viewBox="0 0 24 24" role="img" aria-label="${name}">${shape}</svg>`);
  const button=(key,text,cls='',off=false)=>`<button data-key="${key}" class="${cls}" ${off?'disabled':''}>${text}</button>`;
  let s,at,busy=false,input=[],timer,error='',confirm=false;
  const art={
    code:'M4 10h16v11H4z M7 10V7a5 5 0 0 1 10 0v3 M12 14v3',
    wire:'M3 4h6v6H3z M15 14h6v6h-6z M9 7h8v7',
    fire:'M12 2l9 4v5c0 5-4 9-9 11-5-2-9-6-9-11V6z M8 11l3 3 5-5',
    load:'M3 4h18v6H3z M3 14h18v6H3z M7 7h2 M7 17h2',
    won:'M4 12l5 5L20 6',quit:'M10 5l-7 7 7 7 M3 12h18',out:'M5 5l14 14M19 5L5 19',
    help:'M4 6q4-3 8 0 4-3 8 0v14q-4-3-8 0-4-3-8 0zM12 6v14',
    deface:'M2 4h20v16H2zM2 9h20M6 6.5h1',
    phish:'M2 5h20v14H2zM2 5l10 8L22 5',
  };
  const icon=k=>`<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${art[k] || art.code}"/></svg>`;
  const header=`<header><div><label>Einbruch · ${target}</label><h1></h1></div><em class="active">${icon(kind==='ddos'?'load':kind)}</em></header>`;
  function show(html){
    const live=!!s && !s.outcome && !error;
    if(body.classList.contains('running')!==live) dlg.scrollTop=0;
    dlg.classList.toggle('compact',!live);
    body.classList.toggle('running',live);
    body.innerHTML=header+html;
    q('h1').textContent=name;
  }
  const lessons=[
    ['fire','Die Spur','Die Spur steigt mit der Zeit. Fehler lassen sie schneller steigen. Bei 100 % wirft dich die Security raus.','Joker lösen eine Sperre sofort. Du kannst dich jederzeit zurückziehen.'],
    ['wire','Leitungen verbinden','Tippe auf eine Kachel, um sie um 90° zu drehen. Verbinde den Eingang oben links mit dem Ausgang unten rechts.','Blasse Kacheln sind fest. Du brauchst nur einen durchgehenden Weg.'],
    ['code','Symbole entschlüsseln','Wähle die Symbole und drücke „Prüfen“. Grün sitzt richtig. Gelb ist im Code, gehört aber woanders hin.','Ein graues Symbol kommt an keiner weiteren Stelle vor. Wiederholungen sind möglich.'],
    ['fire','Firewall überwinden','Starte das Muster, wenn du bereit bist. Nach dem Countdown blinken die Felder. Tippe sie danach in derselben Reihenfolge an.','Auch dasselbe Feld kann mehrmals hintereinander aufleuchten.'],
  ];
  if(kind==='ddos') lessons.push(['load','Server überlasten','Am Ende bleiben zehn Sekunden für bis zu sechs Treffer auf den Server.','Jeder Treffer kann einen weiteren Wartungskunden betreffen. Hier gibt es keinen Joker.']);
  let lesson=0;
  function tutorial(){
    const [key,title,desc,hint]=lessons[lesson];
    const sample=lesson===2?`<div class="slots"><b class="m2">${symbols[0]}</b><b class="m1">${symbols[1]}</b><b class="m0">${symbols[3]}</b></div>`:`<div class="hero">${icon(key)}</div>`;
    show(`<main><label>Dein Security-Team · ${lesson+1} / ${lessons.length}</label>
      <h2>${title}</h2>${sample}<p>${desc}</p><div class="box">${hint}</div></main>
      <footer>${button(lesson?'prev':'exit','Zurück','quiet')}${button('next',lesson+1===lessons.length?'Zur Übersicht':'Weiter','primary')}</footer>
      <button class="link" data-key="overview">Einführung überspringen</button>`);
    dlg.scrollTop=0;
  }
  function overview(){
    const effect={deface:'Setze den Hamster auf die Startseite. Der Ruf der Firma sinkt.',ddos:'Lege die Server lahm. Bis zu sechs Wartungskunden verlieren Vertrauen.',phish:'Erreiche die Buchhaltung. Je kleiner die Spur, desto höher deine Beute.'};
    show(`<main><h2>${{deface:'Website verunstalten',ddos:'Server lahmlegen',phish:'Phishing'}[kind]}</h2><p>${effect[kind]}</p>
      <div class="box"><div class="row"><small>Abwehr</small><b id="guard"></b></div><div class="row"><small>Werkzeug</small><b id="cost"></b></div><div class="row"><small>Pause danach</small><b>12 Spielstunden</b></div></div>
      <p><small>Das Werkzeug ist auch bei Rückzug weg. Die Polizei kann später <span id="fine"></span> Strafe verlangen, Ruf abziehen und die Beute zurückholen.</small></p>
      ${button('guide','Anleitung ansehen','link')}</main>
      <footer>${button('exit','Abbrechen','quiet')}${button('start','Angreifen','primary')}</footer>`);
    q('#guard').textContent=guard || 'Unbekannt';
    q('#cost').textContent=cost;
    q('#fine').textContent=fine;
    dlg.scrollTop=0;
  }
  dlg.addEventListener('keydown',e=>e.stopPropagation());
  if(first)tutorial();else overview();
  dlg.showModal();
  function leave(){
    if(s?.id && !s.outcome) navigator.sendBeacon('/api/action',new Blob([JSON.stringify({type:'hackMove',id:s.id,rev:s.rev,op:'quit'})],{type:'application/json'}));
  }
  window.addEventListener('pagehide',leave);
  function exit(){
    window.removeEventListener('pagehide',leave);
    if(error)leave();
    clearInterval(timer);dlg.close();host.remove();close();
  }
  let countdown=0;
  const elapsed=()=>performance.now()-at;
  const traceColor=t=>t>=80?'var(--bad)':t>=50?'#e0a020':'var(--good)';
  function tick(){
    if(!s||s.outcome||error)return;
    const t=Math.min(100,s.trace+(s.p.waiting?0:100*elapsed()/s.duration)), a=s.age+elapsed();
    q('#meter').style.color=traceColor(t);
    q('#bar').style.width=t+'%';q('#pct').textContent=Math.floor(t)+' %';
    if(!busy && elapsed()>=s.remaining){request('sync');return;}
    if(s.p.waiting && countdown){
      const seconds=Math.ceil((countdown-performance.now())/1000);
      if(seconds>0) q('#cue').textContent='Start in '+seconds;
      else if(!busy && !document.hidden){
        countdown=0;
        q('#cue').textContent='Aufgepasst …';
        request('reveal');
      }
    }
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
      return button('t'+i,`<svg viewBox="0 0 50 50" role="img" aria-label="Leitung ${i+1}"><path d="${path}" fill="none" stroke="var(--accent)" stroke-width="6" stroke-linecap="round"/><circle cx="25" cy="25" r="4" fill="var(--accent)"/></svg>`,'',p.fixed.includes(i));
    });
    if(p.waiting) return '<p>Die Spur pausiert bis zum Start.</p><div id="cue">'+button('reveal','Muster starten','primary')+'</div>'+grid(3,i=>button('s'+i,i+1,'',true));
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
      const won=s.outcome==='won';
      const risk=s.outcome==='quit'?'Rückzug':won?(s.trace<50?'Kühle Spur':'Heiße Spur'):'Entdeckt';
      show(`<main><div class="hero ${won?'success':''}">${icon(s.outcome)}</div>
        <h2>${{quit:'Zurückgezogen',won:'Ziel erreicht',out:'Abgewehrt'}[s.outcome]}</h2>
        <p id="msg"></p>
        <div class="box">
          <div class="row"><b>${risk}</b><b>${Math.floor(s.trace||0)} %</b></div>
          <div class="track"><div style="width:${s.trace||0}%;color:${traceColor(s.trace)}"></div></div>
          <div class="row"><small>Stationen</small><b>${s.index||0} / ${s.total||0}</b></div>
          <div class="row"><small>Werkzeug</small><b id="spent"></b></div>
        </div></main><footer>${button('exit','Zurück zur Stadt','primary')}</footer>`);
      q('#spent').textContent=cost;
      q('#msg').textContent=s.msg;return;

    }
    const route=s.route.map((x,i)=>`<em class="${i<s.index?'done':i===s.index?'active':''}" title="${titles[x]}">${i<s.index?'✓':icon(x)}</em>`).join('<i></i>');
    show(`<div id="meter"><div class="row">Spur <b id="pct"></b></div><div class="track"><div id="bar"></div></div></div>
      <nav>${route}<i></i><em>${icon('won')}</em></nav><main><label>Station ${s.index+1} von ${s.route.length}</label><h2>${titles[s.route[s.index]]}</h2>${puzzle()}</main>
      <footer>${button('quit',confirm?'Wirklich raus?':'Rückzug','quiet')}${confirm?button('stay','Weiter','primary'):button('joker','✦ Joker · '+s.jokers,'primary',!s.jokers||s.p.hits!==undefined)}</footer>`);
    if(q("#history")) q("#history").scrollTop=q("#history").scrollHeight;
    if(s.p.seq) root.querySelectorAll('.grid button').forEach((b,i)=>b.classList.toggle('picked',i===input.at(-1)));
    tick();
  }
  async function request(op,value){
    if(busy)return;
    countdown=0;
    busy=true;confirm=false;error='';
    if(op==='start') q('[data-key=start]').textContent='Verbinde …';
    try{
      s=await send(op==='start'?{type:'hack',hack:kind}:{type:'hackMove',id:s.id,rev:s.rev,op,value});
      input=[];at=performance.now();render();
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
    if(k==='reveal'){
      countdown=performance.now()+3000;
      tick();return;
    }
    if(k==='guide'){lesson=0;return tutorial();}
    if(k==='overview')return overview();
    if(k==='prev'){lesson--;return tutorial();}
    if(k==='next'){lesson++;return lesson===lessons.length?overview():tutorial();}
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


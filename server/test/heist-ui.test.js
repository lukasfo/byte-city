// Browserprüfung ohne Login, Netzwerk oder echten Spielstand.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const chrome = process.env.CHROME_BIN || '/usr/bin/google-chrome';
test('Einbruch auf Handy und PC: Anleitung, Kosten, Spielfeld und feste Fenstergröße', {skip: !existsSync(chrome)}, () => {
  const dir = mkdtempSync(join(tmpdir(), 'byte-city-ui-'));
  try {
    const file = join(dir,'test.html');
    const js = readFileSync(new URL('../public/js/heist.js', import.meta.url),'utf8');
    const css = readFileSync(new URL('../public/index.html',import.meta.url),'utf8').match(/:root\s*\{[^}]+\}/)[0];
    writeFileSync(file, `<!doctype html><meta charset="utf-8"><body><script>
    (async()=>{
      const check=(ok,what)=>{if(!ok)throw Error(what);};
      for(const [w,h] of [[390,844],[1440,900],[844,390],[320,568],[615,960],[768,1024],[1280,640]]){
        const frame=document.createElement('iframe');
        frame.width=w;frame.height=h;
        document.body.append(frame);
        const win=frame.contentWindow, doc=win.document;
        const style=doc.createElement('style');
        style.textContent=${JSON.stringify(css)};
        doc.head.append(style);
        const script=doc.createElement('script');
        script.textContent=${JSON.stringify(js)};
        doc.body.append(script);
        let calls=0;
        const opts={name:'Byte City',first:true,kind:'deface',guard:'Gut geschützt',cost:'800 €',fine:'12.000 €',close:()=>{},
          send:async()=>++calls===1?{index:0,route:['wire','code'],p:{tiles:Array(16).fill(3),fixed:[],n:4},trace:0,duration:90000,age:0,jokers:1}
            :calls===2?{index:1,route:['wire','fire'],p:{waiting:true},trace:10,duration:90000,age:0,jokers:1}
            :calls===3?{index:1,route:['wire','fire'],p:{seq:[4,0,2,7],beat:650},trace:10,duration:90000,age:0,jokers:1}
            :{outcome:'won',trace:77,total:2,index:2,msg:'Ziel erreicht'}};
        let clock=0, tick;
        Object.defineProperty(win.performance,'now',{value:()=>clock});
        Object.defineProperty(doc,'hidden',{value:false});
        win.setInterval=fn=>{tick=fn;return 1};
        win.BCHeist(opts);
        const root=doc.querySelector('#bc-breakin').shadowRoot;
        const q=k=>root.querySelector('[data-key="'+k+'"]');
        const click=async k=>{check(q(k),'Fehlender Button '+k);q(k).click();await Promise.resolve();await Promise.resolve();};
        const el=doc.documentElement;
        for(const [scheme,accent,ink,panel] of [['light','#1262ab','#ffffff','#fff'],['dark','#ffdc80','#1d2a20','#1b2a22']]){
          el.style.colorScheme=scheme;
          el.style.setProperty('--you',accent);
          el.style.setProperty('--on-you',ink);
          const rgb=c=>{const b=doc.createElement('b');b.style.color=c;doc.body.append(b);const v=win.getComputedStyle(b).color;b.remove();return v};
          const primary=win.getComputedStyle(q('next'));
          check(primary.backgroundImage.includes(rgb(accent)) && primary.color===rgb(ink),'Spielerfarbe '+scheme);
          check(win.getComputedStyle(root.querySelector('dialog')).backgroundColor===rgb(panel),'Fensterfarbe '+scheme);
        }
        const frameRect=root.querySelector('dialog').getBoundingClientRect();
        const desktop=w>=760 && h>=510;
        check(Math.abs(frameRect.width-(desktop?Math.min(w*.94,920):w))<1,'Breite '+w);
        check(Math.abs(frameRect.height-(desktop?Math.min(h*.92,670):h))<1,'Höhe '+h);
        const fits=stage=>{
          const d=root.querySelector('dialog');
          check(d.scrollWidth<=d.clientWidth+1,stage+' Überbreite '+w);
          const rect=d.getBoundingClientRect();
          for(const dim of ['x','y','width','height']){
            check(Math.abs(rect[dim]-frameRect[dim])<1,stage+' '+dim+' verändert bei '+w);
          }
        };
        for(let i=0;i<4;i++){fits('Anleitung');await click('next');}
        fits("Übersicht");
        check(calls===0 && q('start'),'Keine Abbuchung im Tutorial');
        await click('start');fits('Spielfeld');
        check(q('t0').offsetWidth>=36,'Kachel zu klein '+w);
        await click('joker');fits('Firewall');
        const lit=()=>root.querySelector('button.lit');
        clock=10000;tick();
        check(!lit() && q('reveal') && q('s4').disabled,'Kein automatischer Start');
        const bounds=q('s4').getBoundingClientRect();
        await click('reveal');
        clock+=999;tick();
        check(root.querySelector('#cue').textContent==='', 'Kein sichtbarer Countdown');
        check(calls===2 && !lit(),'Countdown');
        clock++;tick();
        // Auf die asynchrone Antwort aus dem anderen Fenster warten, ohne die Spieluhr vorzuspulen.
        for(let i=0;i<10 && !lit();i++)await Promise.resolve();
        check(lit()===q('s4'),'Erstes Signal '+w+' '+calls+' '+root.querySelector('#cue')?.textContent);
        const after=q('s4').getBoundingClientRect();
        check(Math.abs(bounds.top-after.top)<1 && Math.abs(bounds.left-after.left)<1,'Raster springt '+w);
        clock+=650;tick();check(lit()===q('s0'),'Zweites Signal');
        clock+=1950;tick();
        for(const i of [4,0,2,7])await click('s'+i);
        fits('Ergebnis');
        check(q('exit').offsetHeight>=44 && q('exit').offsetHeight<=56,'Buttonhöhe '+w);
        await click('exit');
        win.BCHeist({...opts,first:false,send:()=>({
          index:0,route:['code'],trace:0,duration:90000,age:0,jokers:1,
          p:{size:5,colors:6,limit:7,history:[{value:[0,1,2,3,4],marks:[0,1,2,0,1]}]},
        })});
        check(doc.querySelector('#bc-breakin').shadowRoot.querySelector('[data-key=start]'),'Tutorial wiederholt');
        const code=doc.querySelector('#bc-breakin').shadowRoot;
        code.querySelector('[data-key=start]').click();
        await Promise.resolve();
        const keys=()=>code.querySelectorAll('.keys button');
        check(keys().length===6,'Symbolauswahl fehlt');
        for(const i of [5,0,1,2,3])keys()[i].click();
        const icons=code.querySelectorAll('.code-symbol');
        check(icons.length===16,'Symbole in Verlauf, Eingabe und Auswahl');
        for(const svg of icons){
          const box=svg.getBoundingClientRect(), cell=svg.parentElement.getBoundingClientRect();
          check(box.width===24 && box.height===24,'Symbolgröße '+w);
          check(Math.abs(box.x+12-cell.x-cell.width/2)<1 && Math.abs(box.y+12-cell.y-cell.height/2)<1,'Zentrierung '+w);
          const shape=svg.getBBox();
          check(shape.width>=17 && shape.height>=17,'Symbol zu klein');
        }
        frame.remove();
      }
      document.body.textContent='OK';
    })().catch(e=>{document.body.textContent='Fehler '+e.message});
    </script>`);
    const args = ['--headless','--disable-background-networking','--disable-gpu','--user-data-dir='+dir,'--dump-dom',pathToFileURL(file).href];
    if(process.env.GITHUB_ACTIONS)args.unshift('--no-sandbox');
    const html = execFileSync(chrome,args,{encoding:'utf8',timeout:60000,stdio:['ignore','pipe','pipe']});
    assert.match(html,/<body>OK<\/body>/);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

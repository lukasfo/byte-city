// Hackerangriffe auf andere Firmen
import { createRun, connected, move, snapshot } from '../src/game/world/locks.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { act, advance, view, catalog } from '../src/game/world.js';
import { HACK } from '../src/game/data.js';
import { hackBlock, hackGuard, stepHackCases } from '../src/game/world/hack.js';
import { freshWorld, finiteNumbers } from './helpers.js';

// Spielerfirma auf Stufe 20 mit einer Security-Person, das Ziel ist ein Bot ohne Schutz
function setup() {
  const { W, C } = freshWorld();
  const B = Object.values(W.companies).find((x) => x.bot);
  W.t += 100; C.lvl = 20; C.cash = 50000; B.cash = 40000;
  C.staff.push({ id: 9001, name: 'Mallory', role: 'sec', skill: 8, mot: 80, sal: 200, certs: ['security'] });
  B.staff = B.staff.filter((e) => e.role !== 'sec' && e.role !== 'admin');
  B.staff.forEach((e) => { e.certs = []; });
  delete B.iso;
  return { W, C, B };
}

test('Angriff braucht Stufe, Security im Team und hält Schutzregeln ein', () => {
  const { W, C, B } = setup();
  assert.equal(hackBlock(C, W, B), '');
  assert.match(hackBlock(C, W, C), /eigene Firma/);
  C.lvl = 1; assert.match(hackBlock(C, W, B), /Stufe/); C.lvl = 20;
  const sec = C.staff.pop(); assert.match(hackBlock(C, W, B), /Security/); C.staff.push(sec);
  sec.sickUntil = W.t + 5; assert.match(hackBlock(C, W, B), /nicht im Büro/); delete sec.sickUntil;
  const created = B.created; B.created = W.t - 1; assert.match(hackBlock(C, W, B), /geschützt/); B.created = created;
  assert.throws(() => act(W, C.id, { type: 'hack', firmId: B.id, hack: 'nuke' }), /Unbekannter Angriff/);
  assert.throws(() => act(W, C.id, { type: 'hack', firmId: B.id, hack: '__proto__' }), /Unbekannter Angriff/);
  C.cash = 100; assert.throws(() => act(W, C.id, { type: 'hack', firmId: B.id, hack: 'phish' }), /kostet/);
});

test('nach einem Angriff greifen Abklingzeit und Alarmbereitschaft', () => {
  const { W, C, B } = setup();
  act(W, C.id, { type: 'hack', firmId: B.id, hack: 'deface' });
  assert.match(hackBlock(C, W, B), /gerade erst/);
  C.hackAt -= HACK.cool;
  assert.match(hackBlock(C, W, B), /Alarmbereitschaft/);
  W.hackShield[B.id] = 0;
  assert.equal(hackBlock(C, W, B), '');
  assert.ok(W.adminLog.some((l) => l.k === 'hack' && l.f.includes(C.id) && l.f.includes(B.id)));
});

test('offline-Spieler werden bis zum nächsten Besuch nur einmal getroffen', () => {
  const { W, C } = setup();
  const D = Object.values(W.companies).find((x) => x.bot);
  D.bot = false; D.seen = { t: W.t - 10 }; D.hackHits = [W.t - 1];
  assert.match(hackBlock(C, W, D), /nichts zu holen/);
  D.lastAct = W.t;
  assert.equal(hackBlock(C, W, D), '');
});

test('Phishing bringt Geld, die Beute ist gedeckelt, und die Polizei holt sie zurück', () => {
  let won = 0, busted = 0;
  for (let i = 0; i < 60; i++) {
    const { W, C, B } = setup();
    C.hacks = [W.t - 30, W.t - 48, W.t - 60];
    const before = C.cash, bBefore = B.cash;
    act(W, C.id, { type: 'hack', firmId: B.id, hack: 'phish' });
    const run = W.breakins[C.id];
    while (W.breakins[C.id]) {
      const p = run.locks[run.index];
      act(W, C.id, { type:'hackMove', id:run.id, rev:run.rev, op:p.answer ? 'check' : 'joker', value:p.answer });
    }
    const loot = C.cash - before + 1500;
    assert.ok(loot <= 1500 + 1000 * B.lvl);
    assert.equal(bBefore - B.cash, loot);
    if (loot > 0) won++;
    if (W.hackCases?.length) {
      busted++;
      W.t = W.hackCases[0].at; const rep = C.rep = 50;
      stepHackCases(W);
      assert.equal(C.cash, before - 1500 - (HACK.fine + HACK.fineLvl * C.lvl));
      assert.equal(B.cash, bBefore);
      assert.equal(C.rep, rep - HACK.rep);
      assert.ok(C.chron.some((c) => c.icon === '🚓'));
      assert.ok(W.log.some((l) => l.text.includes('🚓')));
    }
    assert.deepEqual(finiteNumbers(C), []);
  }
  assert.ok(won > 20, `zu selten erfolgreich: ${won}`);
  assert.ok(busted > 0, 'nie aufgeflogen');
});

test('Schutz: Security, Firewall-Wissen und ISO 27001 machen eine Firma sicherer', () => {
  const { W, B } = setup();
  const g0 = hackGuard(B, W);
  B.staff.push({ id: 9002, name: 'Blue', role: 'sec', skill: 6, mot: 80, sal: 200, certs: ['secbase', 'security', 'fw1', 'fw2'] });
  const g1 = hackGuard(B, W);
  B.iso = true;
  assert.ok(hackGuard(B, W) > g1 && g1 > g0);
});

test('Ansicht und Katalog zeigen Angriffe, Spielverlauf bleibt stabil', () => {
  const { W, C, B } = setup();
  assert.ok(catalog.HACKS.phish);
  const v = view(W, C.id);
  const f = v.firms.find((x) => x.id === B.id);
  assert.equal(f.hack.block, '');
  assert.equal(typeof f.hack.guard, 'string');
  assert.equal(v.firms.find((x) => x.mine).hack, null);
  assert.ok(v.me.hack.fine > 0);
  act(W, C.id, { type: 'hack', firmId: B.id, hack: 'ddos' });
  advance(W, 48);
  assert.ok(!W.hackCases?.length);
  assert.deepEqual(finiteNumbers(W.companies), []);
});

test('Einbruch kostet einmal, verrät keinen Code und akzeptiert keine fremden oder doppelten Züge', () => {
  const {W,C,B} = setup();
  const a = {type:'hack',hack:'phish',firmId:B.id};
  const r = act(W,C.id,a);
  assert.throws(()=>act(W,C.id,a));
  assert.equal(C.cash,48500);
  assert.equal(view(W,C.id).me.hack.intro,true);
  assert.ok(!JSON.stringify([r,view(W,C.id)]).includes('"answer"'));
  const b = {type:'hackMove',id:r.id,rev:0,op:'turn',value:-1};
  assert.throws(()=>act(W,C.id,b));
  assert.throws(()=>act(W,C.id,{...b,id:'wrong'}));
  const next=act(W,C.id,{...b,op:'joker',trace:-999,jokers:50});
  assert.equal(next.jokers,r.jokers-1);
  assert.equal(act(W,C.id,{...b,op:'joker'}).index,1);
  W.breakins[C.id].start-=181000;
  stepHackCases(W);
  assert.ok(!W.breakins[C.id]);
  assert.equal(B.cash,40000);
  assert.equal(C.cash,48500);
});

test('Leitungen aller Größen haben eine Lösung, feste Kacheln bleiben stehen',()=>{
  for(let i=0;i<100;i++){
    const run=createRun({level:i%4,kind:'phish'},0);
    const p=run.locks.find(x=>x.tiles);
    assert.ok(!connected(p));
    const {n,tiles,fixed}=p;
    function solve(j,entry){
      const old=tiles[j];
      for(let r=0;r<(fixed.includes(j)?1:4);r++){
        const mask=tiles[j];
        if(mask&entry){
          if(j===n*n-1 && mask&2)return true;
          if(j%n<n-1 && mask&2 && solve(j+1,8))return true;
          if(j<n*n-n && mask&4 && solve(j+n,1))return true;
        }
        tiles[j]=(mask*2&15)|(mask>>3);
      }
      tiles[j]=old;
      return false;
    }
    assert.ok(solve(0,8));assert.ok(connected(p));
  }
});

test('Doppelte Symbole, Fehlversuche, Firewall-Zeit und Last',()=>{
  const s=createRun({kind:'ddos',level:1},0);
  s.index=s.route.indexOf('code');
  s.locks[s.index].answer=[0,0,1,2];
  move(s,{op:'check',value:[0,1,0,0]},100);
  assert.deepEqual(snapshot(s,100).p.history[0].marks,[2,1,1,0]);
  assert.equal(s.penalty,6);
  s.index=s.route.indexOf('fire');
  const a={op:'check',value:s.locks[s.index].seq};
  assert.equal(move(s,a,500),'invalid');
  assert.equal(move(s,{op:'reveal'},600),'play');
  assert.equal(move(s,a,5000),'play');
  s.index=s.route.indexOf('load');
  assert.equal(move(s,{op:'tap'},5200),'play');
  assert.equal(move(s,{op:'sync'},15100),'won');
  assert.equal(move(createRun({kind:'ddos',level:1},0),{op:'joker'},80000),'out');
});

test('Erfolg, Rückzug und Rauswurf schließen die Sitzung endgültig ab',()=>{
  for(const outcome of ['won','quit','out']){
    const {W,C,B}=setup();
    B.rep=50;
    const r=act(W,C.id,{type:'hack',hack:'deface',firmId:B.id});
    const step={type:'hackMove',id:r.id,op:'joker',rev:0};
    if(outcome==='won'){act(W,C.id,step);step.rev++;}
    if(outcome==='quit')step.op='quit';
    if(outcome==='out')W.breakins[C.id].start-=120000;
    assert.equal(act(W,C.id,step).outcome,outcome);
    assert.equal(B.rep,outcome==='won'?43:50);
    assert.throws(()=>act(W,C.id,step));
  }
});

test('Firewall wartet auf den Start, danach gilt das Tempo der jeweiligen Schutzstufe',()=>{
  for(const [level,beat] of [650,590,530,470].entries()){
    const s=createRun({level,kind:'ddos',fw:1},0);
    s.index=s.route.indexOf('fire');
    const before=snapshot(s,10000);
    assert.equal(before.p.waiting,true);
    assert.equal(before.p.seq,undefined);
    assert.equal(before.trace,0);
    const a={op:'check',value:s.locks[s.index].seq};
    assert.equal(move(s,a,10000),'invalid');
    assert.equal(move(s,{op:'reveal'},12000),'play');
    const shown=snapshot(s,12000);
    assert.equal(shown.p.beat,beat);
    assert.equal(shown.age,0);
    assert.equal(move(s,{op:'reveal'},12001),'invalid');
    const end=12000+beat*shown.p.seq.length;
    assert.equal(move(s,a,end-1),'invalid');
    assert.equal(move(s,a,end),'play');
    assert.equal(s.index,before.index+1);
  }
});

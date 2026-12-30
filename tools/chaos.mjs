// Tries to break the game, faster than anybody can play. Run it before every push that touches src.
//   node tools/chaos.mjs talks              every talk in every place, ended in six ways: does the view let go of the other one?
//   node tools/chaos.mjs random 60 7        60 seconds of random keys, mouse, pages, talks, fights, bows, walls and deaths in every place, seed 7:
//                                           does the view obey the hand, is Toma in the picture (unless he looks at the sky or aims), do W, Esc and the mouse still work?
//   node tools/chaos.mjs random 60 7 falls,cave     only there. BASE=http://localhost:5181/ asks another server.
// Nothing is drawn, so it leaves the computer free. It ends with 1 when it found something, and says after which acts.
import { chromium } from '@playwright/test';

const ALL = 'yard,village,river,ridge,shallows,bamboo,cape,beacon,harbour,temple,falls,cave,fort,horde';
const BASE = process.env.BASE ?? 'http://localhost:5173/';
const [what = 'talks', a, b, c] = process.argv.slice(2);
const places = ((what === 'talks' ? a : c) ?? ALL).split(',');

const start=async()=>{const br=await chromium.launch({args:['--use-angle=metal']});const ctx=await br.newContext({viewport:{width:1000,height:562}});const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message.slice(0,200)));
 // Once the place is open, time only passes when the script says so.
 await p.addInitScript(()=>{const r=requestAnimationFrame.bind(window);window.requestAnimationFrame=f=>window.__hold?0:r(f);});
 p.at=async(id,q='new')=>{await p.goto(`${BASE}?${q}&at=${id}`);await p.waitForFunction(()=>document.documentElement.dataset.ready==='1',null,{timeout:60000});await p.evaluate(()=>{window.__hold=true;
  const {play}=beacon;const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  // One moment of the real game: hands, world, view. Then: does the picture go where the hand points, and is he in it?
  window.go=(sec,each)=>{const P=beacon.play;const worst={off:0,out:0,n:0};for(let i=0;i<sec*60;i++){each?.(i);if(P.rate>0)P.step(1/60);P.view(1/60,1);const c=P.rig.camera;c.updateMatrixWorld();const m=P.world.player.mover;const d=c.position.clone();c.getWorldDirection(d);const off=Math.abs(wrap(Math.atan2(d.x,d.z)-P.rig.yaw));const v=c.position.clone().set(m.x,m.y+1.1,m.z).project(c);const out=v.z>1||Math.abs(v.x)>1||Math.abs(v.y)>1;worst.off=Math.max(worst.off,off);worst.out+=out;worst.n++;worst.last=+off.toFixed(2);worst.lastOut=out;}worst.off=+worst.off.toFixed(2);return worst;};
  window.press=a=>beacon.play.input.presses.press(a);window.wrapA=wrap;});};
 return {br,p};};

async function talks(){const {br,p}=await start();let bad=0,all=0;
for(const id of places){await p.at(id);const r=await p.evaluate(()=>{const P=beacon.play,R=P.roam,out=[];
 for(const {person,actor} of R.people)for(const way of ['words','carried off','died','page','bag','walks away early']){
  const m=P.world.player.mover;P.pilot.target=null;P.bout.asleep=true;for(const f of P.fight.fighters)if(f.team===1){f.away=true;}
  m.place(actor.mover.x+Math.sin(actor.mover.heading)*1.5,actor.mover.z+Math.cos(actor.mover.heading)*1.5,actor.mover.heading+Math.PI);P.look();P.rig.side=0;P.rig.face=0;go(0.4);
  R.speak(person);const during=go(1.2);
  if(way==='words'){let n=0;while(R.talking&&n++<60){press('interact');go(0.15);}}
  if(way==='carried off')m.place(m.x+Math.sin(actor.mover.heading)*5,m.z+Math.cos(actor.mover.heading)*5,m.heading);
  if(way==='walks away early'){P.input.down.press('KeyS');go(1);P.input.down.clear();let n=0;while(R.talking&&n++<60){press('interact');go(0.1);}}
  if(way==='page'||way==='bag'){way==='page'?P.pause():P.unroll('bag');go(0.4);P.fold();let n=0;while(R.talking&&n++<60){press('interact');go(0.15);}}
  if(way==='died'){R.said=null;P.hud.speech=null;}
  go(0.1);const still=!!R.talking;go(1.2);const rest=go(0.3);P.input.turned.x+=1.6;go(0.5);P.input.down.press('KeyW');go(2);const walk=go(1);P.input.down.clear();
  R.said=null;P.hud.speech=null;out.push([person.who,way,rest.off,walk.off,walk.out,still]);}
 return out;});
 for(const x of r){all++;if(x[2]>0.25||x[3]>0.25||x[4]>5||x[5]){bad++;if(bad<14)console.log(id,JSON.stringify(x));}}}
console.log(`${bad} of ${all} talks leave the view stuck; errors`,p.errs);await br.close();return bad+p.errs.length;}

async function random(secs,seed0){const {br,p}=await start();const found={};let steps=0;const modes={};
for(const id of places){await p.at(id);const r=await p.evaluate(({secs,seed0})=>{let s=seed0*7919+11;const rnd=()=>{s=(s*1103515245+12345)&0x7fffffff;return s/0x7fffffff;};const pick=a=>a[Math.floor(rnd()*a.length)];
 const P=beacon.play,R=P.roam,I=P.input,me=P.fight.player,bad={},seen={};let n=0,free=0,mouse=0,lastYaw=P.rig.yaw,did=[],stuckW=0,since={};
 const note=(k,x)=>{(bad[k]??={n:0,first:null}).n++;bad[k].first??={t:+(n/60).toFixed(1),did:did.slice(-6),...x};};
 const keys=['KeyW','KeyA','KeyS','KeyD','ShiftLeft','Mouse0','Mouse2'];
 const acts={
  key(){const k=pick(keys);I.down.has(k)?I.down.lift(k):I.down.press(k);return k;},letgo(){I.down.clear();return'';},
  press(){const a=pick(['light','heavy','dodge','jump','interact','lock','nextTarget','heal','crouch','sheathe','sword','daggers','bow','spear','block','interact','interact'].filter(x=>x in I.bindings));press(a);return a;},
  page(){const t=pick(['map','bag','upgrades','menu']);press(t);return t;},
  look(){mouse=20;const x=(rnd()-.5)*3,y=(rnd()-.5)*.6;I.turned.x+=x;I.turned.y+=y;return x.toFixed(1);},
  friend(){const q=R.people.length&&pick(R.people);if(!q||me.dead)return'';const a=q.actor.mover;me.mover.place(a.x+Math.sin(a.heading)*1.4,a.z+Math.cos(a.heading)*1.4,a.heading+Math.PI);jump=60;press('interact');return q.person.who;},
  foe(){const q=P.fight.fighters.filter(f=>f.team===1&&!f.dead&&!f.away);if(!q.length||me.dead)return'';const f=pick(q);me.mover.place(f.x+Math.sin(f.mover.heading)*4,f.z+Math.cos(f.mover.heading)*4,f.mover.heading+Math.PI);jump=60;return f.kind.name;},
  chest(){const c=R.chests.all.length&&pick(R.chests.all);if(!c||me.dead)return'';me.mover.place(c.x+Math.sin(c.def.turn)*1.1,c.z+Math.cos(c.def.turn)*1.1,c.def.turn+Math.PI);jump=60;press('interact');return'';},
  kill(){const f=P.target??P.fight.hunters()[0];if(f&&rnd()<.5)f.health=1;return'';},die(){if(rnd()<.25)me.health=1;return'';},wake(){for(const f of P.fight.fighters)if(f.team===1&&me.reach(f)<12)f.aware=true;return'';}};
 let jump=60;const old=P.rig.reset.bind(P.rig);P.rig.reset=q=>{jump=60;old(q);};const wheelKeys=I.bindings.wheel;const k0=me.pack;for(const a of ['bow','daggers','spear','club','nunchucks','greatblade','flail','great'])k0.found.add(a);const own=[...k0.found].filter(a=>k0.arms.includes?.(a)??true);k0.arrows=24;P.world.dress(k0.gear.armour,k0.arms);P.bout.arm(true);
 acts.weapon=()=>{const a=pick(['Digit1','Digit2','Digit3','Digit3','Digit4','Digit5','Digit6','Digit7']);for(const [x,codes] of Object.entries(I.bindings))if(codes.includes(a))press(x);k0.arrows=24;return a;};
 acts.aim=()=>{I.down.clear();I.down.press('Mouse2');return'';};
 acts.wall=()=>{const h=P.world.solids.holds;if(!h.length||me.dead)return'';const o=pick(h);const q=[o.x??o.ax??o.a?.x,o.z??o.az??o.a?.z];if(!Number.isFinite(q[0]))return'';const an=rnd()*6.28;me.mover.place(q[0]+Math.sin(an)*.8,q[1]+Math.cos(an)*.8,an+Math.PI);P.rig.yaw=an+Math.PI;jump=60;I.down.clear();I.down.press('KeyW');press('jump');return'';};
 const W=['weapon','weapon','aim','aim','wall','wall','key','key','key','key','letgo','press','press','press','press','press','page','look','look','look','friend','friend','foe','chest','kill','die','wake'];
 const pages={t:0};
 for(;n<secs*60;n++){
  if(n%9===0){const a=pick(W);const v=acts[a]();if(v!=='')did.push(`${(n/60).toFixed(1)}:${a} ${v}`);if(rnd()<.03){const k=wheelKeys[0];I.down.has(k)?I.down.lift(k):I.down.press(k);}}
  if(P.goal){P.goal=null;P.dark=false;R.left=false;me.mover.place(0,0,0);jump=60;}
  // Whoever opened a page closes it again.
  if(P.still){if(++pages.t>40){pages.t=0;I.raw.push('Escape');if(pages.tries=(pages.tries??0)+1,pages.tries>8){note('a page does not close with Esc',{menu:P.menu.open,book:P.book.open});P.fold();pages.tries=0;}}}else pages.t=pages.tries=0;
  // He chose to leave or to begin again: the random player stays.
  if(P.menu.gone||P.home||P.restart){P.home=P.restart=false;P.menu.gone=false;P.fold();pages.tries=0;}
  if(P.rate>0)try{P.step(1/60);}catch(e){note('error '+e.message,{});}
  try{P.view(1/60,1);P.write(1/60);}catch(e){note('error '+e.message,{});}
  const g=P.rig,m=me.mover,c=g.camera;c.updateMatrixWorld();seen[g.mode]=(seen[g.mode]??0)+1;
  jump=Math.max(0,jump-1);mouse=Math.max(0,mouse-1);
  if(!Number.isFinite(c.position.x+c.position.y+c.position.z+m.x+m.y+m.z+g.yaw)){note('not a number',{});break;}
  if(I.free!==P.still)note('mouse belongs to a page that is not there',{free:I.free,still:P.still});
  if(P.still)continue;
  const special=!!(P.pilot.target||R.talking||['talk','finish','firstCut','beacon'].includes(g.mode));free=special||jump?0:free+1;
  if(free>70){
   const d=c.position.clone();c.getWorldDirection(d);const off=Math.abs(wrapA(Math.atan2(d.x,d.z)-g.yaw));if(off>.3)note('the view looks elsewhere',{off:+off.toFixed(2),mode:g.mode});
   const v=c.position.clone().set(m.x,m.y+(me.dead?.4:1),m.z).project(c);if((v.z>1||Math.abs(v.x)>1.02||Math.abs(v.y)>1.25)&&!P.world.player.hidden&&g.mode!=='aim'&&g.pitch>-.45)note('Toma is not in the picture',{mode:g.mode,x:+v.x.toFixed(2),y:+v.y.toFixed(2),z:+v.z.toFixed(3),cam:[c.position.x,c.position.y,c.position.z].map(q=>+q.toFixed(2)),yaw:+g.yaw.toFixed(2),open:+g.open.toFixed(2),over:+g.over.toFixed(2),room:!!g.room,at:[m.x,m.y,m.z].map(q=>+q.toFixed(1)),m:m.mode,pitch:+g.pitch.toFixed(2)});
   if(!mouse&&!I.turned.x&&Math.abs(wrapA(g.yaw-lastYaw))>.002)note('the view turns by itself',{flow:P.flow,pair:+g.pair.toFixed(2),idle:+g.idle.toFixed(2),phase:P.bout.phase,mode:g.mode,by:+wrapA(g.yaw-lastYaw).toFixed(3),wall:g.wall,open:+g.open.toFixed(2)});
  }
  lastYaw=g.yaw;
  if(R.said&&!P.hud.speech)note('a talk without words',{});if(!R.said&&P.hud.speech&&P.hud.speech===since.sp&&n-since.at>900)note('words stay on screen',{sp:P.hud.speech});if(P.hud.speech!==since.sp){since.sp=P.hud.speech;since.at=n;}
  const go=I.down.has('KeyW')&&!I.down.has('KeyS')&&!I.down.has('KeyA')&&!I.down.has('KeyD')&&!I.down.has('Mouse0')&&!I.down.has('Mouse2')&&!me.act&&!me.dead&&!R.talking&&P.bout.phase!=='firstCut'&&P.bout.phase!=='lost'&&m.mode==='ground'&&!P.wheel.open&&P.flow>.9;
  if(go&&m.speed<.05&&!jump)stuckW++;else stuckW=0;if(stuckW===90){const f=P.world.solids.clear(m.x,m.y+.6,m.z,m.x+Math.sin(g.yaw)*.8,m.y+.6,m.z+Math.cos(g.yaw)*.8,.2);if(f>.95)note('W does nothing',{at:[m.x,m.y,m.z].map(q=>+q.toFixed(1)),yaw:+g.yaw.toFixed(2),crouch:m.crouched});}
  if(P.bout.phase==='lost'&&P.bout.frame>150)press('interact');
 }
 return {bad,n,seen};},{secs,seed0});
 steps+=r.n;for(const [k,v] of Object.entries(r.seen))modes[k]=(modes[k]??0)+v;for(const [k,v] of Object.entries(r.bad)){
  // Shorter than a blink is no fault.
  if(k.startsWith('Toma is')&&v.n<6)continue;
  (found[k]??=[]).push({id,n:v.n,...v.first});}}
for(const [k,v] of Object.entries(found)){console.log('##',k,'in',v.length,'places');for(const x of v.slice(0,3))console.log('  ',JSON.stringify(x).slice(0,520));}
console.log(places.join(),'moments',steps,JSON.stringify(modes),'errors',p.errs.slice(0,3));await br.close();return Object.keys(found).length+p.errs.length;}

process.exit((what === 'talks' ? await talks() : await random(+(a ?? 60), +(b ?? 1))) ? 1 : 0);

// Rounds, touch and keys, sound, misses.
import {makePath,at,makePosts,makeRound,makeReturn,AIM,BOUNCE,FRIEND,BALL,RUN} from './sim.js';
import {makeStage,lerp,clamp} from './scene.js';
const $=i=>document.getElementById(i), st=makeStage($('cv')), KEY='boundpass';
const WORD={left:'ひだり！',straight:'まっすぐ！',right:'みぎ！'}, SIGN={left:-1,straight:0,right:1};
let save={};try{save=JSON.parse(localStorage.getItem(KEY))||{}}catch{}
const keep=()=>{try{localStorage.setItem(KEY,JSON.stringify(save))}catch{}};

// ---- sound
let ac,on=save.sound!==false;
const wake=()=>{try{ac??=new(window.AudioContext||window.webkitAudioContext)();if(ac.state!='running')ac.resume()}catch{}};
const tone=(f,f2,d,v=.25,type='sine',wait=0)=>{if(!on||!ac)return;const t=ac.currentTime+wait,o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f2,t+d);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+d)};
const SFX={bounce:()=>{tone(170,62,.17,.6);tone(420,150,.05,.2,'triangle')},squeak:()=>tone(900,2100,.09,.07,'triangle'),throw:()=>tone(260,520,.13,.12,'triangle'),catch:()=>{tone(300,140,.08,.4);tone(784,784,.12,.13,'triangle',.05);tone(1175,1175,.2,.13,'triangle',.13)},
  post:()=>{tone(210,190,.5,.4,'square');tone(523,500,.6,.18,'triangle')},miss:()=>{tone(392,370,.18,.16,'triangle');tone(294,262,.35,.16,'triangle',.18)},over:()=>[523,440,349,262].forEach((f,i)=>tone(f,f,.3,.18,'triangle',i*.2))};
const speak=w=>{if(!on||!window.speechSynthesis)return;try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(w);u.lang='ja-JP';u.pitch=1.6;u.rate=1.15;speechSynthesis.speak(u)}catch{}};
const sndUi=()=>$('snd').setAttribute('aria-pressed',on);sndUi();
$('snd').onclick=()=>{on=!on;save.sound=on;keep();sndUi();if(on)wake();else window.speechSynthesis?.cancel()};

// ---- game
const G={mode:'title',t:0,hand:'straight',bx:0,px:0,misses:0,score:0,round:0,easy:!!save.easy,posts:makePosts(),call:null,friend:0,path:null,free:null,push:0,aiming:false,arms:0};
st.setPosts(G.posts,true);$('easy').checked=G.easy;
const slow=()=>(G.easy?1.45:1.2)*Math.max(.62,1-Math.floor(G.score/6)*.06), reach=()=>G.easy?.95:.75;
const set=(m)=>{G.mode=m;G.t=0};
const say=w=>{$('say').hidden=!w;if(w){$('say').textContent=w;st.talk=.7;speak(w.replace('！',''))}};
const msg=(w,good)=>{const m=$('msg');m.textContent=w;m.className='out'+(good?' good':'');void m.offsetWidth;m.classList.add('on')};
const tip=(w,back)=>{$('tip').textContent=w;$('low').className=back?'back':''};
const hud=()=>{$('lives').firstElementChild.innerHTML=[0,1,2,3,4].map(i=>`<i class="${i<5-G.misses?'':'x'}"></i>`).join('');$('mn').textContent=G.misses;$('n').textContent=G.score};
const setHand=d=>{if(d!=G.hand)SFX.squeak();G.hand=d;document.querySelectorAll('#hands button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.d==d))};
const choose=()=>G.round<3?['straight','right','left'][G.round]:['left','right','straight','left','right'][Math.floor(Math.random()*5)];

function nextCall(){
  if(G.round&&G.round%3==0)G.posts=makePosts();
  const c=choose();let r=makeRound(c,G.posts,reach());
  G.call=r?c:'straight';if(!r){r=makeRound('straight',G.posts,reach())||{fx:0,posts:G.posts}}
  G.posts=r.posts;G.round++;st.setPosts(G.posts);G.friend=r.fx;G.path=G.free=null;G.bx=0;G.px=0;G.aiming=false;G.arms=.9;
  set('call');say(WORD[G.call]);tip('手を えらんで、ゆびで ねらって はなす')}
function pass(){
  G.path=makePath(0,G.bx,G.hand,false,slow()*.95,G.posts);G.path.goal=G.friend;G.push=1;G.aiming=false;SFX.throw();if(G.hand!='straight')SFX.squeak();say('');tip('');set('out')}
function nextReturn(){
  let c=['left','right','straight','left','right'][Math.floor(Math.random()*5)],p=makeReturn(c,G.posts,slow());
  if(!p){c='straight';p=makeReturn(c,G.posts,slow())}
  if(!p)return nextCall();
  G.call=c;G.back=p;G.friend=p.from;set('ready');say(WORD[c]);tip('ゆびを よこに うごかして キャッチ',true)}
function miss(w,vx,vy,vz){
  G.misses++;hud();msg(w);G.free={vx,vy,vz};G.arms=0;say('');tip('',G.path?.back);set('missed')}
function ok(w){G.score++;hud();SFX.catch();msg(w,true)}
function start(){wake();speak(' ');Object.assign(G,{misses:0,score:0,round:0,easy:$('easy').checked,posts:makePosts()});save.easy=G.easy;keep();setHand('straight');hud();$('title').hidden=$('over').hidden=true;$('hud').hidden=false;nextCall()}
function end(){SFX.over();const k=G.easy?'bestEasy':'best',old=save[k]||0,rec=G.score>old;if(rec){save[k]=G.score;keep()}
  $('pts').textContent=G.score;$('best').textContent=rec?'しんきろく！':`いちばん おおい きろく ${old}かい`;$('hud').hidden=true;$('over').hidden=false;set('over')}
$('go').onclick=$('again').onclick=start;$('home').onclick=()=>{$('over').hidden=true;$('title').hidden=false;G.path=G.free=null;set('title')};

// ---- input: a finger's place on the screen is a place on the court
const worldX=(cx,z)=>{const c=st.cam,d=Math.hypot(c.position.z-z,c.position.y);return(cx/innerWidth*2-1)*d*Math.tan(c.fov*Math.PI/360)*c.aspect};
let pid=null,downT=0,downX=0;const keys={};
const point=e=>{if(G.mode=='call'){G.aiming=true;G.bx=clamp(worldX(e.clientX,BOUNCE),-AIM,AIM)}else if(G.mode=='ready'||G.mode=='back')G.px=clamp((e.clientX/innerWidth*2-1)*2.3*Math.min(1.6,Math.max(1,st.cam.aspect)),-RUN,RUN)};
$('cv').addEventListener('pointerdown',e=>{if(pid!=null)return;pid=e.pointerId;try{$('cv').setPointerCapture(pid)}catch{}downT=performance.now();downX=e.clientX;G.press=G.mode=='call';point(e)});
$('cv').addEventListener('pointermove',e=>{if(e.pointerId==pid)point(e)});
const up=e=>{if(e.pointerId!=pid)return;pid=null;if(G.mode!='call'||!G.aiming)return;
  // a quick tap only shows the aim, so nobody loses a turn by accident
  if(e.type=='pointercancel'||!G.press||performance.now()-downT<170&&Math.abs(e.clientX-downX)<8){G.aiming=false;tip('ゆびを おいたまま ねらってね');return}
  point(e);pass()};
$('cv').addEventListener('pointerup',up);$('cv').addEventListener('pointercancel',up);
document.querySelectorAll('#hands button').forEach(b=>b.addEventListener('pointerdown',()=>{wake();setHand(b.dataset.d)}));
document.querySelectorAll('#hands button').forEach(b=>b.addEventListener('click',()=>setHand(b.dataset.d)));
addEventListener('keydown',e=>{keys[e.code]=true;if(G.mode!='call')return;
  if(e.code=='Digit1'||e.code=='KeyA')setHand('left');if(e.code=='Digit2'||e.code=='KeyS')setHand('straight');if(e.code=='Digit3'||e.code=='KeyD')setHand('right');
  if(e.code=='ArrowLeft'||e.code=='ArrowRight')G.aiming=true;if(e.code=='Space'&&!e.repeat){e.preventDefault();pass()}});
addEventListener('keyup',e=>{keys[e.code]=false});addEventListener('blur',()=>{for(const k in keys)keys[k]=false});
addEventListener('resize',st.size);document.addEventListener('touchmove',e=>e.preventDefault(),{passive:false});

// ---- every frame
const spin=(d,dt)=>{st.B.rotation.x+=(G.path?.back?9:-9)*dt;st.B.rotation.z-=d*14*dt};
function step(dt){
  G.t+=dt;G.push=Math.max(0,G.push-dt*3.2);const B=st.B.position,ax=(keys.ArrowRight?1:0)-(keys.ArrowLeft?1:0);
  if(ax)G.mode=='call'?G.bx=clamp(G.bx+ax*dt*2,-AIM,AIM):(G.mode=='ready'||G.mode=='back')&&(G.px=clamp(G.px+ax*dt*4.5,-RUN,RUN));
  if(G.mode=='out'||G.mode=='back'){const p=G.path,b=Math.min(G.t,p.total),q=at(p,b);
    if(!p.bounced&&b>=p.t1){p.bounced=true;SFX.bounce();if(p.s)SFX.squeak();st.dust(p.bx,BOUNCE)}
    B.set(q.x,q.y,q.z);spin(p.s,dt);
    if(p.hit&&b>=p.hit.t){const o=st.posts[p.hit.post];o.w=1;st.shake=1;SFX.post();miss('はしらに あたった！',(q.x-o.position.x)*5,2,5.5)}
    else if(!p.back){
      // the friend steps over to a ball that is near enough
      if(!p.hit&&b>p.total*.7&&Math.abs(p.end-p.goal)<reach())G.friend=p.end;
      if(b>=p.total){if(Math.abs(p.end-p.goal)<reach()){ok('ナイスパス！');set('caught')}else{SFX.miss();miss('ともだちに とどかない！',(p.bx*p.r+p.s*4)*1.2,1.5,-7)}}
    }else if(b>=p.total){if(Math.abs(p.end-st.px)<(G.easy?.8:.6)){ok('キャッチ！');G.px=st.px;set('got')}else{SFX.miss();miss('とれなかった！',p.s*3,1,6)}}}
  else if(G.mode=='missed'){const f=G.free;f.vy-=9.8*dt;B.x+=f.vx*dt;B.y+=f.vy*dt;B.z+=f.vz*dt;if(B.y<BALL&&f.vy<0){B.y=BALL;if(f.vy<-1.5)SFX.bounce();f.vy*=-.62}spin(0,dt);if(G.t>1.55)G.misses>=5?end():nextCall()}
  else if(G.mode=='caught'){hold(dt);G.arms=1;if(G.t>.75)nextReturn()}
  else if(G.mode=='ready'){hold(dt);if(G.t>1.15*(G.easy?1.25:1)&&Math.abs(st.fx-G.back.from)<.03){G.path=G.back;G.arms=.2;say('');SFX.throw();set('back')}}
  else if(G.mode=='got'){toHands(dt);if(G.t>.7)nextCall()}
  else toHands(dt)}
const hold=dt=>{const k=1-Math.exp(-dt*18);st.B.position.lerp({x:st.fx,y:1.12+st.F.position.y,z:FRIEND+.42},k)};
const toHands=dt=>{const h=st.holdPos(),k=1-Math.exp(-dt*22);if(st.B.position.distanceTo(h)>4)st.B.position.set(h.x,h.y+1.2,h.z+.6);st.B.position.lerp(h,k)};
let last=0,time=0;
function frame(now){
  requestAnimationFrame(frame);const dt=Math.min(.04,(now-last)/1000||0);last=now;time+=dt;step(dt);
  const m=G.mode,mine=['title','call','got','over'].includes(m),tw=m=='call'||m=='out'?SIGN[G.hand]:0;
  st.preview(m=='call'&&G.aiming?makePath(0,G.bx,G.hand,false,1,G.posts):null,G.easy?1:.62);
  st.update({dt,time,px:G.px,friendTo:G.friend,holding:mine,twist:tw,throwK:Math.sin(G.push*Math.PI)*(G.push>0),friendArms:G.arms,cheer:m=='got',point:(m=='call'||m=='ready')&&G.t<1.1?SIGN[G.call]*(m=='call'):0,flying:m=='out'||m=='back'||m=='missed'});
  if(!$('say').hidden){const[x,y]=st.toScreen(st.fx,2.05,FRIEND),s=$('say'),w=s.offsetWidth,X=clamp(x-w/2,8,innerWidth-w-8);s.style.transform=`translate(${X}px,${y-s.offsetHeight-12}px)`;s.style.setProperty('--t',clamp(x-X-w/2,-w/2+24,w/2-24)+'px')}
}
$('go').textContent='スタート';$('go').disabled=false;hud();requestAnimationFrame(frame);
if(location.hash=='#test')window.game={G,st,makePath,setHand};

// はんにん ごつん！ 夜の家に来る はんにんを、10人で たおして 数を きそう。7回つづけて 1い なら おうさまの 大しょうり。
// 家と庭は ../house-3d/ のモデル、キャラクターと音は ../ouchi-guard/ のものを使う。
// 人の座標は間取り図と同じで x が東、y が北、z が高さ(m)。three.js では (x, z, -y)。
import * as T from 'three';
import {MeshBVH,acceleratedRaycast} from 'three-mesh-bvh';
import {House} from '../ouchi-guard/house.js';
import {HEROES,hero,weapon,poseHero,TOON} from '../ouchi-guard/actors.js';
import {FX,Sound} from '../ouchi-guard/fx.js';
import {garden} from '../house-3d/garden.js';
import {Nav} from '../house-3d/life-nav.js';
import {U,patch,skyMaterial,setSky} from '../house-3d/life-light.js';
import {KINDS,burglar,crown} from './burglar.js';

// ---- つよさの 数字
const NIGHT=60, GOAL=7, CROWD=13, SPEED=3.1;                      // 1よるの秒数、つづけて1いになる回数、家にいる はんにんの数、あるく はやさ
const REST=[.75,.95,1.2,1.5,1.8,2.2,2.7,3.3,4];                    // なかま9人が こうげきの あとに 休む秒数。小さいほど つよい
const HARDER=[1.9,1.4,1.1,.9,.75,.6,.5];                           // つづけて1いの回数ごとの かけ算。大きいほど なかまが ゆっくり
const MIGHT=[1,1.6,2,2.5,3,3.6,4.2], TOUGH=.16;                     // なかまの ちからと、はんにんの がんじょうさも 1回ごとに あがる
const EASY=2.8;
const WEAPONS=[
  {id:'sword',name:'けん',say:'はやく きれる',pose:'slash',dmg:1,reach:1.5,arc:1.25,len:.34,word:'ズバッ'},
  {id:'hammer',name:'ハンマー',say:'あたまを ごつん！ つよい いちげき',pose:'slash',dmg:2.2,reach:1.45,arc:.95,len:.56,push:5,word:'ごつん！'},
  {id:'spear',name:'やり',say:'すこし とおくまで とどく',pose:'thrust',dmg:1.15,reach:2.3,arc:.5,len:.4,word:'えいっ'},
  {id:'king',name:'おうさまの けん',say:'ながくて とても つよい きんの けん',pose:'slash',dmg:2,reach:2.2,arc:1.7,len:.34,word:'ズバーン',base:'sword',size:1.35,tint:0xffd45a},
  {id:'bow',name:'ひかりの ゆみ',say:'とおくから はんにんを つきぬける',pose:'bow',dmg:2.2,range:8,shot:'arrow',len:.4,word:'ピシッ',base:'bow'},
  {id:'quake',name:'じしん ハンマー',say:'まわりの はんにんを まとめて ごつん！',pose:'slash',dmg:3,ring:2.3,len:.56,push:6,word:'ごっつん！',base:'hammer',size:1.5,tint:0xff9a70},
  {id:'fire',name:'ほのおの つえ',say:'ほのおの たまが おいかけて はじける',pose:'cast',dmg:3.4,range:9,shot:'flame',blast:1.5,len:.44,word:'ボンッ',base:'wand'},
  {id:'bolt',name:'かみなりの やり',say:'4にんに かみなりを おとす',pose:'thrust',dmg:4,bolts:4,range:5.5,len:.6,word:'ビリビリ',base:'spear',size:1.15,tint:0xffee55},
  {id:'star',name:'ほしの つえ',say:'5にんに いっぺんに ほしが おちる',pose:'cast',dmg:4.5,bolts:5,range:8,len:.75,word:'キラーン',base:'wand',size:1.35,tint:0x9fe8ff}];
const FIRST=3, WPN=Object.fromEntries(WEAPONS.map(w=>[w.id,w]));

const $=i=>document.getElementById(i), PI=Math.PI, R=Math.random, clamp=T.MathUtils.clamp, hyp=Math.hypot, V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), at3=(p,h=0)=>V(p.x,p.z+h,-p.y);
const ang=a=>Math.atan2(Math.sin(a),Math.cos(a)), turn=(a,b,k)=>a+ang(b-a)*Math.min(1,k), dist=(a,b)=>hyp(a.x-b.x,a.y-b.y), pick=a=>a[R()*a.length|0];
T.DefaultLoadingManager.setURLModifier(u=>u.startsWith('tex/')?'../house-3d/'+u:u); // garden.js names its textures from its own page
T.Mesh.prototype.raycast=acceleratedRaycast;
const TOUCH=matchMedia('(pointer:coarse)').matches; document.body.classList.toggle('touch',TOUCH);

// ---- のこしておく きろく
const KEY='hannin-gotsun', save={hero:'ken',weapon:'hammer',open:0,streak:0,clears:0,king:null,easy:false};
try{const s=JSON.parse(localStorage.getItem(KEY)||'{}');for(const k in save)if(typeof s[k]==typeof save[k]||k=='king'&&typeof s[k]=='string')save[k]=s[k]}catch{}
save.streak=clamp(save.streak|0,0,GOAL-1); save.open=clamp(save.open|0,0,WEAPONS.length-FIRST); if(!HEROES.some(h=>h.id==save.hero))save.hero='ken'; if(WEAPONS.findIndex(w=>w.id==save.weapon)<0||WEAPONS.findIndex(w=>w.id==save.weapon)>=FIRST+save.open)save.weapon='hammer';
const keep=()=>{try{localStorage.setItem(KEY,JSON.stringify(save))}catch{}};
const owned=()=>WEAPONS.slice(0,FIRST+save.open);

// ---- ぶたい
const rd=new T.WebGLRenderer({canvas:$('cv'),antialias:devicePixelRatio<2,powerPreference:'high-performance'});
rd.toneMapping=T.AgXToneMapping; rd.localClippingEnabled=true;
const sc=new T.Scene(), cam=new T.PerspectiveCamera(42,1,.1,900), cut=new T.Plane(V(0,-1,0),99);
sc.add(new T.Mesh(new T.SphereGeometry(600,32,16),skyMaterial()),new T.HemisphereLight(0xfff0dc,0x7a7fb0,1.1));
{const l=new T.DirectionalLight(0xfff2dc,1.5);l.position.set(3,8,6);sc.add(l)}
U.uOn.value=1; setSky(-20,[1,1,.9,0]);
const yard=garden(); sc.add(yard);
{const t=new T.TextureLoader().load('tex/lawn.jpg');t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(40,40);t.colorSpace=T.SRGBColorSpace;const m=new T.Mesh(new T.PlaneGeometry(130,130).rotateX(-PI/2).translate(6,-.03,0),patch(new T.MeshBasicMaterial({map:t})));sc.add(m)}
const house=new House(sc), fx=new FX(sc,$('nums')), snd=new Sound();
const shade=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,4,32,32,31);r.addColorStop(0,'rgba(8,10,30,.6)');r.addColorStop(1,'rgba(8,10,30,0)');g.fillStyle=r;g.fillRect(0,0,64,64);const m=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-PI/2),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6}),40);m.frustumCulled=false;m.renderOrder=3;sc.add(m);return m})();
const ringMe=new T.Mesh(new T.RingGeometry(.4,.5,32).rotateX(-PI/2),new T.MeshBasicMaterial({color:0x7fe0ff,transparent:true,opacity:.95,depthWrite:false,toneMapped:false})), arrow=new T.Mesh(new T.ConeGeometry(.17,.4,3).rotateX(PI/2).scale(1,.3,1),new T.MeshBasicMaterial({color:0xffd84d,toneMapped:false,transparent:true,depthTest:false}));
ringMe.renderOrder=4; arrow.renderOrder=8; ringMe.visible=arrow.visible=false; sc.add(ringMe,arrow);
const drop=o=>{o.removeFromParent();o.traverse(m=>{m.geometry?.dispose()})};
const gold={}; function arms(w){const g=weapon(w.base||w.id);if(w.size)g.scale.setScalar(w.size);if(w.tint){const m=gold[w.tint]??=Object.assign(TOON.clone(),{color:new T.Color(w.tint)});g.traverse(o=>{if(o.material==TOON)o.material=m})}return g}

// ---- あるける ばしょ
let nav=null, inside=[], ready=false;
const DOORS=[{at:[[1,-6],[7,-4.2]],way:[3.2,-1.4]},{at:[[7,-6],[12,-4.2]],way:[9.5,-.6]},{at:[[14,3.5],[17,8.5]],way:[12.7,5.9]}];
const indoor=(x,y)=>x>.12&&x<12.9&&y>(x>6.3&&x<9.2?-2.6:-2.02)&&y<9.3;
function walkable(x,y,z){ // not the toilets, the bath, the closets and the stairs
  if(z>.8)return false;
  if(z<.28&&!indoor(x,y))return y<-2&&y>-7.6&&x>-3&&x<18||x>12.6&&x<18&&y>-7.6&&y<10.5;
  return indoor(x,y)&&!(y>6.38&&x>2.66&&x<3.68||x>5.42&&x<7.3&&y>6.36||x>1.82&&x<2.7&&y>7.95||x>4.42&&x<5.62&&y>5.42&&y<6.36||x<1.9&&y<.95&&y>-.05)}
async function map(){
  const P=yard.userData.solid.map(g=>g.attributes.position.array),all=new Float32Array(P.reduce((s,a)=>s+a.length,0));let n=0;for(const a of P){all.set(a,n);n+=a.length}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(all,3));const trees=[...house.active.map(s=>s.tree),new MeshBVH(g),new MeshBVH(new T.PlaneGeometry(60,60).rotateX(-PI/2).translate(6,.03,0))],mat=new T.MeshBasicMaterial({side:T.DoubleSide});
  const solids=trees.map(t=>{t.geometry.boundsTree=t;const m=new T.Mesh(t.geometry,mat);m.updateMatrixWorld();return m});
  nav=await new Nav(solids,walkable).build([[4,3,.57],[6,-1.5,.55]]);
  // only places that can be reached from the big room
  const f=nav.flow(nav.near(4,3,.57)); inside=nav.low.filter((k,i)=>f.d[i]<65535&&nav.wide[k]).map(k=>nav.pos(k)).filter(p=>p[0]>.4&&p[0]<12.5&&p[1]>.5&&p[1]<9&&p[2]>.44)}
const stand=(x,y,z=.57,max=2)=>{const k=nav.near(x,y,z,max);return k<0?nav.pos(nav.near(4,3,.57)):nav.pos(k)};
// one step, sliding along walls. Returns false when there is no way
function slide(e,a,d){for(const b of[0,.5,-.5,1,-1,1.4,-1.4]){const x=e.x+Math.cos(a+b)*d*Math.cos(b*.6),y=e.y+Math.sin(a+b)*d*Math.cos(b*.6),h=nav.height(x,y,e.g);if(h===null||Math.abs(h-e.g)>.36)continue;e.x=x;e.y=y;e.g=h;return true}return false}
let budget=0; // long searches are spread over the frames
function goTo(e,x,y,z){if(budget<=0)return false;budget--;const p=nav.path(nav.near(e.x,e.y,e.g,.6),nav.near(x,y,z));e.path=p&&p.length>1?p:null;e.pi=1;return!!e.path}
function follow(e,v,dt){const q=e.path?.[e.pi];if(!q){e.path=null;return false}const d=hyp(q[0]-e.x,q[1]-e.y),s=v*dt;if(d<Math.max(s,.07)){e.x=q[0];e.y=q[1];e.g=q[2];e.pi++}else{const a=Math.atan2(q[1]-e.y,q[0]-e.x),ox=e.x,oy=e.y;if(!slide(e,a,s)||hyp(e.x-ox,e.y-oy)<s*.2){e.jam=(e.jam||0)+dt;if(e.jam>.5){e.jam=0;e.path=null}}face(e,a,dt*11)}return true}
const face=(e,a,k)=>e.yaw=turn(e.yaw,a+PI/2,k); // plan angle to three.js turn
const ray=(a,b)=>{const o=at3(a,.75),d=at3(b,.75).sub(o),l=d.length();return l<.05||house.ray(o,d.divideScalar(l),l-.15)===null};

// ---- 10人の まもる人
let team=[], me=null, foes=[], shots=[], downs=[]; const game={state:'load',t:NIGHT,count:3,time:0,shake:0,spawn:0};
const BASE={ken:'sword',ninja:'sword',samurai:'sword',mage:'hammer',robo:'hammer',knight:'spear',drake:'hammer',space:'spear',pirate:'sword',elf:'spear'};
function arm(e,w){e.w=w;for(const c of[...e.o.hand.children])drop(c);e.o.hand.add(arms(w));e.at=-1}
function person(id,w){const o=hero(id);sc.add(o.root);const e={id,name:HEROES.find(h=>h.id==id).name.split(' ').pop(),o,x:0,y:0,z:0,g:.57,yaw:0,sp:0,at:-1,combo:0,rest:0,stun:0,safe:0,kills:0,t:R()*9,think:R()};arm(e,w);return e}
function wear(e,on){if(!on){if(e.crown)drop(e.crown);e.crown=null;return}if(e.crown)return;e.crown=crown();const b=new T.Box3(),q=e.o.head.getWorldPosition(V());b.setFromObject(e.o.head);e.crown.position.y=Math.min(.95,b.max.y-q.y)-.1;e.crown.rotation.x=-.08;e.o.head.add(e.crown)}
function clear(){for(const e of[...team,...foes,...downs])drop(e.o.root);for(const s of shots)sc.remove(s.m);team=[];foes=[];downs=[];shots=[];me=null;fx.clear()}

// ---- はんにん
function invade(far){
  const n=R(),kind=n<.07&&!foes.some(f=>f.kind=='boss')?'boss':n<.3?'fast':'normal',K=KINDS[kind],D=pick(DOORS),f={kind,K,hp:K.hp*(1+TOUGH*save.streak),o:burglar(kind),yaw:0,sp:0,at:-1,t:R()*9,hurt:0,cool:2,wait:0,kx:0,ky:0,plan:null};
  let p;if(far)p=stand(D.at[0][0]+R()*(D.at[1][0]-D.at[0][0]),D.at[0][1]+R()*(D.at[1][1]-D.at[0][1]),0);else{for(let i=0;i<12;i++){p=pick(inside);if(team.every(e=>hyp(e.x-p[0],e.y-p[1])>2))break}}
  [f.x,f.y,f.g]=p;f.z=f.g;sc.add(f.o.root);foes.push(f);return f}
function foeStep(f,dt){
  f.t+=dt;f.hurt-=dt;f.cool-=dt;let want=0;
  if(Math.abs(f.kx)+Math.abs(f.ky)>.1){const d=hyp(f.kx,f.ky);slide(f,Math.atan2(f.ky,f.kx),Math.min(.3,d*dt));f.kx*=Math.exp(-dt*7);f.ky*=Math.exp(-dt*7)}
  if(f.at>=0){const old=f.at;f.at+=dt/.9;if(old<.5&&f.at>=.5){const e=f.prey;if(e&&dist(e,f)<1.15)bonk(e,f)}if(f.at>=1)f.at=-1}
  else if(f.hurt<=0){
    const e=team.reduce((a,b)=>dist(b,f)<dist(a,f)?b:a);
    if(f.cool<0&&!save.easy&&dist(e,f)<.95&&e.safe<=0){f.at=0;f.prey=e;f.cool=3+R()*3;face(f,Math.atan2(e.y-f.y,e.x-f.x),1)}
    else if(f.path){want=1;follow(f,f.K.spd*.95,dt);if(!f.path)f.wait=.5+R()*1.4}
    else if((f.wait-=dt)<0){const p=pick(inside);if(!goTo(f,...p))f.wait=.15}}
  f.sp+=(want-f.sp)*Math.min(1,dt*8);f.z+=(f.g-f.z)*Math.min(1,dt*13)}
// a knock on somebody's head: dizzy for a moment, nobody gets hurt
function bonk(e,f){if(e.safe>0)return;e.stun=e==me?.9:1.4;e.safe=e.stun+2.2;e.at=-1;e.path=null;fx.burst(at3(e,1.5),8,{c:['#ffe27a','#fff'],speed:2.5,life:.5,size:.16});if(e==me){game.shake=.18;snd.play('hurt');fx.say(at3(e,1.6),'クラクラ〜','warn')}}
function damage(f,n,by,push=2.5){
  if(f.dead)return;f.hp-=by==me?n:n*MIGHT[save.streak];f.hurt=.38;f.at=-1;f.path=null;f.wait=.1;const d=dist(f,by)||1,k=push/(f.kind=='boss'?3:1);f.kx+=(f.x-by.x)/d*k;f.ky+=(f.y-by.y)/d*k;
  const p=at3(f,1.25*f.K.size);fx.burst(p,by==me?9:4,{c:['#fff','#ffe27a','#ffb02e'],speed:4,life:.3,size:.15});
  if(by==me){snd.play('hit');if(!(by.said>game.time)){by.said=game.time+.25;fx.say(p,by.w.word)}}else snd.play('hit',.12);
  if(f.hp<=0){f.dead=true;foes.splice(foes.indexOf(f),1);downs.push(f);f.t0=0;f.o.beam.visible=false;by.kills+=f.K.pts;by.last=game.time;if(by==me){fx.say(at3(f,1.9),'+'+f.K.pts,'pt');snd.play('pop');game.shake=Math.max(game.shake,.07)}hud()}}
function downStep(dt){for(let i=downs.length;i--;){const f=downs[i];f.t0+=dt;const k=Math.min(1,f.t0/.25);f.o.root.rotation.x=-PI/2*k*k;f.o.root.position.set(f.x,f.z+.12*k,-f.y);
  if(R()<dt*12){const a=f.t0*9;fx.burst(V(f.x-Math.sin(f.yaw)*1.1+Math.cos(a)*.3,f.z+.6,-f.y-Math.cos(f.yaw)*1.1+Math.sin(a)*.3),1,{c:'#ffe27a',speed:.2,life:.4,size:.16})}
  if(f.t0>.95){fx.burst(at3(f,.4),14,{c:['#d9d4ec','#fff'],speed:1.5,up:1,life:.55,size:.3,grow:1,a:.5});drop(f.o.root);downs.splice(i,1)}}}

// ---- こうげき
function aim(e,range){let b=null,bs=1e9;for(const f of foes){const d=dist(e,f);if(d>range)continue;const s=d*(1+.35*Math.abs(ang(Math.atan2(f.y-e.y,f.x-e.x)+PI/2-e.yaw)));if(s<bs&&ray(e,f)){bs=s;b=f}}return b}
const reachOf=w=>w.range||(w.ring??w.reach);
function attack(e){if(e.at>=0||e.stun>0)return false;const t=aim(e,reachOf(e.w)+.5);if(t)face(e,Math.atan2(t.y-e.y,t.x-e.x),1);e.t_=t;e.at=0;e.done=false;e.combo=e.w.id=='sword'||e.w.id=='king'?((e.combo||0)+1)%3:0;return true}
function strike(e){
  e.done=true;const w=e.w,mine=e==me,dir=e.yaw-PI/2,vol=mine?1:.1;
  if(w.shot){const s={x:e.x+Math.cos(dir)*.5,y:e.y+Math.sin(dir)*.5,z:e.z+.85},t=e.t_&&!e.t_.dead?e.t_:null,v=w.shot=='arrow'?15:9;const m=new T.Mesh(w.shot=='arrow'?ARROW:FLAME,w.shot=='arrow'?LIGHT:FIRE);sc.add(m);shots.push({...s,a:t?Math.atan2(t.y-s.y,t.x-s.x):dir,v,t:0,home:w.blast?t:null,w,by:e,m,seen:new Set()});snd.play(w.shot=='arrow'?'arrow':'fire',vol);return}
  if(w.bolts){const L=foes.filter(f=>dist(f,e)<w.range&&indoor(f.x,f.y)==indoor(e.x,e.y)).sort((a,b)=>dist(a,e)-dist(b,e)).slice(0,w.bolts);for(const f of L){fx.bolt(at3(f));damage(f,w.dmg,e,3)}snd.play(L.length?'bolt':'swing',vol);if(mine&&L.length)game.shake=.16;return}
  const p=V(e.x+Math.cos(dir)*.9,e.z,-e.y-Math.sin(dir)*.9);
  if(w.ring){fx.ring(at3(e),w.ring,'#ffe08a');fx.dust(p,10,1.4);snd.play('boom',vol*.7);game.shake=Math.max(game.shake,mine?.2:0)}
  else if(w.id=='hammer'){fx.ring(p,.8,'#ffe08a',.3);snd.play('heavy',vol)}
  else if(w.pose=='thrust'){fx.burst(V(e.x+Math.cos(dir)*1.7,e.z+.8,-e.y-Math.sin(dir)*1.7),3,{c:'#e8f6ff',speed:1.5,life:.2,size:.16});snd.play('swing',vol)}
  else{fx.slash(e.o.root,w.reach*.95,e.combo==1?-1:e.combo==2?0:1,w.tint?'#ffe27a':'#e8f6ff',.8);snd.play('swing',vol)}
  const r=reachOf(w);for(const f of[...foes]){const d=dist(e,f);if(d<r+.25*f.K.size&&(w.ring||d<.5||Math.abs(ang(Math.atan2(f.y-e.y,f.x-e.x)-dir))<w.arc)&&ray(e,f))damage(f,w.dmg,e,w.push)}}
const ARROW=new T.CapsuleGeometry(.04,.6,3,6).rotateX(PI/2), FLAME=new T.SphereGeometry(.17,12,8), LIGHT=new T.MeshBasicMaterial({color:0xbff4ff,toneMapped:false}), FIRE=new T.MeshBasicMaterial({color:0xff9a3a,toneMapped:false});
function fly(dt){for(let i=shots.length;i--;){const s=shots[i],ox=s.x,oy=s.y;s.t+=dt;if(s.home&&!s.home.dead)s.a=turn(s.a,Math.atan2(s.home.y-s.y,s.home.x-s.x),dt*9);s.x+=Math.cos(s.a)*s.v*dt;s.y+=Math.sin(s.a)*s.v*dt;
  let end=s.t>1.1,hit=false;const o=V(ox,s.z,-oy),d=V(s.x,s.z,-s.y).sub(o),l=d.length();if(l>0&&house.ray(o,d.divideScalar(l),l)!==null)end=hit=true;
  if(!end)for(const f of[...foes])if(!s.seen.has(f)&&hyp(f.x-s.x,f.y-s.y)<.45*f.K.size){s.seen.add(f);if(s.w.blast){hit=end=true;break}damage(f,s.w.dmg,s.by,2)}
  if(s.w.blast){if(R()<dt*50)fx.burst(V(s.x,s.z,-s.y),1,{c:['#ff7a1a','#ffd84d'],speed:.4,life:.35,size:.26,a:.8});if(hit){fx.boom(V(s.x,s.z,-s.y),s.w.blast);snd.play('boom',s.by==me?.6:.1);for(const f of[...foes])if(hyp(f.x-s.x,f.y-s.y)<s.w.blast+.2)damage(f,s.w.dmg,s.by,4)}}
  if(end){sc.remove(s.m);shots.splice(i,1)}else{s.m.position.set(s.x,s.z,-s.y);s.m.rotation.y=s.a+PI/2}}}

// ---- じぶんと なかま
const keys={}, stick={x:0,y:0}; let hold=false;
function mine(dt){
  let x=(keys.r?1:0)-(keys.l?1:0)+stick.x,y=(keys.f?1:0)-(keys.b?1:0)+stick.y;const m=Math.min(1,hyp(x,y));
  if(hold)attack(me);let want=0;
  if(m>.12){const a=Math.atan2(y,x),busy=me.at>=0&&me.at<.6;if(slide(me,a,SPEED*(.4+.6*m)*(busy?.45:1)*dt))want=m;if(!busy)face(me,a,dt*14)}
  return want}
function friend(e,dt){
  e.rest-=dt;e.think-=dt;if(e.at>=0)return 0;
  if(!e.prey||e.prey.dead||e.think<0){e.think=.5+R()*.4;let b=null,bs=1e9;for(const f of foes){if(f.y<-2.3||f.x>13)continue;const s=dist(e,f)+team.filter(q=>q!=e&&q.prey==f).length*1.6+(Math.abs(f.g-e.g)>.3?3:0);if(s<bs){bs=s;b=f}}if(b!=e.prey)e.path=null;e.prey=b;if(b&&dist(e,b)>1&&!goTo(e,b.x,b.y,b.g))e.think=.1}
  const f=e.prey;if(!f)return 0;const d=dist(e,f);
  if(d<reachOf(e.w)*.92){if(e.rest<=0&&ray(e,f)){attack(e);e.rest=e.slow*(.75+R()*.5);return 0}if(d<1){face(e,Math.atan2(f.y-e.y,f.x-e.x),dt*8);return 0}}
  if(e.path){follow(e,SPEED*.86,dt);return 1}
  if(d<2&&slide(e,Math.atan2(f.y-e.y,f.x-e.x),SPEED*.7*dt)){face(e,Math.atan2(f.y-e.y,f.x-e.x),dt*10);return 1}return 0}
function teamStep(dt){for(const e of team){e.t+=dt;e.safe-=dt;let want=0;
  if(e.stun>0){e.stun-=dt;if(R()<dt*10)fx.burst(at3(e,1.55),1,{c:'#ffe27a',speed:.8,life:.4,size:.14})}else want=e==me?mine(dt):friend(e,dt);
  if(e.at>=0){e.at+=dt/e.w.len;if(!e.done&&e.at>=(e.w.pose=='bow'?.1:.36))strike(e);if(e.at>=1)e.at=-1}
  e.sp+=(want-e.sp)*Math.min(1,dt*12);e.z+=(e.g-e.z)*Math.min(1,dt*14)}
  const A=[...team,...foes];for(let i=0;i<A.length;i++)for(let j=i+1;j<A.length;j++){const a=A[i],b=A[j],d=dist(a,b);if(d<.5&&d>.01){const q=Math.atan2(a.y-b.y,a.x-b.x),s=(.5-d)*.5;if(a!=me)slide(a,q,s);if(b!=me)slide(b,q+PI,s)}}}

// ---- ひとばん
function start(){
  clear();for(const k in keys)keys[k]=0;stick.x=stick.y=0;hold=false;
  const ids=[save.hero,...HEROES.map(h=>h.id).filter(i=>i!=save.hero).sort(()=>R()-.5)];
  team=ids.map((id,i)=>person(id,i?WPN[BASE[id]]:WPN[save.weapon]));me=team[0];
  const k=HARDER[save.streak]*(save.easy?EASY:1),rest=[...REST].sort(()=>R()-.5);
  team.forEach((e,i)=>{const p=i?pick(inside):stand(4.4,3);[e.x,e.y,e.g]=p;e.z=e.g;if(i){e.slow=rest[i-1]*k;e.rest=R()*2}wear(e,e.id==save.king)});
  for(let i=0;i<5;i++)invade(false);for(let i=0;i<5;i++)invade(true);
  Object.assign(game,{state:'ready',t:NIGHT,count:3.2,spawn:0,shake:0,warned:false});look(1);show('play');hud();banner(3)}
function step(dt){
  game.time+=dt;budget=2;
  if(game.state=='ready'){const o=Math.ceil(game.count);game.count-=dt;if(game.count<=0){game.state='play';banner('まもれ！');snd.play('wave')}else if(Math.ceil(game.count)!=o){banner(Math.ceil(game.count));snd.play('click')}for(const f of foes)foeStep(f,dt*.3);return}
  if(game.state!='play')return;
  game.t-=dt;game.spawn-=dt;if(game.spawn<=0&&foes.length<CROWD){game.spawn=.28;invade(R()<.72)}
  teamStep(dt);for(const f of[...foes])foeStep(f,dt);fly(dt);downStep(dt);
  if(game.t<10&&!game.warned){game.warned=true;banner('あと 10びょう！');snd.play('warn')}
  if(game.t<=0){game.t=0;finish()}}
const ranking=()=>[...team].sort((a,b)=>b.kills-a.kills||(b==me)-(a==me)||(a.last||0)-(b.last||0));
function finish(){
  game.state='end';const L=ranking(),n=L.indexOf(me)+1,win=n==1;save.king=L[0].id;let got=null;
  if(win){save.streak++;if(save.open<WEAPONS.length-FIRST&&save.streak<GOAL)got=WEAPONS[FIRST+save.open++]}else save.streak=0;
  const all=save.streak>=GOAL;if(all){save.clears++;save.streak=0}if(got)save.weapon=got.id;keep();game.result={L,n,win,got,all};
  banner('そこまで！');snd.play(win?'chest':'down');for(const e of team)wear(e,e==L[0]);hold=false;
  const id=game.id=(game.id||0)+1;setTimeout(()=>{if(game.state=='end'&&game.id==id)all?party():result()},1700)}
// 7回つづけて 1い: はんにんは みんな ゲームオーバー
function party(){
  const k=me.kills;for(const e of[...foes,...downs])drop(e.o.root);for(const q of shots)sc.remove(q.m);foes=[];downs=[];shots=[];fx.clear();game.state='party';
  const[x,y]=[7.5,-5],friends=team.filter(e=>e!=me);Object.assign(me,{x,y,g:0,z:0,yaw:0,sp:0,at:-1,stun:0});wear(me,true);friends.forEach((e,i)=>Object.assign(e,{x:x-4+i,y:y+1.3+(i%2)*.5,g:0,z:0,yaw:0,sp:0,at:-1,stun:0}));
  for(let i=0;i<8;i++){const f={kind:i==7?'boss':i%3?'normal':'fast',t:i};f.K=KINDS[f.kind];f.o=burglar(f.kind);f.o.beam.visible=false;Object.assign(f,{x:x+(i<4?-1.2-(3-i)*.85:1.2+(i-4)*.9),y:y-1.5-(i%2)*.5,g:0,z:0,yaw:PI,sp:0,at:-1,bow:1});sc.add(f.o.root);foes.push(f)}
  $('pinfo').textContent=`7かい つづけて 1い！ さいごは ${k}にん たおしたよ`;show('party');snd.play('chest')}

// ---- え
const M=new T.Matrix4(), Q=new T.Quaternion(), goal=V(); let W=1,H=1,ratio=Math.min(devicePixelRatio,TOUCH?1.75:2);
function look(k){
  const s=game.state,port=W/H<.8;let p,t,f=42;cut.constant=99;
  if(me&&/ready|play|pause|end/.test(s)){const d=clamp(3.1/(.384*W/H),8.5,16.5);cut.constant=2.05;t=V(me.x,.9,-me.y-(port?-.3:.2));p=t.clone().add(V(0,Math.sin(1.05)*d,Math.cos(1.05)*d))}
  else if(s=='party'){const d=port?13:8;t=V(7.5,port?.6:.9,5);p=V(7.5+Math.sin(game.time*.25)*1.2,port?4:3.2,5+d)}
  else if(s=='hero'||s=='weapon'){t=V(6.4,port?-1:.6,6);p=V(6.4,port?.5:1.5,6+(port?8.2:4.6));if(!port)t.x=p.x=7.5}
  else{const a=Math.sin(game.time*.12)*.35-.1,d=port?25:15;t=V(6.3,port?1.4:1.6,-3.5);p=V(6.3+Math.sin(a)*d,port?8.5:5,-3.5+Math.cos(a)*d)}
  if(k>=1||goal.s!=s&&!/ready|play|pause|end/.test(s)){cam.position.copy(p);goal.copy(t)}else{cam.position.lerp(p,k);goal.lerp(t,k)}goal.s=s;
  cam.fov=f;cam.lookAt(goal);if(game.shake>0){cam.position.x+=(R()-.5)*game.shake;cam.position.y+=(R()-.5)*game.shake}
  rd.toneMappingExposure=cut.constant<99?2.5:2.2}
function draw(dt){
  let n=0;const spot=(e,r)=>{if(n<40)shade.setMatrixAt(n++,M.compose(V(e.x,(e.g??0)+.02,-e.y),Q.identity(),V(r,1,r)))};
  for(const e of team){const r=e.o.root;r.position.set(e.x,e.z,-e.y);r.rotation.y=e.yaw;if(game.state=='party'){r.position.y=Math.abs(Math.sin(game.time*5+e.x*2))*.25;poseHero(e.o,game.time,0,true,null,-1,0,dt)}else poseHero(e.o,e.t,e.sp,false,e.w.pose,e.at,e.combo,dt);if(e.stun>0)e.o.hip.rotation.z=Math.sin(e.t*9)*.16;else e.o.hip.rotation.z=0;r.visible=!(e==me&&e.stun<=0&&e.safe>0&&(game.time*12|0)%3==0);spot(e,1)}
  for(const f of foes){const r=f.o.root;r.position.set(f.x,f.z,-f.y);r.rotation.y=f.yaw;if(f.bow){poseHero(f.o,f.t,0,false,null,-1,0,dt);f.o.hip.rotation.x=.55+Math.sin(game.time*3)*.45;f.o.head.rotation.x=.2}else{const w=f.at>=0?'slash':'gun';poseHero(f.o,f.t,f.sp*.8,false,w,f.at,0,dt);f.o.hip.rotation.z=f.hurt>0?Math.sin(f.t*40)*.2:0}spot(f,1.1*f.K.size)}
  shade.count=n;shade.instanceMatrix.needsUpdate=true;
  const on=me&&/ready|play/.test(game.state);ringMe.visible=!!on;arrow.visible=false;
  if(on){ringMe.position.copy(at3(me,.05));const f=foes.reduce((a,b)=>!a||dist(b,me)<dist(a,me)?b:a,null);if(f&&dist(f,me)>2.2){const a=Math.atan2(f.y-me.y,f.x-me.x);arrow.visible=true;arrow.position.set(me.x+Math.cos(a)*.85,me.z+.25,-me.y-Math.sin(a)*.85);arrow.rotation.y=a+PI/2}}}
function size(){W=innerWidth;H=innerHeight;rd.setPixelRatio(ratio);rd.setSize(W,H,false);cam.aspect=W/H;cam.updateProjectionMatrix();fx.dpr=ratio;look(1)} addEventListener('resize',size);
let last=0,slowT=0,slowN=0;
function frame(now){
  requestAnimationFrame(frame);const raw=(now-last)/1000;last=now;const dt=Math.min(.05,raw);if(document.hidden)return;
  // a slow phone gets fewer pixels
  if(game.state=='play'){slowT+=raw;if(++slowN==90){if(slowT/90>.03&&ratio>1){ratio=Math.max(1,ratio-.3);size()}slowT=slowN=0}}
  if(game.state!='pause'){if(/ready|play/.test(game.state)){step(dt);clock()}else{game.time+=dt;if(game.state=='end'){downStep(dt);for(const e of team)e.sp*=.8}else if(menu)stage(dt);if(game.state=='party'&&R()<dt*9)fx.burst(V(4+R()*7,4,3+R()*4),6,{c:['#ffe27a','#ff7aa8','#7fe0ff','#9fef8a'],speed:1.5,g:3,life:1.6,size:.2,drag:.6})}
    game.shake=Math.max(0,game.shake-dt*.7);draw(dt)}
  look(Math.min(1,dt*7));fx.update(game.state=='pause'?0:dt,cam,W,H,(x,z)=>indoor(x,-z)?.57:0);if(snd.c&&game.state!='pause')snd.music(game.state=='play');rd.render(sc,cam)}

// ---- えらぶ がめん
let menu=false;
function stage(dt){ // the chosen hero stands in front of the house, and burglars sneak past the title
  for(const e of team){e.t+=dt;if(e.at>=0){e.at+=dt/e.w.len;if(!e.done&&e.at>.36){e.done=true;if(!e.w.shot&&!e.w.bolts)fx.slash(e.o.root,1.5,e.combo==2?0:1);snd.play('swing')}if(e.at>=1)e.at=-1}e.yaw=Math.sin(game.time*.7)*.4}
  for(const f of foes){f.t+=dt;f.x+=dt*1.1;f.sp=.7;if(f.x>17)f.x=-4}}
function lineup(s){clear();menu=true;if(s=='title')for(let i=0;i<4;i++){const f={kind:['normal','fast','boss','normal'][i],t:i*.4,hurt:0,at:-1,sp:.7,x:1+i*1.7,y:-5.4,g:0,z:0,yaw:PI/2};f.K=KINDS[f.kind];f.o=burglar(f.kind);sc.add(f.o.root);foes.push(f)}
  else{const e=person(save.hero,WPN[save.weapon]);Object.assign(e,{x:6.4,y:-6,g:0,z:0});if(innerWidth/innerHeight>=.8)e.x=6.1;wear(e,save.king==save.hero);team=[e]}}
const thumbs={};
function pictures(){const c=document.createElement('canvas'),r=new T.WebGLRenderer({canvas:c,alpha:true,antialias:true,preserveDrawingBuffer:true});r.setSize(160,160,false);r.toneMapping=T.AgXToneMapping;r.toneMappingExposure=1.25;const s=new T.Scene(),q=new T.PerspectiveCamera(26,1,.1,60),l=new T.DirectionalLight(0xfff4e0,3.4);l.position.set(1.5,2.5,3);s.add(l,new T.HemisphereLight(0xffffff,0xb8a888,2.4));
  const snap=(k,o,a,zoom,top)=>{s.add(o);o.rotation.y=a;o.updateMatrixWorld(true);const b=new T.Box3().setFromObject(o),m=b.getCenter(V()),z=b.getSize(V()),h=Math.max(z.x,z.y,z.z*.8)*.5/zoom;if(top)m.y=b.max.y-h*.95;q.position.set(m.x,m.y+h*.35,m.z+h/Math.tan(13*PI/180)+z.z*.3);q.lookAt(m);r.render(s,q);thumbs[k]=c.toDataURL();drop(o)};
  for(const h of HEROES){const o=hero(h.id);poseHero(o,0,0,false,null,-1,0,1);snap(h.id,o.root,.35,1.75,true)}
  for(const w of WEAPONS){const g=new T.Group(),h=new T.Group(),i=arms(w),bow=w.pose=='bow';i.rotation.set(bow?0:-.72,bow?1.1:0,0);h.add(i);h.rotation.y=bow?0:1.25;g.add(h);snap(w.id,g,0,1.12)}
  r.dispose();r.forceContextLoss?.()}
const img=k=>`<img src="${thumbs[k]}" alt="">`, CROWN='<svg viewBox="0 0 24 20" aria-hidden="true"><path d="M2 18 1 5l6 5 5-9 5 9 6-5-1 13z"/></svg>', crowns=(n,c='')=>`<div class="crowns ${c}" aria-label="つづけて ${n}かい 1い">${Array.from({length:GOAL},(_,i)=>`<i class="${i<n?'on':''}">${CROWN}</i>`).join('')}</div>`;
function show(s){for(const e of document.querySelectorAll('[data-screen]'))e.hidden=e.dataset.screen!=s;menu=/title|hero|weapon/.test(s);if(menu||s=='result')game.state=s}
function title(){lineup('title');$('tstreak').innerHTML=(save.clears?`<p>だいしょうり ${save.clears}かい</p>`:'')+(save.streak?crowns(save.streak)+`<p>いま ${save.streak}かい つづけて 1い</p>`:'');show('title')}
function chooseHero(){lineup('hero');$('heroes').innerHTML=HEROES.map(h=>`<button data-h="${h.id}" aria-label="${h.name}">${img(h.id)}</button>`).join('');const f=()=>{const h=HEROES.find(h=>h.id==save.hero);$('hname').textContent=h.name;$('hsay').textContent=h.say;for(const b of $('heroes').children)b.setAttribute('aria-pressed',b.dataset.h==save.hero)};for(const b of $('heroes').children)b.onclick=()=>{save.hero=b.dataset.h;keep();snd.play('click');lineup('hero');f()};f();show('hero')}
function chooseWeapon(){lineup('weapon');const n=FIRST+save.open;$('weapons').innerHTML=WEAPONS.map((w,i)=>i<n?`<button data-w="${w.id}">${img(w.id)}<b>${w.name}</b></button>`:`<button class="lock" data-l="${i-FIRST+1}">${img(w.id)}<b>？？？</b></button>`).join('');
  const f=()=>{const w=WPN[save.weapon];$('wname').textContent=w.name;$('wsay').textContent=w.say;for(const b of $('weapons').children)b.setAttribute('aria-pressed',b.dataset.w==save.weapon)};
  for(const b of $('weapons').children)b.onclick=()=>{snd.play('click');if(!b.dataset.w){$('wname').textContent='まだ ひみつの ぶき';$('wsay').textContent='1いに なって おうさまに なると もらえる';return}save.weapon=b.dataset.w;keep();const e=team[0];arm(e,WPN[save.weapon]);e.combo=2;e.at=0;e.done=false;f()};
  $('wstreak').innerHTML=crowns(save.streak);$('easy').checked=save.easy;f();show('weapon')}
function result(){const{L,n,win,got}=game.result;$('rhead').textContent=win?'1い！ おうさまだ！':`${n}い`;
  $('rsay').textContent=win?`あと ${GOAL-save.streak}かい つづけて 1いなら はんにんは みんな ゲームオーバー`:'1いに なると おうさまに なれるよ。もういちど！';
  $('rlist').innerHTML=L.map((e,i)=>`<li class="${e==me?'me':''}"><b>${i+1}い</b>${img(e.id)}<span>${e==me?'きみ':e.name}</span>${i?'':CROWN}<strong>${e.kills}<small>にん</small></strong></li>`).join('');
  $('rstreak').innerHTML=crowns(save.streak);$('rgot').hidden=!got;if(got)$('rgot').innerHTML=`${img(got.id)}<div><small>つよい ぶきを もらった！</small><b>${got.name}</b><span>${got.say}</span></div>`;show('result');$('rlist').querySelector('.me').scrollIntoView({block:'nearest'})}

// ---- あそんでいる ときの ひょうじ
let shown='';
function hud(){if(!me)return;const L=ranking(),n=L.indexOf(me)+1;$('rank').innerHTML=`<small>いま</small>${n}<small>い</small>`;$('rank').classList.toggle('top',n==1);
  $('board').innerHTML=L.map((e,i)=>`<li class="${e==me?'me':''}"><b>${i+1}</b>${img(e.id)}<strong>${e.kills}</strong>${e.id==save.king?CROWN:''}</li>`).join('');
  $('bw').style.backgroundImage=`url(${thumbs[me.w.id]})`;$('ba').style.backgroundImage=`url(${thumbs[me.w.id]})`;const o=owned();$('bw').style.backgroundImage=`url(${thumbs[o[(o.indexOf(me.w)+1)%o.length].id]})`;$('wn').textContent=me.w.name;$('pstreak').innerHTML=crowns(save.streak,'s')}
function clock(){const t=String(Math.ceil(game.t));if(t!=shown){shown=t;$('time').textContent=t;$('time').classList.toggle('hot',game.t<=10)}}
function banner(t){const b=$('ban');b.textContent=t;b.classList.remove('on');void b.offsetWidth;b.classList.add('on')}
function swap(){if(!me||!/ready|play/.test(game.state)||me.at>=0)return;const o=owned(),w=o[(o.indexOf(me.w)+1)%o.length];save.weapon=w.id;keep();arm(me,w);snd.play('click');fx.say(at3(me,1.7),w.name);hud()}
function pause(on){if(on&&/ready|play/.test(game.state)){game.was=game.state;game.state='pause';hold=false;$('pause').hidden=false}else if(!on&&game.state=='pause'){game.state=game.was;$('pause').hidden=true}}

// ---- ゆびと キーボード
{const s=$('stick'),k=$('knob'),area=$('hud'),r=52;let id=null,o=null;
  const rest=()=>{id=null;stick.x=stick.y=0;k.style.transform='';s.style.left=s.style.top='';s.classList.remove('live')};
  area.addEventListener('pointerdown',e=>{if(e.target.closest('button')||id!==null||e.clientX>innerWidth*.62)return;id=e.pointerId;o=[e.clientX,e.clientY];s.classList.add('live');s.style.left=o[0]+'px';s.style.top=o[1]+'px';try{area.setPointerCapture(id)}catch{}});
  area.addEventListener('pointermove',e=>{if(e.pointerId!==id)return;let x=(e.clientX-o[0])/r,y=(e.clientY-o[1])/r;const m=hyp(x,y);if(m>1){x/=m;y/=m}stick.x=x;stick.y=-y;k.style.transform=`translate(${x*r}px,${y*r}px)`});
  for(const n of['pointerup','pointercancel','lostpointercapture'])area.addEventListener(n,e=>{if(e.pointerId===id)rest()});
  const b=$('ba');b.addEventListener('pointerdown',e=>{e.preventDefault();hold=true;b.classList.add('dn');if(me&&game.state=='play')attack(me);try{b.setPointerCapture(e.pointerId)}catch{}});for(const n of['pointerup','pointercancel','lostpointercapture'])b.addEventListener(n,()=>{hold=false;b.classList.remove('dn')});
  $('bw').addEventListener('pointerdown',e=>{e.preventDefault();swap()});
  const K={ArrowUp:'f',KeyW:'f',ArrowDown:'b',KeyS:'b',ArrowLeft:'l',KeyA:'l',ArrowRight:'r',KeyD:'r'};
  addEventListener('keydown',e=>{if(!/ready|play|pause/.test(game.state))return;if(K[e.code])keys[K[e.code]]=1;else if(e.code=='Space'||e.code=='KeyJ')hold=true;else if(e.code=='KeyQ'){if(!e.repeat)swap()}else if(e.code=='Escape')pause(game.state!='pause');else return;if(!(game.state=='pause'&&e.code=='Space'))e.preventDefault()});
  addEventListener('keyup',e=>{if(K[e.code])keys[K[e.code]]=0;if(e.code=='Space'||e.code=='KeyJ')hold=false});
  addEventListener('blur',()=>{for(const q in keys)keys[q]=0;hold=false});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause(true)});document.addEventListener('touchmove',e=>{if(!e.target.closest('.scroll'))e.preventDefault()},{passive:false});document.addEventListener('contextmenu',e=>e.preventDefault());document.addEventListener('gesturestart',e=>e.preventDefault())}
const tap=(id,f)=>$(id).onclick=()=>{snd.start();snd.play('click');f()};
tap('go',chooseHero);tap('hback',title);tap('hgo',chooseWeapon);tap('wback',chooseHero);tap('wgo',start);tap('again',chooseWeapon);tap('home',title);tap('phome',title);tap('pz',()=>pause(true));tap('pgo',()=>pause(false));tap('pend',()=>{$('pause').hidden=true;title()});
$('easy').onchange=e=>{save.easy=e.target.checked;keep()};
for(const b of document.querySelectorAll('.snd'))b.onclick=()=>{snd.start();snd.mute(snd.on);for(const q of document.querySelectorAll('.snd')){q.textContent=snd.on?'おと あり':'おと なし';q.setAttribute('aria-pressed',snd.on)}};
addEventListener('pointerdown',()=>snd.start(),{capture:true});

// ---- はじまり
(async()=>{try{
  size();await house.load(p=>$('ldb').style.width=p*80+'%');
  for(const q of house.parts){const m=q.mesh.material;patch(m,m.toneMapped===false?'glow':'');m.clippingPlanes=[cut];m.needsUpdate=true}
  $('ldt').textContent='おへやを じゅんび しています';await map();$('ldb').style.width='92%';await new Promise(r=>setTimeout(r));pictures();$('ldb').style.width='100%';
  ready=true;title();last=performance.now();requestAnimationFrame(frame);
  if(location.hash=='#test')window.test={game,save,step,start,attack,get me(){return me},get team(){return team},get foes(){return foes},nav,inside,rd,ranking,stick,finish,chooseWeapon,result,cam,aim,house};
}catch(e){console.error(e);$('ldt').textContent='よみこめませんでした。ページを ひらきなおしてね。'}})();

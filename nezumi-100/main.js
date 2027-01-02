// ネズミ 100ぴき だいさくせん。家じゅうの ネズミを ワナで つかまえて、外へ なげる。6かいの あいだに ぜんぶ 出したら かち。
// 家と庭は ../house-3d/ のモデル、主人公と音は ../ouchi-guard/ のものを使う(どちらも 読むだけ)。
// 座標は間取り図と同じで x が東、y が北、z が高さ(m)。three.js では (x, z, -y)。
import * as T from 'three';
import {MeshBVH,acceleratedRaycast} from 'three-mesh-bvh';
import {House} from '../ouchi-guard/house.js';
import {HEROES,hero,poseHero,TOON} from '../ouchi-guard/actors.js';
import {FX,Sound} from '../ouchi-guard/fx.js';
import {garden} from '../house-3d/garden.js';
import {Nav} from '../house-3d/life-nav.js';
import {U,patch,skyMaterial,setSky} from '../house-3d/life-light.js';
import {mouseGeo,trapGeo,cageGeo,cheese,machine,item,cat,poseCat,kettle,poseKettle} from './critters.js';

// ---- あそびの 数字
const MICE=100, TRAPS=200, ROUNDS=6;
const LEVEL={normal:{time:40,snap:.05,lured:.2,speed:1.7,carry:8,catrest:3},easy:{time:50,snap:.13,lured:.45,speed:1.3,carry:10,catrest:2}};   // 1かいの秒数、ワナに かかる わりあい(ふつう、チーズの とき)、ネズミの はやさ、いちどに もてる かず、ネコが やすむ 秒数
const TOUGH=.35;                                 // ちょうおんぱが きかない ネズミの わりあい
const SPEED=3.3, CATCARRY=4;                     // あるく はやさ、ネコが もてる かず
const CHEESE={give:3,life:12,reach:65}, SONIC={give:2,life:7,reach:48};   // 1かいごとに もらえる数、秒数、とどく みちのり(10cm)
const CATROUND=[1,3,5];                          // あたらしい ネコが 来る 回
const ITEMS={
  shoes:{name:'ロケットぐつ',say:'すごく はやく はしれる！',life:12},
  net:{name:'まほうの あみ',say:'ちかづくだけで つかまえる！',life:7},
  gold:{name:'きんの チーズ',say:'いえじゅうの ネズミが あつまる！'},
  clock:{name:'おまけ どけい',say:'じかんが 15びょう ふえた！'},
  rain:{name:'ワナの あめ',say:'ワナが 30こ ふってきた！'}};

const $=i=>document.getElementById(i), PI=Math.PI, R=Math.random, clamp=T.MathUtils.clamp, hyp=Math.hypot;
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), at3=(p,h=0)=>V(p.x,(p.z??p.g)+h,-p.y);
const ang=a=>Math.atan2(Math.sin(a),Math.cos(a)), turn=(a,b,k)=>a+ang(b-a)*Math.min(1,k), dist=(a,b)=>hyp(a.x-b.x,a.y-b.y), to=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x), pick=a=>a[R()*a.length|0];
T.DefaultLoadingManager.setURLModifier(u=>u.startsWith('tex/')?'../house-3d/'+u:u); // garden.js names its textures from its own page
T.Mesh.prototype.raycast=acceleratedRaycast;
const TOUCH=matchMedia('(pointer:coarse)').matches; document.body.classList.toggle('touch',TOUCH);

// ---- のこしておく きろく
const KEY='nezumi-100', save={hero:'ken',easy:false,best:0};
try{const s=JSON.parse(localStorage.getItem(KEY)||'{}');for(const k in save)if(typeof s[k]==typeof save[k])save[k]=s[k]}catch{}
if(!HEROES.some(h=>h.id==save.hero))save.hero='ken';
const keep=()=>{try{localStorage.setItem(KEY,JSON.stringify(save))}catch{}};

// ---- ぶたい
const rd=new T.WebGLRenderer({canvas:$('cv'),antialias:devicePixelRatio<2,powerPreference:'high-performance'});
rd.toneMapping=T.AgXToneMapping; rd.localClippingEnabled=true;
const sc=new T.Scene(), cam=new T.PerspectiveCamera(42,1,.1,900), cut=new T.Plane(V(0,-1,0),99);
sc.add(new T.Mesh(new T.SphereGeometry(600,32,16),skyMaterial()),new T.HemisphereLight(0xfff6e8,0xb0a890,1.5));
{const l=new T.DirectionalLight(0xfff6e4,2.1);l.position.set(3,8,6);sc.add(l)}
U.uOn.value=1; setSky(25,[.35,.35,.3,0]);
const yard=garden(); sc.add(yard);
{const t=new T.TextureLoader().load('tex/lawn.jpg');t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(40,40);t.colorSpace=T.SRGBColorSpace;sc.add(new T.Mesh(new T.PlaneGeometry(130,130).rotateX(-PI/2).translate(6,-.03,0),patch(new T.MeshBasicMaterial({map:t}))))}
const house=new House(sc), fx=new FX(sc,$('nums')), snd=new Sound();
const many=(g,n,m=TOON)=>{const q=new T.InstancedMesh(g,m,n);q.frustumCulled=false;q.count=0;sc.add(q);return q};
const mouseMesh=[many(mouseGeo(false),MICE),many(mouseGeo(true),MICE)], trapMesh=many(trapGeo(),TRAPS), cageMesh=many(cageGeo(),TRAPS);
const shade=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,4,32,32,31);r.addColorStop(0,'rgba(20,14,10,.55)');r.addColorStop(1,'rgba(20,14,10,0)');g.fillStyle=r;g.fillRect(0,0,64,64);
  const m=many(new T.PlaneGeometry(1,1).rotateX(-PI/2),MICE+20,new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6}));m.renderOrder=3;return m})();
const flat=(r0,r1,c)=>{const m=new T.Mesh(new T.RingGeometry(r0,r1,32).rotateX(-PI/2),new T.MeshBasicMaterial({color:c,transparent:true,opacity:.95,depthWrite:false,toneMapped:false}));m.renderOrder=4;m.visible=false;sc.add(m);return m};
const ringMe=flat(.4,.5,0x1f9fff), ringCat=flat(.5,.62,0xff6fa0);
const arrow=new T.Mesh(new T.ConeGeometry(.2,.48,3).rotateX(PI/2).scale(1,.3,1),new T.MeshBasicMaterial({color:0xffd84d,toneMapped:false,transparent:true,depthTest:false}));arrow.renderOrder=8;arrow.visible=false;sc.add(arrow);
const drop=o=>{o.removeFromParent();o.traverse(m=>m.geometry?.dispose())};

// ---- おと
const live=()=>snd.on&&snd.c?.state=='running', lastSfx={};
function sfx(n,i=0){
  if(!live())return;const now=snd.c.currentTime;if(now-(lastSfx[n]??-1)<(n=='yelp'?.07:.045))return;lastSfx[n]=now;const t=(...a)=>snd.tone(...a);
  ({yelp(){const p=.9+R()*.35;t(820*p,1750*p,.07,'sawtooth',.13);t(1750*p,620*p,.2,'sawtooth',.13,.07);t(1700*p,900*p,.2,'triangle',.2,.07)},          // キャイン！
    put(){t(260+(i%8)*45,180,.05,'square',.16);snd.noise(2400,.04,.25)},
    pick(){t(520+i*45,780+i*45,.08,'triangle',.22)},
    toss(){t(380,1150,.16,'triangle',.2);snd.noise(900,.14,.2,0,'bandpass',2600)},
    meow(){t(520,880,.14,'sawtooth',.1);t(880,430,.3,'sawtooth',.1,.14);t(860,440,.3,'triangle',.18,.14)},
    sonic(){t(2300,3300,.2,'sine',.05);t(3300,2300,.2,'sine',.05,.2)},
    steam(){t(1500,2300,.35,'triangle',.12);snd.noise(4500,.4,.3,0,'highpass',6500)}})[n]()}

// ---- あるける ばしょ
let nav=null, inside=[], room=null, rooms=[], exitFlow=null;
const DOORS=[[3.2,-1.3],[9.5,-.5],[13.4,5.9]];
const indoor=(x,y)=>x>.12&&x<12.9&&y>(x>6.3&&x<9.2?-2.6:-2.02)&&y<9.3;
const outside=(x,y)=>y<(x<7.6?-.35:.5)||x>12.95||y>9.3;                                   // えんがわと にわ
const mouseRoom=(x,y)=>x>.3&&x<12.5&&y>(x<7.6?.3:1.2)&&y<9;
function walkable(x,y,z){ // not the toilets, the bath, the closets and the stairs
  if(z>.8)return false;
  if(z<.28&&!indoor(x,y))return y<-2&&y>-7.6&&x>-3&&x<18||x>12.6&&x<18&&y>-7.6&&y<10.5;
  return indoor(x,y)&&!(y>6.38&&x>2.66&&x<3.68||x>5.42&&x<7.3&&y>6.36||x>1.82&&x<2.7&&y>7.95||x>4.42&&x<5.62&&y>5.42&&y<6.36||x<1.9&&y<.95&&y>-.05)}
async function map(){
  const P=yard.userData.solid.map(g=>g.attributes.position.array),all=new Float32Array(P.reduce((s,a)=>s+a.length,0));let n=0;for(const a of P){all.set(a,n);n+=a.length}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(all,3));
  const trees=[...house.active.map(s=>s.tree),new MeshBVH(g),new MeshBVH(new T.PlaneGeometry(60,60).rotateX(-PI/2).translate(6,.03,0))],mat=new T.MeshBasicMaterial({side:T.DoubleSide});
  const solids=trees.map(t=>{t.geometry.boundsTree=t;const m=new T.Mesh(t.geometry,mat);m.updateMatrixWorld();return m});
  nav=await new Nav(solids,walkable).build([[4,3,.57],[6,-1.5,.55]]);
  const f=nav.flow(nav.near(4,3,.57));room=new Uint8Array(nav.low.length);          // room[i]: a mouse may stand on this cell
  nav.low.forEach((k,i)=>{const p=nav.pos(k);if(f.d[i]<65535&&p[2]>.44&&mouseRoom(p[0],p[1])){room[i]=1;if(nav.wide[k])inside.push(p)}});
  // far-apart places in the house; mice wander from one to another, so they use every room
  let c=pick(inside);for(let i=0;i<7;i++){rooms.push(nav.flow(nav.near(...c)));let b=-1;for(const p of inside){const s=nav.slot[nav.near(...p,.15)],d=Math.min(...rooms.map(q=>q.d[s]));if(d<65535&&d>b){b=d;c=p}}}
  const e=DOORS.map(([x,y])=>nav.flow(nav.near(x,y,.5,1.6))),d=new Uint16Array(nav.low.length);for(let i=0;i<d.length;i++)d[i]=Math.min(...e.map(q=>q.d[i]));exitFlow={d}}
const slotOf=e=>{const k=nav.near(e.x,e.y,e.g,.25);return k<0?-1:nav.slot[k]};
// n cells along a distance field: way -1 goes to its start, +1 away from it
function along(f,i,way,n,keepIn){for(let s=0;s<n;s++){let b=-1,bd=f.d[i];const r=R()*8|0;for(let q=0;q<8;q++){const m=nav.next[i*8+(q+r)%8];if(m<0||keepIn&&!room[m]||f.d[m]==65535)continue;if(way<0?f.d[m]<bd:f.d[m]>bd){bd=f.d[m];b=m}}if(b<0)break;i=b}return nav.pos(nav.low[i])}
// one step, sliding along walls. Returns false when there is no way
function slide(e,a,d,ok){for(const b of[0,.5,-.5,1,-1,1.4,-1.4]){const x=e.x+Math.cos(a+b)*d*Math.cos(b*.6),y=e.y+Math.sin(a+b)*d*Math.cos(b*.6);if(ok&&!ok(x,y))continue;const h=nav.height(x,y,e.g);if(h===null||Math.abs(h-e.g)>.36||ok&&h<.44)continue;e.x=x;e.y=y;e.g=h;return true}return false}
let budget=0; // long searches are spread over the frames
function goTo(e,x,y,z){if(budget<=0)return false;budget--;const p=nav.path(nav.near(e.x,e.y,e.g,.6),nav.near(x,y,z));e.path=p&&p.length>1?p:null;e.pi=1;return!!e.path}
const face=(e,a,k)=>e.yaw=turn(e.yaw,a+PI/2,k); // plan angle to three.js turn
function follow(e,v,dt){const q=e.path?.[e.pi];if(!q){e.path=null;return false}const d=hyp(q[0]-e.x,q[1]-e.y),s=v*dt;if(d<Math.max(s,.07)){e.x=q[0];e.y=q[1];e.g=q[2];e.pi++}else{const a=Math.atan2(q[1]-e.y,q[0]-e.x),ox=e.x,oy=e.y;if(!slide(e,a,s)||hyp(e.x-ox,e.y-oy)<s*.2){e.jam=(e.jam||0)+dt;if(e.jam>.4){e.jam=0;e.path=null}}face(e,a,dt*11)}return true}

// ---- せかい
const game={state:'load',time:0,shake:0}, keys={}, stick={x:0,y:0}; let hold=false, L=LEVEL.normal;
let me=null, mice=[], traps=[], baits=[], cats=[], pot=null, gifts=[];
const RUN=0,CAUGHT=1,HELD=2,FLY=3,GONE=4;
const free=()=>mice.filter(m=>m.s==RUN), left=()=>mice.length-game.out;
function person(id){const o=hero(id);sc.add(o.root);return{id,o,x:0,y:0,z:0,g:.57,yaw:0,sp:0,at:-1,t:0,bag:[],slow:0,shoes:0,net:0}}
function clear(){for(const e of[me,pot,...cats])if(e)drop(e.o.root);for(const b of[...baits,...gifts])drop(b.m);me=pot=null;mice=[];traps=[];baits=[];cats=[];gifts=[];for(const m of[...mouseMesh,trapMesh,cageMesh,shade])m.count=0;ringMe.visible=ringCat.visible=arrow.visible=false;fx.clear()}
function newMouse(i){const[x,y,g]=pick(inside);return{i,tough:i<MICE*TOUGH,s:RUN,x,y,g,z:g,yaw:R()*6,a:R()*6,t:R()*9,think:R()*.4,sp:1,v:.75+R()*.5,field:pick(rooms),mode:'roam',hop:0,skip:0,size:.95+R()*.25}}

// ---- ネズミ
const nearest=(e,A)=>{let b=null,bd=1e9;for(const q of A){const d=dist(e,q);if(d<bd){bd=d;b=q}}return b};
function mouseThink(m){
  m.think=.14+R()*.22;const i=slotOf(m);if(i<0){m.a+=2;return}
  let mode='roam',aim=null;
  for(const b of baits){const d=b.flow.d[i];
    if(b.kind=='sonic'){if(d<SONIC.reach){if(m.tough)mode='dance';else{mode='flee';aim=along(b.flow,i,1,5,true)}}}
    else if(mode!='flee'&&d<(b.gold?9999:CHEESE.reach)){mode='lured';if(dist(m,b)<1){if(!m.nib||R()<.3)m.nib=R()*6.3;const r=.35+(m.i%5)*.1;aim=[b.x+Math.cos(m.nib)*r,b.y+Math.sin(m.nib)*r]}else aim=along(b.flow,i,-1,4,true)}}
  if(mode=='roam'||mode=='dance'){if(R()<.03||m.field.d[i]<8)m.field=pick(rooms);if(R()<.6)aim=along(m.field,i,-1,4,true);if(mode=='roam')m.stop=R()<.06?.5+R():0}
  if(mode!='lured'&&dist(m,me)<1&&Math.abs(m.g-me.g)<.3){m.a=to(me,m)+(R()-.5);m.stop=0;mode=mode=='flee'?mode:'scared'}
  else if(aim)m.a=Math.atan2(aim[1]-m.y,aim[0]-m.x)+(R()-.5)*(mode=='roam'?1:.5);else m.a+=(R()-.5)*1.6;
  m.mode=mode}
function mouseRun(m,dt){
  m.t+=dt;m.skip-=dt;m.hop=Math.max(0,m.hop-dt*3);if((m.think-=dt)<0)mouseThink(m);if(m.stop>0){m.stop-=dt;m.sp=0;return}
  const v=L.speed*m.v*({flee:2.1,scared:1.6,lured:1.35,dance:.8}[m.mode]||1)*(1+.05*(game.round-1));m.sp=v;
  if(!slide(m,m.a,v*dt,mouseRoom)){m.a+=PI*(.6+R()*.8);m.field=pick(rooms);m.think=.3}
  m.yaw=turn(m.yaw,m.a+PI/2,dt*12);m.z=m.g;
  if(m.skip<0)for(const t of traps)if(!t.m&&Math.abs(t.x-m.x)<.2&&Math.abs(t.y-m.y)<.2&&t.t>.15){
    if(R()<(m.mode=='lured'?L.lured:L.snap)){t.m=m;t.t=0;m.s=CAUGHT;m.x=t.x;m.y=t.y;m.g=m.z=t.g;m.sp=0;sfx('yelp');if(game.said<game.time){game.said=game.time+.12;fx.say(at3(m,.5),'キャイン！','yelp')}fx.burst(at3(m,.2),4,{c:['#fff','#ffe27a'],speed:2,life:.3,size:.13})}
    else{m.skip=1.6;m.hop=1;m.a+=PI*.5*(R()<.5?1:-1)}break}}                  // ひょいと よけた
function grab(m,who){m.s=HELD;m.who=who;who.bag.push(m);m.t0=game.time}
function fly(m,dt){m.t+=dt;m.vz-=13*dt;m.x+=m.vx*dt;m.y+=m.vy*dt;m.z+=m.vz*dt;if(m.z<0&&m.vz<0){m.s=GONE;fx.burst(V(m.x,.15,-m.y),6,{c:['#d9e8c0','#fff'],speed:1.5,up:1,life:.5,size:.25,grow:1,a:.6})}}

// ---- ワナと どうぐ
function addTrap(x,y,g){const t={x,y,g,t:0,m:null,r:R()*6};traps.push(t);return t}
function putTrap(){
  if(!game.stock){const i=traps.findIndex(t=>!t.m&&dist(t,me)>2);if(i<0)return false;traps.splice(i,1);game.stock++}   // ぜんぶ つかったら いちばん ふるい ワナを つかう
  for(let n=0;n<70;n++){const r=.17*Math.sqrt(n),a=n*2.4+me.yaw,x=me.x+Math.cos(a)*r,y=me.y+Math.sin(a)*r;if(!mouseRoom(x,y))continue;const g=nav.height(x,y,me.g);if(g===null||g<.44||traps.some(t=>Math.abs(t.x-x)<.29&&Math.abs(t.y-y)<.29)||r>.2&&!nav.sees([me.x,me.y,me.g],[x,y,g]))continue;
    addTrap(x,y,g);game.stock--;sfx('put',game.stock);fx.burst(V(x,g+.05,-y),2,{c:'#ffe9b0',speed:1,life:.25,size:.13});hud();return true}
  return false}
function bait(kind,gold){
  if(game.state!='play')return;
  if(!gold){if(!game[kind]){say(kind=='cheese'?'チーズは もう ない':'きかいは もう ない');return}if(outside(me.x,me.y)){say('いえの なかで つかおう');return}game[kind]--}
  const k=nav.near(me.x,me.y,me.g),m=kind=='cheese'?cheese(gold):machine();sc.add(m);m.position.set(me.x,me.g,-me.y);
  baits.push({kind,gold,x:me.x,y:me.y,g:me.g,m,t:0,life:gold?10:kind=='cheese'?CHEESE.life:SONIC.life,flow:nav.flow(k)});snd.play(kind=='cheese'?'jump':'warn');if(!gold)say(kind=='cheese'?'チーズで おびきだせ！':'ちょうおんぱ はっしゃ！');for(const q of mice)q.think=R()*.2;hud()}
function baitStep(dt){for(let i=baits.length;i--;){const b=baits[i];b.t+=dt;const k=clamp(Math.min(b.t*6,(b.life-b.t)*3),.01,1);b.m.scale.setScalar(k*(b.kind=='sonic'?1.3+Math.sin(b.t*40)*.04:b.gold?1.9:1.25));
  if(b.kind=='sonic'&&(b.ring=(b.ring||0)-dt)<0){b.ring=.42;fx.ring(V(b.x,b.g+.25,-b.y),4.2,'#35d0f0',.8);sfx('sonic')}
  if(b.kind=='cheese'){b.m.rotation.y+=dt*(b.gold?2:.5);if(R()<dt*6)fx.burst(V(b.x,b.g+.4,-b.y),1,{c:'#ffe27a',speed:.5,up:.8,life:.8,size:.18})}
  if(b.t>b.life){drop(b.m);baits.splice(i,1)}}}

// ---- ネコ
function addCat(){const n=cats.length,o=cat(n);let p;for(let i=0;i<30;i++){p=pick(inside);const d=hyp(p[0]-me.x,p[1]-me.y);if(d>2&&d<6)break}sc.add(o.root);cats.push({o,x:p[0],y:p[1],g:p[2],z:p[2],yaw:0,sp:0,t:R()*5,love:0,pal:false,bag:[],think:0,rest:0,jump:0})}
function catStep(c,dt,n){
  c.t+=dt;c.jump=Math.max(0,c.jump-dt*3);c.z+=(c.g-c.z)*Math.min(1,dt*14);
  if(!c.pal){c.sp=0;face(c,to(c,me),dt*4);const d=dist(c,me);if(d<1.15){c.love+=dt/.9;if(R()<dt*12)fx.burst(at3(c,.8),1,{c:'#ff6fa0',speed:.5,up:1.2,life:.7,size:.24});if(c.love>=1){c.pal=true;sfx('meow');say('ネコと ともだちに なった！');fx.burst(at3(c,.7),16,{c:['#ff6fa0','#ffc0d4'],speed:2.5,up:1.5,life:.9,size:.26})}}
    else{c.love=Math.max(0,c.love-dt);if((c.call=(c.call??1)-dt)<0){c.call=2.6;fx.say(at3(c,.9),'ニャー','cat');if(d<5)sfx('meow')}}return}
  let want=0;c.rest-=dt;c.think-=dt;
  if(c.prey&&(c.prey.s!=RUN||dist(c,c.prey)>2.8||dist(c,me)>4.5))c.prey=null;
  if(!c.prey&&c.rest<0&&c.bag.length<CATCARRY&&dist(c,me)<3.6){const m=nearest(c,mice.filter(m=>m.s==RUN&&!cats.some(q=>q.prey==m)));if(m&&dist(c,m)<2.3&&nav.sees([c.x,c.y,c.g],[m.x,m.y,m.g]))c.prey=m;else c.rest=.15}
  if(c.prey){const m=c.prey;want=1.3;c.path=null;const a=to(c,m);if(!slide(c,a,4.4*dt)){c.prey=null;c.rest=.4}face(c,a,dt*14);if(dist(c,m)<.38){grab(m,c);c.prey=null;c.rest=L.catrest*(.7+R()*.6);c.jump=1;sfx('yelp');fx.say(at3(c,.8),'ニャッ！','cat')}}
  else{const d=dist(c,me),far=.95+n*.45;if(d>far){if(c.think<0||!c.path){if(goTo(c,me.x,me.y,me.g))c.think=.35;else c.think=.1}if(c.path){follow(c,SPEED*(d>2.5?1.5:1.05),dt);want=1}}else c.path=null}
  c.sp+=(want-c.sp)*Math.min(1,dt*10)}

// ---- やかんロボと アイテム
function potStep(dt){
  const p=pot;p.t+=dt;p.hit-=dt;p.z+=(p.g-p.z)*Math.min(1,dt*14);
  if(!p.path){const q=pick(inside);goTo(p,...q)}else follow(p,p.hit>0?4:2.5,dt);
  if(R()<dt*5)fx.burst(V(p.x,p.z+.95,-p.y),1,{c:'#fff',speed:.3,up:1.2,life:.8,size:.3,grow:1,a:.5});
  if(p.hit<0&&dist(p,me)<.62&&Math.abs(p.g-me.g)<.3){p.hit=3.5;p.path=null;me.slow=3;game.shake=.15;sfx('steam');fx.say(at3(me,1.7),'あちち！ おそくなる〜','warn');fx.burst(at3(p,.8),14,{c:'#fff',speed:2.5,life:.7,size:.45,grow:1,a:.6})}
  if((p.gift-=dt)<0){p.gift=13+R()*7;give(pick(Object.keys(ITEMS).filter(k=>k!=p.last)))}
  for(let i=gifts.length;i--;){const g=gifts[i];g.t+=dt;g.m.rotation.y+=dt*2.5;g.m.position.y=g.g+.15+Math.abs(Math.sin(g.t*3))*.15+Math.max(0,.4-g.t)*2;g.m.visible=g.t<15||(g.t*8|0)%2==0;if(dist(g,me)<.75&&g.t>.3){take(g);drop(g.m);gifts.splice(i,1)}else if(g.t>18){drop(g.m);gifts.splice(i,1)}}}
function give(id){pot.last=id;const m=item(id);m.scale.setScalar(1.5);sc.add(m);m.position.set(pot.x,pot.g,-pot.y);gifts.push({id,m,x:pot.x,y:pot.y,g:pot.g,t:0});snd.play('pop');fx.say(at3(pot,1.2),'ポンッ！','pt')}
function take(g){const I=ITEMS[g.id];snd.play('chest');say(I.name,I.say);fx.burst(at3(me,1),18,{c:['#ffe27a','#fff','#7fe0ff'],speed:3,life:.7,size:.2});
  if(I.life)me[g.id]=I.life;
  if(g.id=='clock')game.t+=15;
  if(g.id=='gold')bait('cheese',true);
  if(g.id=='rain'){let n=0;for(let i=0;i<300&&n<30;i++){const p=pick(inside);if(traps.length>=TRAPS)break;if(traps.some(t=>hyp(t.x-p[0],t.y-p[1])<.32))continue;addTrap(...p);if(game.stock)game.stock--;n++}hud()}}

// ---- じぶん
function mine(dt){
  me.t+=dt;for(const k of['slow','shoes','net'])me[k]=Math.max(0,me[k]-dt);
  let x=(keys.r?1:0)-(keys.l?1:0)+stick.x,y=(keys.f?1:0)-(keys.b?1:0)+stick.y;const m=Math.min(1,hyp(x,y)),out=outside(me.x,me.y);let want=0;
  if(m>.12){const a=Math.atan2(y,x),v=SPEED*(.4+.6*m)*(me.slow>0?.45:1)*(me.shoes>0?1.6:1)*Math.max(.82,1-me.bag.length*.012);if(slide(me,a,v*dt))want=m;face(me,a,dt*14);if(me.shoes>0&&R()<dt*20)fx.burst(at3(me,.1),1,{c:['#ff9a3a','#ffe27a'],speed:.6,life:.35,size:.25})}
  me.sp+=(want-me.sp)*Math.min(1,dt*12);me.z+=(me.g-me.z)*Math.min(1,dt*14);
  // つかまった ネズミを ひろう
  const full=()=>me.bag.length>=L.carry&&me.net<=0;
  for(let i=traps.length;i--;){const t=traps[i];t.t+=dt;if(!t.m||t.t<.25||dist(t,me)>.72)continue;if(full()){if(!(me.told>game.time)){me.told=game.time+4;say('いっぱい！ そとへ なげよう')}break}sfx('pick',me.bag.length);grab(t.m,me);traps.splice(i,1);game.stock=Math.min(TRAPS,game.stock+1);hud()}
  if(me.net>0)for(const q of mice)if(q.s==RUN&&dist(q,me)<1.25){grab(q,me);sfx('yelp');fx.burst(at3(q,.2),3,{c:'#9fd8ff',speed:2,life:.3,size:.15});hud()}
  // なげる / ワナを おく
  me.cool=(me.cool||0)-dt;if(me.at>=0&&(me.at+=dt/.3)>=1)me.at=-1;
  if(out!=me.out){me.out=out;hud()}
  const load=bags();if(hold&&load&&out)me.tossing=true;if(!load||!out)me.tossing=false;
  if(me.tossing&&me.cool<0){me.cool=.055;toss()}
  else if(hold&&!load&&!me.tossing&&me.cool<0){me.cool=.065;if(out){if(!(me.told>game.time)){me.told=game.time+3;say('ワナは いえの なかに おこう')}}else putTrap()}
  else if(hold&&load&&!out&&me.cool<0){me.cool=.065;putTrap()}}
const bags=()=>me.bag.length+cats.reduce((s,c)=>s+c.bag.length,0);
function toss(){
  const from=me.bag.length?me:cats.find(c=>c.bag.length),m=from.bag.pop(),a=(me.x>12.95?0:me.y>9.3?PI/2:-PI/2)+(R()-.5)*.9,v=7+R()*3;
  Object.assign(m,{s:FLY,who:null,x:me.x,y:me.y,z:me.z+1.5,vx:Math.cos(a)*v,vy:Math.sin(a)*v,vz:5+R()*2.5});face(me,a,1);me.at=0;game.out++;sfx('toss');if(game.out%4==0)fx.say(at3(me,1.9),'ぽーい！','pt');hud();
  if(!left())finish(true)}

// ---- 1かいずつ
function start(){
  clear();for(const k in keys)keys[k]=0;stick.x=stick.y=0;hold=false;L=save.easy?LEVEL.easy:LEVEL.normal;
  me=person(save.hero);[me.x,me.y,me.g]=nav.pos(nav.near(4.4,3,.57));me.z=me.g;
  mice=Array.from({length:MICE},(_,i)=>newMouse(i));
  pot={o:kettle(),t:0,hit:0,gift:9,yaw:0};[pot.x,pot.y,pot.g]=inside.reduce((a,b)=>hyp(b[0]-me.x,b[1]-me.y)>hyp(a[0]-me.x,a[1]-me.y)?b:a);pot.z=pot.g;sc.add(pot.o.root);
  Object.assign(game,{round:0,out:0,stock:TRAPS,cheese:0,sonic:0,said:0,used:0,shake:0});round()}
function round(){
  game.round++;game.cheese+=CHEESE.give;game.sonic+=SONIC.give;if(CATROUND.includes(game.round))addCat();
  for(const k in keys)keys[k]=0;hold=false;Object.assign(game,{state:'ready',t:L.time,count:3,warned:false});look(1);show('play');hud();say(`${game.round}かいめ`,game.round==1?'ワナを ババババッと おこう！':`のこり ${left()}ひき`)}
function step(dt){
  game.time+=dt;budget=3;
  for(const m of mice){if(m.s==RUN)mouseRun(m,dt);else if(m.s==FLY)fly(m,dt);else m.t+=dt}
  if(game.state=='ready'){game.count-=dt;if(game.count<=0){game.state='play';say('スタート！');snd.play('wave')}return}
  if(game.state!='play')return;
  game.t-=dt;game.used+=dt;mine(dt);if(game.state!='play')return;cats.forEach((c,i)=>catStep(c,dt,i));potStep(dt);baitStep(dt);
  if(game.t<10&&!game.warned){game.warned=true;say('あと 10びょう！');snd.play('warn')}
  if(game.t<=0){game.t=0;finish(false)}}
function finish(win){
  game.state='end';hold=false;say(win?'ぜんぶ でた！':'そこまで！');snd.play(win?'chest':'down');const last=game.round>=ROUNDS;
  if(win&&(!save.best||game.used<save.best)){save.best=Math.round(game.used);keep()}
  const id=game.id=(game.id||0)+1;setTimeout(()=>{if(game.state=='end'&&game.id==id)result(win,last)},1600)}
function result(win,last){
  game.state='result';const n=left(),sec=Math.round(game.used);
  $('rhead').textContent=win?'だいせいこう！':last?'ネズミの かち…':`${game.round}かいめ おわり`;
  $('rnum').innerHTML=win?`<b>${MICE}</b><span>ぴき ぜんぶ そとに だした！</span>`:`<small>のこり</small><b>${n}</b><span>ひき</span>`;
  $('rsay').textContent=win?`${game.round}かいめで クリア。 かかった じかん ${sec}びょう`:last?`${game.out}ひき そとに だしたよ。もういちど！`:CATROUND.includes(game.round+1)?'つぎの かいは あたらしい ネコが くるよ':'チーズと ちょうおんぱの きかいを もらった！';
  $('rbar').innerHTML=Array.from({length:ROUNDS},(_,i)=>`<i class="${i<game.round?'on':''}"></i>`).join('');
  const end=win||last;$('next').textContent=end?'もういちど':`${game.round+1}かいめへ`;$('next').onclick=()=>{snd.start();snd.play('click');end?start():round()};show('result')}

// ---- え
const M=new T.Matrix4(), Q=new T.Quaternion(), E=new T.Euler(0,0,0,'YXZ'), P1=V(), S1=V(), goal=V(); let W=1,H=1,ratio=Math.min(devicePixelRatio,TOUCH?1.75:2);
const inGame=s=>/ready|play|pause|end|result/.test(s);
function look(k){
  const s=game.state,port=W/H<.8;let p,t;cut.constant=99;
  if(me&&inGame(s)){const d=clamp(3.1/(.384*W/H),8.5,16);cut.constant=1.75;t=V(me.x,.8,-me.y-(port?-.3:.1));p=t.clone().add(V(0,Math.sin(1.08)*d,Math.cos(1.08)*d))}
  else if(s=='hero'){t=V(6.4,port?-1:.6,6);p=V(6.4,port?.5:1.5,6+(port?8.2:4.6));if(!port)t.x=p.x=7.5}
  else{const a=Math.sin(game.time*.12)*.3-.1,d=port?21:13;t=V(6.3,port?1.2:1.4,-2);p=V(6.3+Math.sin(a)*d,port?7.5:4.5,-2+Math.cos(a)*d)}
  if(k>=1||goal.s!=s&&!inGame(s)){cam.position.copy(p);goal.copy(t)}else{cam.position.lerp(p,k);goal.lerp(t,k)}goal.s=s;
  cam.lookAt(goal);if(game.shake>0){cam.position.x+=(R()-.5)*game.shake;cam.position.y+=(R()-.5)*game.shake}
  rd.toneMappingExposure=1.25}
function put(mesh,x,y,z,rx,ry,rz,s){mesh.setMatrixAt(mesh.count++,M.compose(P1.set(x,y,z),Q.setFromEuler(E.set(rx,ry,rz)),S1.setScalar(s)))}
function draw(dt){
  const all=[...mouseMesh,trapMesh,cageMesh,shade];for(const m of all)m.count=0;const spot=(x,g,y,s)=>{if(shade.count<MICE+20)put(shade,x,g+.02,-y,0,0,0,s)};
  for(const m of mice){if(m.s==GONE)continue;const mesh=mouseMesh[m.tough?1:0],s=m.size*1.25;
    if(m.s==RUN){const f=m.t*22,h=m.sp>0?Math.abs(Math.sin(f))*.05:0,d=m.mode=='dance'?Math.sin(m.t*14)*.35:0;put(mesh,m.x,m.z+h+Math.sin(m.hop*PI)*.35+Math.abs(d)*.2,-m.y,m.sp>0?Math.sin(f)*.1:0,m.yaw+(m.sp>0?Math.sin(f*.5)*.14:0),d,s);spot(m.x,m.g,m.y,.5)}
    else if(m.s==CAUGHT)put(mesh,m.x,m.z+.04,-m.y,0,m.yaw+Math.sin(m.t*16)*.25,Math.sin(m.t*23)*.12,s*.85);
    else if(m.s==FLY)put(mesh,m.x,m.z,-m.y,m.t*9,m.yaw,m.t*5,s*1.15)}
  // もっている ネズミは つみあげる
  for(const e of[me,...cats])if(e)e.bag.forEach((m,i)=>{const c=e!=me,row=c?i:i%14,col=c?0:i/14|0,w=Math.sin(game.time*5+i*.35)*.012*i*(.5+e.sp),k=Math.min(1,(game.time-m.t0)*6),hy=(c?.5:1.45)+row*.13,a=col*2.1;
    put(mouseMesh[m.tough?1:0],e.x+w+(col?Math.cos(a)*.35:0),e.z+hy*k,-e.y+(col?Math.sin(a)*.35:0),0,e.yaw+(i%2?1.2:-1.2)+i,0,m.size*(c?.62:.72))});
  for(const t of traps){const k=Math.min(1,t.t*9+.3);put(trapMesh,t.x,t.g+.01,-t.y,0,t.r,0,k);if(t.m)put(cageMesh,t.x,t.g+.02,-t.y,0,t.r,0,Math.min(1,t.t*9)*1.15)}
  if(me){const r=me.o.root;r.position.set(me.x,me.z??0,-me.y);r.rotation.y=me.yaw;poseHero(me.o,me.t,me.sp,false,me.at>=0?'throw':null,me.at,0,dt);if(me.bag.length&&me.at<0)for(const q of[0,1]){me.o.arm[q].rotation.set(-2.9,0,q?-.2:.2);me.o.fore[q].rotation.x=-.2}if(me.slow>0)me.o.hip.rotation.z=Math.sin(me.t*12)*.12;else me.o.hip.rotation.z=0;spot(me.x,me.g,me.y,1)}
  for(const c of cats){c.o.root.position.set(c.x,c.z+Math.sin(c.jump*PI)*.3,-c.y);c.o.root.rotation.y=c.yaw;poseCat(c.o,c.t,c.sp,c.sp<.08,c.jump>0);spot(c.x,c.g,c.y,.8)}
  if(pot){pot.o.root.position.set(pot.x,pot.z,-pot.y);pot.o.root.rotation.y=pot.yaw;poseKettle(pot.o,pot.t,pot.hold?.3:1);spot(pot.x,pot.g,pot.y,.9)}
  for(const m of all)m.instanceMatrix.needsUpdate=true;
  const on=me&&/ready|play/.test(game.state),stray=cats.find(c=>!c.pal);ringMe.visible=!!on;ringCat.visible=!!(on&&stray);arrow.visible=false;
  if(stray)ringCat.position.copy(at3(stray,.05)).setY(stray.g+.05),ringCat.scale.setScalar(1+Math.sin(game.time*5)*.1);
  if(on){ringMe.position.set(me.x,me.g+.05,-me.y);const a=guide();if(a!==null){arrow.visible=true;arrow.position.set(me.x+Math.cos(a)*.95,me.z+.25,-me.y-Math.sin(a)*.95);arrow.rotation.y=a+PI/2}}}
// きいろい やじるし: いっぱいなら 出口、そうでなければ つかまった ネズミ、のこりが すくなければ にげている ネズミ
function guide(){
  const load=bags(),c=me.bag.length<L.carry?nearest(me,traps.filter(t=>t.m)):null;
  if(load&&!c||me.bag.length>=L.carry){if(me.out)return null;const i=slotOf(me);if(i<0||exitFlow.d[i]==65535)return null;const p=along(exitFlow,i,-1,12);return Math.atan2(p[1]-me.y,p[0]-me.x)}
  if(c)return dist(c,me)>1.5?to(me,c):null;
  const f=free();if(f.length<25){const m=nearest(me,f);if(m&&dist(m,me)>1.5)return to(me,m)}return null}
function size(){W=innerWidth;H=innerHeight;rd.setPixelRatio(ratio);rd.setSize(W,H,false);cam.aspect=W/H;cam.updateProjectionMatrix();fx.dpr=ratio;look(1)} addEventListener('resize',size);
let last=0,slowT=0,slowN=0;
function frame(now){
  requestAnimationFrame(frame);const raw=(now-last)/1000;last=now;const dt=Math.min(.05,raw);if(document.hidden)return;
  // a slow phone gets fewer pixels
  if(game.state=='play'){slowT+=raw;if(++slowN==90){if(slowT/90>.03&&ratio>1){ratio=Math.max(1,ratio-.3);size()}slowT=slowN=0}}
  if(game.state!='pause'){if(/ready|play|end/.test(game.state)){step(dt);clock()}else{game.time+=dt;stage(dt)}game.shake=Math.max(0,game.shake-dt*.7);draw(dt)}
  look(Math.min(1,dt*7));fx.update(game.state=='pause'?0:dt,cam,W,H,(x,z)=>indoor(x,-z)?.57:0);if(snd.c&&game.state!='pause')snd.music(game.state=='play');rd.render(sc,cam)}

// ---- がめん
function stage(dt){ // タイトルでは ネズミの ぎょうれつと、おいかける ネコ
  if(game.state=='title'){for(const m of mice){m.t+=dt;m.x+=dt*1.5;if(m.x>17)m.x-=21}for(const c of cats){c.t+=dt;c.x+=dt*1.5;if(c.x>17)c.x-=21}if(pot){pot.t+=dt;pot.x+=dt*1.5;if(pot.x>17)pot.x-=21}}
  if(game.state=='hero'){me.t+=dt;me.yaw=Math.sin(game.time*.7)*.4}
  if(game.state=='result'&&!left()&&R()<dt*9)fx.burst(V(me.x+(R()-.5)*5,me.z+3,-me.y+(R()-.5)*4),6,{c:['#ffe27a','#ff7aa8','#7fe0ff','#9fef8a'],speed:1.5,g:3,life:1.6,size:.2,drag:.6})}
function show(s){for(const e of document.querySelectorAll('[data-screen]'))e.hidden=e.dataset.screen!=s;if(/title|hero/.test(s))game.state=s}
function title(){clear();mice=Array.from({length:40},(_,i)=>({i,tough:i%3==0,s:RUN,x:-3+(i%20)*.72+R()*.3,y:-3.9-(i/20|0)*.6-R()*.3,g:0,z:0,yaw:PI/2,t:R()*9,sp:1,hop:0,size:1.25}));
  const o=cat(0);sc.add(o.root);o.root.scale.setScalar(1.3);cats=[{o,x:-4,y:-4.3,g:0,z:0,yaw:PI/2,sp:1,t:0,jump:0,bag:[],pal:true}];pot={o:kettle(),x:13,y:-4.2,g:0,z:0,yaw:PI/2,t:0};sc.add(pot.o.root);
  $('tbest').textContent=save.best?`いちばん はやい きろく ${save.best}びょう`:'';show('title')}
const thumbs={};
function pictures(){const c=document.createElement('canvas'),r=new T.WebGLRenderer({canvas:c,alpha:true,antialias:true,preserveDrawingBuffer:true});r.setSize(160,160,false);r.toneMapping=T.AgXToneMapping;r.toneMappingExposure=1.25;const s=new T.Scene(),q=new T.PerspectiveCamera(26,1,.1,60),l=new T.DirectionalLight(0xfff4e0,3.4);l.position.set(1.5,2.5,3);s.add(l,new T.HemisphereLight(0xffffff,0xb8a888,2.4));
  const snap=(k,o,a,zoom,top)=>{s.add(o);o.rotation.y=a;o.updateMatrixWorld(true);const b=new T.Box3().setFromObject(o),m=b.getCenter(V()),z=b.getSize(V()),h=Math.max(z.x,z.y,z.z*.8)*.5/zoom;if(top)m.y=b.max.y-h*.95;q.position.set(m.x,m.y+h*.9,m.z+h/Math.tan(13*PI/180)+z.z*.3);q.lookAt(m);r.render(s,q);thumbs[k]=c.toDataURL();drop(o)};
  for(const h of HEROES){const o=hero(h.id);poseHero(o,0,0,false,null,-1,0,1);snap(h.id,o.root,.35,1.75,true)}
  const one=g=>{const o=new T.Group();o.add(new T.Mesh(g,TOON));return o};
  snap('trap',one(trapGeo()),.5,1.05);snap('mouse',one(mouseGeo(false)),.6,1.1);snap('cheese',cheese(),.5,1.1);snap('sonic',machine(),.4,1.1);
  for(const k of['shoes','net']){const o=item(k);drop(o.children[1]);o.remove(o.children[1]);snap(k,o,.4,1.1)}
  r.dispose();r.forceContextLoss?.();
  for(const e of document.querySelectorAll('[data-pic]'))e.style.backgroundImage=`url(${thumbs[e.dataset.pic]})`}
function chooseHero(){const line=()=>{clear();me=person(save.hero);Object.assign(me,{x:innerWidth/innerHeight>=.8?6.1:6.4,y:-6,g:0,z:0})};line();
  $('heroes').innerHTML=HEROES.map(h=>`<button data-h="${h.id}" aria-label="${h.name}"><img src="${thumbs[h.id]}" alt=""></button>`).join('');
  const f=()=>{$('hname').textContent=HEROES.find(h=>h.id==save.hero).name;for(const b of $('heroes').children)b.setAttribute('aria-pressed',b.dataset.h==save.hero)};
  for(const b of $('heroes').children)b.onclick=()=>{save.hero=b.dataset.h;keep();snd.play('click');line();f()};$('easy').checked=save.easy;f();show('hero')}

// ---- あそんでいる ときの ひょうじ
let sayId=0;function say(a,b=''){const e=$('ban');e.innerHTML='';e.append(a);if(b){const s=document.createElement('small');s.textContent=b;e.append(s)}e.classList.remove('on');void e.offsetWidth;e.classList.add('on');sayId++}
let mainPic='';
function hud(){
  if(!me)return;$('left').textContent=left();$('round').textContent=`${game.round} / ${ROUNDS}かい`;
  const load=bags(),go=load&&me.out;$('ba').classList.toggle('toss',!!go);const pic=go?'mouse':'trap';if(mainPic!=pic){mainPic=pic;$('ba').style.backgroundImage=`url(${thumbs[pic]})`}
  $('wn').textContent=go?`なげる ${load}`:`ワナ ${game.stock}`;$('cn').textContent=`チーズ ${game.cheese}`;$('sn').textContent=`ちょうおんぱ ${game.sonic}`;$('bc').classList.toggle('no',!game.cheese);$('bs').classList.toggle('no',!game.sonic)}
let shown='';
function clock(){const s=Math.ceil(game.t),load=bags(),k=[s,load,Math.ceil(me.shoes),Math.ceil(me.net),me.slow>0].join();if(k==shown)return;shown=k;hud();$('time').textContent=s;$('time').classList.toggle('hot',s<=10);
  $('bag').textContent=load?`もってる ${load}`:'';$('bag').classList.toggle('full',me.bag.length>=L.carry);
  $('pw').innerHTML=['shoes','net'].filter(q=>me[q]>0).map(q=>`<i style="background-image:url(${thumbs[q]})">${Math.ceil(me[q])}</i>`).join('')+(me.slow>0?'<i class="slow">のろのろ</i>':'')}
function pause(on){if(on&&/ready|play/.test(game.state)){game.was=game.state;game.state='pause';hold=false;$('pause').hidden=false}else if(!on&&game.state=='pause'){game.state=game.was;$('pause').hidden=true}}

// ---- ゆびと キーボード
{const s=$('stick'),k=$('knob'),area=$('hud'),r=52;let id=null,o=null;
  const rest=()=>{id=null;stick.x=stick.y=0;k.style.transform='';s.style.left=s.style.top=''};
  area.addEventListener('pointerdown',e=>{if(e.target.closest('button')||id!==null||e.clientX>innerWidth*.62)return;id=e.pointerId;o=[e.clientX,e.clientY];s.style.left=o[0]+'px';s.style.top=o[1]+'px';try{area.setPointerCapture(id)}catch{}});
  area.addEventListener('pointermove',e=>{if(e.pointerId!==id)return;let x=(e.clientX-o[0])/r,y=(e.clientY-o[1])/r;const m=hyp(x,y);if(m>1){x/=m;y/=m}stick.x=x;stick.y=-y;k.style.transform=`translate(${x*r}px,${y*r}px)`});
  for(const n of['pointerup','pointercancel','lostpointercapture'])area.addEventListener(n,e=>{if(e.pointerId===id)rest()});
  const b=$('ba');b.addEventListener('pointerdown',e=>{e.preventDefault();hold=true;b.classList.add('dn');try{b.setPointerCapture(e.pointerId)}catch{}});for(const n of['pointerup','pointercancel','lostpointercapture'])b.addEventListener(n,()=>{hold=false;b.classList.remove('dn')});
  for(const[i,q]of[['bc','cheese'],['bs','sonic']])$(i).addEventListener('pointerdown',e=>{e.preventDefault();bait(q)});
  const K={ArrowUp:'f',KeyW:'f',ArrowDown:'b',KeyS:'b',ArrowLeft:'l',KeyA:'l',ArrowRight:'r',KeyD:'r'};
  addEventListener('keydown',e=>{if(!/ready|play|pause/.test(game.state))return;if(K[e.code])keys[K[e.code]]=1;else if(e.code=='Space')hold=game.state!='pause';else if(e.code=='KeyC'||e.code=='KeyX'){if(!e.repeat)bait(e.code=='KeyC'?'cheese':'sonic')}else if(e.code=='Escape')pause(game.state!='pause');else return;if(!(game.state=='pause'&&e.code=='Space'))e.preventDefault()});
  addEventListener('keyup',e=>{if(K[e.code])keys[K[e.code]]=0;if(e.code=='Space')hold=false});
  addEventListener('blur',()=>{for(const q in keys)keys[q]=0;hold=false});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause(true)});document.addEventListener('touchmove',e=>e.preventDefault(),{passive:false});document.addEventListener('contextmenu',e=>e.preventDefault());document.addEventListener('gesturestart',e=>e.preventDefault())}
const tap=(id,f)=>$(id).onclick=()=>{snd.start();snd.play('click');f()};
tap('go',chooseHero);tap('hback',title);tap('hgo',start);tap('home',title);tap('pz',()=>pause(true));tap('pgo',()=>pause(false));tap('pend',()=>{$('pause').hidden=true;title()});
$('easy').onchange=e=>{save.easy=e.target.checked;keep()};
for(const b of document.querySelectorAll('.snd'))b.onclick=()=>{snd.start();snd.mute(snd.on);for(const q of document.querySelectorAll('.snd')){q.textContent=snd.on?'おと あり':'おと なし';q.setAttribute('aria-pressed',snd.on)}};
addEventListener('pointerdown',()=>snd.start(),{capture:true});

// ---- はじまり
(async()=>{try{
  size();await house.load(p=>$('ldb').style.width=p*80+'%');
  for(const q of house.parts){const m=q.mesh.material;patch(m,m.toneMapped===false?'glow':'');m.clippingPlanes=[cut];m.needsUpdate=true}
  $('ldt').textContent='ネズミが あつまっています';await map();$('ldb').style.width='92%';await new Promise(r=>setTimeout(r));pictures();$('ldb').style.width='100%';
  title();last=performance.now();requestAnimationFrame(frame);
  if(location.hash=='#test')window.test={game,save,step,start,round,give,bait,stick,nav,exitFlow,slotOf,along,draw,look,get me(){return me},get mice(){return mice},get traps(){return traps},get cats(){return cats},get pot(){return pot},get gifts(){return gifts},set hold(v){hold=v},bags,rooms,inside,rd,finish};
}catch(e){console.error(e);$('ldt').textContent='よみこめませんでした。ページを ひらきなおしてね。'}})();

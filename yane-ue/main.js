// 屋根上ゲーム。やねの 上で おにごっこ。1いから 30いまでの じゅんばんを のぼって、10かい 1いに なったら かち。
// 家と庭は ../house-3d/ のモデル、キャラクターと音は ../ouchi-guard/ のものを使う。
// 人の座標は間取り図と同じで x が東、y が北、z が高さ(m)。three.js では (x, z, -y)。
import * as T from 'three';
import {acceleratedRaycast} from 'three-mesh-bvh';
import {House} from '../ouchi-guard/house.js';
import {HEROES,poseHero,poseMonster} from '../ouchi-guard/actors.js';
import {FX,Sound} from '../ouchi-guard/fx.js';
import {garden} from '../house-3d/garden.js';
import {U,patch,skyMaterial,setSky} from '../house-3d/life-light.js';
import {PEOPLE,person,oni,crown,balloon,star} from './people.js';

// ---- つよさの 数字
const TIME=45, GOAL=10, FRIENDS=18, ONI=4, STARS=5;          // 1かいの秒数、かちに いる 1いの回数、なかまの数、おにの数、いちどに 出る ほし
const SPEED=3.6, RIVAL=[2.75,3.45];                          // じぶんの はやさ、なかまの はやさ(30い → 1い)
const ONISPEED=[2.9,.05], EASYONI=2.35;                      // おにの はやさ。1いに なるたびに 2つめの数だけ はやくなる
const HEARTS=2, EASYHEARTS=3;                                // じぶんだけ タッチされても だいじょうぶな ハート
const STARPT=5, FALLPT=3;                                    // ほしの てん、おちたときに へる てん
const UP=[14,11,9,7,6,5,4,4,3,3,2,2,1,1,0,0,0,0,0];          // その回の じゅんい(1いから)ごとに、なんにん ぬけるか
const KEEP=4, EASYKEEP=8;                                    // おうさまは その回で ここまでなら 1いの まま
const EASYRIVAL=.88, EASYSTAR=3;                             // やさしい モードの なかまの はやさと、なかまが とった ほしの てん
const G=16, JUMP=8.5;                                        // じゅうりょくと ジャンプ(2.2mくらい)

const $=i=>document.getElementById(i), PI=Math.PI, R=Math.random, clamp=T.MathUtils.clamp, hyp=Math.hypot, V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), at3=(p,h=0)=>V(p.x,p.z+h,-p.y);
const ang=a=>Math.atan2(Math.sin(a),Math.cos(a)), turn=(a,b,k)=>a+ang(b-a)*Math.min(1,k), dist=(a,b)=>hyp(a.x-b.x,a.y-b.y), pick=a=>a[R()*a.length|0];
T.DefaultLoadingManager.setURLModifier(u=>u.startsWith('tex/')?'../house-3d/'+u:u); // garden.js names its textures from its own page
T.Mesh.prototype.raycast=acceleratedRaycast;
document.body.classList.toggle('touch',matchMedia('(pointer:coarse)').matches);

// ---- のこしておく きろく。order は 1いから 30いまでの 人(0 は じぶん)
const KEY='yane-ue', START=()=>[...Array.from({length:29},(_,i)=>i+1).sort(()=>R()-.5),0], save={hero:'ken',wins:0,clears:0,easy:false,order:START()};
try{const s=JSON.parse(localStorage.getItem(KEY)||'{}');for(const k in save)if(typeof s[k]==typeof save[k])save[k]=s[k]}catch{}
if(!HEROES.some(h=>h.id==save.hero))save.hero='ken'; save.wins=clamp(save.wins|0,0,GOAL-1); save.clears|=0;
if(!Array.isArray(save.order)||save.order.length!=30||new Set(save.order).size!=30||save.order.some(i=>!Number.isInteger(i)||i<0||i>29))save.order=START();
const keep=()=>{try{localStorage.setItem(KEY,JSON.stringify(save))}catch{}}, myPos=()=>save.order.indexOf(0);
const look0=i=>i?[PEOPLE[i].kind,PEOPLE[i].hue==0&&PEOPLE[i].kind==save.hero?3:PEOPLE[i].hue]:[save.hero,0], nameOf=i=>i?PEOPLE[i].name:'きみ';

// ---- ぶたい
const rd=new T.WebGLRenderer({canvas:$('cv'),antialias:devicePixelRatio<2,powerPreference:'high-performance'});
rd.toneMapping=T.AgXToneMapping; rd.toneMappingExposure=1.25;
const sc=new T.Scene(), cam=new T.PerspectiveCamera(42,1,.1,900);
sc.add(new T.Mesh(new T.SphereGeometry(600,32,16),skyMaterial()),new T.HemisphereLight(0xfff6e8,0xb0a890,1.6));
{const l=new T.DirectionalLight(0xfff6e4,2.1);l.position.set(4,8,-5);sc.add(l)}
U.uOn.value=1; setSky(25,[.35,.35,.3,0]); sc.add(garden());
{const t=new T.TextureLoader().load('tex/lawn.jpg');t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(40,40);t.colorSpace=T.SRGBColorSpace;sc.add(new T.Mesh(new T.PlaneGeometry(130,130).rotateX(-PI/2).translate(6,-.03,0),patch(new T.MeshBasicMaterial({map:t}))))}
const house=new House(sc), fx=new FX(sc,$('nums')), snd=new Sound();
const M=new T.Matrix4(), Q=new T.Quaternion();
const shade=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,4,32,32,31);r.addColorStop(0,'rgba(0,0,0,.75)');r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,64,64);const m=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-PI/2),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-8,polygonOffsetUnits:-8}),40);m.frustumCulled=false;m.renderOrder=3;sc.add(m);return m})();
const flat=(c,o=1)=>new T.MeshBasicMaterial({color:c,transparent:true,opacity:o,depthTest:false,depthWrite:false,toneMapped:false});
const ringMe=new T.Mesh(new T.RingGeometry(.36,.46,32).rotateX(-PI/2),flat(0x35d0ff)), tip=new T.Mesh(new T.ConeGeometry(.14,.26,4).rotateX(PI),flat(0x35d0ff)), arrow=new T.Mesh(new T.ConeGeometry(.17,.42,3).rotateX(PI/2).scale(1,.3,1),flat(0xff3a24));
for(const m of[ringMe,tip,arrow]){m.renderOrder=8;m.visible=false;sc.add(m)}
const drop=o=>{o.removeFromParent();o.traverse(m=>{if(!m.userData.keep)m.geometry?.dispose()})};

// ---- やねの 高さの 地図。0.125m ごとに、上から 見た やねの 高さ。0 は やねの そと
const ST=.125, X0=-1.5, Y0=-1.5, NX=136, NY=96, H=new Float32Array(NX*NY);
const C=.25, CX=NX/2, CY=NY/2, cell=new Float32Array(CX*CY), cells=[]; // かしこく うごくための あらい 地図
const height=(x,y)=>{const i=Math.round((x-X0)/ST),j=Math.round((y-Y0)/ST);return i<0||j<0||i>=NX||j>=NY?0:H[j*NX+i]};
const cx=x=>clamp(Math.floor((x-X0)/C),0,CX-1), cellAt=(x,y)=>clamp(Math.floor((y-Y0)/C),0,CY-1)*CX+cx(x), cpos=k=>[X0+(k%CX+.5)*C,Y0+((k/CX|0)+.5)*C];
function survey(){
  const o=V(),d=V(0,-1,0);
  for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){const x=X0+i*ST,y=Y0+j*ST;if(y<.1)continue;o.set(x+.003,12,-y-.003);const h=house.ray(o,d,10),z=h===null?0:12-h;H[j*NX+i]=z>2.7?z:0}
  for(let k=0;k<CX*CY;k++){const[x,y]=cpos(k);let ok=height(x,y)>0;for(const[a,b]of[[.3,0],[-.3,0],[0,.3],[0,-.3]])if(!height(x+a,y+b))ok=false;cell[k]=ok?height(x,y):0}
  // only the part that can be reached from the big low roof
  const far=flow(cellAt(10,5));for(let k=0;k<cell.length;k++)if(far[k]<1e6)cells.push(k);else cell[k]=0}
// way to a place from everywhere: steps cost 1, a jump up costs 6, jumping down is easy
const NB=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.4],[1,-1,1.4],[-1,1,1.4],[-1,-1,1.4]], STEP=.42, LEAP=2.05;
function flow(goal,out=new Float32Array(CX*CY)){
  out.fill(1e9);if(!cell[goal])return out;out[goal]=0;let q=[goal];
  while(q.length){const nx=[];for(const k of q){const i=k%CX,j=k/CX|0;for(const[a,b,w]of NB){const x=i+a,y=j+b;if(x<0||y<0||x>=CX||y>=CY)continue;const n=y*CX+x;if(!cell[n])continue;const up=cell[k]-cell[n];if(up>LEAP)continue;const c=out[k]+w+(up>STEP?6:0);if(c<out[n]-.01){out[n]=c;nx.push(n)}}}q=nx}
  return out}

// ---- 人と おに
let kids=[], onis=[], stars=[], me=null, starWait=0; const game={state:'load',t:TIME,count:3,time:0,shake:0,rate:1,end:0}, stick={x:0,y:0}, keys={};
function join(id,x,y){const[k,h]=look0(id),o=person(k,h);sc.add(o.root);const pos=save.order.indexOf(id),skill=1-pos/29,e={id,o,skill,x,y,z:height(x,y),g:height(x,y),vz:0,air:false,yaw:R()*6,sp:0,pts:0,t:R()*9,out:0,rest:0,think:R()*.3,a:0,go:0,hearts:id?1:save.easy?EASYHEARTS:HEARTS,spd:id?(RIVAL[0]+(RIVAL[1]-RIVAL[0])*skill)*(save.easy?EASYRIVAL:1):SPEED,bounce:0};if(pos==0){const c=crown();c.position.y=k=='mage'?.62:k=='robo'?.42:.44;o.head.add(c)}kids.push(e);return e}
function clear(){for(const e of[...kids,...onis])drop(e.o.root);for(const s of stars)sc.remove(s.m);kids=[];onis=[];stars=[];me=null;fx.clear()}
const alive=()=>kids.filter(e=>!e.out);
// move on the roof. Returns false at a wall. Everybody stops at the edge; only a jump can go over it, and "timid" jumps cannot
function move(e,vx,vy,dt,timid){
  const go=(dx,dy)=>{const x=e.x+dx,y=e.y+dy,h=height(x,y);if(!h&&(timid||!e.air))return false;if(h>e.z+(e.air?.3:STEP))return false;e.x=x;e.y=y;return true};
  const ok=go(vx*dt,vy*dt)||go(vx*dt,0)|go(0,vy*dt);
  const h=height(e.x,e.y);
  if(!e.air&&(!h||h<e.z-.4)){e.air=true;e.vz=0}
  if(e.air){e.vz-=G*dt;e.z+=e.vz*dt;if(h&&e.z<=h&&e.vz<0){e.z=h;e.air=false;if(e==me)fx.dust(at3(e,.05),5,.4)}else if(!h&&e.z<1)fall(e)}else e.z=h;
  if(h)e.g=h;return ok}
function jump(e,v=JUMP){if(e.air||e.rest>0||e.bounce)return false;e.air=true;e.vz=v;e.rest=.25;if(e==me)snd.play('jump');return true}
// おちても トランポリンで ぽーんと やねに もどる
function fall(e){let b=null,bd=1e9;for(const k of cells){const[x,y]=cpos(k),d=hyp(x-e.x,y-e.y)+(onis.some(o=>hyp(o.x-x,o.y-y)<2.2)?6:0);if(d<bd&&d>.5){bd=d;b=[x,y,cell[k]]}}
  e.bounce={t:0,a:[e.x,e.y,.4],b};e.air=false;e.vz=0;fx.ring(V(e.x,.4,-e.y),1.3,'#7fe0ff');if(!e.oni){e.pts=Math.max(0,e.pts-FALLPT);if(e==me){snd.play('throw');fx.say(at3(e,1.2),`おちた −${FALLPT}`,'warn')}}}
function bouncing(e,dt){const q=e.bounce;if(!q)return false;q.t+=dt/1.15;const k=Math.min(1,q.t);e.x=q.a[0]+(q.b[0]-q.a[0])*k;e.y=q.a[1]+(q.b[1]-q.a[1])*k;e.z=q.a[2]+(q.b[2]-q.a[2])*k+Math.sin(k*PI)*3.2;if(k>=1){e.bounce=0;e.z=q.b[2];e.safe=1}return true}
const face=(e,a,k)=>e.yaw=turn(e.yaw,a+PI/2,k); // plan angle to three.js turn
function apart(e,all,r,dt){let x=0,y=0;for(const o of all){if(o==e||o.out||o.bounce||Math.abs(o.z-e.z)>.9)continue;const d=dist(o,e);if(d<r&&d>.001){x+=(e.x-o.x)/d*(r-d);y+=(e.y-o.y)/d*(r-d)}}return[x*5,y*5]}

// ---- なかまの かんがえかた: 12の むきから、おにから とおくて 道の ある むきを えらぶ
function decide(e){
  let near=1e9;for(const o of onis)near=Math.min(near,dist(o,e)+Math.abs(o.z-e.z));
  let best=-1e9,ba=e.a,go=0,hop=false;const see=2.4+e.skill*1.6,calm=near>see;let goal=null;
  if(near>1.8+(1-e.skill)){let d0=3+e.skill*2.5;for(const s of stars){const d=dist(s,e)+Math.abs(s.z-e.z)*1.2;if(d<d0&&Math.abs(s.z-e.z)<LEAP){d0=d;goal=s}}}
  for(let i=0;i<12;i++){const a=i*PI/6+e.t%1*.3;let free=0,up=false,z=e.z,x=e.x,y=e.y;
    for(let d=.35;d<1.9;d+=.35){const px=e.x+Math.cos(a)*d,py=e.y+Math.sin(a)*d,h=height(px,py);if(!h||!cell[cellAt(px,py)]&&!h)break;if(h>z+STEP){if(up||h>z+LEAP)break;up=true}x=px;y=py;z=h;free=d}
    if(free<.3)continue;
    let v=Math.min(free,1.4)*.9+Math.cos(a-e.a)*.35+R()*(1.3-e.skill);
    for(const o of onis){const d=hyp(o.x-x,o.y-y)+Math.abs(o.z-z)*.9,d1=hyp(o.x-e.x-Math.cos(a)*.5,o.y-e.y-Math.sin(a)*.5)+Math.abs(o.z-e.z);if(d1<see+1)v-=3/(d+.25)+2.2/(d1+.15)}
    if(goal)v+=1.9*Math.cos(a-Math.atan2(goal.y-e.y,goal.x-e.x));
    if(up)v-=near<2.6||goal&&goal.z>e.z+1?.3:2.5;
    if(v>best){best=v;ba=a;hop=up;go=1}}
  if(calm&&!goal){go=R()<.55?.55:0}
  e.a=ba;e.go=go;e.hop=hop&&go>0;e.think=.12+(1-e.skill)*.3*R()+(calm?.25:0);
  if(near<1.15&&R()<.25+e.skill*.35)jump(e)}
function kidStep(e,dt){
  e.t+=dt;e.rest-=dt;if(e.safe>0)e.safe-=dt;
  if(e.out){e.out+=dt;e.z+=dt*(.6+e.out*1.3);e.x+=dt*.35;e.sp=0;return}
  e.pts+=dt;if(bouncing(e,dt))return;let vx=0,vy=0,want=0;
  if(e==me){let sx=stick.x+((keys.r|0)-(keys.l|0)),sy=stick.y+((keys.f|0)-(keys.b|0));const m=hyp(sx,sy);if(m>.15){const k=Math.min(1,m);vx=(FWD[0]*sy+RGT[0]*sx)/m;vy=(FWD[1]*sy+RGT[1]*sx)/m;want=k;e.a=Math.atan2(vy,vx)}if(hold>0){hold-=dt;if(jump(e))hold=0}}
  else{if((e.think-=dt)<0&&!e.air)decide(e);want=e.go;vx=Math.cos(e.a);vy=Math.sin(e.a);
    if(e.hop&&!e.air&&want){const h=height(e.x+vx*.45,e.y+vy*.45);if(h>e.z+STEP)jump(e)}}
  e.sp+=(want-e.sp)*Math.min(1,dt*12);if(want)face(e,Math.atan2(vy,vx),dt*13);
  const v=e.spd*e.sp,p=apart(e,kids,.5,dt);move(e,vx*v+p[0],vy*v+p[1],dt,e!=me||save.easy);
  for(let i=stars.length;i--;){const s=stars[i];if(hyp(s.x-e.x,s.y-e.y)<(e==me?.62:.45)&&Math.abs(s.z-e.z)<1.3){sc.remove(s.m);stars.splice(i,1);e.pts+=e!=me&&save.easy?EASYSTAR:STARPT;starWait=.9;fx.burst(at3(s,.5),e==me?14:6,{c:['#ffe27a','#fff'],speed:3,life:.5,size:.16});if(e==me){snd.play('pop');fx.say(at3(e,1.5),'+'+STARPT,'pt')}}}}

// ---- おに: いちばん 近い 人を おいかける。つかれると ひとやすみ
function oniStep(o,dt){
  o.t+=dt;o.rest-=dt;if(o.at>=0){o.at+=dt/.5;if(o.at>=1)o.at=-1}if(bouncing(o,dt))return;
  const all=alive();let want=0,a=o.a;
  if((o.tired-=dt)>0){if(R()<dt*5)fx.burst(at3(o,1.5),1,{c:'#bfe8ff',speed:.8,up:1,life:.5,size:.13})}
  else{
    if((o.think-=dt)<0||!o.prey||o.prey.out){o.think=.35;let b=1e9;o.prey=null;for(const e of all){if(e.safe>0||e.bounce)continue;const d=dist(e,o)+Math.abs(e.z-o.z)*1.6+(onis.some(q=>q!=o&&q.prey==e)?3.5:0)-(o.last==e?1:0);if(d<b){b=d;o.prey=e}}if(o.prey){o.last=o.prey;flow(near(o.prey.x,o.prey.y),o.map)}}
    const e=o.prey;if(e){o.run+=dt;if(o.run>6.5+o.n*1.3){o.run=0;o.tired=1.3}
      want=1;const d=dist(e,o);if(d<1.5&&Math.abs(e.g-o.z)<.8)a=Math.atan2(e.y-o.y,e.x-o.x);
      else{let k=cellAt(o.x,o.y);if(!cell[k])k=near(o.x,o.y);for(let s=0;s<3;s++){const i=k%CX,j=k/CX|0;let b=o.map[k],n=k;for(const[p,q,w]of NB){const m=(j+q)*CX+i+p;if(i+p<0||i+p>=CX||j+q<0||j+q>=CY||!cell[m]||cell[m]-cell[k]>LEAP)continue;const c=o.map[m]+w*.5+(cell[m]-cell[k]>STEP?6:0);if(c<b){b=c;n=m}}if(n==k)break;const wall=cell[n]-cell[k]>STEP;k=n;if(wall)break}const[x,y]=cpos(k);a=Math.atan2(y-o.y,x-o.x)}
      const h=height(o.x+Math.cos(a)*.45,o.y+Math.sin(a)*.45);
      if(!o.air&&h>o.z+STEP){want=.25;o.wind=(o.wind||0)+dt;if(o.wind>.3){o.wind=0;jump(o)}}else if(!o.air)o.wind=0}}
  o.a=turn(o.a,a,dt*9);o.sp+=(want-o.sp)*Math.min(1,dt*7);if(want)face(o,o.a,dt*12);
  const v=(save.easy?EASYONI:ONISPEED[0]+ONISPEED[1]*save.wins)*o.sp,p=apart(o,onis,.9,dt);move(o,Math.cos(o.a)*v+p[0],Math.sin(o.a)*v+p[1],dt,true);
  if(o.tired<=0)for(const e of all)if(!e.out&&!(e.safe>0)&&!e.bounce&&dist(e,o)<.6&&Math.abs(e.z-o.z)<.75){touch(o,e);break}}
function near(x,y){const k=cellAt(x,y);if(cell[k])return k;let b=cells[0],d=1e9;for(const q of cells){const[a,c]=cpos(q),n=hyp(a-x,c-y);if(n<d){d=n;b=q}}return b}
function touch(o,e){o.at=0;o.tired=.9;o.run=0;o.prey=null;
  if(--e.hearts>0){o.tired=1.3;e.safe=3;e.air=false;game.shake=.15;snd.play('hurt');fx.burst(at3(e,.9),12,{c:['#ff7aa8','#fff'],speed:3,life:.5,size:.18});fx.say(at3(e,1.6),'あぶない！ にげろ！','warn');return}
  e.out=.001;e.air=false;const b=balloon(e.id);b.scale.setScalar(1/.8*.8);e.o.root.add(b);fx.burst(at3(e,.9),12,{c:['#ff8a6a','#fff'],speed:3,life:.4,size:.16});fx.say(at3(e,1.5),'タッチ！','warn');snd.play('hit',e==me?1:.3);
  if(e==me){snd.play('down');game.shake=.2;game.rate=7;hold=0;say('つかまった！','ふうせんで ふわふわ')}}

// ---- 1かいの ながれ
const spots=(n,min,ok=()=>true)=>{const L=[];for(let i=0;i<900&&L.length<n;i++){const k=pick(cells),[x,y]=cpos(k);if(ok(x,y,cell[k])&&L.every(q=>hyp(q[0]-x,q[1]-y)>(i<600?min:min*.5)))L.push([x,y])}return L};
function addStar(){const p=spots(1,0,(x,y,z)=>stars.every(s=>hyp(s.x-x,s.y-y)>2)&&kids.every(e=>hyp(e.x-x,e.y-y)>1))[0]||cpos(pick(cells)),s={x:p[0],y:p[1],z:height(...p),m:star(),t:R()*6};s.m.userData.keep=true;sc.add(s.m);stars.push(s)}
function start(){
  clear();
  const pos=myPos(),others=save.order.filter(i=>i),set=new Set([others[0]]);for(let i=pos-1;i>=0&&set.size<10;i--)set.add(save.order[i]);for(const i of[...others].sort(()=>R()-.5))if(set.size<FRIENDS)set.add(i);
  const on=spots(ONI,1.2,(x,y,z)=>z>6.8),pl=spots(FRIENDS+1,.9,(x,y)=>on.every(q=>hyp(q[0]-x,q[1]-y)>3));while(pl.length<FRIENDS+1)pl.push(cpos(pick(cells)));
  pl.sort((a,b)=>hyp(a[0]-10,a[1]-6)-hyp(b[0]-10,b[1]-6));me=join(0,...pl.shift());for(const i of set)join(i,...pl.shift());
  on.forEach(([x,y],n)=>{const o={oni:true,n,o:oni(),x,y,z:height(x,y),g:height(x,y),vz:0,air:false,yaw:0,a:0,sp:0,t:R()*9,at:-1,rest:0,tired:1+n*.5,think:0,run:0,map:new Float32Array(CX*CY)};sc.add(o.o.root);onis.push(o)});
  for(let i=0;i<STARS;i++)addStar();
  Object.assign(game,{t:TIME,count:3.2,rate:1,end:0,shake:0});shown='';hold=0;show('play');game.state='ready';look(1);say('にげろ！',save.order[0]==0?`${keepTo()}い までなら おうさまの まま`:'ほしを とると じゅんいが あがる')}
const keepTo=()=>save.easy?EASYKEEP:KEEP, ranking=()=>[...kids].sort((a,b)=>b.pts-a.pts||a.id-b.id);
function step(dt){
  game.time+=dt;
  if(game.state=='ready'){const a=Math.ceil(game.count);game.count-=dt;if(Math.ceil(game.count)!=a)snd.play('click');if(game.count<=0){game.state='play';snd.play('wave')}return}
  if(game.state=='end'){for(const e of[...kids,...onis]){e.sp*=.85;e.t+=dt;if(e.out)kidStep(e,dt);else if(!bouncing(e,dt)&&(e.air||!e.oni))move(e,0,0,dt)}if((game.end-=dt)<0)finish();return}
  game.t-=dt;for(const e of kids)kidStep(e,dt);for(const o of onis)oniStep(o,dt);
  if(stars.length<STARS&&(starWait-=dt)<0){addStar();starWait=.9}
  if(game.t<=0||!alive().length){game.t=Math.max(0,game.t);game.state='end';game.end=me.out?.8:1.9;game.rate=1;if(!me.out){say('にげきった！');snd.play('chest')}}}
function finish(){
  const L=ranking(),place=L.indexOf(me)+1,from=myPos(),old=[...save.order];let to;
  if(from==0)to=place<=keepTo()?0:place<9?1:place<14?2:4;else to=Math.max(0,from-UP[place-1]);
  const o=save.order;o.splice(from,1);for(let i=0;i<5;i++){const k=1+(R()*(o.length-2)|0);[o[k],o[k+1]]=[o[k+1],o[k]]}o.splice(to,0,0);
  const top=to==0;let clearNow=false;if(top&&++save.wins>=GOAL){clearNow=true;save.clears++}
  game.result={place,pts:Math.floor(me.pts),from,to,old,top,clearNow,wins:save.wins};
  const now=[...o];if(clearNow){save.wins=0;save.order=START()}game.result.now=now;keep();result()}

// ---- カメラ: 北がわから 見ると、ひくい やねが てまえ、たかい やねが おくに なる
let W=1,Hh=1,ratio=Math.min(devicePixelRatio,2);const goal=V(), CA=.42, TOCAM=[Math.sin(CA),Math.cos(CA)], FWD=[-TOCAM[0],-TOCAM[1]], RGT=[FWD[1],-FWD[0]];
function look(k){
  const s=game.state,port=W/Hh<.8;let p,t;const play=me&&/ready|play|pause|end/.test(s);
  if(play){const d=clamp(4.3/(.384*W/Hh),10.5,20),f=port?.98:.86;t=V(me.out?8:me.x,(me.out?5:(me.bounce?me.z:me.g*.75+me.z*.25))+.6,-(me.out?5:me.y)+(port?.3:0));p=t.clone().add(V(TOCAM[0]*Math.cos(f)*d,Math.sin(f)*d,-TOCAM[1]*Math.cos(f)*d))}
  else if(s=='hero'){t=me?V(me.x,me.z+(port?-.35:.6),-me.y):V();p=t.clone().add(V(0,.9,-(port?6.4:4.4)));if(!port)t.x=p.x=me.x-1.3}
  else{const a=Math.sin(game.time*.12)*.35+.35,d=port?25:16;t=V(6.3,port?4:5,-4.5);p=V(6.3+Math.sin(a)*d,port?15:11.5,-4.5-Math.cos(a)*d)}
  if(k>=1||goal.s!=s&&!play){cam.position.copy(p);goal.copy(t)}else{cam.position.lerp(p,k);goal.lerp(t,k)}goal.s=s;
  cam.lookAt(goal);if(game.shake>0){cam.position.x+=(R()-.5)*game.shake;cam.position.y+=(R()-.5)*game.shake}}
function draw(dt){
  let n=0;const spot=(e,r)=>{const h=height(e.x,e.y);if(n<40&&h&&!e.out)shade.setMatrixAt(n++,M.compose(V(e.x,h+.03,-e.y),Q.identity(),V(r,1,r)))};
  for(const e of kids){const r=e.o.root;r.position.set(e.x,e.z,-e.y);r.rotation.y=e.yaw;poseHero(e.o,e.t,e.sp,e.air||!!e.bounce||e.out>0,null,-1,0,dt);r.visible=e.out?e.out<4:!(e==me&&e.safe>0&&!e.bounce&&(game.time*12|0)%3==0);r.rotation.z=e.out?Math.sin(e.t*3)*.12:0;if(e.bounce)e.o.hip.rotation.x=e.bounce.t*PI*2;spot(e,.8)}
  for(const o of onis){const r=o.o.root;r.position.set(o.x,o.z,-o.y);r.rotation.y=o.yaw;poseMonster(o.o,o.t,o.sp,o.at);if(o.at<0&&o.sp>.3){o.o.arm[0].rotation.x=o.o.arm[1].rotation.x=-1.25+Math.sin(o.t*9)*.15}if(o.wind>0)o.o.hip.position.y-=.16;spot(o,1)}
  shade.count=n;shade.instanceMatrix.needsUpdate=true;
  for(const s of stars){s.t+=dt;s.m.position.set(s.x,s.z+.55+Math.sin(s.t*3)*.08,-s.y);s.m.rotation.y=s.t*2}
  const on=me&&!me.out&&/ready|play|pause/.test(game.state);ringMe.visible=tip.visible=!!on;arrow.visible=false;
  if(on){ringMe.position.set(me.x,(height(me.x,me.y)||me.z)+.06,-me.y);tip.position.copy(at3(me,1.62+Math.sin(game.time*6)*.06));let b=null,bd=7;for(const o of onis){const d=dist(o,me);if(d<bd){bd=d;b=o}}
    if(b&&bd>1.1){const a=Math.atan2(b.y-me.y,b.x-me.x);arrow.visible=true;arrow.position.set(me.x+Math.cos(a)*.8,me.z+.3,-me.y-Math.sin(a)*.8);arrow.rotation.y=a+PI/2;arrow.scale.setScalar(clamp(2.6/bd,.55,1.5))}
    if(game.state=='play'&&bd<2&&!(game.beep>game.time)){game.beep=game.time+1;snd.play('warn',.5)}}}
function size(){W=innerWidth;Hh=innerHeight;rd.setPixelRatio(ratio);rd.setSize(W,Hh,false);cam.aspect=W/Hh;cam.updateProjectionMatrix();fx.dpr=ratio;look(1)} addEventListener('resize',size);
let last=0,slowT=0,slowN=0;
function frame(now){
  requestAnimationFrame(frame);const raw=(now-last)/1000;last=now;const dt=Math.min(.05,raw);if(document.hidden)return;
  // a slow phone gets fewer pixels
  if(game.state=='play'){slowT+=raw;if(++slowN==90){if(slowT/90>.03&&ratio>1){ratio=Math.max(1,ratio-.3);size()}slowT=slowN=0}}
  if(game.state!='pause'){if(/ready|play|end/.test(game.state)){const n=game.rate;for(let i=0;i<n&&/ready|play|end/.test(game.state);i++)step(Math.min(dt,.034));clock()}else{game.time+=dt;stage(dt)}game.shake=Math.max(0,game.shake-dt*.7);draw(dt)}
  look(Math.min(1,dt*6));fx.update(game.state=='pause'?0:dt,cam,W,Hh,()=>0);if(snd.c&&game.state!='pause')snd.music(game.state=='play');rd.render(sc,cam)}

// ---- がめん
function stage(dt){
  if(game.state=='title'||game.state=='ladder'){for(const e of[...kids,...onis]){e.t+=dt;e.q+=dt*.42;const[x,y]=along(e.q);e.a=Math.atan2(y-e.y,x-e.x);e.x=x;e.y=y;e.z=e.g=height(x,y)||e.z;e.sp=1;face(e,e.a,1)}}
  if(game.state=='hero'&&me){me.t+=dt;me.yaw=PI+Math.sin(game.time*.7)*.4}
  if(game.state=='result'&&game.result.top&&R()<dt*(game.result.clearNow?16:7))fx.burst(V(3+R()*9,8+R()*2,-3-R()*5),6,{c:['#ffe27a','#ff7aa8','#7fe0ff','#9fef8a'],speed:1.5,g:3,life:1.8,size:.28,drag:.6})}
// タイトルでは 上の やねを ぐるぐる はしる
const along=q=>{const a=q%(PI*2);return[9.9+1.5*Math.cos(a),4.6+2.6*Math.sin(a)]};
function show(s){for(const e of document.querySelectorAll('[data-screen]'))e.hidden=e.dataset.screen!=s;if(s!='play')game.state=s}
function parade(){clear();const L=save.order.slice(0,6);L.forEach((id,i)=>{const q=i*.42+1.3,e=join(id,...along(q));e.q=q});onis=[0,1].map(i=>{const q=.3+i*.45,[x,y]=along(q),o={oni:true,n:i,o:oni(),x,y,z:height(x,y),g:0,a:0,yaw:0,sp:1,t:i,at:-1,q};sc.add(o.o.root);return o})}
const CROWN='<svg viewBox="0 0 24 20" aria-hidden="true"><path d="M2 18 1 5l6 5 5-9 5 9 6-5-1 13z"/></svg>', crowns=n=>Array.from({length:GOAL},(_,i)=>`<i class="${i<n?'on':''}">${CROWN}</i>`).join('');
function title(){parade();$('tnow').innerHTML=`いま <b>${myPos()+1}い</b>　1いに なった かず <b>${save.wins}</b> / ${GOAL}`+(save.clears?`<br>だいしょうり ${save.clears}かい`:'');show('title')}
const thumbs={}, face2=id=>thumbs[look0(id).join()];
function pictures(){const c=document.createElement('canvas'),r=new T.WebGLRenderer({canvas:c,alpha:true,antialias:true,preserveDrawingBuffer:true});r.setSize(112,112,false);r.toneMapping=T.AgXToneMapping;r.toneMappingExposure=1.25;const s=new T.Scene(),q=new T.PerspectiveCamera(26,1,.1,60),l=new T.DirectionalLight(0xfff4e0,3.4);l.position.set(1.5,2.5,3);s.add(l,new T.HemisphereLight(0xffffff,0xb8a888,2.4));
  for(const h of HEROES)for(let u=0;u<4;u++){const o=person(h.id,u);poseHero(o,0,0,false,null,-1,0,1);o.root.rotation.y=.35;s.add(o.root);o.root.updateMatrixWorld(true);const b=new T.Box3().setFromObject(o.root),m=b.getCenter(V()),z=b.getSize(V()),k=Math.max(z.x,z.y)*.5/1.75;m.y=b.max.y-k*.95;q.position.set(m.x,m.y+k*.35,m.z+k/Math.tan(13*PI/180)+z.z*.3);q.lookAt(m);r.render(s,q);thumbs[h.id+','+u]=c.toDataURL();drop(o.root)}
  r.dispose();r.forceContextLoss?.()}
function chooseHero(){const line=()=>{clear();me=join(0,11,7.2)};line();
  $('heroes').innerHTML=HEROES.map(h=>`<button data-h="${h.id}" aria-label="${h.name}"><img src="${thumbs[h.id+',0']}" alt=""></button>`).join('');
  const f=()=>{$('hname').textContent=HEROES.find(h=>h.id==save.hero).name;for(const b of $('heroes').children)b.setAttribute('aria-pressed',b.dataset.h==save.hero)};
  for(const b of $('heroes').children)b.onclick=()=>{save.hero=b.dataset.h;keep();snd.play('click');line();f()};$('easy').checked=save.easy;f();show('hero')}
// 1いが いちばん 上、30いが いちばん 下の たての ひょう
const rows=L=>L.map((id,i)=>`<li class="${id?'':'me'}${i?'':' king'}"><b>${i+1}い</b><img src="${face2(id)}" alt=""><span>${nameOf(id)}</span>${i?'':`<em>${CROWN}おうさま</em>`}</li>`).join('');
const center=(ol,li,smooth)=>ol.scrollTo({top:li.offsetTop-ol.clientHeight/2+li.offsetHeight/2,behavior:smooth?'smooth':'auto'});
let back=title;
function ladder(from){back=from;$('ladder').innerHTML=rows(save.order);show('ladder');$('ladder').scrollTop=0}
let climb=0;
function result(){const r=game.result,n=r.from-r.to;
  $('rhead').textContent=r.clearNow?'だいしょうり！':r.top?'1い！ おうさまだ！':n>0?`${n}にん ぬいた！`:n<0?'おうさまを とられた':'じゅんいは そのまま';
  $('rsay').textContent=r.clearNow?`${GOAL}かい 1いに なった！ すごい！`:`こんかいは ${FRIENDS+1}にんの なかで ${r.place}い（${r.pts}てん）`;
  $('rwins').innerHTML=crowns(r.wins);$('rwins').setAttribute('aria-label',`1いに なった かず ${r.wins}`);$('next').textContent=r.clearNow?'30いから もういちど':'つぎへ';
  const ol=$('rlist');ol.innerHTML=rows(r.old);show('result');center(ol,ol.querySelector('.me'));snd.play(r.top?'chest':n>0?'wave':'down');
  clearTimeout(climb);climb=setTimeout(()=>{if(game.state!='result')return;ol.innerHTML=rows(r.now);const li=ol.querySelector('.me'),d=(r.from-r.to)*(ol.children[2].offsetTop-ol.children[1].offsetTop),calm=matchMedia('(prefers-reduced-motion:reduce)').matches;if(!d||calm)return center(ol,li);
    const t0=performance.now(),l=Math.min(1700,500+Math.abs(n)*110);(function go(t){if(game.state!='result'||!li.isConnected)return;const k=clamp((t-t0)/l,0,1),e=1-(1-k)**3,y=d*(1-e);li.style.transform=`translateY(${y}px) scale(1.04)`;ol.scrollTop=li.offsetTop+y-ol.clientHeight/2+li.offsetHeight/2;if(k<1)requestAnimationFrame(go);else li.style.transform=''})(t0)},750)}

// ---- あそんでいる ときの ひょうじ
function say(a,b=''){const e=$('ban');e.innerHTML='';e.append(a);if(b){const s=document.createElement('small');s.textContent=b;e.append(s)}e.classList.remove('on');void e.offsetWidth;e.classList.add('on')}
let shown='';
function clock(){if(!me)return;const ready=game.state=='ready',s=ready?Math.max(1,Math.ceil(Math.min(3,game.count))):Math.ceil(game.t),n=ranking().indexOf(me)+1,k=[s,ready,n,Math.floor(me.pts),alive().length,game.rate,me.hearts].join();if(k==shown)return;shown=k;
  $('time').textContent=s;$('time').classList.toggle('hot',!ready&&s<=10);$('round').textContent=ready?'はじまるよ':game.rate>1?'はやおくり':'';
  $('hearts').innerHTML=Array.from({length:save.easy?EASYHEARTS:HEARTS},(_,i)=>`<i class="${i<me.hearts?'on':''}"></i>`).join('');$('hearts').setAttribute('aria-label',`ハート ${me.hearts}`);$('place').textContent=ready?'−':n;$('pt').textContent=Math.floor(me.pts)+'てん';$('left').textContent=`のこり ${alive().length}にん`}
function pause(on){if(on&&/ready|play/.test(game.state)){game.was=game.state;game.state='pause';hold=0;$('pause').hidden=false}else if(!on&&game.state=='pause'){game.state=game.was;$('pause').hidden=true}}

// ---- ゆびと キーボード
let hold=0; // のこり秒。ボタンを おしてから すこしの あいだ おぼえておく
{const s=$('stick'),k=$('knob'),area=$('hud'),r=52;let id=null,o=null;
  const rest=()=>{id=null;stick.x=stick.y=0;k.style.transform='';s.style.left=s.style.top=''};
  area.addEventListener('pointerdown',e=>{if(e.target.closest('button')||id!==null||e.clientX>innerWidth*.62)return;id=e.pointerId;o=[e.clientX,e.clientY];s.style.left=o[0]+'px';s.style.top=o[1]+'px';try{area.setPointerCapture(id)}catch{}});
  area.addEventListener('pointermove',e=>{if(e.pointerId!==id)return;let x=(e.clientX-o[0])/r,y=(e.clientY-o[1])/r;const m=hyp(x,y);if(m>1){x/=m;y/=m}stick.x=x;stick.y=-y;k.style.transform=`translate(${x*r}px,${y*r}px)`});
  for(const n of['pointerup','pointercancel','lostpointercapture'])area.addEventListener(n,e=>{if(e.pointerId===id)rest()});
  const b=$('ba');b.addEventListener('pointerdown',e=>{e.preventDefault();hold=.25;b.classList.add('dn');try{b.setPointerCapture(e.pointerId)}catch{}});for(const n of['pointerup','pointercancel','lostpointercapture'])b.addEventListener(n,()=>b.classList.remove('dn'));
  const K={ArrowUp:'f',KeyW:'f',ArrowDown:'b',KeyS:'b',ArrowLeft:'l',KeyA:'l',ArrowRight:'r',KeyD:'r'};
  addEventListener('keydown',e=>{if(!/ready|play|pause/.test(game.state))return;if(K[e.code])keys[K[e.code]]=1;else if(e.code=='Space'){if(!e.repeat&&game.state!='pause')hold=.25}else if(e.code=='Escape')pause(game.state!='pause');else return;if(!(game.state=='pause'&&e.code=='Space'))e.preventDefault()});
  addEventListener('keyup',e=>{if(K[e.code])keys[K[e.code]]=0});
  addEventListener('blur',()=>{for(const q in keys)keys[q]=0;hold=0});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause(true)});document.addEventListener('touchmove',e=>{if(!e.target.closest('.scroll'))e.preventDefault()},{passive:false});document.addEventListener('contextmenu',e=>e.preventDefault());document.addEventListener('gesturestart',e=>e.preventDefault())}
const tap=(id,f)=>$(id).onclick=()=>{snd.start();snd.play('click');f()};
tap('go',chooseHero);tap('hback',title);tap('hgo',start);tap('home',title);tap('next',start);tap('see',()=>ladder(title));tap('lback',()=>back());tap('pz',()=>pause(true));tap('pgo',()=>pause(false));tap('pend',()=>{$('pause').hidden=true;title()});
$('easy').onchange=e=>{save.easy=e.target.checked;keep()};
for(const b of document.querySelectorAll('.snd'))b.onclick=()=>{snd.start();snd.mute(snd.on);for(const q of document.querySelectorAll('.snd')){q.textContent=snd.on?'おと あり':'おと なし';q.setAttribute('aria-pressed',snd.on)}};
addEventListener('pointerdown',()=>snd.start(),{capture:true});

// ---- はじまり
(async()=>{try{
  size();await house.load(p=>$('ldb').style.width=p*80+'%');
  for(const q of house.parts){const m=q.mesh.material;patch(m,m.toneMapped===false?'glow':'');if(/shingle/.test(m.map?.image?.src||''))m.color.setRGB(3.2,2.9,2.7);m.needsUpdate=true}
  // 屋根の色は すこし 明るくして、人を 見やすくする
  $('ldt').textContent='みんなが あつまっています';await new Promise(r=>setTimeout(r));survey();$('ldb').style.width='92%';await new Promise(r=>setTimeout(r));pictures();$('ldb').style.width='100%';
  title();last=performance.now();requestAnimationFrame(frame);
  if(location.hash=='#test')window.test={game,save,step,start,finish,result,draw,look,stick,cells,cell,height,cpos,ranking,title,ladder,rd,decide,get me(){return me},get kids(){return kids},get onis(){return onis},get stars(){return stars},set hold(v){hold=v},jump,keep};
}catch(e){console.error(e);$('ldt').textContent='よみこめませんでした。ページを ひらきなおしてね。'}})();

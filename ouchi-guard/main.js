import * as T from 'three';
import {World,height,PLAT,PLACES,RADIUS,WATER,C,rnd} from './world.js';
import {House,HITS} from './house.js';
import {HEROES,WEAPONS,KINDS,hero,weapon,monster,poseHero,poseMonster,TOON,WHITE} from './actors.js';
import {FX,Sound} from './fx.js';
import {garden} from '../house-3d/garden.js';
T.DefaultLoadingManager.setURLModifier(u=>u.startsWith('tex/')?'../house-3d/'+u:u); // garden.js names its textures from its own page
const $=i=>document.getElementById(i), PI=Math.PI, clamp=T.MathUtils.clamp, hyp=Math.hypot, R=Math.random, V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const TOUCH=matchMedia('(pointer:coarse)').matches; document.body.classList.toggle('touch',TOUCH);
const cv=$('cv'), rd=new T.WebGLRenderer({canvas:cv,antialias:devicePixelRatio<2,powerPreference:'high-performance'}); let ratio=Math.min(devicePixelRatio,TOUCH?1.75:2);
rd.toneMapping=T.AgXToneMapping; rd.toneMappingExposure=1.15;
const sc=new T.Scene(), cam=new T.PerspectiveCamera(58,1,.08,900), SUN=V(.4,.75,.45).normalize();
sc.fog=new T.Fog(0,70,250); sc.fog.color.setRGB(.80,.88,.93);
const sun=new T.DirectionalLight(0xfff1d6,1), hemi=new T.HemisphereLight(0xdcecff,0x8f9a62,1); sun.position.copy(SUN); sc.add(sun,hemi);
{const m=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec3 p;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  void main(){vec3 d=normalize(p);float y=max(d.y,0.);vec3 c=mix(vec3(.80,.88,.93),vec3(.25,.53,.86),pow(y,.5));vec2 q=d.xz/(d.y+.12)*1.3;float k=n(q)+.5*n(q*2.1)+.25*n(q*4.3);c=mix(c,vec3(1.),smoothstep(.95,1.25,k)*smoothstep(.04,.2,d.y)*.9);float s=dot(d,vec3(.416,.78,.468));c+=vec3(1.,.9,.6)*(smoothstep(.9985,.9992,s)+.25*pow(max(s,0.),60.));gl_FragColor=vec4(c,1.);}`}); const s=new T.Mesh(new T.SphereGeometry(700,24,16),m); s.renderOrder=-9; sc.add(s); s.onBeforeRender=()=>{s.position.copy(cam.position);s.updateMatrixWorld()}}
const world=new World(sc), house=new House(sc), fx=new FX(sc,$('nums')), snd=new Sound(), yard=garden(); sc.add(yard);
house.addSolid(yard.userData.solid.filter(g=>{g.computeBoundingBox();const s=g.boundingBox.getSize(V());return s.x>1.4&&s.z>1.4||s.y<.95&&s.x>.1&&s.z>.1})); // the garage and the compost, not the fences
// soft round shadows
const SH=64, shade=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,4,32,32,31);r.addColorStop(0,'rgba(10,20,10,.6)');r.addColorStop(.6,'rgba(10,20,10,.4)');r.addColorStop(1,'rgba(10,20,10,0)');g.fillStyle=r;g.fillRect(0,0,64,64);const m=new T.InstancedMesh(new T.PlaneGeometry(2,2).rotateX(-PI/2),new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6}),SH);m.frustumCulled=false;m.renderOrder=3;sc.add(m);return m})();
const mark=new T.Mesh(new T.RingGeometry(.86,1,32,1).rotateX(-PI/2),new T.MeshBasicMaterial({color:0xff4a2e,transparent:true,opacity:.9,depthWrite:false,toneMapped:false,side:T.DoubleSide})); mark.renderOrder=4; mark.visible=false; sc.add(mark);

// ---- ground and walls for everybody
const nearHouse=(x,z,m=2)=>x>-1-m&&x<16+m&&z>-10-m&&z<2.6+m, nearSolid=(x,z)=>nearHouse(x,z)||x>-10&&x<20&&z<-13&&z>-23;
const DN=V(0,-1,0), UP=V(0,1,0), o1=V(), a1=V(), b1=V();
function floor(x,z,y=99,step=.55){let g=height(x,z);for(const p of PLAT)if(x>p[0]&&x<p[1]&&z>p[2]&&z<p[3]&&y>p[4]-1.2)g=Math.max(g,p[4]);if(house.active&&nearSolid(x,z)&&y<50){const d=house.ray(o1.set(x,y+step,z),DN,y+step-g+.2);if(d!==null)g=Math.max(g,y+step-d)}return g}
function walls(p,r,lo=.75,hi=1.3){if(!house.active||!nearSolid(p.x,p.z))return;a1.set(p.x,p.y+lo,p.z);b1.set(p.x,p.y+hi,p.z);house.push(a1,b1,r);p.x=a1.x;p.z=a1.z}
function edge(p){const d=hyp(p.x-C.x,p.z-C.z);if(d>RADIUS-8){p.x=C.x+(p.x-C.x)/d*(RADIUS-8);p.z=C.z+(p.z-C.z)/d*(RADIUS-8)}}

// take something out of the scene and give its shapes back to the graphics memory
const drop=o=>{o.removeFromParent();o.traverse(m=>m.geometry?.dispose())};

// ---- the player
const WPN=Object.fromEntries(WEAPONS.map(w=>[w.id,w])), DUR={sword:.36,axe:.6,hammer:.66,spear:.4,bow:.46,gun:.27,gatling:.085,bazooka:.85,bomb:.65,wand:.48};
const me={pow:1,spd:6,p:V(17,0,6),vy:0,yaw:0,sp:0,ground:true,hp:100,max:100,id:'ken',list:['sword','gun','bomb'],w:0,at:-1,len:.4,combo:0,cd:{},hurt:0,safe:0,dash:0,spin:0,down:0,buff:0,pose:null};
let game={state:'load',pts:0,wave:0,easy:false,kills:0}, look={yaw:0,pitch:.28,dist:5.4,idle:0}, shake=0, slow=0, time=0;
const keys={}, stick={x:0,y:0}, btn={a:0,b:0,j:0};
let best=0; try{best=+localStorage.getItem('ouchi-guard-best')||0}catch{}
function dress(id){if(me.o)drop(me.o.root);me.id=id;me.o=hero(id);sc.add(me.o.root);const h=HEROES.find(h=>h.id==id);me.pow=.75+h.pow*.12;me.spd=4.9+h.spd*.42;me.max=me.hp=70+h.hp*22;arm(me.w)}
function arm(i){me.w=i;const id=me.list[i];if(!me.o||!id)return;for(const c of[...me.o.hand.children])drop(c);me.o.hand.add(weapon(id));me.at=-1;me.pose=null;hud()}
const cur=()=>me.list[me.w];
const fwd=(yaw,v=V())=>v.set(Math.sin(yaw),0,Math.cos(yaw));

// ---- monsters
const foes=[]; let raidT=0;
class Foe{
  constructor(kind,x,z,raid=null){this.kind=kind;this.k=KINDS[kind];this.o=monster(kind);this.p=V(x,height(x,z),z);this.home=[x,z];this.raid=raid;this.max=this.hp=this.k.hp*(raid?1+.05*(game.wave-1):1)*(game.easy?.7:1);this.yaw=R()*6;this.sp=0;this.at=-1;this.t=R()*9;this.wait=R()*3;this.go=null;this.hurt=0;this.kx=this.kz=0;this.cool=0;this.arrived=false;this.vy=0;sc.add(this.o.root);foes.push(this);this.draw()}
  get mid(){return V(this.p.x,this.p.y+(this.k.fly||0)*.75+this.k.h*.5,this.p.z)}
  flash(on){this.o.root.traverse(m=>{if(m.isMesh){if(on){m.userData.m??=m.material;m.material=WHITE}else if(m.userData.m)m.material=m.userData.m}});this.lit=on}
  damage(n,from,push=3){if(this.dead)return;n=Math.round(n*(.9+R()*.2));this.hp-=n;this.hurt=.16;this.alert=6;if(!this.lit)this.flash(true);const m=this.mid,dx=this.p.x-from.x,dz=this.p.z-from.z,d=hyp(dx,dz)||1,q=push/(this.kind=='dragon'?14:this.k.pts==3?1.8:1);this.kx+=dx/d*q;this.kz+=dz/d*q;fx.burst(m,7,{c:['#fff','#ffe27a','#ffb02e'],speed:5,life:.3,size:.2});m.y+=this.k.h*.45;fx.say(m,n);snd.play('hit',vol(this.p));
    if(this.bang&&this.kind!='dragon'){this.at=-1;this.bang=false;raidT=Math.max(raidT,3+R()*3)} if(this.hp<=0)this.die()}
  die(){this.dead=true;const m=this.mid;fx.burst(m,30,{c:['#ffe27a','#fff','#8ff0c0','#ff9ad0'],speed:6,up:3,g:6,life:.9,size:.3});fx.ring(this.p,this.k.r*3.4,'#ffe27a');fx.dust(m,8,this.k.r);snd.play('pop');drop(this.o.root);foes.splice(foes.indexOf(this),1);
    game.pts+=this.k.pts;game.kills++;m.y+=.5;fx.say(m,'+'+this.k.pts+'ポイント','pt');if(this.spot)this.spot.t=40;if(this.kind=='dragon'){snd.play('chest');banner('ドラゴンを たおした！','すごい！ +10ポイント')}else if(this.raid&&!foes.some(f=>f.raid))snd.play('wave');hud()}
  update(dt){
    const p=this.p,k=this.k,dx=me.p.x-p.x,dz=me.p.z-p.z,d=hyp(dx,dz);this.t+=dt;this.cool-=dt;this.hurt-=dt;this.alert=(this.alert||0)-dt;if(this.lit&&this.hurt<.08)this.flash(false);
    let tx=null,tz,want=0; const canSee=me.down<=0&&Math.abs(me.p.y-p.y)<4, chase=canSee&&d<(this.raid?(this.alert>0?13:this.arrived?6.5:5):(this.alert>0?26:13));
    if(this.at>=0){const l=this.bang?1.7:this.kind=='dragon'?1.5:.95,old=this.at;this.at+=dt/l;if(this.bang){this.yaw=turn(this.yaw,Math.atan2(this.bx-p.x,this.bz-p.z),dt*8)}else if(this.at<.45)this.yaw=turn(this.yaw,Math.atan2(dx,dz),dt*7);
      if(old<.55&&this.at>=.55){if(this.bang)smash(this);else if(this.fire)this.breathe();else if(d<k.reach+me.r0+.35&&Math.abs(me.p.y-p.y)<2.2+(k.h>3?2:0)&&Math.abs(ang(Math.atan2(dx,dz)-this.yaw))<1.1)hurtMe(k.dmg,p)}
      if(this.at>=1){this.at=-1;this.bang=false;this.fire=false;this.cool=.9+R()*1.1}}
    else if(game.over){this.o.root.position.y+=0}
    else if(chase&&!(this.route&&this.arrived===false&&this.inside)){tx=me.p.x;tz=me.p.z;want=1;const rch=k.reach+me.r0;if(d<rch*.9){want=0;this.yaw=turn(this.yaw,Math.atan2(dx,dz),dt*7)}if(this.cool<0){if(k.shoot&&d>4.5&&d<22){this.at=0;this.fire=true;snd.play('roar',vol(p))}else if(d<rch&&Math.abs(me.p.y-p.y)<2.5)this.at=0}}
    else if(this.raid){const w=this.route[0];if(w){tx=w[0];tz=w[1];want=1;this.inside=w[2]===1;if(hyp(tx-p.x,tz-p.z)<.8+(this.kind=='dragon'?1.2:0)){this.route.shift();if(!this.route.length){this.arrived=true;this.inside=false;this.home=[p.x,p.z]}}}else this.stroll(dt,2.2)}
    else this.stroll(dt,9);
    if(tx===null&&this.go){tx=this.go[0];tz=this.go[1];want=.42;if(hyp(tx-p.x,tz-p.z)<.5){this.go=null;tx=null;want=0}}
    if(tx!==null&&want>0)this.yaw=turn(this.yaw,Math.atan2(tx-p.x,tz-p.z),dt*6);
    this.sp+=(want-this.sp)*Math.min(1,dt*6);const v=k.spd*this.sp*(this.raid&&!this.arrived&&!chase?.8:1)*(game.easy?.75:1);
    p.x+=(Math.sin(this.yaw)*v+this.kx)*dt;p.z+=(Math.cos(this.yaw)*v+this.kz)*dt;this.kx*=Math.exp(-dt*6);this.kz*=Math.exp(-dt*6);
    for(const f of foes)if(f!==this){const x=p.x-f.p.x,z=p.z-f.p.z,m=(k.r+f.k.r)*.85,q=x*x+z*z;if(q<m*m&&q>1e-4){const s=Math.sqrt(q),c=(m-s)*.5;p.x+=x/s*c;p.z+=z/s*c}}
    if(d<k.r+.4&&d>.01&&this.at<0&&canSee){p.x-=dx/d*(k.r+.4-d);p.z-=dz/d*(k.r+.4-d)}
    if(this.kind!='dragon'){world.push(p,k.r*.6);if(!this.inside)walls(p,Math.min(.5,k.r),.8,Math.max(.95,k.h*.7))}else if(nearHouse(p.x,p.z,.6)&&house.hits<HITS){const s=[[-2.2-p.x,0],[17.6-p.x,0],[0,-12.2-p.z],[0,5.2-p.z]].sort((a,b)=>hyp(...a)-hyp(...b))[0];p.x+=s[0]*.2;p.z+=s[1]*.2}
    edge(p);const g=Math.max(floor(p.x,p.z,p.y,.7),k.fly?WATER:WATER-.5);if(p.y>g+.05){this.vy-=20*dt;p.y=Math.max(g,p.y+this.vy*dt)}else{p.y+=(g-p.y)*Math.min(1,dt*14);this.vy=0}
    this.draw()}
  stroll(dt,r){this.wait-=dt;if(this.wait<0&&!this.go){this.wait=2+R()*4;const a=R()*6.28,q=R()*r;this.go=[this.home[0]+Math.cos(a)*q,this.home[1]+Math.sin(a)*q]}else if(this.go&&this.wait<-6){this.go=null;this.wait=1}}
  breathe(){const s=V(Math.sin(this.yaw)*3.2,3,Math.cos(this.yaw)*3.2).add(this.p);const t=V(me.p.x,me.p.y+.7,me.p.z).sub(s).normalize();for(const a of[-.22,0,.22]){shot({p:s.clone(),v:t.clone().applyAxisAngle(UP,a).multiplyScalar(13),foe:this.k.dmg,r:.6,life:2.4,look:'fireball',trail:['#ff7a1a','#ffd84d']})}snd.play('fire')}
  draw(){const q=this.o.root;q.visible=this.mid.distanceTo(cam.position)>this.k.r+.7;q.position.copy(this.p);q.rotation.y=this.yaw;poseMonster(this.o,this.t,this.sp,game.over&&this.raid?(this.t*1.1)%1:this.at,this.bang||game.over)}
}
const ang=a=>Math.atan2(Math.sin(a),Math.cos(a)), turn=(a,b,k)=>a+ang(b-a)*Math.min(1,k), vol=p=>clamp(1.25-p.distanceTo(me.p)/45,0,1);
me.r0=.3;

// ---- attacks on the house: one bang at a time, with a pause after each
function smash(f){const n=house.hits;const r=house.hit(f.p.x,-f.p.z),c=V(r.x,1.2,-r.y);fx.dust(c,r.big?34:20,3.4);fx.debris(c,r.last?70:r.big?46:26,3.2);fx.burst(V(f.bx,f.p.y+1,f.bz),12,{c:['#fff','#ffe27a'],speed:6,life:.3,size:.3});snd.play('crash',.35+.65*vol(f.p));shake=Math.max(shake,r.big?.55:.3);document.body.classList.remove('bang');void document.body.offsetWidth;document.body.classList.add('bang');hud();raidT=gap();
  if(house.hits>=HITS)return over(); const left=HITS-house.hits;if(left==12)banner('はしらが おれてきた！','おうちは あと '+left+'かいで なくなる');else if(left==5)banner('おうちが あぶない！','あと 5かいで なくなっちゃう')}
const gap=()=>(Math.max(5.5,10.5-game.wave*.45)+R()*4.5)*(game.easy?1.7:1);
function siege(dt){if(game.over)return;const l=foes.filter(f=>f.raid&&f.arrived&&!f.route.length);if(!l.length){raidT=Math.max(raidT,3.5);return}raidT-=dt;if(raidT>0||foes.some(f=>f.bang))return;
  const c=l.filter(f=>f.at<0&&f.hurt<0&&(f.alert||0)<4.6&&f.p.distanceTo(me.p)>1.5);if(!c.length){raidT=.4;return}const f=c[R()*c.length|0],i=house.next(f.p.x,-f.p.z),[x,y]=i==24?[6.4,4.6]:[[1.6,4.8,8,11.2][i%4],[1.6,4.6,7.6][(i%12)>>2]];f.bx=x;f.bz=-y;f.at=0;f.bang=true;f.go=null;snd.play('warn',.4+.6*vol(f.p));const m=f.mid;m.y+=f.k.h*.7;fx.say(m,'！','warn')}
const WAYS={ // ways to the house; 1 marks steps through a door
  n:{at:[4,-78],out:()=>[[R()*11+1,-10.4]],inn:[[12,-10.8],[15.2,-9],[14.6,-5.9],[12.4,-5.9,1],[10.6,-5.5,1],[9.2,-4.4,1]]},
  w:{at:[-62,-8],out:()=>[[-1.2,-1-R()*7.5]],inn:[[-1.5,3.5],[3.2,3.4],[3.2,.3,1],[3.2,-1.6,1],[4.4,-3,1]]},
  s:{at:[8,72],out:()=>[[1+R()*11,3.1],[1+R()*11,1.2]],inn:[[9.5,3.4],[9.5,-.6,1],[9.5,-2.2,1],[8.8,-3.6,1]]},
  e:{at:[70,-6],out:()=>[[14.2,-1-R()*2.8]],inn:[[16,-5.9],[12.4,-5.9,1],[10.6,-5.5,1],[9.4,-4.2,1]]}};
const FROM={n:'きたの もり',w:'にしの もり',s:'みなみの もり',e:'ひがしの はら'};
function wave(){game.wave++;const w=game.wave,pool=['deer','deer',...(w>1?['slime','bat','deer']:[]),...(w>1?['boar']:[]),...(w>2?['wolf','boar']:[]),...(w>3?['spider','spider']:[]),...(w>4?['bear','bear']:[]),...(w>6?['oni','oni']:[])],n=Math.min(13,2+w),ks=['n','w','s','e'],a=w==1?'n':ks[R()*4|0],b=w>2?ks[R()*4|0]:a,list=[];
  for(let i=0;i<n;i++)list.push(w==4&&i==0?'spider':w==5&&i==0||w==3&&i==0?(w==5?'bear':'wolf'):w==2&&i==0?'boar':w==7&&i==0?'oni':pool[R()*pool.length|0]);if(w%5==0)list.unshift('dragon');
  list.forEach((k,i)=>{const s=WAYS[i%2?b:a],f=new Foe(k,s.at[0]+(R()-.5)*26,s.at[1]+(R()-.5)*14,true);f.route=(k!='dragon'&&R()<.42?s.inn:s.out()).map(q=>[...q]);if(k=='dragon'){const o={n:[6,-13],w:[-3.4,-4],s:[6,6.6],e:[18.6,-4]}[i%2?b:a];f.route=[o]}f.wait=0});
  game.next=80;snd.play('wave');const nm=KINDS[list[0]].name;banner('だい '+w+'かい',FROM[a]+'から '+nm+(list[0]=='dragon'?'が とんできた！':'たちが おりてきた！'));if(list[0]=='dragon')snd.play('roar');hud()}
// the ones that live out in the world
const spots=[];{const q=rnd(31),add=(k,x,z)=>spots.push({k,x,z,t:0,f:null}),around=(ks,x,z,r)=>ks.forEach(k=>{const a=q()*6.28,d=Math.sqrt(q())*r;add(k,x+Math.cos(a)*d,z+Math.sin(a)*d)}),P=PLACES;
  around(['oni','oni','oni'],P.fort.x,P.fort.z,14);around(['bat','bat','bat','spider'],P.shrine.x+4,P.shrine.z,18);around(['slime','slime','slime','slime'],P.flowers.x,P.flowers.z,32);around(['wolf','wolf','boar','bat'],P.village.x,P.village.z,28);add('dragon',P.dragon.x,P.dragon.z);
  around(['deer','deer','deer'],62,45,16);around(['deer','deer'],-55,45,16);around(['slime','slime'],66,-40,14);around(['boar','boar'],-60,-62,16);around(['bear'],20,-125,18);around(['bear','wolf'],-80,-120,24);around(['spider','spider'],-110,40,18);around(['slime','slime','deer'],150,30,18);around(['boar','deer','deer'],-20,100,20);around(['wolf','wolf'],130,-80,18);around(['bear','spider'],70,-190,20);around(['deer','boar'],60,120,16);around(['oni'],-20,-215,14)}
function dwellers(dt){for(const s of spots){if(s.f&&s.f.dead)s.f=null;const d=hyp(s.x-me.p.x,s.z-me.p.z);if(!s.f){s.t-=dt;if(s.t<=0&&d<112&&d>22){s.f=new Foe(s.k,s.x,s.z);s.f.spot=s}}else if(d>150&&hyp(s.f.p.x-me.p.x,s.f.p.z-me.p.z)>130){drop(s.f.o.root);foes.splice(foes.indexOf(s.f),1);s.f=null}}}

// ---- shots
const shots=[]; const SHAPE={};
function shape(n){if(!SHAPE[n]){const g=n=='arrow'?new T.CylinderGeometry(.018,.018,.8,5).rotateX(PI/2):n=='rocket'?new T.CapsuleGeometry(.11,.34,4,10).rotateX(PI/2):n=='bullet'?new T.CapsuleGeometry(.05,.3,3,8).rotateX(PI/2):new T.SphereGeometry(1,14,10);SHAPE[n]=[g,new T.MeshBasicMaterial({color:{arrow:'#ffe9b0',rocket:'#ff5a3c',bullet:'#7ff4ff',pellet:'#fff27a',big:'#4ff2ff',fireball:'#ffa030',flame:'#ff9a3a'}[n]||'#fff',toneMapped:false})]}const m=new T.Mesh(...SHAPE[n]),s={big:.42,fireball:.38,flame:.22,pellet:.07}[n];if(s)m.scale.setScalar(s);return m}
function shot(o){o.m=o.look=='bomb'?weapon('bomb'):o.look=='axe'?weapon('axe'):shape(o.look);if(o.big)o.m.scale.setScalar(o.big);o.t=0;o.seen=new Set();sc.add(o.m);o.m.position.copy(o.p);shots.push(o);return o}
function blast(p,r,dmg,push=7){fx.boom(p,r);snd.play('boom',Math.max(.2,vol(p)));shake=Math.max(shake,.22*vol(p));for(const f of[...foes]){const d=f.mid.distanceTo(p)-f.k.r;if(d<r)f.damage(dmg*(1-.45*Math.max(0,d)/r),p,push)}}
function flyShots(dt){for(let i=shots.length;i--;){const s=shots[i];s.t+=dt;let end=s.t>s.life;const old=a1.copy(s.p).clone();
    if(s.home){const f=s.home.dead?null:s.home;if(f){const w=f.mid.sub(s.p).normalize();const v=s.v.length();s.v.normalize().lerp(w,Math.min(1,dt*7)).normalize().multiplyScalar(v)}}
    if(s.back){if(s.t>.5){const w=V(me.p.x,me.p.y+.8,me.p.z).sub(s.p),d=w.length();s.v.lerp(w.multiplyScalar(17/d),Math.min(1,dt*9));if(d<.9)end=true;if(!s.turned){s.turned=1;s.seen.clear()}}s.m.rotation.x+=dt*22}
    if(s.g)s.v.y-=s.g*dt;if(!s.still)s.p.addScaledVector(s.v,dt);const step=V().subVectors(s.p,old),L=step.length();
    const g=height(s.p.x,s.p.z);let hit=false;if(s.look=='bomb'){const y=floor(s.p.x,s.p.z,s.p.y,.3)+.12;if(s.p.y<y){s.p.y=y;s.v.y=Math.abs(s.v.y)*.35;s.v.x*=.55;s.v.z*=.55}}else if(s.p.y<g&&!s.back)hit=true;
    if(!hit&&L>0&&!s.back&&house.active&&(nearSolid(s.p.x,s.p.z)||nearSolid(old.x,old.z))&&house.ray(old,step.clone().divideScalar(L),L+.05)!==null){if(s.look=='bomb'){s.p.copy(old);s.v.x*=-.4;s.v.z*=-.4}else hit=true}
    if(s.foe){if(me.down<=0&&s.p.distanceTo(V(me.p.x,me.p.y+.8,me.p.z))<s.r+.45){hurtMe(s.foe,old);hit=true}}
    else if(!s.still)for(const f of[...foes]){if(s.seen.has(f))continue;const m=f.mid,ry=f.k.h*.5+s.r+.1;const t=L?clamp(V().subVectors(m,old).dot(step)/(L*L),0,1):0,q=old.clone().addScaledVector(step,t);if(hyp(q.x-m.x,q.z-m.z)<f.k.r+s.r+.12&&Math.abs(q.y-m.y)<ry){s.seen.add(f);if(s.boom){hit=true;break}f.damage(s.dmg,old,s.push??2.5);if(!s.pierce){hit=true;break}}}
    if(s.trail&&R()<dt*(s.dense||45))fx.burst(s.p,1,{c:s.trail,speed:.4,life:.35,size:s.look=='bullet'?.12:.28,grow:.2,a:.8});
    if(s.fuse&&s.t>s.fuse)end=true;if(s.fuse&&s.big>1&&Math.floor(s.t*4)!=Math.floor((s.t-dt)*4)){fx.ring(s.p,1.1,'#ff5a3c',.25);snd.play('click')}
    if(hit||end){if(s.boom&&(hit||s.fuse||s.look=='rocket'))blast(s.p,s.boom,s.dmg);else if(hit)fx.burst(s.p,5,{c:s.trail||'#fff',speed:3,life:.25,size:.16});s.look=='bomb'||s.look=='axe'?drop(s.m):sc.remove(s.m);shots.splice(i,1);continue}
    s.m.position.copy(s.p);if(s.look=='arrow'||s.look=='rocket'||s.look=='bullet')s.m.lookAt(a1.copy(s.p).add(s.v))}}
const RANGE={gun:34,gatling:26,bow:40,bazooka:36,bomb:12,wand:26};
function target(range,wide){let b=null,bs=1/0;const c=look.yaw+PI,m=hyp(stick.x,stick.y)>.2;for(const f of foes){const dx=f.p.x-me.p.x,dz=f.p.z-me.p.z,d=hyp(dx,dz)-f.k.r;if(d>range||Math.abs(f.p.y-me.p.y)>9+d*.4)continue;const a=Math.atan2(dx,dz),q=Math.min(Math.abs(ang(a-c)),m?Math.abs(ang(a-me.yaw)):9);if(q>wide&&d>5)continue;const s=d*(1+q*1.4);if(s<bs){bs=s;b=f}}return b}
let aim=null;
function attack(which){ // 'a' or 'b'
  if(me.down>0||me.dash>0||me.spin>0)return;const id=cur(),w=WPN[id],T0=time;if(which=='b'){if((me.cd[id]||0)>0)return;if(me.at>=0&&me.at<.6)return}else if(me.at>=0&&me.at<(id=='gatling'?1:.82))return;
  const mel=!RANGE[id],t=target(mel?(id=='spear'?4.6:3.6):RANGE[id],mel?3.2:.95);if(t)me.yaw=Math.atan2(t.p.x-me.p.x,t.p.z-me.p.z);else if(!mel&&game.state=='play')me.yaw=look.yaw+PI;
  me.t=t;me.at=0;me.len=DUR[id];me.done=false;me.which=which;me.pose=w.pose;if(which=='b'){me.cd[id]=w.cd;me.cdm=w.cd}
  if(id=='sword'){me.combo=T0-(me.last||0)<.75?(me.combo+1)%3:0}else me.combo=0;me.last=T0;
  if(which=='b'){if(id=='sword'){me.spin=.7;me.len=.7;me.pose='spin'}if(id=='spear'){me.dash=.42;me.len=.42;me.hitset=new Set();snd.play('heavy')}if(id=='hammer'){me.len=.8}}
  if(id=='gatling'&&which=='a')strike()}
const power=()=>me.pow*(me.buff>0?2:1), muzzle=()=>fwd(me.yaw).multiplyScalar(.75).add(V(me.p.x,me.p.y+.92,me.p.z)).add(V(-Math.cos(me.yaw)*.2,0,Math.sin(me.yaw)*.2));
function arc(r,wide,dmg,push,all){let n=0;for(const f of[...foes]){const dx=f.p.x-me.p.x,dz=f.p.z-me.p.z,d=hyp(dx,dz)-f.k.r;if(d<r&&Math.abs(f.p.y-me.p.y)<2.4&&(all||d<.3||Math.abs(ang(Math.atan2(dx,dz)-me.yaw))<wide)){f.damage(dmg,me.p,push);n++}}if(n)shake=Math.max(shake,.09);return n}
function strike(){me.done=true;const id=cur(),b=me.which=='b',k=power(),t=me.t&&!me.t.dead?me.t:null,s=muzzle(),dir=(t?t.mid.sub(s):fwd(me.yaw).setY(-.02)).normalize(),spread=(a,y=0)=>dir.clone().applyAxisAngle(UP,a).add(V(0,y,0)).normalize();
  if(id=='sword'){if(b)return;fx.slash(me.o.root,2.1,me.combo==1?-1:me.combo==2?0:1);snd.play('swing');arc(2.3,1.35,(me.combo==2?36:22)*k,me.combo==2?7:3)}
  if(id=='axe'){if(b){shot({p:s,v:dir.multiplyScalar(17),dmg:48*k,r:.5,life:3,look:'axe',back:1,pierce:1,trail:['#dfeaf5']});snd.play('heavy')}else{fx.slash(me.o.root,2.3,0,'#ffe9b0');snd.play('heavy');arc(2.4,1,54*k,5)}}
  if(id=='hammer'){const p=fwd(me.yaw).multiplyScalar(b?.4:1.4).add(me.p);p.y=floor(p.x,p.z,me.p.y);fx.ring(p,b?6.5:2.2,'#ffe08a',.5);fx.dust(p,b?26:9,b?3:.6);snd.play(b?'boom':'heavy');shake=Math.max(shake,b?.4:.14);if(b)arc(6.3,9,58*k,13,true);else arc(2.5,1.1,42*k,12)}
  if(id=='spear'&&!b){fx.burst(s.clone().addScaledVector(dir,1.4),5,{c:'#e8f6ff',speed:2,life:.2,size:.22});snd.play('swing');arc(3.4,.42,27*k,4)}
  if(id=='bow'){for(const a of b?[-.3,-.15,0,.15,.3]:[0])shot({p:s.clone(),v:spread(a,.02).multiplyScalar(36),dmg:(b?30:27)*k,r:.15,life:1.6,g:3,look:'arrow',trail:['#fff2c0'],dense:30});snd.play('arrow')}
  if(id=='gun'){if(b){shot({p:s,v:dir.multiplyScalar(30),dmg:80*k,r:.55,life:1.6,look:'big',pierce:1,push:8,trail:['#4ff2ff','#fff'],dense:120});snd.play('big');shake=.12}else{shot({p:s,v:dir.multiplyScalar(44),dmg:17*k,r:.12,life:1,look:'bullet',trail:['#7ff4ff'],dense:30});snd.play('shoot')}fx.burst(muzzle(),4,{c:'#aef8ff',speed:2,life:.15,size:.3})}
  if(id=='gatling'){if(b){for(let i=0;i<26;i++)shot({p:s.clone(),v:spread((i-12.5)*.085,(R()-.5)*.08).multiplyScalar(30+R()*8),dmg:15*k,r:.12,life:.8,look:'pellet'});snd.play('big')}else{shot({p:s,v:spread((R()-.5)*.07,(R()-.5)*.04).multiplyScalar(46),dmg:6.5*k,r:.12,life:.8,look:'pellet',push:.8});snd.play('rapid')}fx.burst(muzzle(),2,{c:['#fff27a','#ffb02e'],speed:2,life:.1,size:.3})}
  if(id=='bazooka'){for(const a of b?[-.22,0,.22]:[0])shot({p:s.clone(),v:spread(a,.03).multiplyScalar(23),dmg:56*k,r:.25,life:2.2,g:.8,look:'rocket',boom:3.3,trail:['#8d8580','#ffb02e','#d0c8c0'],dense:90});snd.play('rocket');shake=Math.max(shake,.12)}
  if(id=='bomb'){if(b)shot({p:fwd(me.yaw).multiplyScalar(.8).add(V(me.p.x,me.p.y+.2,me.p.z)),v:V(),still:1,dmg:150*k,r:.3,life:9,fuse:3,look:'bomb',boom:7,big:2.6});else{const d=t?clamp(hyp(t.p.x-s.x,t.p.z-s.z),2,12):7,v=Math.sqrt(d*14*.6);shot({p:s,v:fwd(me.yaw).multiplyScalar(v).setY(v*.85),g:14,dmg:58*k,r:.25,life:9,fuse:1.6,look:'bomb',boom:3.4,big:1.1})}snd.play('throw')}
  if(id=='wand'){if(b){const l=foes.filter(f=>f.p.distanceTo(me.p)<17).slice(0,9);for(const f of l){fx.bolt(f.p);f.damage(62*k,me.p,3)}if(!l.length)for(let i=0;i<4;i++){const q=V(me.p.x+(R()-.5)*9,0,me.p.z+(R()-.5)*9);q.y=height(q.x,q.z);fx.bolt(q)}snd.play('bolt');shake=.25}else{shot({p:s.setY(s.y+.5),v:dir.multiplyScalar(17),dmg:26*k,r:.35,life:2.4,look:'flame',home:t,trail:['#ff7a1a','#ffd84d','#ff4a2e'],dense:90});snd.play('fire')}}}
function hurtMe(n,from){if(me.safe>0||me.down>0||game.state!='play'||game.over)return;me.hp-=n*(game.easy?.5:1);me.safe=.7;me.hurt=5;shake=Math.max(shake,.2);snd.play('hurt');const d=V(me.p.x-from.x,0,me.p.z-from.z).normalize();me.kx=d.x*6;me.kz=d.z*6;fx.burst(V(me.p.x,me.p.y+.9,me.p.z),10,{c:['#ff5a4a','#fff'],speed:4,life:.3,size:.22});document.body.classList.remove('ouch');void document.body.offsetWidth;document.body.classList.add('ouch');
  if(me.hp<=0){me.hp=0;me.down=3.2;me.at=-1;snd.play('down');banner('やられた…','だいじょうぶ！ おうちで ふっかつするよ')}hud()}
function goHome(){if(me.down>0||(me.homeCd||0)>0)return;fx.burst(V(me.p.x,me.p.y+.8,me.p.z),24,{c:['#8ff0ff','#fff'],speed:4,life:.6,size:.3});me.p.set(8,.6,5.5);me.p.y=height(8,5.5);me.vy=0;look.yaw=0;me.yaw=PI;me.homeCd=6;fx.ring(me.p,2.4,'#8ff0ff');snd.play('chest')}
function jump(){if(me.down>0)return;if(me.ground){me.vy=8.2;me.ground=false;me.jumped=time;snd.play('jump');fx.dust(me.p,4,.3)}}

function player(dt){
  const p=me.p;for(const k in me.cd)me.cd[k]=Math.max(0,me.cd[k]-dt);me.safe-=dt;me.hurt-=dt;me.homeCd=(me.homeCd||0)-dt;if(me.buff>0){me.buff-=dt;if(R()<dt*14)fx.burst(V(p.x,p.y+.7,p.z),1,{c:['#ffe27a','#ffb02e'],speed:.6,up:1.6,life:.6,size:.22,w:.8});if(me.buff<=0)hud()}
  if(me.down>0){me.down-=dt;me.o.root.rotation.x=Math.max(-PI/2,me.o.root.rotation.x-dt*5);if(me.down<=0){me.hp=me.max;me.o.root.rotation.x=0;me.p.set(8,height(8,5.5),5.5);me.safe=3;fx.ring(me.p,2.4,'#8ff0ff');snd.play('chest');hud()}else{p.y=floor(p.x,p.z,p.y);me.o.root.position.set(p.x,p.y+.15,p.z);poseHero(me.o,time,0,false,null,-1,0,dt);return}}
  if(me.hurt<0&&me.hp<me.max){me.hp=Math.min(me.max,me.hp+dt*9);hpBar()}
  let x=(keys.r?1:0)-(keys.l?1:0)+stick.x,y=(keys.f?1:0)-(keys.b?1:0)+stick.y,m=Math.min(1,hyp(x,y));const wet=p.y<WATER-.6;
  if(btn.a)attack('a');if(btn.b){attack('b');btn.b=0}
  if(m>.12){const a=Math.atan2(x,y),d=look.yaw+PI-a;const busy=me.at>=0&&me.at<.7;if(!busy)me.yaw=turn(me.yaw,d,dt*13);me.mv=d}else m=0;
  const slowed=me.at>=0&&me.at<.75?(RANGE[cur()]?.55:.35):1;me.sp+=(m-me.sp)*Math.min(1,dt*12);let v=me.spd*me.sp*slowed*(wet?.55:1);const mv=m?me.mv:me.yaw;let vx=Math.sin(mv)*v,vz=Math.cos(mv)*v;
  if(me.dash>0){me.dash-=dt;vx=Math.sin(me.yaw)*17;vz=Math.cos(me.yaw)*17;me.safe=Math.max(me.safe,.15);fx.burst(V(p.x,p.y+.8,p.z),2,{c:['#e8f6ff','#8fd4ff'],speed:1,life:.3,size:.35});for(const f of[...foes])if(!me.hitset.has(f)&&f.p.distanceTo(p)<f.k.r+1.7){me.hitset.add(f);f.damage(56*power(),p,9);shake=.15}}
  if(me.spin>0){const o=me.spin;me.spin-=dt;me.o.hip.rotation.y+=dt*24;for(const q of[.62,.4,.18])if(o>q&&me.spin<=q){fx.slash(me.o.root,2.7,2);snd.play('swing');arc(2.9,9,26*power(),5,true)}}
  vx+=me.kx||0;vz+=me.kz||0;me.kx=(me.kx||0)*Math.exp(-dt*8);me.kz=(me.kz||0)*Math.exp(-dt*8);
  p.x+=vx*dt;p.z+=vz*dt;world.push(p,.3);{const on=p.x>3.4&&p.x<7.7&&p.z<-5.45&&p.z>-6.4&&house.alive[18]&&house.alive[17];if(!on)me.stair=false;else if(m&&(p.x>7&&p.y<1.2&&Math.sin(mv)<-.4||p.x<4.2&&p.y>3&&Math.sin(mv)>.4))me.stair=true;if(me.stair)p.z=clamp(p.z,-6.2,-5.6);else walls(p,.27)}edge(p); // the stairs are narrow
  // look a little ahead for steps, so that walls do not stop us at a stair
  let g=Math.max(floor(p.x,p.z,p.y),WATER-.95);if(me.ground&&m&&nearHouse(p.x,p.z)){const h=floor(p.x+Math.sin(mv)*.3,p.z+Math.cos(mv)*.3,p.y);if(h>g&&h-p.y<.55)g=h}
  if(me.ground){if(p.y-g>.6){me.ground=false;me.vy=0}else{p.y+=(g-p.y)*Math.min(1,dt*18)}}
  else{const glide=btn.j&&me.vy<0;me.vy-=(glide?6:21)*dt;if(glide)me.vy=Math.max(me.vy,-1.9);me.gliding=glide&&time-me.jumped>.5;if(me.vy>0&&nearHouse(p.x,p.z)&&house.ray(V(p.x,p.y+1.2,p.z),UP,.5)!==null)me.vy=0;p.y+=me.vy*dt;if(p.y<=g){if(me.vy<-6)fx.dust(V(p.x,g+.1,p.z),6,.4);p.y=g;me.ground=true;me.gliding=false;me.vy=0}}
  if(wet&&m&&R()<dt*12)fx.burst(V(p.x,WATER,p.z),2,{c:'#d8f4fb',speed:1.4,up:1.4,g:6,life:.4,size:.2});
  if(m>.7&&me.ground&&!wet&&R()<dt*5)fx.burst(V(p.x,p.y+.08,p.z),1,{c:'#d8cbb0',speed:.5,up:.5,life:.45,size:.3,grow:1,a:.4});
  if(me.at>=0){const id=cur();me.at+=dt/me.len;const h=RANGE[id]&&id!='bomb'&&id!='wand'?.05:.36;if(!me.done&&me.at>=h&&me.dash<=0&&me.spin<=0&&!(me.which=='b'&&(id=='spear'||id=='sword')))strike();if(me.at>=1){me.at=-1;me.done=false}}
  for(const c of world.chests)if(!c.open&&hyp(c.x-p.x,c.z-p.z)<1.7){c.open=1;c.t=150;me.buff=45;me.hp=me.max;snd.play('chest');fx.burst(V(c.x,height(c.x,c.z)+.8,c.z),40,{c:['#ffe27a','#fff','#ffb02e'],speed:4,up:4,g:6,life:1.1,size:.28});banner('たからばこ！','45びょうの あいだ ちからが 2ばい');hud()}else if(c.open&&(c.t-=dt)<0)c.open=0;
  drawMe(dt,m)}
let canopy=null;
function drawMe(dt,m=0){const r=me.o.root;r.position.copy(me.p);r.rotation.y=me.yaw;const w=WPN[cur()];poseHero(me.o,time,me.sp,!me.ground,me.spin>0?'spin':w?.pose,me.at,me.combo,dt);r.visible=!(me.safe>0&&me.safe<2.9&&me.down<=0&&game.state=='play'&&Math.floor(time*14)%2&&me.dash<=0);
  if(!canopy){const g=new T.SphereGeometry(1.15,16,5,0,6.283,0,.95).scale(1.25,.8,.8);canopy=new T.Mesh(g,new T.MeshLambertMaterial({color:0xe2472f,side:T.DoubleSide}));sc.add(canopy)}canopy.visible=!!me.gliding;canopy.position.set(me.p.x,me.p.y+1.35,me.p.z);canopy.rotation.y=me.yaw}

// ---- camera
const head=V(),want=V();let expo=1.15;
function camera(dt){look.idle+=dt;if(TOUCH&&look.idle>.9&&me.sp>.4&&Math.abs(stick.x)>.25&&stick.y>-.5)look.yaw-=stick.x*dt*.95;
  head.set(me.p.x,me.p.y+1.3,me.p.z);const inside=house.active&&nearHouse(me.p.x,me.p.z,0)&&house.ray(V(me.p.x,me.p.y+1,me.p.z),UP,4)!==null;look.want=inside?3.1:innerWidth<innerHeight?6.4:5.4;const q=Math.cos(look.pitch);want.set(Math.sin(look.yaw)*q,Math.sin(look.pitch),Math.cos(look.yaw)*q);
  let d=look.want;if(house.active&&nearHouse(me.p.x,me.p.z,7)){const h=house.ray(head,want,d+.25);if(h!==null)d=Math.max(.7,h-.25)}look.dist+=(d-look.dist)*Math.min(1,dt*(d<look.dist?22:4));cam.position.copy(head).addScaledVector(want,look.dist);const g=height(cam.position.x,cam.position.z)+.35;if(cam.position.y<g)cam.position.y=g;if(cam.position.y<WATER+.3)cam.position.y=WATER+.3;
  cam.lookAt(head.x,head.y+.15,head.z);if(shake>0){cam.position.x+=(R()-.5)*shake;cam.position.y+=(R()-.5)*shake;shake=Math.max(0,shake-dt*1.1)}light(inside?2.2:1.15,dt);if(me.o&&look.dist<1)me.o.root.visible=false}
function light(e,dt){expo+=(e-expo)*Math.min(1,dt*3);rd.toneMappingExposure=expo;const k=1.15/expo;sun.intensity=2.9*k;hemi.intensity=2*k}

// ---- screens
const show=s=>{game.state=s;document.body.dataset.s=s;for(const e of document.querySelectorAll('[data-screen]'))e.hidden=!e.dataset.screen.split(' ').includes(s);size()};
let stageYaw=0;
function stage(dt){ // the hero stands in the garden, the house behind
  const s=game.state,port=innerWidth<innerHeight;if(s=='title'||s=='load'){const a=time*.07+.5,r=port?27:19;cam.position.set(6.2+Math.sin(a)*r,7.5+Math.sin(time*.13)*1.5,-3+Math.cos(a)*r);const g=height(cam.position.x,cam.position.z)+1.5;cam.position.y=Math.max(cam.position.y,g);cam.lookAt(6.2,port?3.6:2.6,-4);me.o.root.visible=false}
  else{me.p.set(6.4,0,9);const w=s=='weapon'||s=='guide';stageYaw=turn(stageYaw,w?.95:Math.sin(time*.6)*.35,dt*5);me.yaw=stageYaw;me.sp=0;me.ground=true;for(const k in me.cd)me.cd[k]=0;if(me.dash>0)me.dash-=dt;if(me.spin>0){const o=me.spin;me.spin-=dt;me.o.hip.rotation.y+=dt*24;for(const q of[.62,.4,.18])if(o>q&&me.spin<=q){fx.slash(me.o.root,2.7,2);snd.play('swing')}}
    if(me.at>=0){me.at+=dt/me.len;if(!me.done&&me.at>=(RANGE[cur()]&&cur()!='bomb'&&cur()!='wand'?.05:.36)&&!(me.which=='b'&&(cur()=='spear'||cur()=='sword')))strike();if(me.at>=1)me.at=-1}me.safe=0;drawMe(dt);if(me.dash>0)me.o.root.position.add(fwd(me.yaw).multiplyScalar(Math.sin(me.dash/.42*PI)*1.6));me.o.root.visible=true;const z=port?(w?6.8:5.6):(w?4.6:3.9);cam.position.set(6.4,1.25,9+z);cam.lookAt(6.4,.95,9)}
  light(1.15,dt)}
const thumbs={};
function makeThumbs(){const c=document.createElement('canvas'),r=new T.WebGLRenderer({canvas:c,alpha:true,antialias:true,preserveDrawingBuffer:true});r.setSize(176,176,false);r.toneMapping=T.AgXToneMapping;r.toneMappingExposure=1.25;const s=new T.Scene(),q=new T.PerspectiveCamera(26,1,.1,60),l=new T.DirectionalLight(0xfff4e0,3.4);l.position.set(1.5,2.5,3);s.add(l,new T.HemisphereLight(0xffffff,0xb8a888,2.4));
  const snap=(k,o,a,zoom=1,cy)=>{s.add(o);o.rotation.y=a;o.updateMatrixWorld(true);const b=new T.Box3().setFromObject(o),m=b.getCenter(V()),z=b.getSize(V()),R0=Math.max(z.x,z.y,z.z*.8)*.5/zoom;if(cy)m.y=b.max.y-R0*.95;q.position.set(m.x,m.y+R0*.35,m.z+R0/Math.tan(13*PI/180)+z.z*.3);q.lookAt(m);r.render(s,q);thumbs[k]=c.toDataURL();s.remove(o)};
  for(const h of HEROES){const o=hero(h.id);poseHero(o,0,0,false,null,-1,0,1);snap(h.id,o.root,.35,1.75,1)}for(const w of WEAPONS){const g=new T.Group(),i=weapon(w.id);i.rotation.set(w.id=='bow'?0:-.72,w.id=='bow'?1.1:0,0);const h=new T.Group();h.add(i);h.rotation.y=w.id=='bow'?0:1.25;g.add(h);snap(w.id,g,.0,1.12)}for(const k in KINDS){const o=monster(k);poseMonster(o,.4,0,-1);snap(k,o.root,.6,1.05)}r.dispose();r.forceContextLoss?.()}
const img=(k,c='')=>`<img class="${c}" src="${thumbs[k]}" alt="">`, dots=n=>'<i>'+[1,2,3,4,5].map(i=>`<s class="${i<=n?'on':''}"></s>`).join('')+'</i>';
function heroScreen(){$('heroes').innerHTML=HEROES.map(h=>`<button data-h="${h.id}" aria-label="${h.name}" aria-pressed="${h.id==me.id}">${img(h.id)}</button>`).join('');const f=()=>{const h=HEROES.find(h=>h.id==me.id);$('hname').textContent=h.name;$('hsay').textContent=h.say;$('hstat').innerHTML=`<span>ちから${dots(h.pow)}</span><span>はやさ${dots(h.spd)}</span><span>たいりょく${dots(h.hp)}</span>`;for(const b of $('heroes').children)b.setAttribute('aria-pressed',b.dataset.h==me.id)};for(const b of $('heroes').children)b.onclick=()=>{snd.play('click');dress(b.dataset.h);fx.burst(V(6.4,.8,9),18,{c:['#ffe27a','#fff'],speed:3,life:.5,size:.2});f()};f();show('hero')}
const KEY=TOUCH?{a:'こうげき',b:'ひっさつ'}:{a:'J か クリック',b:'K か みぎクリック'};
const acts=w=>`<p><kbd class="ka">${KEY.a}</kbd><span><b>${w.a[0]}</b>${w.a[1]}</span></p><p><kbd class="kb">${KEY.b}</kbd><span><b>${w.b[0]}</b>${w.b[1]}</span></p>`;
let wsel=null, chosen=['sword','gun','bomb'];
function weaponScreen(){$('weapons').innerHTML=WEAPONS.map(w=>`<button data-w="${w.id}">${img(w.id)}<b>${w.name}</b><em></em></button>`).join('');const f=()=>{for(const b of $('weapons').children){const i=chosen.indexOf(b.dataset.w);b.setAttribute('aria-pressed',i>=0);b.classList.toggle('see',b.dataset.w==wsel);b.querySelector('em').textContent=i>=0?i+1:''}$('wname').textContent=WPN[wsel].name;$('wact').innerHTML=acts(WPN[wsel]);$('wgo').disabled=!chosen.length;$('wcount').textContent=chosen.length+' / 3'};
  for(const b of $('weapons').children)b.onclick=()=>{const id=b.dataset.w,i=chosen.indexOf(id);snd.play('click');if(i>=0&&wsel==id)chosen.splice(i,1);else if(i<0){if(chosen.length>2)chosen.shift();chosen.push(id)}wsel=id;f();demo('a')};$('trya').onclick=()=>demo('a');$('tryb').onclick=()=>demo('b');wsel=chosen[0]||'sword';f();show('weapon');demo('a')}
// show the attack on the hero in the garden
function demo(q){me.list=[wsel];me.spin=me.dash=0;me.cd={};arm(0);attack(q)}
function guideScreen(from){$('gsub').textContent=TOUCH?'がめんの ボタンで あそぶよ':'キーボードと マウスで あそぶよ';
  $('gmove').innerHTML=(TOUCH?[['ひだりの まる','ゆびで うごかすと あるく'],['みぎを なぞる','まわりを みる'],['ジャンプ','とぶ。おしたままだと ふわふわ おりる'],['ぶき','もっている ぶきを かえる'],['おうちへ','とおくから すぐ おうちに もどる']]:[['W A S D','あるく（やじるしキーでも できる）'],['マウスを ドラッグ','まわりを みる'],['スペース','ジャンプ。おしたままだと ふわふわ おりる'],['1 2 3 か Q','ぶきを かえる'],['H','とおくから すぐ おうちに もどる'],['P','とめる']]).map(([a,b])=>`<p><kbd>${a}</kbd><span>${b}</span></p>`).join('');
  $('gweap').innerHTML=me.list.map(i=>`<article>${img(i)}<div><h4>${WPN[i].name}</h4>${acts(WPN[i])}</div></article>`).join('');
  $('gmon').innerHTML=Object.entries(KINDS).map(([k,m])=>`<li>${img(k)}<b>${m.name}</b><strong>${m.pts}ポイント</strong><small>${m.say}</small></li>`).join('');$('gstart').textContent=from=='pause'?'もどる':'スタート！';$('gback').hidden=$('easyl').hidden=from=='pause';$('gstart').onclick=()=>{snd.start();if(from=='pause'){show('pause')}else begin()};show('guide');$('gbody').scrollTop=0}
function begin(){clearAll();me.list=[...chosen];house.reset();game={state:'play',pts:0,wave:0,kills:0,easy:$('easy').checked,next:5,over:false};me.p.set(8,height(8,6),6);me.yaw=PI;me.vy=0;me.ground=true;me.cd={};me.buff=me.safe=me.down=me.dash=me.spin=0;me.sp=0;me.o.root.rotation.x=0;me.w=0;look.yaw=0;look.pitch=.26;me.hp=me.max;arm(0);raidT=8;for(const c of world.chests)c.open=0;show('play');hud();banner('おうちを まもれ！','もりから どうぶつや モンスターが くるよ')}
function clearAll(){for(const f of foes.splice(0))drop(f.o.root);for(const s of shots.splice(0))drop(s.m);for(const s of spots){s.f=null;s.t=0}fx.clear();for(const k in keys)keys[k]=0;stick.x=stick.y=0;btn.a=btn.b=btn.j=0;$('knob').style.transform=''}
function over(){game.over=true;slow=1.4;snd.play('over');btn.a=0;const nw=game.pts>best;if(nw){best=game.pts;try{localStorage.setItem('ouchi-guard-best',best)}catch{}}setTimeout(()=>{if(!game.over)return;$('opts').textContent=game.pts;$('oinfo').textContent=`だい ${game.wave}かい まで まもった。たおした かず ${game.kills}`;$('obest').textContent=nw?'さいこうきろく！':'さいこうきろく '+best+'ポイント';show('over')},3600)}
let bt=0;function banner(a,b=''){$('ban').innerHTML=`<b>${a}</b><span>${b}</span>`;$('ban').classList.remove('on');void $('ban').offsetWidth;$('ban').classList.add('on');bt=time}
$('hbar').innerHTML=Array.from({length:HITS},()=>'<s></s>').join('');
function hpBar(){$('hp').style.width=100*me.hp/me.max+'%';$('hp').classList.toggle('low',me.hp<me.max*.35)}
function hud(){if(!$('pts'))return;$('pts').textContent=game.pts;$('best').textContent='さいこう '+Math.max(best,game.pts);const l=HITS-house.hits;[...$('hbar').children].forEach((e,i)=>e.className=i<l?(l<6?'bad':'ok'):'');$('hleft').textContent=l;hpBar();const id=cur();if(id&&thumbs[id]){$('ba').style.backgroundImage=`url(${thumbs[id]})`;$('bal').textContent=WPN[id].a[0];$('bbl').textContent=WPN[id].b[0];const n=me.list[(me.w+1)%me.list.length];$('bs').style.backgroundImage=`url(${thumbs[n]})`;$('bs').hidden=me.list.length<2}$('buff').hidden=!(me.buff>0);$('wv').textContent=game.wave?'だい '+game.wave+'かい':''}

// ---- small map
const map=$('map'),mx=map.getContext('2d');let mapT=0,pic=world.mapImage();
function drawMap(){const W=map.width,s=W/2/75,p=me.p;mx.save();mx.clearRect(0,0,W,W);mx.beginPath();mx.arc(W/2,W/2,W/2,0,7);mx.clip();mx.fillStyle='#4d7a3a';mx.fillRect(0,0,W,W);mx.translate(W/2,W/2);mx.rotate(look.yaw);mx.scale(s,s);mx.translate(-p.x,-p.z);mx.imageSmoothingEnabled=true;mx.drawImage(pic.c,pic.X0,pic.Z0,pic.c.width*pic.S,pic.c.height*pic.S);mx.fillStyle='#fff8e6';mx.strokeStyle='#e2472f';mx.lineWidth=2;mx.fillRect(0,-9.2,12.8,9.2);mx.strokeRect(0,-9.2,12.8,9.2);
  for(const c of world.chests)if(!c.open){mx.fillStyle='#ffd84d';mx.fillRect(c.x-2.4,c.z-2.4,4.8,4.8)}for(const f of foes){const r=f.kind=='dragon'?5:3;mx.fillStyle=f.raid?'#ff3b22':'#ff9a3a';mx.beginPath();let x=f.p.x-p.x,z=f.p.z-p.z,d=hyp(x,z);if(d>71&&f.raid){x*=71/d;z*=71/d}mx.arc(p.x+x,p.z+z,r,0,7);mx.fill()}
  {const x=6.4-p.x,z=-4.6-p.z,d=hyp(x,z);if(d>70){mx.fillStyle='#fff8e6';mx.beginPath();mx.arc(p.x+x/d*66,p.z+z/d*66,6,0,7);mx.fill();mx.stroke()}}mx.restore();mx.save();mx.translate(W/2,W/2);mx.rotate(-(me.yaw-look.yaw-PI));mx.fillStyle='#fff';mx.strokeStyle='#12372a';mx.lineWidth=3;mx.beginPath();mx.moveTo(0,-13);mx.lineTo(9,10);mx.lineTo(0,5);mx.lineTo(-9,10);mx.closePath();mx.fill();mx.stroke();mx.restore();
  const n=Object.values(PLACES).find(q=>hyp(q.x-p.x,q.z-p.z)<q.r+10);if(n&&n!==game.place){banner(n.name)}game.place=n;
  const b=foes.find(f=>f.kind=='dragon'&&f.p.distanceTo(p)<55);$('boss').hidden=!b;if(b)$('bossb').style.width=Math.max(0,100*b.hp/b.max)+'%';
  const h=foes.find(f=>f.bang),far=hyp(p.x-6.4,p.z+4.6);const el=$('alarm');el.hidden=!h||game.over;if(h){const a=ang(Math.atan2(6.4-p.x,-4.6-p.z)-look.yaw-PI);el.textContent=far<9?'おうちを こわそうと している！':Math.abs(a)<.6?'まえの おうちが あぶない！':a>0?'◀ おうちが あぶない！':'おうちが あぶない！ ▶'}
  const left=game.wave?foes.filter(f=>f.raid).length:0;$('left').textContent=left?'のこり '+left+'ひき':game.wave?'つぎを まってね':'じゅんびして！'}

// ---- input
const KM={KeyW:'f',ArrowUp:'f',KeyS:'b',ArrowDown:'b',KeyA:'l',ArrowLeft:'l',KeyD:'r',ArrowRight:'r'};
addEventListener('keydown',e=>{if(game.state!='play'){if(e.code=='KeyP'&&game.state=='pause')resume();return}if(KM[e.code]){keys[KM[e.code]]=1;e.preventDefault()}if(e.repeat){if(e.code=='Space')e.preventDefault();return}if(e.code=='Space'){btn.j=1;jump();e.preventDefault()}if(e.code=='KeyJ')btn.a=1;if(e.code=='KeyK')btn.b=1;if(e.code=='KeyQ')swap();if(/^Digit[123]$/.test(e.code)&&me.list[+e.code[5]-1])arm(+e.code[5]-1);if(e.code=='KeyH')goHome();if(e.code=='KeyP'||e.code=='Escape')pause()});
addEventListener('keyup',e=>{keys[KM[e.code]]=0;if(e.code=='Space')btn.j=0;if(e.code=='KeyJ')btn.a=0});
const swap=()=>{snd.play('click');arm((me.w+1)%me.list.length)};
const drags=new Map();
cv.addEventListener('pointerdown',e=>{if(game.state!='play')return;snd.start();try{cv.setPointerCapture(e.pointerId)}catch{}if(e.pointerType=='mouse'){if(e.button==2)btn.b=1;else if(e.button==0)btn.a=1;drags.set(e.pointerId,{k:'look',x:e.clientX,y:e.clientY});return}
  const left=e.clientX<innerWidth*.45&&e.clientY>innerHeight*.35&&![...drags.values()].some(d=>d.k=='stick');drags.set(e.pointerId,{k:left?'stick':'look',x:e.clientX,y:e.clientY});if(left){const s=$('stick').style;s.left=e.clientX+'px';s.top=e.clientY+'px';$('stick').classList.add('on')}});
cv.addEventListener('pointermove',e=>{const d=drags.get(e.pointerId);if(!d)return;const x=e.clientX-d.x,y=e.clientY-d.y;if(d.k=='stick'){const l=hyp(x,y),m=Math.min(1,l/52);stick.x=l?x/l*m:0;stick.y=l?-y/l*m:0;$('knob').style.transform=`translate(${stick.x*44}px,${-stick.y*44}px)`}else{const k=e.pointerType=='mouse'?.0042:.0062;look.yaw-=x*k;look.pitch=clamp(look.pitch+y*k*.75,-.35,1.25);look.idle=0;d.x=e.clientX;d.y=e.clientY}});
const lift=e=>{const d=drags.get(e.pointerId);if(!d)return;drags.delete(e.pointerId);if(e.pointerType=='mouse')btn.a=0;if(d.k=='stick'){stick.x=stick.y=0;$('knob').style.transform='';$('stick').classList.remove('on');$('stick').style.left=$('stick').style.top=''}};for(const t of['pointerup','pointercancel','lostpointercapture'])cv.addEventListener(t,lift);
for(const t of['contextmenu','gesturestart','dblclick'])document.addEventListener(t,e=>e.preventDefault());
cv.addEventListener('wheel',e=>{e.preventDefault()},{passive:false});
const hold=(id,on,off)=>{const b=$(id);b.addEventListener('pointerdown',e=>{e.preventDefault();snd.start();try{b.setPointerCapture(e.pointerId)}catch{}b.classList.add('dn');on()});for(const t of['pointerup','pointercancel','lostpointercapture'])b.addEventListener(t,()=>{b.classList.remove('dn');off?.()})};
hold('ba',()=>btn.a=1,()=>btn.a=0);hold('bb',()=>btn.b=1);hold('bj',()=>{btn.j=1;jump()},()=>btn.j=0);hold('bs',swap);hold('bh',goHome);
function pause(){if(game.state=='play'&&!game.over){show('pause');btn.a=btn.b=btn.j=0;for(const k in keys)keys[k]=0}} function resume(){show('play')}
$('pz').onclick=pause;$('go').onclick=()=>{snd.start();snd.play('click');heroScreen()};$('hgo').onclick=()=>{snd.play('click');weaponScreen()};$('hbk').onclick=()=>show('title');$('wbk').onclick=()=>heroScreen();
$('wgo').onclick=()=>{snd.play('click');me.list=[...chosen];arm(0);guideScreen()};$('gback').onclick=weaponScreen;$('pgo').onclick=resume;$('pguide').onclick=()=>guideScreen('pause');$('pend').onclick=()=>{clearAll();house.reset();show('title')};$('again').onclick=()=>begin();$('change').onclick=()=>{clearAll();house.reset();game.over=false;heroScreen()};
for(const b of document.querySelectorAll('.snd'))b.onclick=()=>{snd.mute(snd.on);for(const q of document.querySelectorAll('.snd')){q.textContent=snd.on?'おと あり':'おと なし';q.setAttribute('aria-pressed',snd.on)}};
document.addEventListener('visibilitychange',()=>{if(document.hidden){pause();snd.c?.suspend?.()}else snd.c?.resume?.()});

// ---- loop
function size(){const w=innerWidth,h=innerHeight;rd.setPixelRatio(ratio);fx.dpr=ratio;rd.setSize(w,h,false);cam.aspect=w/h;const s=game.state,port=w<h;cam.fov=port?68:56;if(s=='hero'||s=='weapon'){cam.fov=port?44:36;port?cam.setViewOffset(w,h,0,h*(s=='hero'?.2:.27),w,h):cam.setViewOffset(w,h,w*.24,0,w,h)}else cam.clearViewOffset();cam.updateProjectionMatrix()}
addEventListener('resize',size);
let last=0,acc=0,cnt=0;
function tick(dt){time+=dt;const s=game.state;
  if(s=='play'){if(slow>0){slow-=dt;dt*=.35}player(dt);dwellers(dt);for(const f of[...foes]){if(!f.dead&&(f.raid||f.p.distanceTo(me.p)<120))f.update(dt)}siege(dt);flyShots(dt);
    if(!game.over){game.next-=dt;if(game.wave&&!foes.some(f=>f.raid)&&game.next>7)game.next=7;if(game.next<=0&&foes.filter(f=>f.raid).length<15)wave()}
    for(const f of world.fires)if(R()<dt*9&&hyp(f[0]-me.p.x,f[2]-me.p.z)<70)fx.burst(V(...f),1,{c:['#ff7a1a','#ffd84d'],speed:.5,up:2,life:.7,size:.7,w:.6});
    camera(dt);const t=me.down<=0&&!game.over?target(RANGE[cur()]||4.5,RANGE[cur()]?.95:3.2):null;mark.visible=!!t;if(t){mark.position.set(t.p.x,t.p.y+.08,t.p.z);mark.scale.setScalar(t.k.r*1.5+.15+Math.sin(time*7)*.05)}
    if((mapT-=dt)<0){mapT=.1;drawMap()}const id=cur(),c=me.cd[id]||0;$('bb').style.setProperty('--c',c/(WPN[id]?.cd||1));$('bb').classList.toggle('wait',c>0);snd.music(foes.some(f=>f.raid||f.p.distanceTo(me.p)<16))}
  else if(s!='pause'&&!(s=='guide'&&$('gback').hidden)&&s!='over'){if(me.o)stage(dt);flyShots(dt);mark.visible=false;snd.music(false)}
  house.update(dt);if(s!='pause'){world.update(time,s=='play'?me.p:V(6,0,9),cam.position);fx.update(dt,cam,innerWidth,innerHeight,(x,z)=>height(x,z)+(house.alive[24]&&x>0&&x<12.8&&z<0&&z>-9.2?.57:0))}
  let n=0;const put=(p,r,y)=>{if(n<SH)shade.setMatrixAt(n++,SM.makeScale(r,1,r).setPosition(p.x,y+.045,p.z))};if(me.o&&me.o.root.visible)put(me.p,.42,floor(me.p.x,me.p.z,me.p.y));for(const f of foes)if(f.p.distanceTo(me.p)<70)put(f.p,f.k.r*1.35,f.p.y);shade.count=n;shade.instanceMatrix.needsUpdate=true}
const SM=new T.Matrix4();
function frame(t){requestAnimationFrame(frame);const raw=(t-last)/1000;last=t;tick(Math.min(.05,Math.max(.001,raw)));rd.render(sc,cam);
  // draw fewer pixels on slow devices
  if(game.state=='play'&&raw<.3){acc+=raw;if(++cnt>=70){const a=acc/cnt;if(a>.026&&ratio>.8){ratio=Math.max(.8,ratio*.82);size()}acc=cnt=0}}}
async function start(){show('load');dress('ken');makeThumbs();size();requestAnimationFrame(frame);try{await house.load(p=>$('ldb').style.width=p*100+'%');show('title');$('tbest').textContent=best?'さいこうきろく '+best+'ポイント':''}catch(e){console.error(e);$('ldt').textContent='よみこめませんでした。ページを ひらきなおしてね。'}}
start();
window.__g={me,foes,house,game:()=>game,look,keys,btn,stick,begin,wave,attack,arm,dress,tick,Foe,hurtMe,smash,cam,rd,sc,world,shots,show,set(k,v){game[k]=v}};

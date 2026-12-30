// Heroes, weapons and monsters, all built from simple shapes. Everybody faces +z.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const PI=Math.PI, sin=Math.sin, cos=Math.cos, clamp=T.MathUtils.clamp, lerp=T.MathUtils.lerp;
const ramp=(()=>{const t=new T.DataTexture(new Uint8Array([120,185,255,255]),4,1,T.RedFormat);t.minFilter=t.magFilter=T.NearestFilter;t.needsUpdate=true;return t})();
export const TOON=new T.MeshToonMaterial({vertexColors:true,gradientMap:ramp}), WHITE=new T.MeshBasicMaterial({color:0xffffff,toneMapped:false});
const GLOW=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false});
// ---- a small kit: coloured shapes joined into one mesh
class K{
  constructor(){this.l=[];this.gl=[]}
  add(g,c,x=0,y=0,z=0,rx=0,ry=0,rz=0,glow){if(g.index)g=g.toNonIndexed();g.deleteAttribute('uv');if(rx)g.rotateX(rx);if(ry)g.rotateY(ry);if(rz)g.rotateZ(rz);g.translate(x,y,z);const n=g.attributes.position.count,q=new T.Color(c),A=new Float32Array(n*3);for(let i=0;i<n;i++)A.set([q.r,q.g,q.b],i*3);g.setAttribute('color',new T.BufferAttribute(A,3));(glow?this.gl:this.l).push(g);return this}
  ball(r,c,x,y,z,sx=1,sy=1,sz=1,glow){return this.add(new T.SphereGeometry(r,14,10).scale(sx,sy,sz),c,x,y,z,0,0,0,glow)}
  box(w,h,d,c,x,y,z,rx,ry,rz,glow){return this.add(new T.BoxGeometry(w,h,d),c,x,y,z,rx,ry,rz,glow)}
  cyl(a,b,h,c,x,y,z,rx,ry,rz,n=12){return this.add(new T.CylinderGeometry(a,b,h,n),c,x,y,z,rx,ry,rz)}
  cone(r,h,c,x,y,z,rx,ry,rz,n=10){return this.add(new T.ConeGeometry(r,h,n),c,x,y,z,rx,ry,rz)}
  cap(r,h,c,x,y,z,rx,ry,rz){return this.add(new T.CapsuleGeometry(r,h,4,10),c,x,y,z,rx,ry,rz)}
  tor(r,t,c,x,y,z,rx,ry,rz,a=PI*2){return this.add(new T.TorusGeometry(r,t,8,18,a),c,x,y,z,rx,ry,rz)}
  lathe(p,c,x,y,z){if(p[0][1]>p[p.length-1][1])p=[...p].reverse();return this.add(new T.LatheGeometry(p.map(q=>new T.Vector2(...q)),16),c,x,y,z)}
  tube(pts,r,c){return this.add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p))),10,r,6),c)}
  spike(pts,c){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts.flat(),3));g.computeVertexNormals();g.setAttribute('uv',new T.Float32BufferAttribute(new Array(pts.length*2).fill(0),2));return this.add(g,c)}
  // two dots, or angry eyes
  eyes(x,y,z,r,c='#22190f',angry,white){for(const s of[-1,1]){if(white)this.ball(r*1.55,'#fff',s*x,y,z-r*.5,1,1.1,.6);this.ball(r,c,s*x,y,z,.85,1.25,.6);this.ball(r*.34,'#fff',s*x+r*.3,y+r*.5,z+r*.5);if(angry)this.box(r*2.6,r*.6,r*.6,angry,s*x*1.05,y+r*1.9,z+r*.1,0,0,s*.45)}return this}
  mesh(p,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);if(this.l.length)g.add(new T.Mesh(mergeGeometries(this.l),TOON));if(this.gl.length)g.add(new T.Mesh(mergeGeometries(this.gl),GLOW));p?.add(g);return g}
}
const k=()=>new K();

// ---- heroes
export const HEROES=[
  {id:'ken',name:'けんしの アオト',pow:3,spd:3,hp:3,say:'なんでも とくいな ゆうしゃ'},
  {id:'ninja',name:'にんじゃの カゲ',pow:2,spd:5,hp:2,say:'いちばん はやく はしれる'},
  {id:'samurai',name:'さむらいの ゴウ',pow:4,spd:2,hp:4,say:'おもい よろいで つよい'},
  {id:'mage',name:'まほうつかいの ルナ',pow:5,spd:2,hp:2,say:'こうげきの ちからが すごい'},
  {id:'robo',name:'ロボの ゼットナイン',pow:3,spd:2,hp:5,say:'かたくて なかなか たおれない'},
  {id:'knight',name:'きしの シルバ',pow:3,spd:2,hp:5,say:'ぎんの よろいで がんじょう'},
  {id:'drake',name:'りゅうの ドラコ',pow:5,spd:3,hp:2,say:'つばさと しっぽの ある りゅう'},
  {id:'space',name:'うちゅうひこうしの コスモ',pow:2,spd:4,hp:4,say:'ほしから きた ヒーロー'},
  {id:'pirate',name:'かいぞくの ロッソ',pow:4,spd:3,hp:3,say:'あかい ぼうしの せんちょう'},
  {id:'elf',name:'もりの ミドリ',pow:2,spd:5,hp:3,say:'もりを まもる ゆみの めいじん'}];
const LOOK={ // skin, top, legs, boots, gloves, belt
  ken:['#f3c49b','#2f6fe0','#e9e4d6','#6a3f26','#6a3f26','#f0c040'],ninja:['#eab98f','#23242f','#23242f','#15161d','#15161d','#d8262c'],samurai:['#f0c096','#b3222a','#3a2b2b','#1f1a1c','#2b2224','#e8b23c'],
  mage:['#f6cfae','#6a3bb8','#4b2a86','#2c1a52','#e8c34a','#e8c34a'],robo:['#cfd8df','#e9eef2','#8a98a6','#ff7a1a','#ff7a1a','#1fb6d9'],knight:['#f0c096','#c3ccd6','#97a2b0','#7c8796','#7c8796','#2d5fc4'],
  drake:['#4fbf6a','#4fbf6a','#4fbf6a','#2f8a4c','#2f8a4c','#f2d06b'],space:['#f3c49b','#f4f6f8','#f4f6f8','#3f7fd8','#3f7fd8','#f07b2e'],pirate:['#e9b288','#c22a2a','#2c2c3a','#1c1614','#e9e0cc','#e8b23c'],elf:['#f6cfae','#3f8f3c','#7a5a36','#5a3d22','#5a3d22','#c9a24a']};
export function hero(id){
  const[sk,top,leg,boot,glove,belt]=LOOK[id],root=new T.Group(),hip=new T.Group();hip.position.y=.52;root.add(hip);const o={root,hip,kind:'hero',id};
  // torso
  const t=k().lathe([[0,-.03],[.16,-.02],[.185,.08],[.165,.22],[.19,.36],[.15,.44],[.06,.47],[0,.47]],top).cyl(.178,.185,.05,belt,0,.05,0).box(.07,.065,.03,'#fff3c4',0,.05,.178);
  const h=k(), H=.0; if(id!='robo'&&id!='drake')h.ball(.235,sk,0,.2,0,1,.98,.95).ball(.045,sk,.235,.18,0,.6,1,1).ball(.045,sk,-.235,.18,0,.6,1,1);
  const face=(c='#22190f')=>{h.eyes(.085,.2,.212,.036,c).ball(.02,sk,0,.145,.232);h.box(.07,.012,.012,'#8c3a2e',0,.09,.215)}, spikes=(c,n=9,r=.24)=>{h.ball(r,c,0,.265,-.035,1.03,.86,1);for(let i=0;i<n;i++){const a=i/n*PI*2;h.cone(.085,.24,c,sin(a)*.17,.36+.05*cos(a*2),cos(a)*.15-.05,cos(a)*.75-.35,0,-sin(a)*.95,6)}for(let i=-2;i<3;i++)h.cone(.055,.15,c,i*.07,.345,.2,2.5,0,-i*.12,5)};
  if(id=='ken'){spikes('#6b3f1d');face('#1d4d9e');t.tor(.14,.05,'#e23b3b',0,.45,0,PI/2).box(.2,.24,.02,'#dfe6ee',0,.27,.17,-.1);o.cape=k().box(.34,.02,.02,'#e23b3b',0,0,0).box(.32,.6,.018,'#e23b3b',0,-.3,-.01).mesh(hip,0,.43,-.17)}
  if(id=='ninja'){h.ball(.25,'#23242f',0,.21,-.012,1,1,.97).box(.3,.1,.05,sk,0,.215,.212).eyes(.085,.215,.232,.032,'#111',0).tor(.243,.03,'#d8262c',0,.3,-.012,PI/2).box(.16,.075,.03,'#c9d2da',0,.3,.235);h.box(.05,.34,.012,'#d8262c',.05,.17,-.32,.5,0,.25).box(.05,.3,.012,'#d8262c',-.04,.17,-.33,.65,0,-.2);t.box(.03,.5,.02,'#d8262c',0,.26,.17,0,0,.6).cyl(.02,.02,.6,'#15161d',.05,.33,-.19,0,0,.8).tor(.13,.05,'#d8262c',0,.45,0,PI/2)}
  if(id=='samurai'){face();h.lathe([[0,.27],[.12,.25],[.23,.17],[.27,.07],[.275,.05]],'#2b2224',0,.24,-.02).lathe([[.27,.07],[.38,-.04],[.37,-.06],[.26,.04]],'#b3222a',0,.285,-.04).tube([[-.03,.38,.24],[-.12,.55,.27],[-.24,.68,.22]],.022,'#f0c040').tube([[.03,.38,.24],[.12,.55,.27],[.24,.68,.22]],.022,'#f0c040').ball(.05,'#f0c040',0,.37,.25,1,1,.4);for(let i=0;i<4;i++)t.cyl(.2,.21,.05,i%2?'#e8b23c':'#b3222a',0,.12+i*.09,0);for(const s of[-1,1])t.box(.16,.2,.2,'#b3222a',s*.27,.33,0,0,0,s*.35).box(.17,.025,.21,'#e8b23c',s*.3,.25,0,0,0,s*.35);for(let i=0;i<6;i++)t.box(.13,.2,.03,i%2?'#8f1a22':'#b3222a',sin(i*PI/3)*.19,-.08,cos(i*PI/3)*.19,0,i*PI/3)}
  if(id=='mage'){h.ball(.26,'#f2d36b',0,.21,-.045,1.02,1,.95).box(.36,.3,.12,'#f2d36b',0,.02,-.16);for(let i=-2;i<3;i++)h.cone(.06,.14,'#f2d36b',i*.075,.33,.19,2.7,0,-i*.1,6);face('#5a2c9c');h.cyl(.42,.42,.025,'#4b2a86',0,.37,-.02,-.1,0,0,24).cyl(.24,.255,.07,'#e8c34a',0,.41,-.025,-.1).cone(.24,.42,'#4b2a86',0,.62,-.05,-.18,0,0,14).cone(.09,.22,'#4b2a86',.03,.84,-.15,-1,0,-.2,8).ball(.05,'#ffe27a',.0,.9,-.27);t.lathe([[.18,.06],[.24,-.1],[.31,-.34],[.29,-.35],[.17,.02]],'#6a3bb8').tor(.3,.015,'#e8c34a',0,-.34,0,PI/2).ball(.045,'#7ef0e0',0,.36,.18)}
  if(id=='robo'){h.box(.44,.36,.38,'#e9eef2',0,.2,0).box(.36,.17,.03,'#14202b',0,.21,.19).box(.3,.05,.12,'#ff7a1a',0,.4,0).cyl(.012,.012,.2,'#8a98a6',.13,.47,0).cyl(.07,.07,.06,'#ff7a1a',.24,.2,0,0,0,PI/2).cyl(.07,.07,.06,'#ff7a1a',-.24,.2,0,0,0,PI/2);for(const s of[-1,1])h.ball(.04,'#4ff2ff',s*.085,.22,.205,1,1.3,.4,1);h.ball(.035,'#ff5030',.13,.585,0,1,1,1,1).box(.12,.015,.01,'#4ff2ff',0,.15,.207,0,0,0,1);t.box(.4,.34,.3,'#e9eef2',0,.27,0).box(.3,.1,.02,'#ff7a1a',0,.36,.155).ball(.07,'#1fe0ff',0,.23,.15,1,1,.4,1).box(.28,.26,.12,'#8a98a6',0,.28,-.2);for(const s of[-1,1])t.cyl(.05,.065,.12,'#5b6673',s*.08,.12,-.2)}
  if(id=='knight'){h.lathe([[0,.27],[.13,.25],[.24,.15],[.262,0],[.25,-.17],[.2,-.23],[.0,-.23]],'#c3ccd6',0,.2,0).box(.34,.055,.04,'#14161c',0,.23,.235).box(.03,.3,.05,'#e8c34a',0,.16,.25).box(.09,.02,.02,'#14161c',.09,.12,.24).box(.09,.02,.02,'#14161c',-.09,.12,.24);for(const s of[-1,1])h.ball(.022,'#7fd4ff',s*.085,.23,.255,1,1,.5,1);for(let i=0;i<7;i++)h.ball(.075-.004*i,'#2d5fc4',0,.5-.012*i*i*.35,.08-i*.065,.7,1.2,1);t.box(.05,.26,.03,'#2d5fc4',0,.27,.185).box(.2,.05,.03,'#2d5fc4',0,.3,.183);for(const s of[-1,1])t.ball(.12,'#c3ccd6',s*.24,.38,0,1,.8,1).tor(.105,.014,'#e8c34a',s*.25,.34,0,PI/2);o.cape=k().box(.36,.6,.018,'#2d5fc4',0,-.3,-.01).mesh(hip,0,.43,-.18)}
  if(id=='drake'){h.ball(.24,sk,0,.21,-.01,1,.95,1).ball(.16,sk,0,.13,.17,1,.65,.9).ball(.1,'#f2e3a0',0,.09,.18,1.1,.5,.9).ball(.018,'#1d5a31',.05,.18,.3).ball(.018,'#1d5a31',-.05,.18,.3).eyes(.11,.26,.18,.042,'#b52a10',0,1);for(const s of[-1,1])h.tube([[s*.1,.38,-.05],[s*.17,.5,-.12],[s*.16,.62,-.22]],.035,'#f2e3a0').cone(.03,.07,'#fff',s*.07,.055,.28,PI,0,0,5);for(let i=0;i<3;i++)h.cone(.055,.14,'#ff7a2e',0,.44-i*.09,-.1-i*.085,-.5-i*.4,0,0,4);t.ball(.15,'#f2e3a0',0,.2,.075,.9,1.35,.9);for(let i=0;i<3;i++)t.cone(.05,.12,'#ff7a2e',0,.38-i*.12,-.2,-1.4,0,0,4);for(const s of[-1,1]){const w=(a,b,c)=>[[s*.08,.36,-.16],a,b,...(s>0?[]:[]),[s*.08,.36,-.16],b,c];t.spike(w([s*.45,.72,-.3],[s*.72,.42,-.36],[s*.4,.2,-.26]),'#ff7a2e').spike(w([s*.4,.2,-.26],[s*.72,.42,-.36],[s*.45,.72,-.3]),'#e85a1c')}o.tail=k().tube([[0,0,0],[0,-.1,-.2],[0,-.2,-.4],[0,-.14,-.62]],.07,sk).cone(.09,.2,'#ff7a2e',0,-.1,-.7,-1.2,0,0,4).mesh(hip,0,.05,-.12)}
  if(id=='space'){spikes('#2c2430',7,.225);face();h.ball(.31,'#f4f6f8',0,.21,-.07,1,1,.86).tor(.225,.035,'#3f7fd8',0,.215,.135,0,0,0).cyl(.06,.06,.06,'#f07b2e',.31,.2,-.05,0,0,PI/2).cyl(.06,.06,.06,'#f07b2e',-.31,.2,-.05,0,0,PI/2);t.box(.34,.4,.16,'#d5dbe2',0,.26,-.21).box(.2,.12,.03,'#3f7fd8',0,.3,.175).ball(.02,'#ff5a4a',-.05,.3,.2).ball(.02,'#5ae06a',.0,.3,.2).ball(.02,'#ffd84d',.05,.3,.2).tor(.13,.035,'#3f7fd8',0,.46,0,PI/2);for(const s of[-1,1])t.cyl(.06,.06,.34,'#f07b2e',s*.1,.26,-.31)}
  if(id=='pirate'){h.ball(.245,'#2a1b14',0,.21,-.05,1.02,1,.95);face();h.box(.13,.085,.02,'#16120f',.085,.2,.235).box(.5,.022,.02,'#16120f',0,.26,.2,0,0,.28).cone(.09,.17,'#2a1b14',0,.02,.18,PI-.3,0,0,8);h.lathe([[0,.17],[.16,.15],[.22,.03],[.24,0]],'#8f1a1a',0,.36,-.01);for(let i=0;i<3;i++){const a=i*PI*2/3+PI;h.box(.42,.17,.03,'#c22a2a',sin(a)*.21,.42,cos(a)*.2-.01,-.25,a,0).box(.43,.025,.035,'#f0c040',sin(a)*.235,.5,cos(a)*.225-.01,-.25,a,0)}h.ball(.05,'#fff',0,.43,.235,1,1,.4).tube([[.1,.46,-.05],[.25,.62,-.2],[.32,.5,-.4]],.03,'#fff');t.box(.13,.42,.04,'#f4ead6',0,.24,.165).lathe([[.19,.04],[.24,-.12],[.27,-.24],[.25,-.24],[.17,.02]],'#c22a2a');for(const s of[-1,1])t.ball(.09,'#f0c040',s*.22,.42,0,1,.45,1)}
  if(id=='elf'){h.ball(.255,'#e6a94a',0,.215,-.03,1.02,1,.97);for(let i=-2;i<3;i++)h.cone(.06,.16,'#e6a94a',i*.075,.33,.19,2.65,0,-i*.1+.15,6);face('#2c7a35');for(const s of[-1,1])h.cone(.045,.2,sk,s*.31,.23,-.02,0,0,-s*1.25,6);h.lathe([[0,.36],[.1,.27],[.2,.17],[.27,.03],[.28,-.02],[.25,-.02]],'#3f8f3c',0,.24,-.06).cone(.07,.3,'#3f8f3c',0,.6,-.22,-1.1,0,0,8).tube([[.16,.36,.08],[.24,.5,0],[.26,.64,-.12]],.02,'#e8453c');t.cyl(.07,.06,.42,'#7a4a26',-.1,.33,-.22,0,0,.45);for(let i=0;i<3;i++)t.cone(.03,.08,'#fff',-.21-i*.03,.57+i*.012,-.24+i*.03,0,0,.45,4);t.lathe([[.18,.05],[.24,-.1],[.27,-.16],[.24,-.16],[.16,.02]],'#3f8f3c');o.cape=k().box(.36,.5,.018,'#2f6f33',0,-.25,-.01).mesh(hip,0,.43,-.19)}
  t.mesh(hip); o.head=new T.Group();o.head.position.y=.47;hip.add(o.head);h.mesh(o.head);
  const limb=(a,b,ra,rb,la,lb,end,par,x,y)=>{const u=k().cap(ra,la*.75,a,0,-la/2,0).mesh(par,x,y,0),f=end(k().cap(rb,lb*.7,b,0,-lb/2,0)).mesh(u,0,-la,0);return[u,f]};
  const metal=id=='robo'; o.arm=[],o.fore=[],o.leg=[],o.shin=[];
  for(const s of[1,-1]){const[u,f]=limb(id=='robo'?'#8a98a6':top,id=='ken'||id=='elf'?sk:id=='robo'?'#e9eef2':top,.062,.056,.19,.17,q=>q.ball(.075,glove,0,-.2,.0).cyl(.07,.062,.06,glove,0,-.135,0),hip,-s*.235,.39);o.arm.push(u);o.fore.push(f);
    const[a,b]=limb(leg,leg,.088,.078,.24,.2,q=>q.cyl(.09,.086,.14,boot,0,-.17,0).ball(.1,boot,0,-.235,.045,.85,.55,1.35),hip,-s*.1,0);o.leg.push(a);o.shin.push(b)} // index 0 = right hand
  o.hand=new T.Group();o.hand.position.set(0,-.21,.01);o.fore[0].add(o.hand);
  if(!metal&&o.cape)o.cape.rotation.x=.12;
  return o}

// ---- weapons. Grip at 0, pointing to +z
export const WEAPONS=[
  {id:'sword',name:'けん',pose:'slash',a:['きる','ちかくの てきを 3れんぞくで きる'],b:['かいてんぎり','ぐるっと まわって まわりを ぜんぶ きる'],cd:5},
  {id:'axe',name:'おの',pose:'slash',a:['ふりおろす','おもい いちげき。とても つよい'],b:['おのなげ','おのが とんでいって もどってくる'],cd:5},
  {id:'hammer',name:'ハンマー',pose:'slash',a:['たたく','たたいた てきが とんでいく'],b:['じしん','じめんを たたいて まわりを ふきとばす'],cd:6},
  {id:'spear',name:'やり',pose:'thrust',a:['つく','すこし とおくまで とどく'],b:['とっしん','まえに すごい はやさで つっこむ'],cd:4},
  {id:'bow',name:'ゆみや',pose:'bow',a:['うつ','とおくの てきに やを うつ'],b:['5ほん うち','やを 5ほん いっぺんに うつ'],cd:5},
  {id:'gun',name:'じゅう',pose:'gun',a:['うつ','ひかりの たまを うつ'],b:['ためうち','おおきな たまが てきを つきぬける'],cd:5},
  {id:'gatling',name:'マシンガン',pose:'gun',a:['れんしゃ','おしている あいだ ずっと うつ'],b:['ばらまき','たまを まわりに いっぱい ばらまく'],cd:7},
  {id:'bazooka',name:'バズーカ',pose:'gun',a:['ロケット','ロケットが ばくはつする'],b:['3れんロケット','ロケットが 3つ とびだす'],cd:8},
  {id:'bomb',name:'ばくだん',pose:'throw',a:['なげる','ぽーんと なげて ばくはつ'],b:['おおばくだん','おいて はなれよう。3びょうで だいばくはつ'],cd:8},
  {id:'wand',name:'まほうのつえ',pose:'cast',a:['ほのお','ほのおが てきを おいかける'],b:['かみなり','まわりの てき みんなに かみなり'],cd:9}];
export function weapon(id){const g=k();
  if(id=='sword')g.cyl(.022,.022,.2,'#6a3f26',0,0,0,PI/2).ball(.035,'#f0c040',0,0,-.11).box(.26,.045,.05,'#f0c040',0,0,.11).ball(.03,'#3fa7ff',0,.02,.115).box(.085,.022,.72,'#dfeaf5',0,0,.49).box(.03,.03,.68,'#9ec4ea',0,0,.47).add(new T.ConeGeometry(.0602,.16,4).rotateY(PI/4).scale(1,1,.26),'#dfeaf5',0,0,.93,PI/2);
  if(id=='axe')g.cyl(.024,.028,.95,'#7a4a26',0,0,.28,PI/2).cyl(.23,.23,.05,'#c9d2da',0,.1,.66,0,0,PI/2,20).box(.06,.3,.2,'#5c6670',0,.02,.66).box(.052,.03,.44,'#f4f8fb',0,.31,.66).cone(.05,.16,'#5c6670',0,-.2,.66,PI,0,0,4).ball(.04,'#e8b23c',0,0,.78);
  if(id=='hammer')g.cyl(.028,.03,.9,'#6a3f26',0,0,.25,PI/2).cyl(.17,.17,.44,'#7f8b98',0,0,.68,0,0,0,16).cyl(.19,.19,.07,'#e8b23c',0,.19,.68,0,0,0,16).cyl(.19,.19,.07,'#e8b23c',0,-.19,.68,0,0,0,16).ball(.05,'#ff5a3c',0,0,.86);
  if(id=='spear')g.cyl(.02,.02,1.5,'#7a2a2a',0,0,.2,PI/2).add(new T.ConeGeometry(.075,.34,4).scale(1,1,.35),'#e6eef6',0,0,1.12,PI/2).cyl(.04,.04,.08,'#f0c040',0,0,.93,PI/2).cone(.06,.14,'#e23b3b',0,-.03,.86,-PI/2-.3);
  if(id=='bow'){g.tube([[0,.62,-.16],[0,.4,.04],[0,.12,.1],[0,0,.08],[0,-.12,.1],[0,-.4,.04],[0,-.62,-.16]],.025,'#8a5a2c').cyl(.034,.034,.16,'#3f8f3c',0,0,.085).cyl(.005,.005,1.24,'#fff',0,0,-.16).cyl(.01,.01,.75,'#d9c08a',0,0,.12,PI/2).cone(.03,.09,'#dfeaf5',0,0,.53,PI/2)}
  if(id=='gun')g.box(.08,.13,.36,'#e9eef2',0,.06,.12).box(.06,.16,.08,'#3b4654',0,-.04,-.01,.25).cyl(.035,.035,.26,'#3b4654',0,.07,.4,PI/2).cyl(.055,.045,.06,'#ff7a1a',0,.07,.53,PI/2).box(.03,.05,.2,'#ff7a1a',0,.145,.1).ball(.035,'#4ff2ff',0,.07,.565,1,1,.5,1);
  if(id=='gatling'){g.box(.15,.17,.4,'#4b5866',0,.02,.1).box(.05,.14,.07,'#2b333d',0,-.12,-.02).cyl(.12,.12,.12,'#e8b23c',-.12,-.06,.12,0,0,PI/2);for(let i=0;i<6;i++)g.cyl(.018,.018,.5,'#9aa7b4',cos(i*PI/3)*.055,.03+sin(i*PI/3)*.055,.52,PI/2);g.tor(.07,.018,'#e23b3b',0,.03,.68).tor(.07,.018,'#e23b3b',0,.03,.45).tube([[0,.1,0],[0,.2,.08],[0,.1,.22]],.018,'#2b333d')}
  if(id=='bazooka')g.cyl(.11,.11,.9,'#4f7a3c',0,.12,.15,PI/2).cyl(.15,.11,.12,'#3a5a2c',0,.12,.64,PI/2).cyl(.11,.15,.12,'#3a5a2c',0,.12,-.33,PI/2).box(.05,.16,.06,'#2b333d',0,-.02,.05).box(.05,.14,.06,'#2b333d',0,-.02,.3).box(.04,.1,.12,'#ffd84d',.12,.18,.2).cone(.09,.16,'#e23b3b',0,.12,.7,PI/2);
  if(id=='bomb')g.ball(.17,'#2b2f3a',0,.06,.08).cyl(.05,.05,.06,'#8a94a0',0,.235,.08).tube([[0,.25,.08],[.03,.33,.1],[.08,.36,.08]],.012,'#d9c08a').ball(.035,'#ffb02e',.09,.37,.08,1,1,1,1).ball(.035,'#fff',-.07,.13,.2);
  if(id=='wand')g.cyl(.02,.026,1,'#6a4326',0,0,.2,PI/2).tor(.1,.02,'#f0c040',0,0,.78,PI/2,0,0,PI*1.5).ball(.075,'#ff6ad5',0,0,.78,1,1,1,1).ball(.03,'#7ef0e0',0,0,.62);
  return g.mesh()}

// ---- monsters
export const KINDS={
  deer:{name:'しか',pts:1,hp:34,spd:5.2,dmg:7,r:.45,h:1.5,reach:1.5,say:'つので つっつく'},
  slime:{name:'スライム',pts:1,hp:28,spd:2.6,dmg:6,r:.45,h:.8,reach:1.2,say:'ぴょんぴょん とぶ'},
  bat:{name:'こうもり',pts:1,hp:20,spd:5.5,dmg:5,r:.4,h:1.9,reach:1.3,fly:1.25,say:'そらを とぶ'},
  boar:{name:'いのしし',pts:2,hp:70,spd:5.8,dmg:12,r:.5,h:1,reach:1.6,say:'まっすぐ とっしん'},
  wolf:{name:'おおかみ',pts:2,hp:55,spd:6.2,dmg:10,r:.45,h:1.1,reach:1.5,say:'とても はやい'},
  spider:{name:'おおぐも',pts:2,hp:62,spd:4.2,dmg:10,r:.6,h:1.1,reach:1.6,say:'8ほんの あしで はしる'},
  bear:{name:'くま',pts:3,hp:150,spd:4,dmg:18,r:.7,h:1.9,reach:1.9,say:'たちあがって パンチ'},
  oni:{name:'おに',pts:3,hp:135,spd:3.8,dmg:17,r:.6,h:2.3,reach:2.1,say:'かなぼうを ふりまわす'},
  dragon:{name:'ドラゴン',pts:10,hp:700,spd:4.4,dmg:24,r:1.7,h:3.6,reach:4,shoot:1,say:'ひを ふく さいきょうの ボス'}};
function beast(o){ // four legs. o: colour, belly, len, h (leg length), r (body radius), head(kit), neck
  const root=new T.Group(),hip=new T.Group();hip.position.y=o.h+o.r*.55;root.add(hip);const b=k().ball(o.r,o.c,0,0,-o.len*.3,1,1,1.05).ball(o.r*(o.front||1.02),o.c,0,o.r*.06,o.len*.3,1,1.02,1.05).cap(o.r*.94,o.len*.55,o.c,0,0,0,PI/2).ball(o.r*.86,o.belly,0,-o.r*.22,0,.92,.9,1.45);o.more?.(b);b.mesh(hip);
  const head=new T.Group();head.position.set(0,...o.neck);hip.add(head);o.head(head);const leg=[],shin=[];
  for(const z of[1,-1])for(const s of[1,-1]){const u=k().cap(o.lw*1.15,o.h*.35,o.c,0,-o.h*.22,0).mesh(hip,s*o.r*.62,-o.r*.35,z*o.len*.42),f=k().cap(o.lw*.85,o.h*.4,o.sock||o.c,0,-o.h*.25,0).cyl(o.lw,o.lw*1.25,o.h*.16,o.hoof,0,-o.h*.5,.02).mesh(u,0,-o.h*.46,0);leg.push(u);shin.push(f)}
  let tail;if(o.tail){tail=new T.Group();tail.position.set(0,o.r*.4,-o.len*.42-o.r*.7);hip.add(tail);o.tail(tail)}
  return{root,hip,head,leg,shin,tail,four:1}}
export function monster(kind){let o;
  if(kind=='deer')o=beast({c:'#b8763c',belly:'#f0dcb8',len:.85,h:.72,r:.29,lw:.062,hoof:'#3a2a20',sock:'#9a5f30',neck:[.18,.5],more:b=>{for(let i=0;i<14;i++)b.ball(.035,'#fff3dc',(i%2?1:-1)*(.17+.05*sin(i)),.17+.05*cos(i*2),-.42+i*.055)},
    head:g=>{k().cap(.115,.38,'#b8763c',0,.2,.1,.5).ball(.15,'#b8763c',0,.5,.24,.9,.95,1.1).ball(.1,'#c98a50',0,.45,.39,.85,.8,1.25).ball(.045,'#2a1d18',0,.48,.52).eyes(.115,.55,.32,.035).cone(.055,.2,'#b8763c',.17,.6,.16,0,0,-1.1,6).cone(.055,.2,'#b8763c',-.17,.6,.16,0,0,1.1,6)
      .tube([[.07,.62,.18],[.2,.82,.1],[.3,1.05,.12],[.24,1.25,.22]],.024,'#e8d3a4').tube([[-.07,.62,.18],[-.2,.82,.1],[-.3,1.05,.12],[-.24,1.25,.22]],.024,'#e8d3a4').tube([[.2,.82,.1],[.22,.95,.24],[.2,1.02,.32]],.018,'#e8d3a4').tube([[-.2,.82,.1],[-.22,.95,.24],[-.2,1.02,.32]],.018,'#e8d3a4').tube([[.29,1.03,.12],[.42,1.12,.08],[.47,1.24,.1]],.016,'#e8d3a4').tube([[-.29,1.03,.12],[-.42,1.12,.08],[-.47,1.24,.1]],.016,'#e8d3a4').mesh(g)},tail:g=>k().ball(.08,'#fff',0,0,0,.8,1.3,.7).mesh(g)});
  if(kind=='boar')o=beast({c:'#6b4a35',belly:'#8a6a50',len:.72,h:.36,r:.4,front:1.15,lw:.085,hoof:'#2a201a',neck:[.06,.55],more:b=>{for(let i=0;i<8;i++)b.cone(.07,.24,'#33241b',0,.42-.012*(i-3)**2,.5-i*.13,-.6,0,0,5)},
    head:g=>k().ball(.3,'#6b4a35',0,0,.08,.95,.95,1.15).cyl(.13,.19,.3,'#7d5842',0,-.07,.42,PI/2).cyl(.135,.135,.05,'#d99a86',0,-.07,.57,PI/2).ball(.03,'#3a2018',.05,-.06,.6).ball(.03,'#3a2018',-.05,-.06,.6).eyes(.15,.12,.33,.04,'#200',"#2a1a12").cone(.09,.2,'#4f3526',.2,.29,.02,0,0,-.4,6).cone(.09,.2,'#4f3526',-.2,.29,.02,0,0,.4,6).tube([[.13,-.17,.42],[.22,-.13,.52],[.21,.03,.55]],.03,'#fff6dc').tube([[-.13,-.17,.42],[-.22,-.13,.52],[-.21,.03,.55]],.03,'#fff6dc').mesh(g),tail:g=>k().tube([[0,0,0],[.05,.05,-.08],[0,.1,-.14]],.018,'#4f3526').mesh(g)});
  if(kind=='wolf')o=beast({c:'#6d7787',belly:'#d9dfe8',len:.8,h:.52,r:.27,front:1.15,lw:.065,hoof:'#e8ecf2',neck:[.2,.45],head:g=>k().ball(.24,'#7b8596',0,.0,.0,1,1.1,.9).ball(.2,'#6d7787',0,.17,.16,1,.95,1).cone(.1,.32,'#d9dfe8',0,.1,.42,PI/2).ball(.045,'#15171c',0,.13,.57).eyes(.1,.23,.31,.036,'#ffcc22','#2a2f3a').cone(.075,.22,'#4b5463',.12,.4,.1,0,0,-.15,5).cone(.075,.22,'#4b5463',-.12,.4,.1,0,0,.15,5).cone(.018,.06,'#fff',.05,.035,.44,PI).cone(.018,.06,'#fff',-.05,.035,.44,PI).mesh(g),tail:g=>k().cap(.09,.34,'#6d7787',0,-.02,-.2,PI/2-.4).ball(.08,'#d9dfe8',0,-.1,-.4).mesh(g)});
  if(kind=='bear')o=beast({c:'#4a3226',belly:'#6b4a38',len:.95,h:.5,r:.52,front:1.08,lw:.15,hoof:'#2a1c15',neck:[.22,.72],more:b=>b.tor(.27,.05,'#f2ead8',0,-.1,.82,.35,0,PI*1.15,PI*.7),head:g=>k().ball(.36,'#4a3226',0,.12,.12,1,.95,.95).ball(.19,'#a5805f',0,.02,.42,1,.8,1).ball(.07,'#1a1210',0,.1,.6,1.2,.8,.7).eyes(.14,.2,.42,.042,'#1a0d08','#1f1410').ball(.12,'#4a3226',.26,.42,.05).ball(.12,'#4a3226',-.26,.42,.05).ball(.07,'#a5805f',.26,.42,.12).ball(.07,'#a5805f',-.26,.42,.12).box(.16,.03,.03,'#5a1c18',0,-.08,.56).cone(.02,.06,'#fff',.05,-.1,.57,PI).cone(.02,.06,'#fff',-.05,-.1,.57,PI).mesh(g),tail:g=>k().ball(.12,'#4a3226',0,0,0).mesh(g)});
  if(kind=='slime'){const root=new T.Group(),hip=new T.Group();root.add(hip);k().lathe([[0,0],[.42,0],[.52,.12],[.48,.34],[.32,.56],[.12,.72],[.03,.86],[0,.88]],'#35c8b0').ball(.1,'#b8fff0',-.2,.5,.26,1,1.3,.5).eyes(.15,.34,.43,.07,'#0c2a30',0,1).tor(.1,.018,'#0c4a48',0,.22,.49,0,0,PI,PI).ball(.05,'#ff9db0',.3,.24,.38,1,.6,.5).ball(.05,'#ff9db0',-.3,.24,.38,1,.6,.5).mesh(hip);o={root,hip,slime:1}}
  if(kind=='bat'){const root=new T.Group(),hip=new T.Group();hip.position.y=1.35;root.add(hip);k().ball(.24,'#5b3a86',0,0,0,1,1.05,.95).cone(.1,.24,'#5b3a86',.13,.27,0,0,0,-.25,5).cone(.1,.24,'#5b3a86',-.13,.27,0,0,0,.25,5).ball(.15,'#8d66bd',0,-.07,.13,1,1,.7).eyes(.09,.07,.2,.045,'#d81e2c','#2c1748',1).cone(.022,.07,'#fff',.045,-.06,.25,PI).cone(.022,.07,'#fff',-.045,-.06,.25,PI).mesh(hip);const wing=[1,-1].map(s=>{const a=[[0,.1,0],[s*.45,.32,0],[s*.85,.1,0],[0,.1,0],[s*.85,.1,0],[s*.62,-.1,0],[0,.1,0],[s*.62,-.1,0],[s*.4,-.05,0],[0,.1,0],[s*.4,-.05,0],[0,-.12,0]];return k().spike(a,'#7a4fae').spike([...a].reverse(),'#7a4fae').tube([[0,.1,0],[s*.45,.33,0],[s*.86,.1,0]],.022,'#3f2662').mesh(hip,s*.16,.02,0)});o={root,hip,wing}}
  if(kind=='spider'){const root=new T.Group(),hip=new T.Group();hip.position.y=.55;root.add(hip);k().ball(.45,'#3a2440',0,.14,-.5,1,.92,1.1).ball(.28,'#4d3056',0,0,.1).ball(.14,'#ff5a3c',0,.42,-.6,.5,.7,1.3).ball(.09,'#ff5a3c',.2,.38,-.45).ball(.09,'#ff5a3c',-.2,.38,-.45).eyes(.09,.08,.35,.055,'#ffdf3a').eyes(.19,.13,.27,.035,'#ffdf3a').cone(.035,.14,'#f2ead8',.07,-.13,.35,PI).cone(.035,.14,'#f2ead8',-.07,-.13,.35,PI).mesh(hip);const legs=[];for(const s of[1,-1])for(let i=0;i<4;i++){const g=k().tube([[0,0,0],[s*.36,.36,0],[s*.72,.12,0],[s*.92,-.54,0]],.04,'#4d3056').ball(.055,'#ff5a3c',s*.45,.36,0).mesh(hip,s*.16,0,.24-i*.13);g.rotation.y=-s*(.65-i*.45);g.userData.y=g.rotation.y;legs.push(g)}o={root,hip,legs}}
  if(kind=='oni'){const root=new T.Group(),hip=new T.Group();hip.position.y=.78;root.add(hip);const c='#d8402f',t=k().lathe([[0,-.05],[.3,0],[.38,.2],[.36,.42],[.44,.68],[.34,.86],[.12,.93],[0,.93]],c).ball(.13,'#e86a50',.17,.62,.34,1.1,.75,.4).ball(.13,'#e86a50',-.17,.62,.34,1.1,.75,.4).lathe([[.34,.12],[.4,-.02],[.43,-.26],[.38,-.26],[.28,.05]],'#f0b429');for(let i=0;i<9;i++)t.box(.05,.13,.03,'#2a1d10',sin(i*.7)*.41,-.09-.05*(i%2),cos(i*.7)*.41,0,i*.7,.4);t.mesh(hip);
    const head=new T.Group();head.position.y=.92;hip.add(head);k().ball(.31,c,0,.2,.03,1.05,1,.95).ball(.32,'#2a1d18',0,.3,-.06,1.08,.86,1).eyes(.13,.2,.3,.05,'#1a0d08','#1a0d08',1).ball(.07,'#b8301f',0,.12,.34).box(.26,.05,.04,'#4a120c',0,-.02,.29).cone(.03,.11,'#fff',.1,.03,.31).cone(.03,.11,'#fff',-.1,.03,.31).cone(.075,.32,'#f7e7b4',.17,.55,.08,.1,0,-.2,8).cone(.075,.32,'#f7e7b4',-.17,.55,.08,.1,0,.2,8).mesh(head);
    const arm=[],fore=[],leg=[],shin=[];for(const s of[1,-1]){const u=k().cap(.13,.24,c,0,-.17,0).mesh(hip,-s*.47,.7,0),f=k().cap(.12,.22,c,0,-.16,0).ball(.14,c,0,-.36,0).tor(.12,.03,'#f0b429',0,-.24,0,PI/2).mesh(u,0,-.36,0);arm.push(u);fore.push(f);const a=k().cap(.16,.2,c,0,-.17,0).mesh(hip,-s*.18,0,0),b=k().cap(.13,.16,c,0,-.15,0).ball(.17,c,0,-.36,.06,.9,.55,1.3).mesh(a,0,-.34,0);leg.push(a);shin.push(b)}
    const club=k().cyl(.05,.06,.3,'#3a2a20',0,0,.02,PI/2).cyl(.17,.09,.95,'#4a4d57',0,0,.62,PI/2);for(let i=0;i<14;i++)club.cone(.035,.09,'#c9d2da',cos(i*2.4)*.14,sin(i*2.4)*.14,.35+i*.055,0,0,i*2.4-PI/2,5);const hand=new T.Group();hand.position.y=-.36;fore[0].add(hand);club.mesh(hand);o={root,hip,head,arm,fore,leg,shin,hand,two:1}}
  if(kind=='dragon'){const c='#8e2f6e',b2='#f0b45a';o=beast({c,belly:b2,len:2.3,h:1.15,r:.95,lw:.3,hoof:'#f2ead8',neck:[.45,1.35],more:b=>{for(let i=0;i<9;i++)b.cone(.22,.55,'#ffb02e',0,1.05-.02*(i-4)**2,1.5-i*.38,-.35,0,0,4)},
      head:g=>{const q=k().cap(.42,.7,c,0,.4,.15,.5).cap(.36,.5,b2,0,.36,.3,.5).ball(.6,c,0,1.05,.6,1,.88,1.05).ball(.42,c,0,.93,1.2,.95,.62,1.25).ball(.36,b2,0,.72,1.12,1,.42,1.3).eyes(.33,1.25,1,.11,'#ffe23a','#4b1238').ball(.06,'#3a0f2c',.15,1.12,1.68).ball(.06,'#3a0f2c',-.15,1.12,1.68);for(const s of[-1,1]){q.tube([[s*.28,1.45,.35],[s*.5,1.85,.05],[s*.42,2.2,-.35]],.1,'#f7e7b4').cone(.1,.4,'#ffb02e',s*.55,1.05,.3,0,0,-s*1.3,4);for(let i=0;i<4;i++)q.cone(.05,.18,'#fff',s*(.3-.04*i),.74,1.05+i*.17,PI,0,0,5)}q.mesh(g)},
      tail:g=>{const q=k().tube([[0,-.1,.3],[0,-.25,-.7],[.1,-.45,-1.5],[0,-.4,-2.4]],.3,c).cone(.45,.8,'#ffb02e',0,-.4,-2.7,-PI/2,0,0,4);for(let i=0;i<4;i++)q.cone(.15,.35,'#ffb02e',0,.15-i*.12,-.4-i*.5,-.5,0,0,4);q.mesh(g)}});
    o.wing=[1,-1].map(s=>{const a=[[0,0,.3],[s*1.7,1.3,0],[s*3.3,.5,-.5],[0,0,.3],[s*3.3,.5,-.5],[s*2.5,-.1,-1],[0,0,.3],[s*2.5,-.1,-1],[s*1.5,-.1,-1.2],[0,0,.3],[s*1.5,-.1,-1.2],[0,-.1,-1]];return k().spike(a,'#d8588f').spike([...a].reverse(),'#c2467c').tube([[0,0,.3],[s*1.7,1.32,0],[s*3.35,.5,-.5]],.09,c).mesh(o.hip,s*.6,.6,.3)});o.slow=.45}
  o.kind=kind;return o}

// ---- movement. sp: 0 standing .. 1 running; at: attack progress 0..1 or -1
export function poseHero(o,t,sp,air,pose,at,combo,dt=.016){
  const f=t*11,w=sp,sw=sin(f)*w,A=o.arm,F=o.fore,L=o.leg,S=o.shin,q=1-Math.exp(-dt*18),to=(g,x,y=0,z=0,k=q)=>{g.rotation.x+=(x-g.rotation.x)*k;g.rotation.y+=(y-g.rotation.y)*k;g.rotation.z+=(z-g.rotation.z)*k};
  if(air){to(L[0],-.9);to(S[0],1.1);to(L[1],.25);to(S[1],.6)}else{to(L[0],-sw*.95);to(L[1],sw*.95);to(S[0],w*(.25+Math.max(0,cos(f))*1.15));to(S[1],w*(.25+Math.max(0,-cos(f))*1.15))}
  o.hip.position.y=.52+(air?0:Math.abs(cos(f))*.05*w+sin(t*2.4)*.006); let lx=w*.16,ly=sw*.18; 
  let r=[sw*.8-.15,0,.12,-.5-w*.5],l=[-sw*.8,0,-.12,-.3-w*.6],hand=[0,0,0]; if(air){l=[-1.9,0,-.5,-.3];r=[-1.5,0,.5,-.3]}
  const e=at<0?0:at, up=T.MathUtils.smoothstep(e,0,.28), dn=T.MathUtils.smoothstep(e,.28,.5);
  if(pose=='slash'){hand=[1.05,0,0];if(!air&&at<0)r=[-.35+sw*.35,.25,.3,-.7]; if(at>=0){if(combo==1){r=[-1.3,lerp(0,-1.1,up)+dn*2.3,0,-.15];hand=[1.4,0,0];ly=lerp(0,-.7,up)+dn*1.5}else if(combo==2){r=[lerp(-.4,-.2,up)-dn*2.4,0,.1,-.2];hand=[1.1,0,0];lx=-.15*dn}else{r=[lerp(-.6,-2.9,up)+dn*2.5,0,.05,-.25];hand=[lerp(.4,.1,up)+dn*1.1,0,0];lx=-.2*up+.6*dn}l=[-.6,0,-.3,-.9]}}
  if(pose=='spin'){r=[-1.5,0,1.1,-.1];l=[-1.2,0,-1,-.1];hand=[1.5,0,0]}
  if(pose=='thrust'){r=[-.75,0,.1,-.9];l=[-.9,.35,0,-.8];hand=[1.6,0,0];if(at>=0){r=[lerp(-.5,-.2,up)-dn*1.2,0,.1,lerp(-1,-1.7,up)+dn*1.6];hand=[1.57-r[0]*.0,0,0];hand[0]=1.57+(-1.57-(r[0]+r[3]));lx=.12+dn*.3;ly=-.3+dn*.6}else hand[0]=-(r[0]+r[3])}
  if(pose=='gun'||pose=='bow'){const h=at>=0||sp<.1;r=h?[-1.45,0,0,-.05]:[-.9+sw*.2,0,.1,-.6];l=h?[-1.4,pose=='gun'?-.55:0,0,-.25]:[-1+sw*.2,-.4,0,-.7];const kick=at>=0?Math.exp(-at*7)*.35:0;r[0]-=kick;hand=[-(r[0]+r[3])-kick*.6,0,0];if(pose=='bow'){l=[-1.4,.0,.0,at>=0?-.2:-1.7];ly=at>=0?.25:0}}
  if(pose=='throw'){r=at>=0?[lerp(-.4,-3,up)+dn*2.2,0,.1,-.3]:[-.7+sw*.3,0,.1,-1];hand=[-(r[0]+r[3]),0,0]}
  if(pose=='cast'){r=at>=0?[lerp(-.6,-2.6,up)+dn*1.2,0,.2,-.2]:[-.45+sw*.2,0,.2,-.9];hand=[at>=0?.9:1.35-1.0,0,0];if(at>=0)l=[-1.3,0,-.6,-.2]}
  const kq=at>=0?1-Math.exp(-dt*34):q; to(A[0],r[0],r[1],r[2],kq);to(F[0],r[3],0,0,kq);to(A[1],l[0],l[1],l[2]);to(F[1],l[3]);to(o.hand,...hand,kq);
  o.hip.rotation.x+=(lx-o.hip.rotation.x)*kq;o.hip.rotation.y+=(ly-o.hip.rotation.y)*kq;o.head.rotation.x=-lx*.7;o.head.rotation.y=-o.hip.rotation.y*.6;
  if(o.cape)o.cape.rotation.x=.12+w*.7+sin(t*9)*.07*(w+.3)+(air?.5:0); if(o.tail)o.tail.rotation.y=sin(t*4)*.35}
export function poseMonster(o,t,sp,at,bang){
  const f=t*(o.slow?5.5:10.5),s=o.slow?.6:1,k1=at<0?0:sin(clamp(at,0,1)*PI),wind=at<0?0:at<.45?at/.45:0,strike=at>=.45?sin(clamp((at-.45)/.35,0,1)*PI):0;
  if(o.four){const L=o.leg,S=o.shin;for(let i=0;i<4;i++){const p=f+[0,.5,3.4,3.9][i];L[i].rotation.x=sin(p)*.85*sp*s;S[i].rotation.x=Math.max(0,cos(p))*.9*sp*(i<2?1:-.8)}
    const by=o.by??=o.hip.position.y;o.hip.position.y=by+Math.abs(sin(f*.5+.4))*.1*sp;o.hip.rotation.x=sin(f)*.07*sp;o.head.rotation.x=sin(t*2+by)*.06+sp*.1;
    const rear=o.kind=='bear'||bang;if(at>=0){const a=rear?wind*.75:wind*-.05;o.hip.rotation.x=-a+strike*.28;if(rear)o.hip.position.y+=wind*by*.35;o.head.rotation.x=rear?wind*.3:wind*.75-strike*.5;for(const i of[0,1]){if(rear){L[i].rotation.x=-wind*1.5-strike*.7}}o.hip.position.z=strike*(o.slow?.9:.35)-wind*.12}else o.hip.position.z*=.8;
    if(o.tail)o.tail.rotation.y=sin(t*(o.slow?2:7))*.4;if(o.wing)o.wing.forEach((w,i)=>{w.rotation.z=(i?-1:1)*(.15+sin(t*3)*.25+wind*.5);w.rotation.y=(i?1:-1)*.25})}
  if(o.slime){const p=t*7,j=sp>.05?Math.max(0,sin(p)):0,q=sp>.05?sin(p):sin(t*3)*.35;o.hip.position.y=j*.45+k1*.35;const y=1+q*.16+wind*-.3+strike*.35;o.hip.scale.set(1/Math.sqrt(y),y,1/Math.sqrt(y));o.hip.position.z=strike*.5}
  if(o.kind=='bat'){o.hip.position.y=1.35+sin(t*3)*.16-strike*.35;o.hip.position.z=strike*.6-wind*.25;o.wing.forEach((w,i)=>w.rotation.y=(i?-1:1)*sin(t*17)*.95);o.hip.rotation.x=sp*.3+strike*.4}
  if(o.legs){o.legs.forEach((g,i)=>{const p=f*1.3+(i%2?PI:0)+(i>3?PI:0);g.rotation.y=g.userData.y+sin(p)*.35*sp;g.rotation.z=(i<4?1:-1)*Math.max(0,cos(p))*.3*sp});for(const i of[0,4])if(at>=0)o.legs[i].rotation.z=(i<4?1:-1)*(wind*.9-strike*.4);o.hip.position.y=.55+sin(t*3)*.03;o.hip.position.z=strike*.4;o.hip.rotation.x=-wind*.35+strike*.2}
  if(o.two){const w=sin(f*.75)*sp;o.leg[0].rotation.x=-w*.8;o.leg[1].rotation.x=w*.8;o.shin[0].rotation.x=Math.max(0,cos(f*.75))*sp;o.shin[1].rotation.x=Math.max(0,-cos(f*.75))*sp;o.arm[1].rotation.set(-w*.6,0,.25);o.fore[1].rotation.x=-.5;o.arm[0].rotation.set(at>=0?-.5-wind*2.4+(at>=.45?2.4*Math.max(0,1-(at-.45)/.15)*0-0.4*strike:0):-.35+w*.5,0,-.2);o.fore[0].rotation.x=-.5;o.hand.rotation.x=at>=.45?1.5:.4;o.hip.position.y=.78+Math.abs(cos(f*.75))*.05*sp;o.hip.rotation.x=-wind*.25+strike*.45}
}

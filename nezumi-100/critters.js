// ネズミ、ワナ、どうぐ、ネコ、やかんロボの かたち。みんな +z を むく。血などは なし。
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {TOON} from '../ouchi-guard/actors.js';
const PI=Math.PI, sin=Math.sin, cos=Math.cos;

// coloured shapes joined into one geometry
class Kit{
  constructor(){this.list=[]}
  add(g,c,x=0,y=0,z=0,rx=0,ry=0,rz=0){
    if(g.index)g=g.toNonIndexed(); g.deleteAttribute('uv');
    if(rx)g.rotateX(rx); if(ry)g.rotateY(ry); if(rz)g.rotateZ(rz); g.translate(x,y,z);
    const n=g.attributes.position.count,q=new T.Color(c),A=new Float32Array(n*3); for(let i=0;i<n;i++)A.set([q.r,q.g,q.b],i*3);
    g.setAttribute('color',new T.BufferAttribute(A,3)); this.list.push(g); return this}
  ball(r,c,x,y,z,sx=1,sy=1,sz=1,d=12){return this.add(new T.SphereGeometry(r,d,Math.round(d*.7)).scale(sx,sy,sz),c,x,y,z)}
  box(w,h,d,c,...p){return this.add(new T.BoxGeometry(w,h,d),c,...p)}
  cyl(a,b,h,c,...p){return this.add(new T.CylinderGeometry(a,b,h,14),c,...p)}
  cone(r,h,c,...p){return this.add(new T.ConeGeometry(r,h,8),c,...p)}
  cap(r,h,c,...p){return this.add(new T.CapsuleGeometry(r,h,4,10),c,...p)}
  tor(r,t,c,x,y,z,rx,ry,rz,a=PI*2){return this.add(new T.TorusGeometry(r,t,6,16,a),c,x,y,z,rx,ry,rz)}
  tube(pts,r,c,n=8){return this.add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p))),n,r,5),c)}
  geo(){return mergeGeometries(this.list)}
  mesh(p,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);g.add(new T.Mesh(this.geo(),TOON));p?.add(g);return g}
}
const kit=()=>new Kit();

// tough: wears headphones, so the ultrasonic machine does nothing to it
export function mouseGeo(tough){
  const c=tough?'#e08a3c':'#8d93a3', l=tough?'#ffd9a8':'#d3d7e0', p='#ff9fb0', k=kit();
  k.ball(.13,c,0,.12,-.05,1,.95,1.35,10).ball(.095,l,0,.085,-.03,1,.8,1.3,8).ball(.1,c,0,.15,.13,1,.95,1.1,10);
  k.cone(.055,.1,l,0,.135,.235,PI/2).ball(.024,p,0,.14,.285,1,1,1,6);
  for(const s of[-1,1])k.ball(.072,c,s*.09,.25,.09,1,1,.4,8).ball(.05,p,s*.09,.25,.113,1,1,.3,8).ball(.021,'#15151c',s*.05,.185,.212,1,1.2,.7,6).ball(.03,p,s*.08,.02,.06,1,.7,1.4,6).ball(.03,p,s*.08,.02,-.14,1,.7,1.4,6);
  k.tube([[0,.1,-.2],[.05,.07,-.31],[-.04,.1,-.41],[.03,.17,-.48]],.014,p);
  if(tough){k.tor(.125,.02,'#1f6fe0',0,.17,.11,0,0,0,PI);for(const s of[-1,1])k.ball(.05,'#1f6fe0',s*.12,.16,.11,.6,1,1,8)}
  return k.geo()}

export const trapGeo=()=>kit().box(.27,.03,.27,'#d79a52',0,.015,0).box(.23,.012,.23,'#f6e3b4',0,.034,0).tor(.075,.012,'#e2472f',0,.045,0,PI/2).cone(.035,.05,'#ffc928',0,.06,0).geo();
export function cageGeo(){const k=kit();for(let i=0;i<4;i++){const a=i*PI/4;k.tor(.24,.011,'#2c4a7c',0,.03,0,0,a,0,PI)}return k.tor(.24,.014,'#2c4a7c',0,.035,0,PI/2).tor(.17,.011,'#2c4a7c',0,.2,0,PI/2).ball(.03,'#e2472f',0,.28,0).geo()}

export function cheese(gold){const c=gold?'#ffcf24':'#ffc53a',d=gold?'#fff2a6':'#e59a1c',s=new T.Shape();s.moveTo(-.22,-.16);s.lineTo(.3,0);s.lineTo(-.22,.16);
  const g=new T.ExtrudeGeometry(s,{depth:.2,bevelEnabled:false}).rotateX(-PI/2),k=kit().add(g,c).ball(.05,d,-.1,.2,.03,1,.4,1).ball(.035,d,.05,.2,-.02,1,.4,1).ball(.045,d,-.22,.1,.05,.4,1,1).ball(.035,d,-.05,.08,.115,1,1,.4).ball(.04,d,-.1,.11,-.12,1,1,.4);
  const o=k.mesh();o.scale.setScalar(gold?1.9:1.25);return o}
export function machine(){return kit().box(.34,.3,.26,'#f4f6f8',0,.19,0).box(.36,.05,.28,'#1fb6d9',0,.04,0).cyl(.1,.1,.03,'#23242f',0,.2,.14,PI/2).cyl(.06,.06,.035,'#1fb6d9',0,.2,.145,PI/2).cone(.17,.2,'#1fb6d9',0,.5,0,PI).cyl(.02,.02,.14,'#23242f',0,.38,0).ball(.03,'#e2472f',.12,.31,.1).mesh()}

// きょうりょくな アイテム
const ITEM={
  shoes:k=>{for(const s of[-1,1])k.box(.13,.1,.3,'#e2472f',s*.1,.08,.02).cyl(.065,.065,.14,'#e2472f',s*.1,.18,-.07).box(.14,.03,.32,'#fff',s*.1,.02,.02).cone(.05,.2,'#fff',s*.2,.2,-.1,-.9,0,-s*.5)},
  net:k=>k.cyl(.02,.02,.5,'#9a6a3c',-.14,.18,0,0,0,-.5).tor(.17,.02,'#1f6fe0',.1,.44,0,0,.5).ball(.15,'#dff1ff',.1,.42,-.06,1,1,.6),
  gold:k=>k.add(new T.CylinderGeometry(.2,.2,.18,3),'#ffcf24',0,.2,0).ball(.05,'#fff2a6',.03,.29,.02,1,.4,1).ball(.035,'#fff2a6',-.06,.29,-.05,1,.4,1),
  clock:k=>k.cyl(.19,.19,.08,'#2f8f4e',0,.24,0,PI/2).cyl(.155,.155,.09,'#fff',0,.24,0,PI/2).box(.02,.11,.02,'#15151c',0,.28,.05).box(.08,.02,.02,'#15151c',.035,.24,.05).ball(.05,'#f5b82e',-.12,.43,0).ball(.05,'#f5b82e',.12,.43,0),
  rain:k=>{for(let i=0;i<4;i++)k.box(.27,.03,.27,'#d79a52',0,.06+i*.08,0,0,i*.35).tor(.075,.012,'#e2472f',0,.085+i*.08,0,PI/2)}};
export function item(id){const k=kit();ITEM[id](k);const o=k.mesh(),beam=new T.Mesh(BEAM,LIGHT);beam.position.y=.9;beam.renderOrder=6;o.add(beam);return o}
const BEAM=new T.CylinderGeometry(.3,.3,1.8,20,1,true),LIGHT=new T.MeshBasicMaterial({color:0xfff3a0,transparent:true,opacity:.3,depthWrite:false,side:T.DoubleSide,toneMapped:false});

// ---- ネコ
export const CATS=[['#f2a04a','#fff3df','#c9702a'],['#3a3d4c','#ffffff','#23242f'],['#f7f2e8','#ffd9c9','#c98a4a']];
export function cat(n){
  const[c,w,s]=CATS[n%3],root=new T.Group(),hip=new T.Group();hip.position.y=.34;root.add(hip);
  const t=kit().cap(.15,.34,c,0,0,-.02,PI/2).ball(.13,w,0,-.05,.12,1,.9,1.2);for(let i=0;i<3;i++)t.tor(.15,.018,s,0,.005,-.18+i*.12,0,0,.5,PI-1);t.mesh(hip);
  const head=kit().ball(.2,c,0,0,0,1.1,.95,.95).ball(.09,w,0,-.06,.15,1.25,.8,.7).ball(.024,'#ff8fa3',0,-.02,.215);
  for(const q of[-1,1])head.cone(.085,.16,c,q*.13,.2,-.01,0,0,-q*.25).cone(.05,.1,'#ff9fb0',q*.13,.19,.03,0,0,-q*.25).ball(.036,'#1c2a1c',q*.085,.045,.175,.8,1.2,.6).ball(.012,'#fff',q*.085+.012,.065,.198).box(.16,.008,.008,'#fff',q*.19,-.05,.14,0,0,q*.12);
  const h=head.box(.06,.03,.02,s,0,.17,.1).mesh(hip,0,.2,.3);
  const leg=[[-.09,.17],[.09,.17],[-.09,-.19],[.09,-.19]].map(([x,z])=>kit().cap(.05,.17,c,0,-.13,0).ball(.055,w,0,-.27,.02,1,.7,1.3).mesh(hip,x,-.03,z));
  const tail=kit().tube([[0,0,0],[0,.12,-.14],[0,.3,-.15],[0,.42,-.06]],.035,c).ball(.04,s,0,.42,-.06).mesh(hip,0,.05,-.27);
  kit().tor(.12,.022,'#e2472f',0,0,0,1.1).ball(.035,'#ffcf24',0,-.12,.06).mesh(hip,0,.08,.25);
  return{root,hip,head:h,leg,tail}}
export function poseCat(o,t,sp,sit,jump){
  const f=t*15;o.leg.forEach((l,i)=>l.rotation.x=sit?(i>1?-1.2:.35):jump?(i>1?1:-1.1):sin(f+[0,.6,3.4,4][i])*.9*sp);
  o.hip.rotation.x=sit?-.45:jump?-.25:sin(f)*.08*sp;o.hip.position.y=sit?.27:.34+Math.abs(sin(f*.5))*.07*sp;o.head.rotation.x=sit?.4:0;o.head.rotation.z=sit?sin(t*1.3)*.15:0;o.tail.rotation.z=sin(t*(sit?2:6))*.4}

// ---- やかんロボ: なんの やくにも たたないで にげまわる。たまに おなかから いい アイテムを だす
export function kettle(){
  const root=new T.Group(),hip=new T.Group();hip.position.y=.3;root.add(hip);
  const b=kit().ball(.34,'#e8703a',0,.28,0,1,.88,1,18).cyl(.27,.31,.08,'#b8482a',0,.02,0).tor(.325,.022,'#ffd76a',0,.25,0,PI/2).cyl(.05,.085,.3,'#e8703a',.38,.36,0,0,0,-.85).cyl(.062,.055,.05,'#ffd76a',.5,.47,0,0,0,-.85);
  b.tor(.3,.032,'#5a3a2a',0,.45,0,0,0,0,PI).ball(.085,'#fff',-.11,.34,.285,1,1.15,.5).ball(.085,'#fff',.11,.34,.285,1,1.15,.5).ball(.035,'#15151c',-.09,.33,.325,1,1.2,.5).ball(.035,'#15151c',.09,.33,.325,1,1.2,.5);
  b.tor(.06,.014,'#6b2414',0,.17,.325,0,0,0,PI).ball(.05,'#ffb08f',-.21,.22,.26,1,.7,.4).ball(.05,'#ffb08f',.21,.22,.26,1,.7,.4).mesh(hip);
  const lid=kit().cyl(.16,.2,.06,'#ffd76a',0,.02,0).ball(.05,'#b8482a',0,.09,0).mesh(hip,0,.56,0);
  const arm=[-1,1].map(s=>kit().cap(.035,.2,'#5a3a2a',0,.12,0).ball(.065,'#fff',0,.27,0).mesh(hip,s*.32,.3,.05)), leg=[-1,1].map(s=>kit().cap(.045,.12,'#5a3a2a',0,-.1,0).ball(.085,'#2f6fa8',0,-.22,.04,.9,.6,1.35).mesh(hip,s*.13,0,0));
  return{root,hip,lid,arm,leg}}
export function poseKettle(o,t,sp){const f=t*17;o.leg[0].rotation.x=sin(f)*1.1*sp;o.leg[1].rotation.x=-sin(f)*1.1*sp;o.arm[0].rotation.z=.5+sin(f*1.1)*.5;o.arm[1].rotation.z=-.5+sin(f*1.1+1)*.5;o.hip.rotation.z=sin(f)*.1*sp;o.hip.position.y=.3+Math.abs(cos(f))*.07*sp;o.lid.position.y=.56+Math.abs(sin(f*.7))*.08}

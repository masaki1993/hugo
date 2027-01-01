// はんにんと かんむりの かたち。血などは なし。まんがの どろぼう。みんな +z を むく。
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {TOON} from '../ouchi-guard/actors.js';
const PI=Math.PI, sin=Math.sin, cos=Math.cos;

// coloured shapes joined into one mesh
class Kit{
  constructor(){this.list=[]}
  add(g,c,x=0,y=0,z=0,rx=0,ry=0,rz=0){
    if(g.index)g=g.toNonIndexed(); g.deleteAttribute('uv');
    if(rx)g.rotateX(rx); if(ry)g.rotateY(ry); if(rz)g.rotateZ(rz); g.translate(x,y,z);
    const n=g.attributes.position.count,q=new T.Color(c),A=new Float32Array(n*3); for(let i=0;i<n;i++)A.set([q.r,q.g,q.b],i*3);
    g.setAttribute('color',new T.BufferAttribute(A,3)); this.list.push(g); return this}
  ball(r,c,x,y,z,sx=1,sy=1,sz=1){return this.add(new T.SphereGeometry(r,14,10).scale(sx,sy,sz),c,x,y,z)}
  box(w,h,d,c,...p){return this.add(new T.BoxGeometry(w,h,d),c,...p)}
  cyl(a,b,h,c,...p){return this.add(new T.CylinderGeometry(a,b,h,14),c,...p)}
  cone(r,h,c,...p){return this.add(new T.ConeGeometry(r,h,8),c,...p)}
  cap(r,h,c,...p){return this.add(new T.CapsuleGeometry(r,h,4,10),c,...p)}
  tor(r,t,c,x,y,z,rx,ry,rz,a=PI*2){return this.add(new T.TorusGeometry(r,t,6,16,a),c,x,y,z,rx,ry,rz)}
  swirl(r,c,x,y,z,ry,rx=0){const P=[];for(let i=0;i<=14;i++){const a=i*.72,k=r*(1-i/17);P.push(new T.Vector3(cos(a)*k,sin(a)*k,0))}return this.add(new T.TubeGeometry(new T.CatmullRomCurve3(P),22,r*.13,4),c,x,y,z,rx,ry)}
  mesh(p,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);g.add(new T.Mesh(mergeGeometries(this.list),TOON));p?.add(g);return g}
}
const kit=()=>new Kit();

export const KINDS={
  normal:{name:'はんにん',hp:2,spd:1.5,size:1.12,pts:1,cloth:'#2f8f4e',dark:'#1f2a44',light:'#f2f2ec'},
  fast:{name:'すばやい はんにん',hp:1.4,spd:2.3,size:1,pts:1,cloth:'#7a4fc0',dark:'#3a2a5c',light:'#f6d8ff'},
  boss:{name:'おやぶん',hp:8,spd:1.15,size:1.5,pts:3,cloth:'#c8402f',dark:'#2b2b30',light:'#f2c14e'}};
const beamMat=new T.MeshBasicMaterial({color:0xfff0b0,transparent:true,opacity:.16,depthWrite:false,side:T.DoubleSide,toneMapped:false});
const beamGeo=new T.ConeGeometry(.5,1.7,16,1,true).rotateX(-PI/2).translate(0,0,.95);

// the joints have the same names as in ouchi-guard's heroes, so poseHero() moves them too
export function burglar(kind){
  const K=KINDS[kind],skin='#f0c49c',boss=kind=='boss',wide=boss?1.3:1,root=new T.Group(),hip=new T.Group(); root.scale.setScalar(K.size); hip.position.y=.52; root.add(hip);
  const t=kit(); for(let i=0;i<5;i++){const r=(.19-.006*Math.abs(i-1.5))*wide;t.cyl(r,r,.096,i%2?K.light:K.dark,0,.02+i*.095,0)}
  t.ball(.19*wide,K.dark,0,.0,0,1,.5,1);
  // the sack, a green cloth with swirls and a knot
  if(kind!='fast')t.ball(.27,K.cloth,0,.28,-.33*wide,1,1.05,.9).cone(.1,.18,K.cloth,0,.6,-.3*wide,.3).swirl(.085,'#fff',.1,.34,-.33*wide-.245,PI-.3).swirl(.07,'#fff',-.12,.2,-.33*wide-.225,PI+.4).swirl(.07,'#fff',.25,.25,-.36*wide,PI/2).swirl(.07,'#fff',-.25,.3,-.36*wide,-PI/2);
  t.mesh(hip);
  const head=new T.Group(); head.position.y=.47; hip.add(head);
  const h=kit().ball(.235,skin,0,.2,0,1,.98,.95).ball(.22,'#b79b86',0,.12,.035,.96,.62,.92).ball(.045,skin,0,.165,.25);
  h.ball(.262,K.cloth,0,.235,-.045,1.02,1.02,.96).swirl(.085,'#fff',.17,.36,.135,.75,-.55).swirl(.085,'#fff',-.17,.36,.135,-.75,-.55).swirl(.08,'#fff',.262,.2,-.05,PI/2).swirl(.08,'#fff',-.262,.2,-.05,-PI/2).swirl(.1,'#fff',0,.25,-.3,PI);
  h.ball(.06,K.cloth,0,-.02,.2,1,.8,.8).cone(.05,.15,K.cloth,.09,-.05,.2,0,0,1.9).cone(.05,.15,K.cloth,-.09,-.05,.2,0,0,-1.9); // tied under the chin
  if(kind=='fast')h.box(.18,.085,.03,'#15151c',.1,.225,.235).box(.18,.085,.03,'#15151c',-.1,.225,.235).box(.1,.02,.03,'#15151c',0,.24,.24).box(.06,.018,.01,'#9fd4ff',.12,.245,.254,0,0,.4).box(.06,.018,.01,'#9fd4ff',-.08,.245,.254,0,0,.4);
  else{h.box(.4,.1,.05,'#1b1b22',0,.225,.205);for(const s of[-1,1])h.ball(.046,'#fff',s*.09,.225,.225,1,1,.5).ball(.022,'#1b1b22',s*.08,.22,.246,1,1,.5).box(.11,.022,.02,'#1b1b22',s*.09,.295,.232,0,0,s*.35)}
  if(boss)h.cone(.05,.16,'#2a1d16',.085,.1,.25,0,0,1.25).cone(.05,.16,'#2a1d16',-.085,.1,.25,0,0,-1.25); else h.tor(.05,.01,'#7a3428',0,.06,.235,0,0,PI,PI);
  h.mesh(head);
  const arm=[],fore=[],leg=[],shin=[];
  for(const s of[1,-1]){
    const u=kit().cap(.062,.14,K.dark,0,-.095,0).cyl(.066,.066,.05,K.light,0,-.11,0).mesh(hip,-s*.235*wide,.39,0), f=kit().cap(.056,.12,K.dark,0,-.085,0).ball(.075,'#f4f4f0',0,-.2,0).mesh(u,0,-.19,0); arm.push(u);fore.push(f);
    const a=kit().cap(.09,.18,K.dark,0,-.12,0).mesh(hip,-s*.1*wide,0,0), b=kit().cap(.078,.14,K.dark,0,-.1,0).ball(.1,'#15151a',0,-.235,.045,.85,.55,1.35).mesh(a,0,-.24,0); leg.push(a);shin.push(b)}
  const hand=new T.Group(); hand.position.set(0,-.21,.01); fore[0].add(hand);
  kit().cyl(.03,.03,.2,'#e0b030',0,0,.05,PI/2).cyl(.055,.035,.08,'#e0b030',0,0,.17,PI/2).mesh(hand); // a torch
  const beam=new T.Mesh(beamGeo,beamMat); beam.position.z=.2; beam.renderOrder=6; hand.add(beam);
  return{root,hip,head,arm,fore,leg,shin,hand,beam,kind}}

export function crown(){
  const g=kit().cyl(.2,.17,.1,'#f5b82e',0,.05,0); for(let i=0;i<6;i++){const a=i*PI/3;g.cone(.06,.17,'#f5b82e',sin(a)*.165,.16,cos(a)*.165).ball(.03,'#fff3b0',sin(a)*.17,.25,cos(a)*.17).ball(.03,i%2?'#e2472f':'#3f8fe0',sin(a+PI/6)*.19,.055,cos(a+PI/6)*.19,1,1,.7)}
  return g.ball(.15,'#b3222a',0,.1,0,1,.7,1).mesh()}

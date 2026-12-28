// 畑の作物。日付から、種まき・成長・収穫のようすを決めて形を並べる。
// 予定は PLAN の表だけで決まる。うねは南から 0〜9、W は通路の西、E は東。
import * as T from 'three';
import {patch} from './life-light.js';
import {PLAN,TREES} from './crops-plan.js';
const PI=Math.PI, SUN=new T.Vector3(.4,.75,.45).normalize(), UP=new T.Vector3(0,1,0), clamp=T.MathUtils.clamp, lerp=T.MathUtils.lerp, smooth=T.MathUtils.smoothstep;
const CUM=[0,31,59,90,120,151,181,212,243,273,304,334];
export const dayOf=s=>{const[m,d]=typeof s=='string'?s.split('-').map(Number):[s.getMonth()+1,Math.min(s.getDate(),s.getMonth()==1?28:31)];return CUM[m-1]+d-1};       // 0〜364
export const dateOf=d=>{let m=11;while(CUM[m]>d)m--;return[m+1,d-CUM[m]+1]};
const since=(a,b)=>((b-a)%365+365)%365, hash=(a,b=0,c=0)=>{const s=Math.sin(a*127.1+b*311.7+c*74.7)*43758.5453;return s-Math.floor(s)};
// 見せる日。pick が null なら、きょう
export const season={pick:null,day(){return this.pick===null?dayOf(new Date()):Math.floor(this.pick)%365}};
const JOB=PLAN.map((p,i)=>{const a=dayOf(p.start),h0=since(a,dayOf(p.harvest[0])),h1=since(a,dayOf(p.harvest[1]));return{...p,i,a,h0,h1:h1<h0?h1+365:h1}});
// その日の、そのうねのようす。g: 0〜1の育ち、left: まだ採っていない割合
const state=(j,d)=>{const t=since(j.a,d);if(t>j.h1)return null;const g=clamp(t/j.h0,0,1),q=j.h1>j.h0?clamp((t-j.h0)/(j.h1-j.h0),0,1):0;return{j,t,g:j.by=='苗'?.16+.84*Math.pow(g,j.late?2.4:1.15):t<6?0:.05+.95*Math.pow(g,j.late?2.4:1.35),q,ripe:t>=j.h0,left:j.keep?1:1-q*.96,phase:t<6?(j.by=='苗'?'plant':'sow'):t>=j.h0?'harvest':'grow'}};
const onRow=(side,row,d)=>{let r=null;for(const j of JOB)if(j.side==side&&j.rows.includes(row)){const s=state(j,d);if(s&&(!r||s.t<r.t))r=s}return r};
const names=l=>[...new Set(l)];
// その日にうねでする仕事: 暮らしモードの人の動きと、名前をタップしたときの文に使う
export const work=(side,row,d)=>{const s=onRow(side,row,d);if(!s){const n=JOB.find(j=>j.side==side&&j.rows.includes(row)&&since(d,j.a)<25);return n?{pose:'hoe',say:n.name+'を植える前に、土を耕しています'}:null}
  const n=s.j.name;return s.phase=='sow'||s.phase=='plant'?{pose:'sow',say:n+(s.phase=='sow'&&!s.j.tuber?'の種をまいています':'を植えています')}:s.ripe?{pose:'pick',basket:1,say:n+'を収穫しています'}:{pose:'water',weed:1,say:n+'に水をやっています',say2:n+'のまわりの草をとっています'}};
export const field=d=>{const l=JOB.map(j=>state(j,d)).filter(Boolean);return{sow:names(l.filter(s=>s.phase=='sow'&&!s.j.tuber).map(s=>s.j.name)),plant:names(l.filter(s=>s.phase=='plant'||s.phase=='sow'&&s.j.tuber).map(s=>s.j.name)),harvest:names([...l.filter(s=>s.ripe).map(s=>s.j.name),...TREES.filter(t=>{const a=dayOf(t.harvest[0]);return since(a,d)<=since(a,dayOf(t.harvest[1]))}).map(t=>t.name)]),grow:names(l.filter(s=>s.phase=='grow').map(s=>s.j.name))}};

// ---- 形。どれも1つの形を、大きさと色を変えて何度も使う
const bake=(P,l)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('color',new T.Float32BufferAttribute(l.flatMap(v=>[v,v,v]),3));return g};
function clump(n,size){const P=[],L=[],o=new T.Vector3(),d=new T.Vector3(),e=new T.Vector3();let k=1;const R=()=>hash(k++,3);
  for(let i=0;i<n;i++){o.set(R()-.5,R()-.5,R()-.5).normalize();const l=.38+.62*smooth(o.dot(SUN)*.55+o.y*.3+R()*.35,-.6,.95);o.multiplyScalar(.6+R()*.4);d.set(R()-.5,R()-.5,R()-.5).normalize();e.set(R()-.5,R()-.5,R()-.5).cross(d).normalize();const s=size*(.7+R()*.6),v=[[d,-s],[e,s*.5],[d,s],[e,-s*.5]].map(([a,q])=>o.clone().addScaledVector(a,q));for(const q of[0,1,2,0,2,3]){P.push(...v[q].toArray());L.push(l)}}return bake(P,L)}
// 株元から広がる葉。rise: 立ち上がり、droop: 先の垂れ、wd: 葉の幅
function rosette(n,rise,droop,wd,point=1){const P=[],L=[];for(let i=0;i<n;i++){const a=i*2.4,r=.75+.25*hash(i,7),c=Math.cos(a),s=Math.sin(a),lit=.52+.48*clamp((c*SUN.x+s*SUN.z)*.6+.55,0,1),N=4,pt=(t,side)=>{const w=wd*Math.pow(Math.sin(PI*Math.min(1,.12+t*.88)),.7)*(point||t<.99?1:.6),x=t*r,y=rise*r*(t-droop*t*t);return[c*x-s*w*side,y+Math.abs(side)*wd*.25,s*x+c*w*side]};
    for(let k=0;k<N;k++)for(const sd of[-1,1]){const A=pt(k/N,0),B=pt((k+1)/N,0),C=pt((k+1)/N,sd),D=pt(k/N,sd);for(const q of[A,B,C,A,C,D]){P.push(...q);L.push(lit*(.62+.38*(q==B||q==C?(k+1)/N:k/N))*(sd>0?1:.88))}}}return bake(P,L)}
const lit=g=>{const n=g.attributes.normal,l=[];for(let i=0;i<n.count;i++)l.push(.55+.45*clamp(n.getX(i)*SUN.x+n.getY(i)*SUN.y+n.getZ(i)*SUN.z+.25,0,1));g.setAttribute('color',new T.Float32BufferAttribute(l.flatMap(v=>[v,v,v]),3));g.deleteAttribute('normal');g.deleteAttribute('uv');return g};
const SHAPE={clump:()=>clump(40,.32), wide:()=>rosette(11,.55,.62,.2), tall:()=>rosette(9,1.7,.45,.13), blade:()=>rosette(6,3.4,.35,.045), arch:()=>rosette(7,1.3,.8,.06), ball:()=>lit(new T.IcosahedronGeometry(1,2)), stick:()=>lit(new T.CylinderGeometry(1,1,1,6).translate(0,.5,0))};
const CAP={clump:5200,wide:900,tall:900,blade:1500,arch:1500,ball:3600,stick:1400};

export class Crops{
  // rows: うねの中心の y、W/E: 植える範囲の x、top: うねの高さ。kiwi: 葉の位置、fruit: 果樹の実
  constructor({row,W,E,top,kiwi,fruit}){Object.assign(this,{row,W,E,top,kiwi,fruit}); this.g=new T.Group(); this.m={}; this.day=-1; this.c=new T.Color(); this.c2=new T.Color(); this.M=new T.Matrix4(); this.Q=new T.Quaternion(); this.p=new T.Vector3(); this.s=new T.Vector3();
    for(const k in SHAPE){const m=new T.InstancedMesh(SHAPE[k](),patch(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})),CAP[k]);m.frustumCulled=false;m.count=0;m.setColorAt(0,this.c);this.m[k]=m;this.g.add(m)}}
  put(k,x,y,z,w,h,color,mix,t=0,q){const m=this.m[k];if(m.count>=CAP[k])return;const i=m.count++;this.c.set(color);if(mix)this.c.lerp(this.c2.set(mix),t);m.setColorAt(i,this.c);m.setMatrixAt(i,this.M.compose(this.p.set(x,z,-y),q||this.Q.setFromAxisAngle(UP,hash(x,y,i)*6.28),this.s.set(w,h,w)))}
  stick(a,b,r,color){const d=new T.Vector3(b[0]-a[0],b[2]-a[2],-(b[1]-a[1])),L=d.length();this.put('stick',a[0],a[1],a[2],r,L,color,null,0,new T.Quaternion().setFromUnitVectors(UP,d.normalize()))}
  at(side,row,d=this.day){return onRow(side,row,d)}
  set(day){ if(day==this.day)return false; this.day=day; for(const k in this.m)this.m[k].count=0;
    for(const side of['W','E'])for(let r=0;r<10;r++){const s=onRow(side,r,day);if(s)this.line(s,side,r)}
    this.trees(day); for(const k in this.m){const m=this.m[k];m.instanceMatrix.needsUpdate=m.instanceColor.needsUpdate=true} return true}
  line(s,side,r){const{j,g}=s,[a,b]=this[side],y=this.row(r),z=this.top,K=KIND[j.kind],n=Math.round((b-a)/j.gap);
    if(j.stake){const n2=Math.round((b-a)/.9);for(let i=0;i<=n2;i++){const x=lerp(a,b,i/n2);this.stick([x,y-.2,z-.05],[x,y+.03,1.75],.011,'#8f9a72');this.stick([x,y+.2,z-.05],[x,y-.03,1.75],.011,'#8f9a72')}this.stick([a,y,1.7],[b,y,1.7],.011,'#8f9a72')}
    for(let i=0;i<=n;i++){const h=hash(i,r,side=='W'?1:2),x=lerp(a,b,i/n)+(h-.5)*.05,yy=y+(hash(i,r,5)-.5)*.05;
      if(s.phase=='sow'){this.put('ball',x,yy,z+.005,.055,.02,'#3a261c');continue} if(hash(i,r,side=='W'?8:9)>s.left)continue;   // まいたばかりの土 / もう採った株
      const v=g*(.86+.28*h); if(g<.13&&j.by!='苗'){this.put('wide',x,yy,z,.05+v*.45,.05+v*.45,'#8dbb58');continue} K(this,x,yy,z,v,s,h,j,i)}
  }
  trees(day){ // キウイの葉と、実のなる木の実
    const leaf=smooth(day,88,135)*(1-smooth(day,318,342)),turn=smooth(day,296,325); if(leaf>.02)for(const[x,y,z,r,t]of this.kiwi)if(t*.9<leaf)this.put('clump',x,y,z,r*(.45+.55*leaf),.17*(.5+.5*leaf),t>.5?'#5d8234':'#7c9c40','#b59a3c',turn*.8);
    for(const f of this.fruit){const t=TREES.find(t=>t.name==f.name);if(!t)continue;const h0=dayOf(t.harvest[0]),h1=dayOf(t.harvest[1]),a=since(dayOf(t.set),day),n=since(dayOf(t.set),h0),e=n+since(h0,h1);if(a>e)continue;const g=clamp(a/n,.12,1),k=a>n?(a-n)/Math.max(1,e-n):0;if(hash(f.x*9,f.y*7,f.z*5)<k*.95)continue;this.put('ball',f.x,f.y,f.z,f.r*(.3+.7*g),f.r*(.3+.7*g)*(f.tall||1),t.green||'#8a9f4a',t.color,smooth(g,.75,1))}
  }
}
// ---- 作物の形。v: 育ち(0〜1くらい)
const G2=['#5f8f3c','#87ad55'], fruitOf=(C,x,y,z,s,j,h,i,list)=>{if(s.g<.72)return;const e=clamp((s.g-.72)/.28,0,1);for(const[dx,dy,dz,k]of list)if(hash(i,k,j.i)<.35+.65*e)C.put('ball',x+dx,y+dy,z+dz,j.fr*(.45+.55*e),j.fr*(j.ft||1)*(.45+.55*e),'#8fb04f',j.color,smooth(s.g+hash(k,i)*.12,.86,1.02))};
const KIND={
  head:(C,x,y,z,v,s,h,j)=>{C.put('wide',x,y,z,.08+.22*v,.1+.24*v,j.leaf||G2[0],G2[1],h);if(v>.5)C.put('ball',x,y,z+.03+.09*v,.13*(v-.3)*1.3,.12*(v-.3)*1.3*(j.ft||1),j.color||'#a9c578')},
  leafy:(C,x,y,z,v,s,h,j)=>{C.put(j.up?'tall':'wide',x,y,z,.05+.15*v,.06+(j.up?.13:.2)*v,j.leaf||'#5c9140',j.leaf2||'#8bb554',h);if(v>.45)C.put('clump',x,y,z+.07*v,.11*v,.08*v,j.leaf2||'#8bb554')},
  root:(C,x,y,z,v,s,h,j)=>{C.put('tall',x,y,z+.02*v,.06+.17*v,.06+.16*v,j.leaf||'#4c7a34','#76a04a',h);if(v>.6)C.put('ball',x,y,z+.02,.055*v*(j.fat||1),.07*v,j.color||'#f1efe4')},
  brocc:(C,x,y,z,v,s,h,j)=>{C.stick([x,y,z],[x,y,z+.3*v],.014*(.5+v),'#86a06a');C.put('wide',x,y,z+.13*v,.08+.25*v,.1+.24*v,'#4a7436','#6f9650',h);if(s.g>.75)C.put('ball',x,y,z+.29*v,.1*(s.g-.6)*2.4,.075*(s.g-.6)*2.4,j.color||'#3f6d35')},
  blade:(C,x,y,z,v,s,h,j)=>{const H=j.high||.55;C.put('blade',x,y,z,.03+.075*v,(.05+H*.42*v),s.g>.93&&j.dry?'#a9a04e':'#5e8f4c','#86ad6a',h);if(j.color&&v>.6)C.put('ball',x,y,z+.02,.05*v,.045*v,j.color)},
  bush:(C,x,y,z,v,s,h,j,i)=>{const H=(j.high||.7)*v,q=s.g>.95&&j.dry?.6:0;C.stick([x,y,z],[x,y,z+H*.8],.007+.006*v,'#6f8a4a');const n=v<.3?1:v<.6?2:3;for(let k=0;k<n;k++)C.put('clump',x+(hash(i,k,1)-.5)*.1*v,y+(hash(i,k,2)-.5)*.1*v,z+H*(n==1?.75:.4+.3*k),.07+.16*v,.05+.13*v,j.leaf||'#4f7d38','#7fa84e',hash(k,i)*.7+q);if(j.color)fruitOf(C,x,y,z,s,j,h,i,[0,1,2,3,4].map(k=>[Math.cos(k*2.4+h*6)*.17,Math.sin(k*2.4+h*6)*.17,H*(.3+.12*k),k]))},
  vine:(C,x,y,z,v,s,h,j,i)=>{const H=1.55*Math.min(1,v),n=1+Math.floor(H/.27);for(let k=0;k<n;k++){const zz=.08+k*.27;C.put('clump',x+(hash(i,k,1)-.5)*.16,y+(k%2?1:-1)*(.17*(1-zz/1.75)),z+zz,.1+.09*Math.min(1,v*2),.1+.05*v,j.leaf||'#527d38','#79a04c',hash(k,i))}if(j.color)fruitOf(C,x,y,z,s,j,h,i,(j.many?[0,1,2,3,4,5,6,7,8,9,10,11]:[0,1,2,3]).map(k=>{const q=j.many?4:1,u=k/q|0;return[(hash(i,k,3)-.5)*(j.many?.3:.2),(u%2?1:-1)*(.25-.045*u)+(k%q)*.012,.4+.33*u-(k%q)*.045,k]}))},
  corn:(C,x,y,z,v,s,h,j)=>{const H=1.75*v;C.stick([x,y,z],[x,y,z+H],.012*(.4+v),'#7c9a4a');for(let k=0;k<4;k++)C.put('arch',x,y,z+H*(.12+.2*k),.1+.24*v,.08+.14*v,'#55883a','#86ad4e',hash(k,h*9));if(s.g>.75){C.put('arch',x,y,z+H,.1,.12,'#c9b36a');C.put('ball',x+.05,y+.03,z+H*.48,.035,.12,'#9fb45c','#e8d27a',smooth(s.g,.9,1))}},
  creep:(C,x,y,z,v,s,h,j,i)=>{const n=j.small?1+Math.floor(1.5*v):1+Math.floor(4*v);for(let k=0;k<n;k++){const a=k*2.4+h*6,d=.09*k*v*1.6;C.put('clump',x+Math.cos(a)*d*1.7,y+Math.sin(a)*d*.75,z+.05+.05*v,.09+.12*v,.05+.06*v,j.leaf||'#4d7f36','#7aa348',hash(k,i))}if(j.fr)fruitOf(C,x,y,z,s,j,h,i,[0,1,2,3].map(k=>[Math.cos(k*1.6+h*6)*.16,Math.sin(k*1.6+h*6)*.13,.03,k]))},
};

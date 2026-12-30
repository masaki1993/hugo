// The house from ../house-3d/, cut into pieces that can be knocked down one hit at a time.
// Plan coordinates as in the model: x east, y north, z up. In three.js that is (x, z, -y).
// 12 columns (4 x 3). First hit on a column: walls, doors and furniture. Second hit: pillars, upstairs and roof.
// The 25th hit takes the floor, and then the house is gone.
import * as T from 'three';
import {MeshBVH} from 'three-mesh-bvh';
export const HITS=25;
const BASE=24, KEEP=25, NC=26, CX=[3.2,6.4,9.6], CY=[3.05,6.1], DIR='../house-3d/';
const TX=new Set('wood,woodmid,oak,ply,plylight,floor,deck,ceil,ceilmid,roofboard,slat,wains,tatami,white,sand,mortar,black,stone,concrete,lawn,shingle,pebble,bathtile,bluetile,floortile,coffer,stripe'.split(','));
const PASS=new Set('doorwood,glassd,white0,olive,fusuma,net,rope,frost,shoji,curtain,curtain2,leaf_in,glow,paperlamp,lacquer,fab_beige,fab_blue,fab_green,fab_yel,fab_white,fab_red,fab_grey,rug,pot,soil,bark,lawn'.split(','));
const COL={doorwood:[.6,.39,.24],alu:[.23,.19,.165],alus:[.75,.76,.77],blackglass:[.03,.03,.035],cream:[.8,.76,.68],eave:[.55,.49,.42],enamel:[.95,.95,.94],enamelgrey:[.72,.72,.7],fab_beige:[.83,.76,.64],fab_white:[.94,.93,.9],fab_blue:[.27,.4,.53],fab_green:[.42,.53,.4],fab_grey:[.55,.57,.58],fab_red:[.68,.3,.23],fab_yel:[.82,.62,.25],fascia:[.2,.155,.13],gravel:[.62,.6,.56],heri:[.13,.25,.19],ink:[.12,.12,.12],iron:[.05,.05,.052],lacquer:[.13,.075,.055],mirror:[.8,.85,.88],navy:[.13,.15,.21],paper:[.9,.87,.8],rail:[.34,.27,.225],steel:[.74,.75,.76],tobu:[.45,.4,.36],white0:[.91,.9,.87],bark:[.33,.26,.2],chalk:[.88,.89,.88],chalky:[.93,.82,.45],greige:[.78,.76,.71],h_blue:[.2,.42,.68],h_grn:[.33,.55,.36],h_org:[.9,.52,.18],h_red:[.76,.25,.2],h_yel:[.92,.72,.25],leaf_in:[.25,.42,.2],net:[.88,.88,.85],pot:[.8,.76,.7],rattan:[.76,.62,.43],rope:[.85,.76,.58],rug:[.85,.8,.71],soil:[.2,.15,.11],taupe:[.6,.55,.49],water:[.55,.75,.78]};
// sliding doors that stand open, so that everybody can get in: [x0,x1,y0,y1]
const OPEN=[[2.55,3.85,-.4,.35],[8.95,10.15,.5,1.3],[12.3,13,5.35,6.5]];
const tl=new T.TextureLoader(), tex={};
const texture=n=>tex[n]??=Object.assign(tl.load(DIR+'tex/'+n+'.jpg'),{wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,colorSpace:T.SRGBColorSpace,anisotropy:4});
function material(m,lm){
  if(m=='glass'||m=='glassd')return new T.MeshBasicMaterial({color:0xbfdde0,transparent:true,opacity:.16,depthWrite:false,side:T.DoubleSide});
  if(m=='frost')return new T.MeshBasicMaterial({color:0xdfe9ea,transparent:true,opacity:.82,depthWrite:false,side:T.DoubleSide});
  if(m=='glow'||m=='paperlamp')return new T.MeshBasicMaterial({color:0xfff3da,toneMapped:false,side:T.DoubleSide});
  const c=COL[m]?new T.Color(`rgb(${COL[m].map(v=>Math.round(v*255)).join()})`):new T.Color(0xffffff), o={color:TX.has(m)?0xffffff:c,side:T.DoubleSide};
  if(TX.has(m))o.map=texture(m); if(lm){o.lightMap=lm;o.lightMapIntensity=6}
  const r=new T.MeshBasicMaterial(o); if(!lm)r.color.multiplyScalar(.62); else r.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('RECIPROCAL_PI','1.0')}; return r;
}
const dec=(s,A)=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return new A(u.buffer)};
const lerpV=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
// cut a polygon at axis = c, returns [below, above]
function cut(poly,ax,c){const A=[],B=[];for(let i=0;i<poly.length;i++){const p=poly[i],q=poly[(i+1)%poly.length],s=p[ax]-c,t=q[ax]-c;(s<=0?A:B).push(p);if(s<0&&t>0||s>0&&t<0){const m=lerpV(p,q,s/(s-t));A.push(m);B.push(m)}}return[A,B]}
const column=(x,y)=>(y<CY[0]?0:y<CY[1]?1:2)*4+(x<CX[0]?0:x<CX[1]?1:x<CX[2]?2:3);
export const colCenter=c=>[[1.6,4.8,8,11.2][c%4],[1.6,4.6,7.6][c>>2]];

export class House{
  constructor(scene){this.g=new T.Group();scene.add(this.g);this.hits=0;this.alive=new Uint8Array(NC).fill(1);this.falling=[]}
  async load(progress){
    let got=0; const total=5.95e6;
    const get=async u=>{const r=await fetch(DIR+u);if(!r.ok)throw new Error(u+' '+r.status);if(!r.body)return r.blob();const rd=r.body.getReader(),ch=[];for(;;){const{done,value}=await rd.read();if(done)break;ch.push(value);got+=value.length;progress(Math.min(1,got/total))}return new Blob(ch)};
    const light=async b=>{const u=URL.createObjectURL(b),t=await tl.loadAsync(u);URL.revokeObjectURL(u);t.colorSpace=T.SRGBColorSpace;t.channel=1;return t};
    const[a,al,n,nl]=await Promise.all(['a1.json','a1_lm.jpg','n1.json','n1_lm.jpg'].map(get));
    this.build([[JSON.parse(await a.text()),await light(al)],[JSON.parse(await n.text()),await light(nl)]]);
  }
  build(sets){
    const by=new Map(), solid=Array.from({length:NC},()=>[]);
    sets.forEach(([data,lm],si)=>{for(const e of data){
      if(e.m=='field'||e.m=='lawn'||e.m.startsWith('hill'))continue; // the world brings its own ground
      const key=e.m+(e.t?si:'-'); let M=by.get(key); if(!M)by.set(key,M={m:e.m,lm:e.t?lm:null,P:[],N:[],U:[],L:[],idx:Array.from({length:NC},()=>[])});
      const p=dec(e.p,Int16Array),n=dec(e.n,Int8Array),u=dec(e.u,Int16Array),t=e.t?dec(e.t,Uint16Array):null,ix=dec(e.i,e.w?Uint32Array:Uint16Array),base=M.P.length/3,cnt=p.length/3;
      for(let i=0;i<p.length;i++){M.P.push(p[i]*e.ps);M.N.push(n[i]/127)} for(let i=0;i<u.length;i++){M.U.push(u[i]*e.us);M.L.push(t?t[i]/65535:0)}
      const hard=!PASS.has(e.m), V=i=>{const k=base+i;return[M.P[k*3],M.P[k*3+1],M.P[k*3+2],M.N[k*3],M.N[k*3+1],M.N[k*3+2],M.U[k*2],M.U[k*2+1],M.L[k*2],M.L[k*2+1]]};
      const put=v=>{M.P.push(v[0],v[1],v[2]);M.N.push(v[3],v[4],v[5]);M.U.push(v[6],v[7]);M.L.push(v[8],v[9]);return M.P.length/3-1};
      for(let i=0;i<ix.length;i+=3){
        const q=[0,1,2].map(k=>ix[i+k]), P=q.map(k=>[M.P[(base+k)*3],M.P[(base+k)*3+1],-M.P[(base+k)*3+2]]);
        const lo=[0,1,2].map(a=>Math.min(P[0][a],P[1][a],P[2][a])),hi=[0,1,2].map(a=>Math.max(P[0][a],P[1][a],P[2][a])),cx=(P[0][0]+P[1][0]+P[2][0])/3,cy=(P[0][2]+P[1][2]+P[2][2])/3;
        if((e.m=='glass'||e.m=='alu'||e.m=='frost')&&lo[1]>.5&&hi[1]<2.75&&OPEN.some(o=>cx>o[0]&&cx<o[1]&&cy>o[2]&&cy<o[3]&&lo[0]>o[0]-.12&&hi[0]<o[1]+.12&&lo[2]>o[2]-.1&&hi[2]<o[3]+.1))continue;
        const kind=this.kind(e,lo,hi,cx,cy), add=(c,a)=>{M.idx[c].push(...a);if(hard)for(const k of a)solid[c].push(M.P[k*3],M.P[k*3+1],M.P[k*3+2])};
        if(kind>=BASE){add(kind,q.map(k=>k+base));continue}
        const dx=hi[0]-lo[0],dy=hi[2]-lo[2];
        if(dx<.7&&dy<.7||column(lo[0],lo[2])==column(hi[0],hi[2])){add(column(cx,cy)+kind*12,q.map(k=>k+base));continue}
        let polys=[q.map(V)]; for(const[ax,cs]of[[0,CX],[2,CY.map(v=>-v)]])for(const c of cs)polys=polys.flatMap(o=>cut(o,ax,c)).filter(o=>o.length>2);
        for(const o of polys){const mx=o.reduce((s,v)=>s+v[0],0)/o.length,my=-o.reduce((s,v)=>s+v[2],0)/o.length,c=column(mx,my)+kind*12,k=o.map(put);for(let j=1;j<k.length-1;j++)add(c,[k[0],k[j],k[j+1]])}
      }}});
    // pillars and beams inside the outer walls: they show when the walls are gone
    {const M={m:'wood',lm:null,P:[],N:[],U:[],L:[],idx:Array.from({length:NC},()=>[]),bright:1};by.set('frame',M);
      const box=(x0,x1,y0,y1,z0,z1,c)=>{const g=new T.BoxGeometry(x1-x0,z1-z0,y1-y0).translate((x0+x1)/2,(z0+z1)/2,-(y0+y1)/2),b=M.P.length/3,p=g.attributes.position.array,n=g.attributes.normal.array;M.P.push(...p);M.N.push(...n);for(let i=0;i<p.length;i+=3){const s=Math.abs(n[i])>.5?p[i+2]:p[i];M.U.push(s,p[i+1]*.5);M.L.push(0,0)}const a=[...g.index.array].map(i=>i+b);M.idx[c+12].push(...a);for(const k of a)solid[c+12].push(M.P[k*3],M.P[k*3+1],M.P[k*3+2])};
      const r=.05, post=(x,y)=>box(x-r,x+r,y-r,y+r,.1,3,column(x,y));
      for(let i=0;i<=4;i++){post(0.02,.06+i*2.26);post(12.72,1+i*2.02)} for(let i=1;i<7;i++)post(.02+i*1.82,9.08); for(const x of[1.9,4.5,6.6])post(x,.02); for(const x of[8.7,10.9])post(x,.95);
      for(let c=0;c<12;c++){const x0=[.02,...CX][c%4],x1=[...CX,12.72][c%4],y0=[.05,...CY][c>>2],y1=[...CY,9.05][c>>2];if(c>7)box(x0,x1,9.03,9.13,2.75,2.93,c);if(c<4)box(x0,x1,c>1?.9:-.03,c>1?1:.07,2.75,2.93,c);if(c%4==0)box(-.03,.07,y0,y1,2.75,2.93,c);if(c%4==3)box(12.67,12.77,y0,y1,2.75,2.93,c)}}
    this.parts=[];
    for(const M of by.values()){const g=new T.BufferGeometry();for(const[k,a,s]of[['position',M.P,3],['normal',M.N,3],['uv',M.U,2],['uv1',M.L,2]])g.setAttribute(k,new T.BufferAttribute(new Float32Array(a),s));
      const big=M.P.length/3>65535,I=M.idx.map(a=>new(big?Uint32Array:Uint16Array)(a)),mesh=new T.Mesh(g,material(M.m,M.lm)); if(M.bright)mesh.material.color.setScalar(.8); if(M.m=='glass')mesh.renderOrder=5; g.computeBoundingSphere(); this.g.add(mesh); this.parts.push({g,I,mesh,big})}
    this.solid=solid.map(p=>{if(!p.length)return null;const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(new Float32Array(p),3));g.computeBoundingBox();return{tree:new MeshBVH(g),box:g.boundingBox}});
    this.refresh();
  }
  // 0: goes with the first hit, 1: with the second, BASE: floor, KEEP: garden things that stay
  kind(e,lo,hi,cx,cy){
    if(e.l=='site'){if(e.m=='deck'||e.m=='fascia'&&cx>-1&&cx<12&&cy>-3)return BASE;return cx>-.5&&cx<12.8&&cy>-2.5&&cy<9.7&&!['lawn','gravel','floortile','concrete'].includes(e.m)?0:KEEP}
    if(e.l!='f1')return 1; if(hi[1]<=.64)return BASE; if(lo[1]>2.55)return 1;
    return(e.m=='wood'||e.m=='woodmid')&&hi[1]-lo[1]>1.2?1:0;
  }
  refresh(){for(const q of this.parts){let n=0;for(let c=0;c<NC;c++)if(this.alive[c])n+=q.I[c].length;const a=new(q.big?Uint32Array:Uint16Array)(n);n=0;for(let c=0;c<NC;c++)if(this.alive[c]){a.set(q.I[c],n);n+=q.I[c].length}q.g.index&&q.g.dispose();q.g.setIndex(new T.BufferAttribute(a,1));q.mesh.visible=n>0}
    this.active=this.solid.filter((s,c)=>s&&this.alive[c]).concat(this.extra||[])}
  addSolid(geos){this.extra=geos.map(g=>{const q=new T.BufferGeometry();q.setAttribute('position',g.attributes.position);q.computeBoundingBox();return{tree:new MeshBVH(q),box:q.boundingBox}});if(this.parts)this.refresh()}
  reset(){this.hits=0;this.alive.fill(1);for(const f of this.falling)this.g.remove(f.g);this.falling=[];this.refresh()}
  // the piece that breaks next for somebody at plan position x,y
  next(x,y){if(this.hits>=HITS-1)return BASE;let b=-1,bd=1/0;for(let c=0;c<12;c++){const s=this.alive[c]?c:this.alive[c+12]?c+12:-1;if(s<0)continue;const[a,o]=colCenter(c),d=Math.hypot(a-x,o-y)+(s>11?4:0);if(d<bd){bd=d;b=s}}return b}
  // one hit. Returns where it broke, for dust and noise
  hit(x,y){const c=this.next(x,y);this.hits++;const[a,o]=c==BASE?[6.4,4.6]:colCenter(c%12);
    const g=new T.Group();for(const q of this.parts){if(!q.I[c].length)continue;const m=new T.BufferGeometry();for(const k in q.g.attributes)m.setAttribute(k,q.g.attributes[k]);m.setIndex(new T.BufferAttribute(q.I[c],1));const s=new T.Mesh(m,q.mesh.material);s.frustumCulled=false;s.position.set(-a,0,o);g.add(s)}
    const w=new T.Group();w.position.set(a,0,-o);w.add(g);this.g.add(w);this.falling.push({g:w,t:0,v:0,rx:(Math.random()-.5)*.5,rz:(Math.random()-.5)*.5,big:c>11});
    this.alive[c]=0;this.refresh();return{x:a,y:o,big:c>11,last:c==BASE}}
  standing(x,y){const c=column(x,y);return this.alive[c]||this.alive[c+12]}
  update(dt){for(let i=this.falling.length;i--;){const f=this.falling[i];f.t+=dt;f.v+=9*dt;f.g.position.y-=f.v*dt;f.g.rotation.x+=f.rx*dt;f.g.rotation.z+=f.rz*dt;if(f.t>(f.big?1.5:.9)){this.g.remove(f.g);f.g.traverse(m=>m.geometry?.dispose());this.falling.splice(i,1)}}}
  // ---- collisions
  ray(o,d,far){R.origin.copy(o);R.direction.copy(d);let b=far;for(const s of this.active){const p=R.intersectBox(s.box,tmp);if(!p||!s.box.containsPoint(o)&&p.distanceTo(o)>b)continue;const h=s.tree.raycastFirst(R,T.DoubleSide);if(h&&h.distance<b)b=h.distance}return b<far?b:null}
  // push a standing capsule (segment from a to b) out of the walls; a and b are moved
  push(a,b,r){S.start.copy(a);S.end.copy(b);B.makeEmpty().expandByPoint(a).expandByPoint(b).expandByScalar(r);
    for(const s of this.active){if(!s.box.intersectsBox(B))continue;s.tree.shapecast({intersectsBounds:x=>x.intersectsBox(B),intersectsTriangle:t=>{const d=t.closestPointToSegment(S,p1,p2);if(d<r&&d>1e-6){p2.sub(p1).y=0;const l=p2.length();if(l<1e-5)return;p2.multiplyScalar((r-d)/l);S.start.add(p2);S.end.add(p2);B.min.add(p2);B.max.add(p2)}}})}
    a.copy(S.start);b.copy(S.end)}
}
const R=new T.Ray(),tmp=new T.Vector3(),S=new T.Line3(),B=new T.Box3(),p1=new T.Vector3(),p2=new T.Vector3();

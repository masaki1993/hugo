import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {MeshBVH,acceleratedRaycast} from 'three-mesh-bvh';
import {patch,skyMaterial} from './life-light.js';
import {Life,people} from './life.js';
import {Game} from './game.js';
import {garden} from './garden.js';
import {season,field,dateOf} from './crops.js';
T.Mesh.prototype.raycast=acceleratedRaycast;
const $=i=>document.getElementById(i), X=n=>(n-1)*.91, Y=n=>(11-n)*.91, FL=.57, F2=3.93, V=(x,y,z)=>new T.Vector3(x,z,-y);
// texture name, metres are already divided into the UVs
const TX={wood:1,woodmid:1,woodold:1,wooddark:1,oak:1,ply:1,plylight:1,lauan:1,floor:1,floorold:1,floordark:1,deck:1,ceil:1,ceilold:1,ceilmid:1,roofboard:1,slat:1,wains:1,tatami:1,tatamiold:1,white:1,sand:1,mortar:1,black:1,stone:1,concrete:1,lawn:1,lawnold:1,shingle:1,kawara:1,pebble:1,bathtile:1,bluetile:1,floortile:1,coffer:1,stripe:1};
const COL=window.COLORS, META={steel:[.2,1],iron:[.45,.3],mirror:[.03,1]}, PASS=new Set(['doorwood','glassd','white0','olive','fusuma','net','rope','frost','shoji','curtain','curtain2','leaf_in','glow','paperlamp','lacquer','fab_beige','fab_blue','fab_green','fab_yel','fab_white','fab_red','fab_grey','rug','pot','soil','bark']);
const MAXL=6;
const cv=$('cv'), rd=new T.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'high-performance'});
rd.setPixelRatio(Math.min(devicePixelRatio,2)); rd.toneMapping=T.AgXToneMapping; rd.outputColorSpace=T.SRGBColorSpace;
const sc=new T.Scene(), cam=new T.PerspectiveCamera(50,1,.05,900), oc=new OrbitControls(cam,cv);
oc.enableDamping=true; oc.dampingFactor=.08; oc.maxPolarAngle=1.52; oc.minDistance=3; oc.maxDistance=70; oc.zoomSpeed=.8;
// sky dome + environment for metal and glass
const sky=new T.Mesh(new T.SphereGeometry(600,32,16),skyMaterial()); sc.add(sky);
{const es=new T.Scene(); es.add(new T.Mesh(sky.geometry,sky.material)); const g=new T.Mesh(new T.CircleGeometry(500,24),new T.MeshBasicMaterial({color:0x8a8264})); g.rotation.x=-Math.PI/2; g.position.y=-2; es.add(g); sc.environment=new T.PMREMGenerator(rd).fromScene(es,.02,.1,2000).texture;}
sc.add(new T.HemisphereLight(0xffffff,0x9a8f78,1.2));
const tl=new T.TextureLoader(), tcache={};
function tex(n){ if(!tcache[n]){const t=tl.load('tex/'+n+'.jpg',()=>dirty=9); t.wrapS=t.wrapT=T.RepeatWrapping; t.colorSpace=T.SRGBColorSpace; t.anisotropy=8; tcache[n]=t;} return tcache[n]; }
const dec=(s,A)=>{const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return new A(u.buffer)};
const mat=(m,lm)=>patch(mat0(m,lm),m=='glow'||m=='paperlamp'?'glow':'');
function mat0(m,lm){
  const c=new T.Color(COL[m]?`rgb(${COL[m].map(v=>Math.round(v*255)).join()})`:0xffffff);
  if(m=='glass'||m=='glassd') return new T.MeshStandardMaterial({color:0xcfe0e0,transparent:true,opacity:.13,roughness:.02,metalness:.2,depthWrite:false,side:T.DoubleSide,envMapIntensity:1.6});
  if(m=='spring') return new T.MeshStandardMaterial({color:0x5f9a98,transparent:true,opacity:.34,roughness:.04,metalness:.1,side:T.DoubleSide,envMapIntensity:1.3});
  if(m=='frost') return new T.MeshBasicMaterial({color:0xdfe9ea,transparent:true,opacity:.82,side:T.DoubleSide,depthWrite:false});
  if(m=='glow') return new T.MeshBasicMaterial({color:0xfff0cf,toneMapped:false});
  if(m=='paperlamp') return new T.MeshBasicMaterial({color:0xfff6e4,toneMapped:false,side:T.DoubleSide});
  if(META[m]) return new T.MeshStandardMaterial({color:c,roughness:META[m][0],metalness:META[m][1],side:T.DoubleSide,envMapIntensity:.8});
  if(m=='hill0')c.lerp(new T.Color(0xb6c8cc),.45); if(m=='hill1')c.lerp(new T.Color(0xc3d3da),.65);
  const o={color:TX[m]?0xffffff:c,side:T.DoubleSide}; if(TX[m]) o.map=tex(m);
  if(lm){o.lightMap=lm;o.lightMapIntensity=MAXL*Math.PI/3.1416*1}
  const r=new T.MeshBasicMaterial(o); if(!lm) r.color.multiplyScalar(m.startsWith('hill')||m=='field'?1.0:.62); 
  if(lm) r.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('RECIPROCAL_PI','1.0')};
  return r;
}
const houses={}; let cur=null, mode='ext', dirty=9, bed=1, after=true, bath=1, gen=0, part=null; // gen: 0 toilet lobby open to the hall, 1 closed off with a sliding door. bath: 0 none, 1 deck terrace, 2 sauna
async function fetchP(u,cb){const r=await fetch(u); if(!r.ok) throw new Error(u+' '+r.status); if(!r.body) return new Blob([await r.arrayBuffer()]); const rs=r.body.getReader(),ch=[];let n=0;for(;;){const{done,value}=await rs.read();if(done)break;ch.push(value);n+=value.length;cb(n)}return new Blob(ch)}
const coming={}; // one download at a time for each variant
const load=k=>houses[k]??(coming[k]??=fetchHouse(k).finally(()=>delete coming[k]));
async function fetchHouse(k){
  const got=[0,0], show=()=>{if(k!=key())return; $('ld').hidden=false;$('ldt').textContent=`3Dモデルを読み込み中　${((got[0]+got[1])/1e6).toFixed(1)}MB / 約${SIZE[k]}MB`;$('ldb').style.width=Math.min(100,(got[0]+got[1])/1e4/SIZE[k])+'%'}; show();
  // n1/n6 hold the futon closet (1F) and the toilet (2F) with their own light map; the current house 'b' has neither
  const nk=k=='b'?null:'n'+k[1];
  const [j,l,nj,nl]=await Promise.all([fetchP(k+'.json',n=>{got[0]=n;show()}),fetchP(k+'_lm.jpg',n=>{got[1]=n;show()}),nk&&fetchP(nk+'.json',()=>{}),nk&&fetchP(nk+'_lm.jpg',()=>{})]);
  $('ldt').textContent='部屋を組み立て中'; await new Promise(r=>setTimeout(r,30));
  const lm=await light(l), nlm=nk&&await light(nl), base=JSON.parse(await j.text()), data=nk?base.concat(JSON.parse(await nj.text()).map(e=>({...e,add:1}))):base;
  const g=build(data,e=>e.add?nlm:lm,yard.userData.solid);
  g.visible=false; sc.add(g); $('ld').hidden=true; return houses[k]=g;
}
const light=async b=>{const url=URL.createObjectURL(b), t=await tl.loadAsync(url); URL.revokeObjectURL(url); t.colorSpace=T.SRGBColorSpace; t.channel=1; t.anisotropy=4; return t};
// the partition in front of the toilets is the same for every variant, so it is one small extra file
async function loadPart(){ if(part)return; const[j,l]=await Promise.all([fetchP('p.json',()=>{}),fetchP('p_lm.jpg',()=>{})]), lm=await light(l), g=build(JSON.parse(await j.text()),()=>lm); g.visible=false; sc.add(g); part=g }
function build(data,lmOf,extra=[]){ // extra: collision geometry that is not in the data
  const g=new T.Group(), cols=[...extra];
  for(const e of data){
    const b=new T.BufferGeometry(), p=dec(e.p,Int16Array), P=new Float32Array(p.length); for(let i=0;i<p.length;i++)P[i]=p[i]*e.ps;
    const u=dec(e.u,Int16Array), U=new Float32Array(u.length); for(let i=0;i<u.length;i++)U[i]=u[i]*e.us;
    b.setAttribute('position',new T.BufferAttribute(P,3)); b.setAttribute('normal',new T.BufferAttribute(dec(e.n,Int8Array),3,true)); b.setAttribute('uv',new T.BufferAttribute(U,2));
    if(e.t) b.setAttribute('uv1',new T.BufferAttribute(dec(e.t,Uint16Array),2,true)); b.setIndex(new T.BufferAttribute(dec(e.i,e.w?Uint32Array:Uint16Array),1));
    const m=new T.Mesh(b,mat(e.m,e.t?lmOf(e):null)); m.userData={l:e.l,m:e.m}; if(e.m=='glass')m.renderOrder=5; g.add(m);
    if(!PASS.has(e.m)&&!e.m.startsWith('hill')&&!e.m.startsWith('h_')&&e.m!='field') cols.push(b);
  }
  // collision geometry
  let nv=0,ni=0; for(const b of cols){nv+=b.attributes.position.count;ni+=b.index.count}
  const P=new Float32Array(nv*3),I=new Uint32Array(ni); let a=0,c=0; for(const b of cols){P.set(b.attributes.position.array,a*3);const x=b.index.array;for(let i=0;i<x.length;i++)I[c+i]=x[i]+a;c+=x.length;a+=b.attributes.position.count}
  const cg=new T.BufferGeometry(); cg.setAttribute('position',new T.BufferAttribute(P,3)); cg.setIndex(new T.BufferAttribute(I,1)); cg.boundsTree=new MeshBVH(cg); g.userData.col=new T.Mesh(cg,new T.MeshBasicMaterial({side:T.DoubleSide})); g.userData.col.updateMatrixWorld();
  return g;
}
const SIZE=window.SIZES;
// ---- garden
const yard=garden(); sc.add(yard); // the field, garage, fences and woods
const veg=new T.Group(), vegN=new T.Group(), vegB=new T.Group(), vegT=new T.Group(), vegS=new T.Group(); vegB.add(vegT,vegS); sc.add(veg,vegN,vegB); // N: without the bath house, B: with it
{ let s=7; const R=()=>(s=(s*16807)%2147483647)/2147483647, G=()=>{let a=0;for(let i=0;i<6;i++)a+=R();return(a-3)/.72*.5}, sun=new T.Vector3(.4,.75,.45).normalize();
  const leaves=(n,put,sz)=>{const P=[],C=[],a=new T.Color(0x3f6129),b=new T.Color(0x86aa4c),q=new T.Color(),d=new T.Vector3(),e=new T.Vector3(),o=new T.Vector3(),nn=new T.Vector3();for(let i=0;i<n;i++){put(o,nn);d.set(R()-.5,R()-.5,R()-.5).normalize();e.set(R()-.5,R()-.5,R()-.5).cross(d).normalize();const z=sz*(.7+R()*.6),l=T.MathUtils.clamp(nn.dot(sun)*.5+.42+R()*.18,0,1);q.copy(a).lerp(b,l).multiplyScalar(.35+.75*l);const v=[o.clone().addScaledVector(d,-z),o.clone().addScaledVector(e,z*.45),o.clone().addScaledVector(d,z),o.clone().addScaledVector(e,-z*.45)];for(const k of[0,1,2,0,2,3]){P.push(v[k].x,v[k].y,v[k].z);C.push(q.r,q.g,q.b)}}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('color',new T.Float32BufferAttribute(C,3));return g};
  const lm=patch(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})), bark=patch(new T.MeshBasicMaterial({color:0x4a3b30})), cl=[...Array(9)].map((_,i)=>new T.Vector3(Math.cos(i*2.4)*(.5+R()*.9),2.5+i*.3,Math.sin(i*2.4)*(.5+R()*.9)));
  const tg=leaves(3600,(o,n)=>{const c=cl[R()*9|0];n.set(G(),G(),G()).normalize();o.copy(c).addScaledVector(n,.55+R()*.35);n.add(o.clone().sub(new T.Vector3(0,3.4,0)).normalize()).normalize()},.105), sg=leaves(1100,(o,n)=>{n.set(G(),Math.abs(G()),G()).normalize();o.copy(n).multiplyScalar(.8+R()*.25)},.13);
  const inst=(g,m,L,G0)=>{const k=new T.InstancedMesh(g,m,L.length),M=new T.Matrix4(),Q=new T.Quaternion(),up=new T.Vector3(0,1,0);L.forEach(([x,y,a,b],i)=>{Q.setFromAxisAngle(up,i*1.7);M.compose(V(x,y,0),Q,new T.Vector3(a,b??a,a));k.setMatrixAt(i,M)});k.frustumCulled=false;(G0||veg).add(k)};
  const TR=[[24.8,-4,1.25],[3.2,-11.5,1.35],[-2.5,-10.8,1.1],[26,-12,1.7],[-12,-9,1.7],[27,2,1.6],[26,10,1.8],[-13,3,1.6],[-7,-15,1.7]];
  inst(tg,lm,TR); const TN=[[-6.5,8,1.1],[-5.5,-5.5,1.15],[-7.5,1.5,1.3]], trunk=new T.CylinderGeometry(.05,.12,3.2,7).translate(0,1.6,0); inst(trunk,bark,TR);
  const SH=[[-3.2,-3.8,.55],[-2.3,-4.6,.42],[15.8,-2.2,.6],[16.6,-3,.45],[15.6,2.4,.5],[1.2,-6.6,.5],[6.2,-7.6,.55],[13.4,-6.8,.6],[14.4,-7.3,.45],[16.6,9.2,.55],[-3.2,2.9,.45]];
  for(const[x0,x1,y0,y1,h]of[[-9.5,23.6,-9.4,-8.5,1.25],[-9.6,-8.7,-9.4,6.4,1.4]]){const lx=x1-x0,ly=y1-y0,n=Math.max(lx,ly)/.72|0;for(let i=0;i<=n;i++)SH.push(lx>ly?[x0+lx*i/n,(y0+y1)/2,.64,h*.95]:[(x0+x1)/2,y0+ly*i/n,.64,h*.95])}
  inst(sg,lm,SH); inst(tg,lm,TN,vegN); inst(trunk,bark,TN,vegN); inst(sg,lm,[[-3,4.2,.6]],vegN); for(const[g,L]of[[vegT,[[-1.86,6.3,.46]]],[vegS,[[-1.9,6.55,.36]]]]){inst(tg,lm,L,g);inst(trunk,bark,L,g)} inst(sg,lm,[[-6.9,3.6,.42],[-7.1,5.4,.45],[-7,7.3,.42]],vegB);}
// ---- modes
const clip=new T.Plane(new T.Vector3(0,-1,0),99); rd.clippingPlanes=[clip];
const VIS={ext:()=>true,f1:l=>l=='f1'||l=='site',f2:l=>!['c2','roof2'].includes(l),walk:()=>true,bath:l=>l!='rb'};
const EXP={ext:1.15,f1:1.7,f2:1.6,walk:2.5,bath:1.45};
const ROOMS=[['大広間',X(8.6),Y(9.7),X(2.5),Y(7.6),1],['寝床（大広間の西）',X(4.8),Y(8),X(1.5),Y(8),1],['LDK',X(9.6),Y(5.6),X(13),Y(9.4),1],['キッチン',X(11.6),Y(5.2),X(9.8),Y(1.6),1],['北西の部屋',X(3.6),Y(5.5),X(2.3),Y(1.8),1],['洗面',X(6.6),Y(3.6),X(5.7),Y(2),1],['玄関',X(14.6),Y(5),X(12),Y(4.3),0],['2階',X(2.6),Y(9.6),X(7.4),Y(6.2),2],['2階のトイレ',X(3.1),Y(8.1),X(2.55),Y(5.6),2],['2階の寝床（東）',X(6),Y(8.8),X(8),Y(5.9),2],['庭のデッキ',X(12.5),Y(14),X(6),Y(9),3],['渡り廊下と中庭',-.5,3.9,-1.8,7.6,3,1],['脱衣室',-2.95,8.35,-4.4,8.95,3,1],['浴室',-3.15,7.45,-5.0,5.7,4,1],['露天風呂',-3.05,4.2,-5.3,5.0,3,1],['サウナ室',-2.35,5.0,-1.5,3.95,3,2],['サウナ室の上段から',-1.5,4.68,-3.6,4.8,5,2],['子供用トイレ',X(5.05),Y(4.5),X(7),Y(4.47),1],['布団の収納（広縁）',X(5.2),Y(10.4),X(2),Y(10.52),1],['布団の収納（北西の部屋）',X(3.25),Y(5),X(3.42),Y(1.8),1],['トイレ前の引き戸',X(5.35),Y(8.6),X(4.75),Y(5),1],['トイレ前の中',X(4.35),Y(4.55),X(6.3),Y(4.75),1],['畑',3.1,10.4,3,20,6],['藤棚と車庫',10.8,20.6,14,12,6]];
const ORD=[0,1,2,3,4,19,20,21,17,5,6,18,7,8,9,10,22,23,11,12,13,14,15,16];
const SA={11:['渡り廊下と中庭',-.5,5.6,-1.9,7.4,3],14:['水風呂',-3.05,4.2,-5.3,5.0,3]}, RM=i=>bath==2&&SA[i]||ROOMS[i];
const OLD=['居間6帖','和室8帖','LDK','キッチン','寝室','洗面','玄関','洋室2',null,'洋室1','庭',null,null,null,null,null,null,'階段下の物置',null,null,null,null,'畑','藤棚と車庫'];
let yaw=0,pitch=0; const eye=new T.Vector3(), keys={};
const LAB={f1:[['大広間',X(5.5),Y(8.6),FL],['北西の部屋',X(2.5),Y(4.2),FL],['LDK',X(11.4),Y(8.6),FL],['キッチン',X(10.8),Y(2),FL],['玄関',X(14),Y(4.6),FL],['洗面',X(6),Y(2.2),FL],['浴室',X(8),Y(3),FL],['トイレ',X(4.5),Y(3.2),FL],['子供用トイレ',X(6.6),Y(4.6),FL+.6],['布団の収納',X(2),Y(10.6),FL],['布団の収納',X(3.5),Y(1.6),FL+1.2]],f1b:[['和室8帖',X(4),Y(8),FL],['居間6帖',X(7.5),Y(8),FL],['広縁',X(6),Y(10.5),FL],['寝室',X(2.5),Y(4.2),FL],['LDK',X(11.4),Y(8.6),FL],['キッチン',X(10.8),Y(2),FL],['玄関',X(14),Y(4.6),FL],['洗面',X(6),Y(3),FL],['浴室',X(8),Y(3),FL],['トイレ',X(4.5),Y(3.2),FL],['物置',X(6.5),Y(4.5),FL+.6]],f2:[['2階（ひと部屋に）',X(5.5),Y(8),F2],['トイレ',X(3),Y(5.5),F2+1],['寝床・ネットの入口',X(8),Y(5.5),F2+1.6],['階段ホール',X(5.6),Y(5),F2]],f2b:[['洋室2',X(3.4),Y(8),F2],['洋室1',X(7.5),Y(8),F2],['階段ホール',X(5.6),Y(5),F2]]};
LAB.bath=[['浴室',-4.6,7.7,1.2],['浴槽',-4.55,6.25,.9],['露天風呂',-4.55,4.95,.9],['脱衣室',-3.2,8.7,1.2],['中庭',-1.86,6.0,.4],['渡り廊下',-.5,7.6,.5],['デッキテラス',-1.4,4.5,.5],['物置と給湯器',-5.9,6.4,1.6]];
LAB.sauna=LAB.bath.map(r=>r[0]=='露天風呂'?['水風呂',...r.slice(1)]:r[0]=='デッキテラス'?['サウナ室',-1.75,3.9,.7]:r).concat([['外気浴のいす',-5.0,3.98,.9]]);
let labs=[];
function labels(){const k=mode=='f1'||mode=='f2'?mode+(after?'':'b'):mode=='bath'?(bath==2?'sauna':mode):null; $('labs').replaceChildren(); labs=(mode=='f1'&&after&&bath?[...LAB.f1,...(bath==2?[LAB.sauna[0],LAB.sauna[2],LAB.sauna[3],LAB.sauna[6]]:[LAB.bath[0],LAB.bath[2],LAB.bath[3],LAB.bath[4]])]:[...(LAB[k]||[]),...(mode=='f1'&&after&&gen?[['トイレ前',X(4.9),Y(4.55),FL]]:[])]).map(([t,x,y,z])=>{const s=document.createElement('span');s.textContent=t;$('labs').append(s);return[s,V(x,y,z+.3)]})}
function apply(){ $('lifesw').querySelector('[data-life="1"]').disabled=false; [...$('rooms').children].forEach((b,i)=>{b.textContent=after?RM(i)[0]:OLD[i];b.hidden=(!after&&!OLD[i])||(ROOMS[i][6]&&!(after&&bath>=ROOMS[i][6]))||((i==20||i==21)&&!gen)}); if(!cur)return; for(const k in houses)houses[k].visible=houses[k]==cur; if(part)part.visible=after&&!!gen&&mode!='f2'; for(const m of cur.children)m.visible=VIS[mode](m.userData.l); veg.visible=mode=='ext'||mode=='walk'||!!life.game; yard.visible=veg.visible||mode=='f1'; vegN.visible=veg.visible&&!(after&&bath); vegT.visible=bath==1; vegS.visible=bath==2; vegB.visible=(veg.visible||mode=='bath')&&after&&bath>0; $('bathsw').hidden=$('gensw').hidden=!after; document.querySelector('[data-mode=bath]').hidden=!(after&&bath); rd.toneMappingExposure=EXP[mode]*(after||mode=='ext'?1:1.15); const cut=mode=='ext'?+$('cut').value:99; clip.constant=cut>=7.9?99:cut; $('cutw').hidden=mode!='ext'; $('rooms').hidden=$('pad').hidden=mode!='walk'; $('season').hidden=!yard.visible; $('bedsw').hidden=!after; oc.enabled=mode!='walk'&&!life.game; if(clip.constant<99)rd.toneMappingExposure=1.5;
  for(const b of document.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',b.dataset.mode==mode); for(const b of document.querySelectorAll('[data-st]'))b.setAttribute('aria-pressed',(b.dataset.st=='b')!=after); for(const b of document.querySelectorAll('[data-bed]'))b.setAttribute('aria-pressed',b.dataset.bed==bed); for(const b of document.querySelectorAll('[data-bath]'))b.setAttribute('aria-pressed',+b.dataset.bath==bath); for(const b of document.querySelectorAll('[data-gen]'))b.setAttribute('aria-pressed',+b.dataset.gen==gen);
  $('hint').textContent=mode=='walk'?'ドラッグで見回す。矢印キー・WASD、または右下のボタンで歩く。閉じた戸の先や2階へは、部屋名のボタンで移動。':mode=='ext'?'ドラッグで回す、ホイールや2本指で拡大。':'ドラッグで回す。屋根と天井を外した状態です。'; if(life.on){$('labs').replaceChildren();labs=[];if(mode!='walk')$('hint').textContent='人をタップすると、名前としていることが出て、カメラが追いかけます。ドラッグで回す、2本指で拡大。'} else labels(); if(life.floors)for(const f of life.floors)f.visible=false; life.press(); dirty=30; }
function go(m){ mode=m; const w=innerWidth<700?1.35:1; if(m!='walk'){cam.fov=42; cam.updateProjectionMatrix(); const[p,t]={ext:after&&bath?[V(-8.5*w,-12.5*w,10*w),V(1.2,4,1.6)]:[V(20*w,-15*w,9.5*w),V(6.3,3.8,2.6)],f1:[V(8.5,-6.5*w,14.5*w),V(6.3,4.2,.6)],f2:[V(8,-5*w,14.5*w),V(5.3,3.3,4)],bath:[V(-5.6-1.2*(w-1),-4.2*w,8.6*w),V(-2.9,5.9,.8)]}[m]; cam.position.copy(p); oc.target.copy(t); oc.update()} else room(0); apply() }
function room(i){const[n,x,y,tx,ty,f]=RM(i); const z=f==2?F2+.04:f==3?.55:f==5?.72:f==6?.03:f==4?.5:f==0?.135:FL; eye.copy(V(x,y,z+1.5)); const d=V(tx,ty,0).sub(V(x,y,0)); yaw=Math.atan2(-d.x,-d.z); pitch={8:-.28,15:-.24,17:-.42,19:-.12}[i]??-.04; cam.fov=innerWidth<700?78:70; cam.updateProjectionMatrix(); [...$('rooms').children].forEach((b,j)=>b.setAttribute('aria-pressed',i==j)); {const R=$('rooms'),b=R.children[i];R.scrollTo({left:b.offsetLeft-R.offsetLeft-R.clientWidth/2+b.offsetWidth/2})} dirty=20}
const key=()=>after?'acd'[bath]+bed:'b';
const leave=()=>{if(mode=='bath'&&!(after&&bath))go('ext');else if(mode=='walk'&&!(after&&bath)){const i=[...$('rooms').children].findIndex(b=>b.getAttribute('aria-pressed')=='true');if(ROOMS[i]?.[6]||eye.x<-.1)room(0)}else if(mode=='walk'&&eye.x<-1&&eye.x>-2.75&&-eye.z<5.5)room(bath==2?15:11);else if(mode=='walk'&&bath==1&&/サウナ/.test(ROOMS[[...$('rooms').children].findIndex(b=>b.getAttribute('aria-pressed')=='true')]?.[0]))room(14)};
let good=null; // last variant that loaded
async function set(){const k=key(); leave(); apply(); try{const[g]=await Promise.all([load(k),after&&gen&&loadPart()]); if(k!=key())return; cur=g; good=[after,bed,bath,gen]; apply(); if(life.on)after?life.house():life.set(false)}catch(e){console.error(e); if(k!=key())return; if(life.on&&good){[after,bed,bath,gen]=good;$('ld').hidden=true;apply();life.error('読み込みエラー。みんな困っています');return}$('ld').hidden=false;$('ldt').textContent='読み込めませんでした。ページを開き直してください。下の画像はそのまま見られます。'}}
$('rooms').innerHTML=ROOMS.map((r,i)=>`<button type="button" id="room${i}">${r[0]}</button>`).join(''); [...$('rooms').children].forEach((b,i)=>{b.style.order=ORD.indexOf(i);b.onclick=()=>room(i)});
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>go(b.dataset.mode)); document.querySelectorAll('[data-st]').forEach(b=>b.onclick=()=>{after=b.dataset.st!='b';set()}); document.querySelectorAll('[data-bed]').forEach(b=>b.onclick=()=>{bed=+b.dataset.bed;set()}); document.querySelectorAll('[data-bath]').forEach(b=>b.onclick=()=>{bath=+b.dataset.bath;set()}); document.querySelectorAll('[data-gen]').forEach(b=>b.onclick=()=>{gen=+b.dataset.gen;set()});
// the field through the year: today, or the day chosen with the slider
let playing=0, shown=null; const crops=yard.userData.crops;
function grow(){const d=season.day(); if(d===shown)return; shown=d; const[m,n]=dateOf(d),f=field(d),l=[['種まき',f.sow],['植え付け',f.plant],['収穫',f.harvest],['育ち中',f.grow]].filter(r=>r[1].length).slice(0,3); crops.set(d); $('sday').value=d; $('sday').setAttribute('aria-valuetext',m+'月'+n+'日'); $('sname').textContent=`${m}月${n}日`; $('snow').hidden=season.pick===null; $('scrop').textContent=l.map(([k,v])=>k+'　'+v.slice(0,4).join('、')+(v.length>4?'など':'')).join('　／　')||'畑はお休み'; dirty=2}
function play(on){playing=on?1:0; $('splay').textContent=on?'止める':'1年を早送り'; $('splay').setAttribute('aria-pressed',on); if(on)season.pick=season.day()+.001}
$('sday').oninput=()=>{play(0);season.pick=+$('sday').value;grow()}; $('snow').onclick=()=>{play(0);season.pick=null;shown=null;grow()}; $('splay').onclick=()=>{const on=!playing;play(on);playEnd=season.day()+365;grow()}; let playEnd=0; season.pick=null; grow();
$('cut').oninput=apply; oc.addEventListener('change',()=>dirty=2);
// ---- walking
const rc=new T.Raycaster(); rc.firstHitOnly=true; const dn=new T.Vector3(0,-1,0), dv=new T.Vector3(), o2=new T.Vector3();
function hit(o,d,far){rc.set(o,d);rc.far=far;const h=rc.intersectObject(cur.userData.col,false),q=part?.visible?rc.intersectObject(part.userData.col,false):[],d2=Math.min(h[0]?.distance??1/0,q[0]?.distance??1/0);return d2<1/0?d2:null}
function step(dt){const f=(keys.f?1:0)-(keys.b?1:0),s=(keys.r?1:0)-(keys.l?1:0); if(!f&&!s||!cur)return; dv.set(-Math.sin(yaw)*f+Math.cos(yaw)*s,0,-Math.cos(yaw)*f-Math.sin(yaw)*s).normalize(); const L=1.9*dt;
  for(const ax of[dv.clone(),new T.Vector3(dv.x,0,0),new T.Vector3(0,0,dv.z)]){ if(ax.lengthSq()<.02)continue; const a=ax.clone().normalize(); let ok=true; for(const h of[.35,1.0]){o2.copy(eye);o2.y-=h; if(hit(o2,a,.26)!==null){ok=false;break}} if(!ok)continue; const n=eye.clone().addScaledVector(ax,L), g=hit(n,dn,4); if(g===null)continue; const up=1.5-g; let sit=false; if(up>.45){const g0=hit(eye,dn,4); sit=g0!==null&&1.5-g0>.45; if(!sit)continue} eye.copy(n); if(!sit)eye.y+=T.MathUtils.clamp(up,-3*dt,3*dt); break } dirty=2 }
const KM={ArrowUp:'f',KeyW:'f',ArrowDown:'b',KeyS:'b',KeyA:'l',KeyD:'r',ArrowLeft:'tl',ArrowRight:'tr'};
addEventListener('keydown',e=>{if(mode=='walk'&&KM[e.code]&&!/INPUT|TEXTAREA/.test(document.activeElement.tagName)&&inView){keys[KM[e.code]]=1;e.preventDefault();dirty=2}}); addEventListener('keyup',e=>{keys[KM[e.code]]=0}); addEventListener('blur',()=>{for(const k in keys)keys[k]=0});
document.querySelectorAll('#pad button').forEach(b=>{const k=b.dataset.k,on=e=>{e.preventDefault();keys[k]=1;dirty=2;try{b.setPointerCapture(e.pointerId)}catch{}},off=()=>keys[k]=0; b.onpointerdown=on;b.onpointerup=b.onpointercancel=b.onlostpointercapture=off; b.oncontextmenu=e=>e.preventDefault()});
let drag=null; cv.addEventListener('pointerdown',e=>{if(mode=='walk'){drag=[e.clientX,e.clientY];try{cv.setPointerCapture(e.pointerId)}catch{}}}); cv.addEventListener('pointermove',e=>{if(!drag)return;const k=cam.fov/innerHeight*.022; yaw+=(e.clientX-drag[0])*k;pitch=T.MathUtils.clamp(pitch+(e.clientY-drag[1])*k,-1.3,1.3);drag=[e.clientX,e.clientY];dirty=2}); for(const t of['pointerup','pointercancel'])cv.addEventListener(t,()=>drag=null);
let inView=true; new IntersectionObserver(e=>{inView=e[e.length-1].isIntersecting;dirty=2}).observe(cv);
const size=()=>{const r=cv.parentElement.getBoundingClientRect(); rd.setSize(r.width,r.height,false); cam.aspect=r.width/r.height; cam.updateProjectionMatrix(); dirty=5}; const sizeWatch=new ResizeObserver(size); sizeWatch.observe(cv.parentElement); size();
const pv=new T.Vector3(); let last=performance.now(), lastReal=last;
function frame(t){ requestAnimationFrame(frame); const dt=Math.min(.05,(t-last)/1000); last=t; if(!inView&&!life.game||game.busy){lastReal=t;return} // nothing is drawn while the game gets ready, so it is ready sooner
  if(mode=='walk'){ if(keys.tl)yaw+=1.6*dt; if(keys.tr)yaw-=1.6*dt; if(keys.tl||keys.tr)dirty=2; step(dt); cam.position.copy(eye); cam.rotation.set(pitch,yaw,0,'YXZ') } else if(!life.game)oc.update();
  if(playing){season.pick+=Math.min(.3,(t-lastReal)/1000)*10; if(season.pick>=playEnd){play(0);season.pick=null;shown=null}} grow();
  if(life.on&&(lifeT+=Math.min(9,(t-lastReal)/1000))>(life.game?0:.03)){life.update(lifeT);lifeT=0;dirty=Math.max(dirty,1)} lastReal=t;
  if(dirty<=0)return; dirty--; rd.render(sc,cam); const w=cv.clientWidth,h=cv.clientHeight; for(const[s,p]of labs){pv.copy(p).project(cam);s.style.transform=`translate(-50%,-50%) translate(${(pv.x+1)/2*w}px,${(1-pv.y)/2*h}px)`} }
// ---- people living in the house
const life=new Life({sc,cam,oc,rd,cv,V,eye,go,get:()=>({cur,part:after&&gen?part:null}),key:()=>key()+gen,mode:()=>mode,redraw:()=>dirty=30}); let lifeT=0;
document.querySelectorAll('[data-life]').forEach(b=>b.onclick=async()=>{const on=b.dataset.life=='1'; if(on==life.on)return; if(on&&!after){after=true;await set()} if(on&&mode=='ext')life.cam(0); const p=life.set(on); apply(); await p});
// the game of tag at the end of the page: borrows the living mode, on the ground floor with the roof off, at ten in the morning
const game=new Game(life,people,{
  async enter(){const was={on:life.on,mode,camI:life.camI,preview:life.preview,after,cam:cam.position.clone(),to:oc.target.clone(),eye:eye.clone(),yaw,pitch};
    if(!after||!cur){after=true;await set()} if(!cur)throw new Error('no model'); play(0); if(!life.on)await life.set(true); if(!life.ready)await life.house(); life.preview={h:10,t0:performance.now()}; life.alarm=0; life.follow=null; $('lwho').hidden=true; life.game={update(){}}; go('f1'); return was},
  async leave(w){life.preview=w.preview; life.zones=null; if(w.on)life.snap();else await life.set(false); if(!w.after){after=false;await set()} go(w.mode); if(w.mode=='walk'){eye.copy(w.eye);yaw=w.yaw;pitch=w.pitch}else{cam.position.copy(w.cam);oc.target.copy(w.to);oc.update()} life.camI=w.camI; life.press(); size(); dirty=30}});
go('ext'); set(); requestAnimationFrame(frame);
window.__v={game,life,go,room,set,get cam(){return cam},eye,key(k,v){keys[k]=v;dirty=2},st(a,b,c=bath,g=gen){after=a;bed=b;bath=+c;gen=g;return set()},rot(y,p){yaw=y;pitch=p;dirty=5}};

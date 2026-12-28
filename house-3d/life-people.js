// The 36 people: shapes, faces, joints and poses. Everything is drawn with a handful of instanced meshes.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {patch} from './life-light.js';
const PI=Math.PI, sin=Math.sin, cos=Math.cos, clamp=T.MathUtils.clamp;

// ---- textures drawn here, no downloads
const canvas=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'));return c};
const ctex=c=>{const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t};
const weave=stripe=>{const t=ctex(canvas(128,128,g=>{g.fillStyle='#f4f4f4';g.fillRect(0,0,128,128);for(let y=0;y<128;y+=2)for(let x=0;x<128;x+=2){g.fillStyle=(x+y)%4?'#fff':'#e9e9e9';g.fillRect(x,y,2,2)}if(stripe){g.fillStyle='#ffffff';g.globalAlpha=.0;g.globalAlpha=1;for(let y=8;y<128;y+=32){g.fillStyle='#8f8f8f';g.fillRect(0,y,128,13)}}}));t.wrapS=t.wrapT=T.RepeatWrapping;return t};
export const FACES=['calm','blink','happy','talk','chew','bite','sleep','trouble','wow','down','cry','sing'];
const faceTex=()=>ctex(canvas(1024,1024,g=>{
  g.lineCap=g.lineJoin='round'; const ink='#33231c';
  const eye=(x,y,h=20,w=13)=>{g.fillStyle=ink;g.beginPath();g.ellipse(x,y,w,h,0,0,7);g.fill();g.fillStyle='#fff';g.beginPath();g.arc(x+4,y-h*.42,4.6,0,7);g.arc(x-4,y+h*.4,2.4,0,7);g.fill()};
  const arc=(x,y,r,a,b,w=6,c=ink)=>{g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.arc(x,y,r,a,b);g.stroke()}, line=(p,w=6,c=ink)=>{g.strokeStyle=c;g.lineWidth=w;g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke()};
  const open=(y,w,h,tongue=true)=>{g.fillStyle='#8c2f2a';g.beginPath();g.ellipse(128,y,w,h,0,0,7);g.fill();if(tongue){g.save();g.clip();g.fillStyle='#e88178';g.beginPath();g.ellipse(128,y+h*.75,w*.75,h*.55,0,0,7);g.fill();g.restore()}};
  const brow=(d,y=92)=>{line([[70,y+d],[100,y-d*.6]],5,'#5a4032cc');line([[186,y+d],[156,y-d*.6]],5,'#5a4032cc')};
  const E={calm(){brow(2);eye(86,130);eye(170,130);arc(128,158,13,.35,PI-.35,5)},blink(){brow(1);arc(86,126,14,.3,PI-.3);arc(170,126,14,.3,PI-.3);arc(128,158,13,.35,PI-.35,5)},
    happy(){brow(3,84);arc(86,138,15,PI+.25,-.25,7);arc(170,138,15,PI+.25,-.25,7);g.fillStyle='#8c2f2a';g.beginPath();g.arc(128,160,19,0,PI);g.closePath();g.fill();g.fillStyle='#e88178';g.beginPath();g.ellipse(128,174,10,5,0,0,7);g.fill()},
    talk(){brow(2,88);eye(86,130);eye(170,130);open(168,11,9)},chew(){brow(2,90);arc(86,136,14,PI+.3,-.3,6);arc(170,136,14,PI+.3,-.3,6);line([[116,168],[122,172],[128,167],[134,172],[140,168]],5)},bite(){brow(3,86);eye(86,130);eye(170,130);open(170,18,17)},
    sleep(){arc(86,122,15,.3,PI-.3);arc(170,122,15,.3,PI-.3);open(168,6,5,false)},
    trouble(){brow(11,90);eye(86,134,17,12);eye(170,134,17,12);line([[108,172],[116,164],[124,172],[132,164],[140,172],[148,165]],5);g.fillStyle='#7cc4ea';g.beginPath();g.moveTo(212,70);g.quadraticCurveTo(232,104,212,108);g.quadraticCurveTo(192,104,212,70);g.fill();g.fillStyle='#ffffffcc';g.beginPath();g.arc(207,98,3.5,0,7);g.fill()},
    wow(){brow(4,80);eye(86,130,22,14);eye(170,130,22,14);open(170,9,12)},down(){brow(2,98);arc(86,128,14,.15,PI-.15,7);arc(170,128,14,.15,PI-.15,7);arc(128,158,9,.4,PI-.4,5)},
    cry(){brow(12,92);line([[74,122],[94,132],[74,142]],6);line([[182,122],[162,132],[182,142]],6);arc(128,180,15,PI+.3,-.3,6);g.fillStyle='#7cc4ea';for(const x of[70,186]){g.beginPath();g.ellipse(x,160,6,10,0,0,7);g.fill()}},sing(){brow(3,84);arc(86,138,14,PI+.25,-.25,6);arc(170,138,14,PI+.25,-.25,6);open(168,12,14)}};
  FACES.forEach((k,i)=>{g.save();g.translate(i%4*256,(i>>2)*256);g.beginPath();g.rect(2,2,252,252);g.clip();for(const x of[58,198]){const r=g.createRadialGradient(x,162,2,x,162,24);r.addColorStop(0,'#f0786a88');r.addColorStop(1,'#f0786a00');g.fillStyle=r;g.fillRect(x-26,136,52,52)}E[k]();g.restore()});
}));

// ---- shapes
const lathe=(p,n=20)=>new T.LatheGeometry(p.map(q=>new T.Vector2(...q)),n), ball=(r,x=0,y=0,z=0,sx=1,sy=1,sz=1,n=14)=>new T.SphereGeometry(r,n,Math.round(n*.75)).scale(sx,sy,sz).translate(x,y,z);
const merge=l=>mergeGeometries(l.map(g=>{const q=g.index?g:g.clone();if(!q.index)q.setIndex([...Array(q.attributes.position.count).keys()]);return q}));
// hair: a shell over the head that dives under the skin wherever low(azimuth) says there is no hair. azimuth 0 = face
function hair(low,puff=()=>1.09,extra=[]){const g=new T.SphereGeometry(1,52,36),P=g.attributes.position,v=new T.Vector3();for(let i=0;i<P.count;i++){v.fromBufferAttribute(P,i).normalize();const az=Math.atan2(v.x,v.z),el=Math.asin(clamp(v.y,-1,1)),h=T.MathUtils.smoothstep(el-low(az),-.05,.05);v.multiplyScalar(.86+(puff(az,el)-.86)*h);P.setXYZ(i,v.x,v.y,v.z)}g.computeVertexNormals();return extra.length?merge([g,...extra]):g}
const fringe=(front,side,back,zig=.06,f=5)=>a=>{const b=Math.abs(a);return b<.95?front+zig*Math.abs(sin(a*f)):b<1.35?front+(side-front)*(b-.95)/.4:side+(back-side)*clamp((b-1.35)/.5,0,1)};
const HAIR=[
  hair(fringe(.42,.05,-.55),(a,e)=>1.1+.02*sin(a*9)*cos(e)),                                             // short
  hair(fringe(.34,-.75,-.85,.03,3),(a,e)=>1.13+.07*clamp(-e,0,1)),                                         // bob
  hair(fringe(.36,-.1,-.5,.05,4),()=>1.09,[ball(.36,1.16,-.12,-.2,.8,1.5,.8),ball(.36,-1.16,-.12,-.2,.8,1.5,.8),ball(.13,1.0,.33,-.15),ball(.13,-1.0,.33,-.15)]), // two tails
  hair(fringe(.4,.0,-.4,.05,4),()=>1.09,[ball(.34,0,.28,-1.32,.8,1.5,.85),ball(.15,0,.62,-1.08)]),          // pony tail
  hair(fringe(.46,.12,-.45,.1,6),(a,e)=>1.1+.09*Math.max(0,sin(a*7)*sin(e*8))+.05*Math.max(0,e)),           // tousled
  hair(fringe(.5,-.1,-.45,.02,2),()=>1.08,[ball(.4,0,.95,-.55)]),                                          // bun
  hair(a=>Math.abs(a)<.7?.5-.12*a:Math.abs(a)<1.2?.5-(Math.abs(a)-.7)*2.6:-1.15,(a,e)=>1.1+.1*clamp(-e,0,1.2),[ball(.62,0,-.75,-.62,1.25,1.2,.6)]), // long
  hair(fringe(.55,.15,-.45,.02,2),()=>1.07),                                                              // neat, short
];
const GEO={
  head:merge([ball(1,0,0,0,1,.97,.96,30),ball(.17,.97,-.06,0,.6,1,.9),ball(.17,-.97,-.06,0,.6,1,.9),ball(.075,0,-.13,.965)]),
  face:new T.SphereGeometry(1.012,20,20,PI/2-.82,1.64,PI/2-.72,1.44).scale(1,.97,.96),
  torso:lathe([[0,-.06],[.86,-.05],[1,.02],[1.0,.2],[.94,.55],[.9,.75],[.72,.9],[.42,.98],[0,1]]),
  skirt:lathe([[0,.42],[.82,.42],[.98,.2],[1.3,-.45],[1.42,-.85],[1.36,-.88],[1.2,-.5],[0,-.3]]),
  hips:ball(1,0,0,0,1,1,1,18), limb:new T.CapsuleGeometry(1,3,5,12).translate(0,-1.5,0).scale(1,1/3,1), orb:ball(1,0,0,0,1,1,1,12),
  foot:ball(1,0,.0,.35,.8,.55,1.25,12), apron:new T.CylinderGeometry(1.06,1.3,1.35,18,1,true,-1.05,2.1).translate(0,.05,0),
  specs:merge([new T.TorusGeometry(.27,.03,6,20).translate(.36,0,1.02),new T.TorusGeometry(.27,.03,6,20).translate(-.36,0,1.02),new T.CylinderGeometry(.025,.025,.2,6).rotateZ(PI/2).translate(0,.02,1.05)]),
};
HAIR.forEach((g,i)=>GEO['hair'+i]=g);
// things in the house that come and go
const rb=(x,y,z,r,n=3)=>new RoundedBoxGeometry(x,y,z,n,r), leg=(x,z,h,r=.022)=>new T.CylinderGeometry(r,r*.8,h,8).translate(x,-h/2,z);
Object.assign(GEO,{
  mat:rb(1,1,1,.12).translate(0,.5,0), pillow:rb(1,1,1,.4,4).translate(0,.5,0),
  quilt:(()=>{const g=new T.BoxGeometry(1,1,1,14,3,18).translate(0,.5,0),P=g.attributes.position;for(let i=0;i<P.count;i++){const x=P.getX(i)*2,y=P.getY(i),z=P.getZ(i)*2,e=(1-Math.pow(Math.abs(x),6))*(1-Math.pow(Math.abs(z),10));P.setY(i,y*(.25+.75*e*(1-.28*x*x))+.04*y*Math.abs(sin(x*4.7)*sin(z*7.8)))}g.computeVertexNormals();return g})(),
  table:merge([rb(1.5,.035,.8,.015).translate(0,-.0175,0),...[[.66,.31],[-.66,.31],[.66,-.31],[-.66,-.31]].map(([x,z])=>leg(x,z,.335).translate(0,-.03,0))]),
  stool:merge([new T.CylinderGeometry(.17,.17,.035,24).translate(0,-.0175,0),...[0,1,2,3].map(i=>leg(.12*cos(i*PI/2+.8),.12*sin(i*PI/2+.8),.43,.016))]),
  bowl:lathe([[0,.004],[.03,.004],[.032,.0],[.05,.03],[.058,.055],[.054,.055],[.045,.03],[0,.012]],18), rice:ball(.05,0,.045,0,1,.55,1), plate:lathe([[0,.004],[.06,.004],[.09,.016],[.088,.02],[.058,.01],[0,.01]],22),
  dish:merge([ball(.026,-.025,.02,0,1.3,.75,1,10),ball(.024,.03,.02,.012,1.2,.8,1,10),ball(.02,.005,.022,-.032,1,.8,1,10)]), greens:merge([ball(.018,.045,.022,-.03,1,.9,1,8),ball(.018,-.045,.022,.03,1,.9,1,8),ball(.02,.0,.02,.045,1,.8,1,8)]),
  stick:new T.CylinderGeometry(.004,.003,.17,5).rotateX(PI/2).translate(0,0,.06), book:merge([rb(.13,.012,.19,.004,1).rotateZ(.3).translate(-.062,.018,0),rb(.13,.012,.19,.004,1).rotateZ(-.3).translate(.062,.018,0)]),
  toy:ball(.11,0,0,0,1,1,1,20), block:rb(.07,.07,.07,.008,1), bubble:ball(1,0,0,0,1,1,1,14), chalk:new T.CylinderGeometry(.008,.008,.05,6).rotateX(PI/2), pan:merge([new T.CylinderGeometry(.13,.12,.09,24),new T.CylinderGeometry(.012,.012,.16,8).rotateZ(PI/2).translate(.2,.02,0)]),
  // for the garden
  can:merge([new T.CylinderGeometry(.075,.085,.15,18).translate(0,-.12,0),new T.CylinderGeometry(.012,.018,.2,8).rotateX(.95).translate(0,-.1,.15),new T.CylinderGeometry(.034,.016,.03,12).rotateX(.95).translate(0,-.04,.235),new T.TorusGeometry(.06,.009,6,18,PI).rotateY(PI/2).translate(0,-.045,0)]),
  drop:ball(.009,0,0,0,.8,1.8,.8,6), hoe:merge([new T.CylinderGeometry(.013,.013,1.15,8).translate(0,.35,0),new T.BoxGeometry(.11,.012,.16).translate(0,.92,.06)]), trowel:merge([new T.CylinderGeometry(.01,.01,.1,6).rotateX(PI/2).translate(0,0,.03),new T.BoxGeometry(.05,.008,.11).translate(0,0,.13)]),
  basket:merge([lathe([[0,.006],[.12,.006],[.17,.13],[.18,.14],[.16,.13],[.11,.02],[0,.02]],20),new T.TorusGeometry(.165,.009,6,24,PI).translate(0,.13,0),ball(.05,.05,.07,.02,1,1,1,10),ball(.05,-.05,.07,.03,1,1,1,10),ball(.05,0,.075,-.05,1,1,1,10)]),
  scrawl:merge([new T.TorusGeometry(.12,.008,4,26).rotateX(PI/2),...[0,1,2,3,4,5].map(i=>new T.BoxGeometry(.012,.004,.07).translate(0,0,.18).rotateY(i*PI/3))]), shade:new T.PlaneGeometry(1,1).rotateX(-PI/2),
  dial:new T.CylinderGeometry(.17,.17,.035,40).rotateX(PI/2), rim:new T.TorusGeometry(.17,.014,8,40).translate(0,0,.018), hand:new T.BoxGeometry(1,1,.006).translate(0,.42,0),
});

export class Stage{ // batches every part drawn this frame
  constructor(scene,N){ // N: how many people
    this.g=new T.Group();scene.add(this.g);this.p={};const plain=weave(),stripe=weave(true);stripe.repeat.set(1,1);
    const M=(o,kind='smooth')=>patch(new T.MeshStandardMaterial({roughness:.82,envMapIntensity:.55,...o}),kind);
    const cloth=M({map:plain}),skin=M({roughness:.62}),hairM=M({roughness:.5,side:T.DoubleSide}),hard=M({roughness:.45}),wood=M({roughness:.6,map:new T.TextureLoader().load('tex/oak.jpg',t=>{t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping})}),striped=M({map:stripe});
    const f=new T.MeshStandardMaterial({map:faceTex(),transparent:true,depthWrite:false,roughness:.7,envMapIntensity:.55,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}); f.userData.face=1;
    f.onBeforeCompile=s=>{s.vertexShader='attribute vec2 aFace;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nvMapUv=vMapUv*.25+aFace;')}; patch(f,'smooth');
    const bub=new T.MeshStandardMaterial({color:0xffffff,transparent:true,opacity:.28,roughness:.05,metalness:.3,envMapIntensity:2,depthWrite:false});
    const add=(k,mat,n,cast=true,geo=k)=>{const m=new T.InstancedMesh(GEO[geo],mat,n);m.frustumCulled=false;m.castShadow=cast;m.count=0;m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.instanceColor=new T.InstancedBufferAttribute(new Float32Array(n*3).fill(1),3);this.g.add(m);this.p[k]=m};
    for(const k of['head'])add(k,skin,N); add('orb',skin,N*2);add('skin',skin,N*5,true,'limb');add('cloth',cloth,N*5,true,'limb');add('sock',cloth,N*2,false,'foot');add('torso',cloth,N);add('torsoS',striped,N,true,'torso');add('skirt',M({map:plain,side:T.DoubleSide}),N);add('hips',cloth,N);add('apron',M({map:plain,side:T.DoubleSide}),6,false);add('specs',hard,4,false);
    HAIR.forEach((_,i)=>add('hair'+i,hairM,N)); add('face',f,N,false); this.p.face.renderOrder=3; this.af=new T.InstancedBufferAttribute(new Float32Array(N*2),2);this.p.face.geometry.setAttribute('aFace',this.af);
    for(const[k,n]of[['mat',N],['quilt',N],['pillow',N]])add(k,cloth,n,false); for(const[k,n]of[['table',3],['stool',2]])add(k,wood,n); for(const[k,n]of[['bowl',N*2],['plate',N],['rice',N],['dish',N],['greens',N],['stick',N],['book',N],['toy',4],['block',24],['chalk',6],['pan',2],['dial',2],['rim',2],['hand',6]])add(k,hard,n,k=='toy'||k=='book'); add('bubble',bub,40,false);
    for(const[k,n]of[['can',16],['drop',80],['hoe',10],['trowel',14],['basket',20],['scrawl',12]])add(k,hard,n,false);
    {const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,2,32,32,31);r.addColorStop(0,'rgba(14,16,10,.62)');r.addColorStop(.45,'rgba(14,16,10,.4)');r.addColorStop(1,'rgba(14,16,10,0)');g.fillStyle=r;g.fillRect(0,0,64,64);add('shade',new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6}),N,false);this.p.shade.renderOrder=2}
    this.c=new T.Color();
  }
  begin(){for(const k in this.p)this.p[k].count=0}
  put(k,M,sx,sy,sz,col){const m=this.p[k],n=m.count;if(n>=m.instanceMatrix.count)return;const a=m.instanceMatrix.array,e=M.elements,o=n*16;for(let i=0;i<3;i++){a[o+i]=e[i]*sx;a[o+4+i]=e[4+i]*sy;a[o+8+i]=e[8+i]*sz;a[o+12+i]=e[12+i]}a[o+3]=a[o+7]=a[o+11]=0;a[o+15]=1;m.instanceColor.array.set(col?[col.r,col.g,col.b]:[1,1,1],n*3);m.count++;return n}
  end(){for(const k in this.p){const m=this.p[k];m.visible=m.count>0;if(m.count){m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true}}this.af.needsUpdate=true}
}
// ---- joints. Angles in radians: arms and legs positive = forward, knee/elbow = bend, lean/look = forward/down
export const REST={hip:0,lie:0,lean:0,twist:0,tilt:0,look:0,turn:0,nod:0,aL:0,aLo:.12,eL:.15,aR:0,aRo:.12,eR:.15,lL:0,lLo:.04,kL:0,lR:0,lRo:.04,kR:0};
export function body(H,adult){const hr=H*(adult?.1:.152),leg=H*(adult?.44:.33),foot=H*.028,neck=adult?H*.022:0;return{H,hr,leg,foot,neck,torso:H-hr*1.92-leg-foot-neck,sw:H*(adult?.108:.1),hw:H*(adult?.052:.055),ra:H*(adult?.026:.034),rl:H*(adult?.036:.045),arm:H*(adult?.36:.29)}}
const E=new T.Euler(),pool=[...Array(24)].map(()=>new T.Matrix4()),L=new T.Matrix4();
const jt=(out,a,x,y,z,rx=0,ry=0,rz=0)=>{E.set(rx,ry,rz,'YXZ');L.makeRotationFromEuler(E).setPosition(x,y,z);return out.multiplyMatrices(a,L)};
const SHOE=['#c4553f','#3f6f9f','#e9e4d8','#4a4038'].map(c=>new T.Color(c));
export function draw(S,w,q){ // w: person (body b, look c), q: pose; root in w.x, w.y, w.z, w.yaw
  const b=w.b,c=w.c,[R,Hp,To,Hd,A,A2,Lg,L2,Ft]=pool, th=b.leg/2;
  const reach=(p,k)=>th*cos(p)+th*cos(p-k), up=q.hip>0?q.hip*b.rl:Math.max(reach(q.lL,q.kL),reach(q.lR,q.kR))+b.foot;
  R.makeRotationY(w.yaw).setPosition(w.x,w.z+(q.lie?Math.abs(sin(q.lie))*b.H*.075:0)+(w.hop||0),-w.y); jt(R,R.clone(),0,0,0,q.lie,0,0);
  jt(Hp,R,0,up,0,0,q.twist*.4,0); S.put('hips',Hp,b.sw*.92,b.rl*1.75,b.sw*.78,c.low); if(c.skirt)S.put('skirt',jt(A,Hp,0,b.torso*.02,0,-Math.min(q.lL,q.lR,1.2)*.55),b.sw*.98,b.torso*.62,b.sw*.95,c.low);
  jt(To,Hp,0,0,0,q.lean,q.twist*.6,q.tilt); S.put(c.stripe?'torsoS':'torso',To,b.sw*1.02,b.torso*1.02,b.sw*.82,c.top); if(c.apron)S.put('apron',jt(A,To,0,b.torso*.3,b.sw*.03),b.sw,b.torso*.62,b.sw*.86,c.apron);
  jt(Hd,To,0,b.torso+b.neck*.4,0,q.look,q.turn,q.nod); if(b.neck)S.put('skin',jt(A,Hd,0,b.neck*2,0),b.ra*1.1,b.neck*4,b.ra*1.1,c.skin); jt(Hd,Hd.clone(),0,b.neck*.6+b.hr*.88,b.hr*.04);
  S.put('head',Hd,b.hr,b.hr,b.hr,c.skin); S.put('hair'+c.style,Hd,b.hr,b.hr,b.hr,c.hair); if(c.specs)S.put('specs',Hd,b.hr,b.hr,b.hr,c.specs);
  const n=S.put('face',Hd,b.hr,b.hr,b.hr); if(n!==undefined){const i=Math.max(0,FACES.indexOf(w.face));S.af.setXY(n,i%4*.25,1-((i>>2)+1)*.25)}
  for(const s of[1,-1]){const l=s>0,p=l?q.aL:q.aR,o=l?q.aLo:q.aRo,e=l?q.eL:q.eR,h=b.arm/2;
    jt(A,To,s*b.sw*.86,b.torso*.84,0,-p,0,s*o); S.put('cloth',A,b.ra*1.18,h+b.ra*.4,b.ra*1.18,c.top); jt(A2,A,0,-h,0,-e); S.put(c.long?'cloth':'skin',A2,b.ra,h,b.ra,c.long?c.top:c.skin); jt(A2,A2.clone(),0,-h,0); S.put('orb',A2,b.ra*1.25,b.ra*1.35,b.ra*1.2,c.skin); if(!l)(w.handR??=new T.Matrix4()).copy(A2); else (w.handL??=new T.Matrix4()).copy(A2);
    const lp=l?q.lL:q.lR,lo=l?q.lLo:q.lRo,k=l?q.kL:q.kR; jt(Lg,Hp,s*b.hw,0,0,-lp,0,s*lo); S.put(c.skirt?'skin':'cloth',Lg,b.rl*1.06,th+b.rl*.4,b.rl*1.06,c.skirt?c.skin:c.low); jt(L2,Lg,0,-th,0,k); S.put(c.shorts||c.skirt?'skin':'cloth',L2,b.rl*.86,th,b.rl*.86,c.shorts||c.skirt?c.skin:c.low); jt(Ft,L2,0,-th,0,q.lie<-.5?.9:q.hip>0&&k>2?.9:q.hip>0?0:lp-k); S.put('sock',Ft,b.rl*.95,b.rl*.8,b.rl*1.05,w.out?SHOE[w.i%4]:c.sock)}
  w.top??=new T.Vector3(); w.top.setFromMatrixPosition(Hd); return Hd;
}
// ---- poses: (person, seconds) => angles that differ from REST. hip > 0 means sitting, in leg thicknesses above the surface
const S1=(t,f,a=1,o=0)=>sin(t*f+o)*a;
export const POSE={
  stand:(w,t)=>({lean:.02+S1(t,1.6,.012,w.o),turn:S1(t,.5,.35,w.o),look:S1(t,.7,.06),aL:S1(t,1.1,.06),aR:S1(t,1.1,-.06,1)}),
  walk:(w)=>{const p=w.ph,a=w.run?.85:.5,k=(x)=>Math.max(0,sin(x))*(w.run?1.5:.85)+.08;return{lean:w.run?.2:.05,twist:sin(p)*.12,lL:sin(p)*a+.05,lR:-sin(p)*a+.05,kL:k(p+PI/2+.35),kR:k(p-PI/2+.35),aL:-sin(p)*a*.95,aR:sin(p)*a*.95,eL:w.run?1.4:.35,eR:w.run?1.4:.35,look:-.02,nod:cos(p)*.03}},
  stairs:(w)=>({...POSE.walk(w),lL:Math.max(0,sin(w.ph))*1.05,lR:Math.max(0,-sin(w.ph))*1.05,kL:Math.max(0,sin(w.ph))*1.2,kR:Math.max(0,-sin(w.ph))*1.2}),
  climb:(w)=>({lean:.1,aL:2.5+sin(w.ph)*.35,aR:2.5-sin(w.ph)*.35,eL:.5,eR:.5,lL:.7+sin(w.ph)*.6,lR:.7-sin(w.ph)*.6,kL:1+sin(w.ph)*.6,kR:1-sin(w.ph)*.6,look:-.25}),
  seiza:(w,t)=>({hip:3,lL:1.42,lR:1.42,kL:2.75,kR:2.75,lLo:.1,lRo:.1,aL:.5,aR:.5,eL:.75,eR:.75,aLo:.05,aRo:.05,lean:.03+S1(t,1.5,.01,w.o),turn:S1(t,.45,.4,w.o),tilt:S1(t,.9,.02,w.o)}),
  hug:(w,t)=>({hip:1.3,lL:2.15,lR:2.15,kL:2.2,kR:2.2,aL:1.15,aR:1.15,eL:.55,eR:.55,aLo:-.05,aRo:-.05,lean:.12,turn:S1(t,.4,.4,w.o),tilt:S1(t,.8,.03,w.o)}),
  legs:(w,t)=>({hip:1.3,lL:1.5,lR:1.5,lLo:.2,lRo:.2,kL:.06,kR:.06,lean:-.2,aL:-.55,aR:-.55,aLo:.35,aRo:.35,eL:.05,eR:.05,look:.12,turn:S1(t,.5,.4,w.o),nod:S1(t,1.1,.06,w.o)}),
  chair:(w,t)=>({hip:1.35,lL:1.48,lR:1.48,lLo:.08,lRo:.08,kL:1.4+S1(t,2.2,w.kid?.35:.03,w.o),kR:1.4-S1(t,2.2,w.kid?.35:.03,w.o),aL:.55,aR:.55,eL:.7,eR:.7,turn:S1(t,.5,.4,w.o),lean:S1(t,1.4,.012)}),
  tea:(w,t)=>{const u=Math.max(0,S1(t,.55,1,w.o)-.35)*1.5;return{...POSE[w.low?'seiza':'chair'](w,t),aR:.6+u*.75,eR:.9+u*1.15,aL:.6+u*.75,eL:.9+u*1.15,aRo:-.1,aLo:-.1,look:-u*.12}},
  eat:(w,t)=>{const u=clamp(S1(t,1.35,1.3,w.o)+.1,0,1);return{...POSE[w.low?'seiza':'chair'](w,t),turn:(1-u)*S1(t,.35,.45,w.o),look:.2*(1-u),lean:.08+.05*u,aL:.72,eL:1.15,aLo:-.08,aR:.62+u*.62,eR:.85+u*1.3,aRo:-.05-.2*u}},
  read:(w,t)=>({...POSE[w.low?(w.kid?'hug':'seiza'):'chair'](w,t),aL:.95,aR:.95,eL:1.05,eR:1.05,aLo:-.2,aRo:-.2,look:.34,turn:S1(t,.6,.08,w.o),lean:.08}),
  belly:(w,t)=>({hip:1.2,lie:PI/2,lean:-.42,look:-.62,aL:2.35,aR:2.35,eL:1.0,eR:1.0,aLo:-.1,aRo:-.1,kL:1.1+S1(t,2.1,.5),kR:1.1-S1(t,2.1,.5),turn:S1(t,.6,.12,w.o)}),
  sleep:(w,t)=>({hip:.01+1.0,lie:-PI/2,aL:.02,aR:.02,aLo:.06,aRo:.06,eL:.05,eR:.05,turn:w.o%2>1?.35:-.35,look:-.05}),
  blocks:(w,t)=>({...POSE.legs(w,t),lL:1.5,lLo:.5,lRo:.5,lean:.3,look:.42,turn:S1(t,.7,.2,w.o),aL:.75+S1(t,2.3,.22,w.o),aR:.75+S1(t,2.7,.24,w.o+1),eL:.5,eR:.5,aLo:-.05,aRo:-.05}),
  draw:(w,t)=>({aR:1.75+S1(t,2.6,.2,w.o),aRo:.05+S1(t,1.9,.28,w.o),eR:.3,aL:.1,look:-.12,turn:-.12+S1(t,1.9,.12,w.o),lean:.06}),
  brush:(w,t)=>({aR:1.05,eR:2.1+S1(t,14,.09),aRo:.0,aL:.35,eL:.8,look:.1,lean:.1,nod:S1(t,14,.012)}),
  cook:(w,t)=>({aR:.85+S1(t,3.2,.12),aRo:-.05+S1(t,3.2,.14,1.5),eR:.75,aL:.8,eL:.8,look:.4,lean:.12}),
  toss:(w,t)=>{const c=w.throw||0;return{aL:.75+c*1.3,aR:.75+c*1.3,eL:1.15-c*.9,eR:1.15-c*.9,aLo:-.08,aRo:-.08,lL:.22,lR:.12,kL:.35+S1(t,4,.08),kR:.3+S1(t,4,.08),lean:.12+c*.08}},
  dance:(w,t)=>{const b=t*5.2+w.o*.0;return{aL:1.6+sin(b)*1.0,aR:1.6-sin(b)*1.0,aLo:.5,aRo:.5,eL:.5,eR:.5,twist:sin(b)*.25,tilt:sin(b)*.12,lL:.3+sin(b)*.3,kL:.6+sin(b)*.6,lR:.3-sin(b)*.3,kR:.6-sin(b)*.6,nod:sin(b)*.12}},
  blow:(w,t)=>({aR:1.2,eR:1.75,aRo:-.12,aL:.7,eL:1.1,look:-.16,lean:-.04,turn:S1(t,.8,.25,w.o)}),
  wave:(w,t)=>({aR:2.75,aRo:.35+S1(t,9,.25),eR:.35,aL:.1,look:-.12,nod:.08}),
  // outside. A squat has hip 0, so the legs carry the body and the feet stay flat
  squat:(w,t)=>({lL:1.72,lR:1.6,kL:2.2,kR:2.12,lLo:.16,lRo:.16,lean:.42,look:.2,aL:1,aR:.9,eL:.5,eR:.5,turn:S1(t,.6,.15,w.o)}),
  pick:(w,t)=>{const u=Math.max(0,S1(t,1.3,1,w.o));return{...POSE.squat(w,t),aR:.75+u*.45,eR:.5-u*.4,aL:.8+(1-u)*.35,eL:.45-(1-u)*.3,aLo:-.1,aRo:-.1,twist:S1(t,1.3,.16,w.o),lean:.5}},
  sow:(w,t)=>({...POSE.squat(w,t),aR:.7+S1(t,5,.14),eR:.25,aRo:-.08,aL:1.25,eL:.9,lean:.52,look:.26}),
  scrawl:(w,t)=>({...POSE.squat(w,t),aR:.72+S1(t,3.1,.12,w.o),aRo:.02+S1(t,2.3,.26,w.o),eR:.15,aL:1.2,eL:1.2,lean:.55,look:.24}),
  water:(w,t)=>({aR:1.0+S1(t,.9,.08,w.o),eR:.35,aRo:-.05+S1(t,.7,.22,w.o),aL:.6,eL:.95,aLo:-.2,lean:.1,look:.34,twist:S1(t,.7,.2,w.o)}),
  hoe:(w,t)=>{const u=.5+.5*sin(t*2.3+w.o);return{aR:.75+u*1.0,aL:1.05+u*1.0,eR:.55,eL:.25,aRo:-.22,aLo:-.3,lean:.42-u*.3,look:.12,lL:.35,lR:-.12,kL:.4,kR:.12}},
  hopper:(w,t)=>({lL:.85,kL:1.75,lR:.16,kR:.3,aL:.4+S1(t,8.4,.3),aR:.4+S1(t,8.4,.3),aLo:.9,aRo:.9,eL:.5,eR:.5,look:.08}),
  lookup:(w,t)=>({look:-.5+S1(t,.6,.08,w.o),turn:S1(t,.4,.35,w.o),lean:-.06,aR:w.kid?1.9+S1(t,1.1,.2,w.o):.1,eR:.2,aL:.1}),
  trouble:(w,t)=>({aL:1.05,aR:1.05,eL:2.2,eR:2.2,aLo:.42,aRo:.42,look:.1,nod:S1(t,3.2,.16),tilt:S1(t,3.2,.04),lean:.06,kL:.16,kR:.16,lL:.08,lR:.08}),
  worry:(w,t)=>({...POSE[w.sit||'stand'](w,t),aL:1.0,aR:1.0,eL:2.2,eR:2.2,aLo:.4,aRo:.4,nod:S1(t,3.2,.14),look:.14,turn:0}),
};

// The big world around the house: ground, water, trees and places to find. x east, z south, metres.
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
const sm=T.MathUtils.smoothstep, lerp=T.MathUtils.lerp, clamp=T.MathUtils.clamp, hyp=Math.hypot;
export const C={x:6,z:-5}, RADIUS=300, WATER=-.7;
const hash=(x,y)=>{const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s)};
const noise=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,a=u*u*(3-2*u),b=v*v*(3-2*v);return lerp(lerp(hash(i,j),hash(i+1,j),a),lerp(hash(i,j+1),hash(i+1,j+1),a),b)};
export const rnd=s=>()=>(s=(s*16807)%2147483647)/2147483647;
const river=z=>95+22*Math.sin(z/45), LAKE=[120,105,44];
// places: the ground is flat there
export const PLACES={shrine:{x:-150,z:-30,r:22,h:15,name:'もりの じんじゃ'},fort:{x:185,z:-150,r:26,h:12,name:'おにの とりで'},village:{x:-135,z:140,r:34,h:4,name:'ふるい むら'},flowers:{x:15,z:165,r:44,h:3,name:'おはなばたけ'},dragon:{x:-170,z:-200,r:34,h:34,name:'ドラゴンの やま'},lake:{x:120,z:55,r:14,h:1,name:'みずうみ'}};
function raw(x,z){
  const dx=Math.max(-26-x,0,x-38),dz=Math.max(-47-z,0,z-26),t=sm(hyp(dx,dz),0,75);
  let h=7*sm(-z,23,40)*(1-sm(Math.abs(x-6),33,62))+t*(3+10*noise(x/62+9,z/62+4)+3.5*noise(x/21,z/21));
  h+=sm(-z,95,250)*(26+38*noise(x/70+3,z/70)); const r=hyp(x-C.x,z-C.z); h+=46*sm(r,255,330)*(.7+.6*noise(x/40,z/40));
  for(const k in PLACES){const p=PLACES[k],q=sm(hyp(x-p.x,z-p.z),p.r,p.r*2.1);h=lerp(p.h,h,q)}
  const a=sm(z,-185,-165),rd=lerp(99,Math.abs(x-river(z)),a)+(z>95?z-95:0); h=lerp(lerp(-2.7,.45,sm(rd,5,11)),h,sm(rd,11,48));
  const ld=hyp(x-LAKE[0],z-LAKE[1]); h=lerp(lerp(-4,.45,sm(ld,LAKE[2]-14,LAKE[2])),h,sm(ld,LAKE[2],LAKE[2]+40));
  return h-(t<=0&&z>-23?.03:0);
}
// the ground is a grid, so that feet stand exactly on what is drawn
const N=220,S=3,X0=C.x-N*S/2,Z0=C.z-N*S/2,G=new Float32Array((N+1)*(N+1));
for(let j=0;j<=N;j++)for(let i=0;i<=N;i++)G[j*(N+1)+i]=raw(X0+i*S,Z0+j*S);
export const PLAT=[]; // bridges and floors: x0,x1,z0,z1,y
export function height(x,z){const u=clamp((x-X0)/S,0,N-.001),v=clamp((z-Z0)/S,0,N-.001),i=u|0,j=v|0,a=u-i,b=v-j,k=j*(N+1)+i,p=G[k],q=G[k+1],r=G[k+N+1],s=G[k+N+2];return a+b<1?p+(q-p)*a+(r-p)*b:s+(r-s)*(1-a)+(q-s)*(1-b)}
export const wild=(x,z)=>x<-26||x>38||z<-47||z>26; // outside the garden

const paint=(g,f)=>{if(g.index)g=g.toNonIndexed();g.deleteAttribute('uv');const p=g.attributes.position,n=g.attributes.normal,A=new Float32Array(p.count*3),c=new T.Color();for(let i=0;i<p.count;i++){f(c,p.getX(i),p.getY(i),p.getZ(i),n.getY(i));A.set([c.r,c.g,c.b],i*3)}g.setAttribute('color',new T.BufferAttribute(A,3));return g};
const plain=(g,col)=>{const k=new T.Color(col);return paint(g,c=>c.copy(k))};
const lump=(r,x,y,z,sy,seed,a,b)=>{const g=new T.IcosahedronGeometry(1,r>1.5||r==1&&sy==.7?2:1),p=g.attributes.position,v=new T.Vector3(),ca=new T.Color(a),cb=new T.Color(b);for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);const n=.84+.34*noise(v.x*2.3+seed,v.y*2.3+v.z*1.7+seed*3);p.setXYZ(i,v.x*n,v.y*n,v.z*n)}g.computeVertexNormals();
  // soft round shading instead of facets
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).normalize();g.attributes.normal.setXYZ(i,v.x,v.y,v.z)}
  return paint(g,(c,X,Y,Z)=>c.copy(ca).lerp(cb,clamp(Y*.5+.45+(hash(X*9,Z*9)-.5)*.35,0,1))).scale(r,r*sy,r).translate(x,y,z)};
const trunk=(h,r)=>plain(new T.CylinderGeometry(r*.6,r,h,6).translate(0,h/2,0),'#6b4a34');
function shapes(){const oak=(a,b,s)=>mergeGeometries([trunk(3,.24),lump(1.7,0,4,0,.85,s,a,b),lump(1.15,1.2,3.3,.4,.8,s+1,a,b),lump(1.1,-1,3.4,-.6,.8,s+2,a,b),lump(1,.1,3.2,1.15,.8,s+3,a,b)]);
  const fir=(()=>{const l=[trunk(2,.22)];for(let i=0;i<5;i++){const r=2-i*.36,g=new T.ConeGeometry(r,2.1,12,1,true),p=g.attributes.position;for(let k=0;k<p.count;k++)if(p.getY(k)<0){const w=k%2?.8:1.08;p.setXYZ(k,p.getX(k)*w,p.getY(k)-(k%2?0:.22),p.getZ(k)*w)}g.computeVertexNormals();const a=new T.Color('#1c4a2c'),b=new T.Color('#4d8a45');l.push(paint(g,(c,X,Y)=>c.copy(b).lerp(a,clamp(Y*.5+.5,0,1))).translate(0,2.3+i*1.15,0))}return mergeGeometries(l)})();
  return[oak('#2e6a2a','#83bd3e',1),oak('#3c7a30','#a5cc4c',7),fir,oak('#a04a24','#f0a53c',4),oak('#c7688a','#ffd0de',11),
    mergeGeometries([lump(1,0,.45,0,.7,5,'#2f6b2c','#7db840')]), paint(new T.DodecahedronGeometry(1,1).scale(1,.75,.9),(c,x,y)=>c.set('#8d8f8a').lerp(new T.Color('#5d625f'),clamp(.4-y*.6,0,1)))]}

export class World{
  constructor(scene){
    this.g=new T.Group();scene.add(this.g);this.trunks=new Map();this.time={value:0};
    const R=rnd(77),trees=[],put=(k,x,z,s,y=height(x,z))=>{trees.push([k,x,y,z,s]);if(k<5||k==6&&s>.8)this.block(x,z,k==6?s*.95:s*.3)};
    // ---- woods
    for(let i=0;i<5200&&trees.length<2100;i++){const a=R()*6.283,r=Math.sqrt(R())*330,x=C.x+Math.cos(a)*r,z=C.z+Math.sin(a)*r,h=height(x,z);if(!wild(x,z)||x>-32&&x<44&&z>-50&&z<32||h<.6||Object.values(PLACES).some(p=>hyp(p.x-x,p.z-z)<p.r+3)||Math.abs(z+5-(x-40)*0)<4&&x>40&&x<130)continue;
      const dens=noise(x/38+20,z/38+7)+(z<-45?.22:0)+(x<-40?.12:0);if(dens<.52)continue;const hi=h>30,k=hi||hash(x,z)<(z<-60?.62:.28)?2:hash(z,x)<.12?3:hash(z,x)<.17?4:hash(z,x)<.6?0:1;if(h>58)continue;put(k,x,z,.85+R()*.75)}
    for(let i=0;i<420;i++){const a=R()*6.283,r=40+R()*250,x=C.x+Math.cos(a)*r,z=C.z+Math.sin(a)*r,h=height(x,z);if(!wild(x,z)||h<.5)continue;put(R()<.55?5:6,x,z,.45+R()*(R()<.2?2:.8),h-.1)}
    for(const[x,z,s]of[[24.8,8,1.1],[-6,13,1.2],[31,13,1.3],[-15,10,1.4],[33,-3,1.3],[-20,1,1.3],[-12,19,1.4],[20,20,1.3]])put(z>9?4:0,x,z,s,0);
    for(let i=0;i<14;i++){const a=i/14*6.283;put(4,PLACES.flowers.x+Math.cos(a)*50,PLACES.flowers.z+Math.sin(a)*50,1.2)}
    this.ground(trees);this.plant(trees);this.water();this.build(R);this.grass();
  }
  block(x,z,r){const k=(x>>2)+','+(z>>2);(this.trunks.get(k)??this.trunks.set(k,[]).get(k)).push([x,z,r])}
  // keep a round body out of trunks and rocks
  push(p,r){const a=p.x>>2,b=p.z>>2;for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){const l=this.trunks.get((a+i)+','+(b+j));if(l)for(const[x,z,q]of l){const dx=p.x-x,dz=p.z-z,d=hyp(dx,dz),m=q+r;if(d<m&&d>1e-4){p.x=x+dx/d*m;p.z=z+dz/d*m}}}}
  ground(trees){
    const g=new T.PlaneGeometry(N*S,N*S,N,N).rotateX(-Math.PI/2).translate(C.x,0,C.z),p=g.attributes.position,A=new Float32Array(p.count*3),U=[],c=new T.Color(),q=new T.Color();for(let i=0;i<p.count;i++)p.setY(i,G[i]);
    // same diagonal as height()
    const I=[];for(let j=0;j<N;j++)for(let i=0;i<N;i++){const k=j*(N+1)+i;I.push(k,k+N+1,k+1,k+1,k+N+1,k+N+2)}g.setIndex(I);g.computeVertexNormals();
    const ao=new Float32Array(p.count);for(const[k,x,,z,s]of trees){if(k>4)continue;const i=Math.round((x-X0)/S),j=Math.round((z-Z0)/S);for(let a=-1;a<2;a++)for(let b=-1;b<2;b++){const o=(j+b)*(N+1)+i+a;if(o>=0&&o<ao.length)ao[o]=Math.min(.45,ao[o]+(a||b?.07:.2)*s)}}
    for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),ny=g.attributes.normal.getY(i),n=noise(x/17,z/17);
      c.set('#5c9433').lerp(q.set('#93b944'),n).lerp(q.set('#3f7a35'),clamp((noise(x/45+5,z/45)-.45)*1.6,0,.7)); c.lerp(q.set('#d8c98f'),x>50?1-sm(y,.1,1.1):0); c.lerp(q.set('#847a6c'),1-sm(ny,.72,.86)); c.lerp(q.set('#f3f7fb'),sm(y+n*8,50,60));
      const f=PLACES.fort;c.lerp(q.set('#6d5348'),1-sm(hyp(x-f.x,z-f.z),18,36));const d=PLACES.dragon;c.lerp(q.set('#4b4346'),1-sm(hyp(x-d.x,z-d.z),24,52));
      // the road east over the bridge, and the path to the shrine
      const road=Math.min(x>24?Math.abs(z+5):99,x<-9&&x>-150?Math.abs(z+5+25*sm(-x,20,140)):99);c.lerp(q.set('#c3a878'),(1-sm(road,1,3.4))*.85);
      c.multiplyScalar(1-ao[i]);A.set([c.r,c.g,c.b],i*3);U.push(x/4,z/4)}
    g.setAttribute('color',new T.BufferAttribute(A,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));this.colors=A;
    const cv=document.createElement('canvas');cv.width=cv.height=128;const x=cv.getContext('2d');x.fillStyle='#e6e6e6';x.fillRect(0,0,128,128);const R=rnd(5);for(let i=0;i<1500;i++){x.strokeStyle=R()<.5?'#ffffff':'#c4c8c0';x.globalAlpha=.5;const a=R()*128,b=R()*128;x.beginPath();x.moveTo(a,b);x.lineTo(a+R()*4-2,b-3-R()*4);x.stroke()}const t=new T.CanvasTexture(cv);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
    this.g.add(new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,map:t})));
  }
  plant(trees){const geo=shapes(),mat=new T.MeshLambertMaterial({vertexColors:true}),cells=new Map(),M=new T.Matrix4(),Q=new T.Quaternion(),U=new T.Vector3(0,1,0),c=new T.Color();
    for(const t of trees){const k=t[0]+','+Math.floor(t[1]/70)+','+Math.floor(t[3]/70);(cells.get(k)??cells.set(k,[]).get(k)).push(t)}
    this.cells=[];for(const l of cells.values()){const m=new T.InstancedMesh(geo[l[0][0]],mat,l.length);l.forEach(([k,x,y,z,s],i)=>{M.compose(new T.Vector3(x,y-.08,z),Q.setFromAxisAngle(U,hash(x,z)*6.28),new T.Vector3(s,s*(.9+hash(z,x)*.25),s));m.setMatrixAt(i,M);m.setColorAt(i,c.setScalar(.82+.3*hash(x*3,z)))});m.computeBoundingSphere();this.g.add(m);this.cells.push(m)}}
  water(){const u=this.time,m=new T.ShaderMaterial({transparent:true,uniforms:{t:u,f:{value:new T.Color().setRGB(.80,.88,.93)}},vertexShader:'varying vec3 w;varying float d;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;vec4 v=viewMatrix*p;d=-v.z;gl_Position=projectionMatrix*v;}',
      fragmentShader:'varying vec3 w;varying float d;uniform float t;uniform vec3 f;float n(vec2 p){return sin(p.x+sin(p.y*1.3+t))*sin(p.y*1.1+sin(p.x*.7-t*.8));}void main(){float a=n(w.xz*.9)+.6*n(w.xz*2.1+3.);vec3 c=mix(vec3(.13,.47,.62),vec3(.36,.74,.80),.5+.3*a);c=mix(c,vec3(1.),smoothstep(1.22,1.34,a)*.75);gl_FragColor=vec4(mix(c,f,smoothstep(70.,250.,d)),.86);}'});
    this.g.add(new T.Mesh(new T.PlaneGeometry(130,350).rotateX(-Math.PI/2).translate(108,WATER,-15),m));
    // waterfall at the head of the river
    const f=new T.ShaderMaterial({transparent:true,side:T.DoubleSide,uniforms:{t:u},vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 v;uniform float t;void main(){float s=sin(v.x*40.+sin(v.y*9.+t*7.))*sin(v.y*14.+t*9.+v.x*17.);vec3 c=mix(vec3(.55,.80,.90),vec3(1.),.5+.5*s);gl_FragColor=vec4(c,.9*smoothstep(0.,.08,v.x)*smoothstep(1.,.92,v.x));}'});
    const x=river(-178),y=height(x,-192);const m2=new T.Mesh(new T.PlaneGeometry(9,y+4).translate(0,(y+4)/2,0),f);m2.position.set(x,-2,-175);m2.rotation.x=-.42;this.g.add(m2)}
  build(R){
    const l=[],B=(x,y,z,w,h,d,c,ry=0,rz=0)=>{l.push(plain(new T.BoxGeometry(w,h,d).rotateZ(rz).rotateY(ry).translate(x,y,z),c))},Cy=(x,y,z,r0,r1,h,c,n=12)=>l.push(plain(new T.CylinderGeometry(r0,r1,h,n).translate(x,y,z),c)), wall=(x,z,w,d)=>{for(let a=-w/2;a<=w/2;a+=.9)for(let b=-d/2;b<=d/2;b+=.9)if(Math.abs(a)>w/2-1||Math.abs(b)>d/2-1)this.block(x+a,z+b,.6)};
    const torii=(x,z,ry,s=1)=>{const y=height(x,z),c=Math.cos(ry),n=Math.sin(ry),at=(a,b,h,w,H,d,col)=>B(x+c*a,y+h,z-n*a,w,H,d,col,ry);at(-1.7*s,0,1.9*s,.32*s,3.9*s,.32*s,'#d5392b');at(1.7*s,0,1.9*s,.32*s,3.9*s,.32*s,'#d5392b');at(0,0,3*s,4.2*s,.22*s,.25*s,'#d5392b');at(0,0,3.75*s,5.2*s,.3*s,.4*s,'#d5392b');at(0,0,3.98*s,5.5*s,.16*s,.5*s,'#2b2523');for(const k of[-1,1])this.block(x+c*1.7*s*k,z-n*1.7*s*k,.25*s)};
    const roof=(x,y,z,w,d,h,c,ry=0)=>{const g=new T.ConeGeometry(.7071,1,4,1).rotateY(Math.PI/4);l.push(plain(g.scale(w,h,d).rotateY(ry).translate(x,y+h/2,z),c))};
    // bridge
    {const x=river(-5);PLAT.push([x-15,x+15,-7.4,-2.6,1.05]);B(x,.95,-5,30,.22,4.8,'#a8683c');for(let i=0;i<=10;i++)for(const s of[-1,1]){B(x-15+i*3,1.6,-5+s*2.3,.22,1.2,.22,'#d5392b');Cy(x-15+i*3,2.28,-5+s*2.3,.14,.18,.18,'#e8b23c',8)}for(const s of[-1,1])B(x,1.9,-5+s*2.3,30,.16,.14,'#d5392b')}
    // shrine
    {const p=PLACES.shrine,y=p.h;for(let i=0;i<7;i++)torii(p.x+19+i*4,p.z+(i>1?(i-1)*.5:0),Math.PI/2,.95);torii(p.x+13,p.z,Math.PI/2,1.5);PLAT.push([p.x-12,p.x-2,p.z-6,p.z+6,y+.7]);B(p.x-7,y+.3,p.z,10,.8,12,'#b8b3a6');B(p.x-7.5,y+2.2,p.z,6,3.1,7.6,'#e9dfc8');for(const a of[-1,1])for(const b of[-1,0,1])Cy(p.x-7+a*3.6,y+2.2,p.z+b*4.4,.2,.2,3.1,'#d5392b');roof(p.x-7,y+3.7,p.z,12.5,14.5,3.6,'#3f5a55');wall(p.x-7.5,p.z,6,7.6);for(const s of[-1,1]){B(p.x+4,y+.8,p.z+s*4.5,.7,1.6,.7,'#a7a59b');roof(p.x+4,y+1.9,p.z+s*4.5,1.3,1.3,.6,'#8b8a82');B(p.x+4,y+1.7,p.z+s*4.5,.5,.45,.5,'#ffe9a8');this.block(p.x+4,p.z+s*4.5,.5)}}
    // old village
    {const p=PLACES.village;for(const[a,b,r,c]of[[-16,-10,.2,'#b58c4a'],[12,-15,-.3,'#8d6b42'],[17,10,.1,'#b58c4a'],[-9,15,.4,'#8d6b42'],[1,-1,0,'#a97f45']]){const x=p.x+a,z=p.z+b,y=p.h;if(a==1){Cy(x,y+.5,z,1.3,1.3,1,'#8f9490');Cy(x,y+1.02,z,1.05,1.05,.04,'#3b86a0');for(const s of[-1,1])B(x+s*1.1,y+1.6,z,.18,2.4,.18,'#6a4a32');roof(x,y+2.7,z,3.2,2.4,1,c);this.block(x,z,1.5);continue}B(x,y+1.4,z,7,2.8,5.4,'#e6d8b8',r);B(x,y+.35,z,7.1,.7,5.5,'#6b4a34',r);B(x+Math.sin(r)*2.72,y+1.1,z+Math.cos(r)*2.72,1.5,2.1,.12,'#6a4a32',r);roof(x,y+2.6,z,9.4,8,3.8,c,r);wall(x,z,7,5.4)}}
    // fort of the oni: ring of spikes, gate and fires
    this.fires=[];{const p=PLACES.fort,y=p.h;for(let i=0;i<30;i++){const a=i/30*6.283;if(Math.abs(Math.atan2(Math.sin(a-2.6),Math.cos(a-2.6)))<.28)continue;const x=p.x+Math.cos(a)*22,z=p.z+Math.sin(a)*22;l.push(plain(new T.ConeGeometry(.75,5.6+hash(i,3)*1.6,7).translate(x,y+2.6,z),i%2?'#5a4038':'#6d4c3e'));this.block(x,z,1);const b=(i+.5)/30*6.283;B(p.x+Math.cos(b)*22,y+2,p.z+Math.sin(b)*22,.3,.4,4.7,'#4b352c',-b)}for(const[a,b]of[[-8,-8],[8,-8],[8,8],[-8,8]]){Cy(p.x+a,y+.6,p.z+b,.8,.5,1.2,'#4a4a4e');this.fires.push([p.x+a,y+1.4,p.z+b])}B(p.x,y+.6,p.z,5,1.2,5,'#5c5458');PLAT.push([p.x-2.5,p.x+2.5,p.z-2.5,p.z+2.5,y+1.2])}
    // dragon mountain
    {const p=PLACES.dragon,y=p.h;for(let i=0;i<22;i++){const a=i/22*6.283+hash(i,1)*.2,r=31+hash(i,2)*6,x=p.x+Math.cos(a)*r,z=p.z+Math.sin(a)*r,s=2+hash(i,5)*3;if(Math.abs(Math.atan2(Math.sin(a-.85),Math.cos(a-.85)))<.35)continue;l.push(plain(new T.ConeGeometry(s,s*4,6).rotateZ((hash(i,8)-.5)*.5).translate(x,height(x,z)+s*1.4,z),i%2?'#4c4347':'#39343a'));this.block(x,z,s*.8)}for(const a of[0,2,4])this.fires.push([p.x+Math.cos(a)*20,y+.3,p.z+Math.sin(a)*20])}
    this.g.add(new T.Mesh(mergeGeometries(l),new T.MeshLambertMaterial({vertexColors:true})));
    // treasure chests
    this.chests=[];for(const[x,z]of[[PLACES.shrine.x+2,PLACES.shrine.z+9],[PLACES.fort.x,PLACES.fort.z-14],[PLACES.village.x+6,PLACES.village.z+4],[PLACES.flowers.x,PLACES.flowers.z],[PLACES.dragon.x-10,PLACES.dragon.z+4],[70,40],[-70,60],[-60,-100],[60,-90],[river(-160)-16,-160]]){const g=new T.Group(),mt=new T.MeshLambertMaterial({vertexColors:true});g.add(new T.Mesh(mergeGeometries([plain(new T.BoxGeometry(1,.5,.7).translate(0,.25,0),'#9a5a2c'),plain(new T.BoxGeometry(.12,.56,.74).translate(.35,.26,0),'#f0c040'),plain(new T.BoxGeometry(.12,.56,.74).translate(-.35,.26,0),'#f0c040')]),mt));const lid=new T.Mesh(mergeGeometries([plain(new T.CylinderGeometry(.35,.35,1,12,1,false,0,Math.PI).rotateZ(Math.PI/2).rotateX(-Math.PI/2).translate(0,0,.35),'#b46a34'),plain(new T.BoxGeometry(.2,.24,.08).translate(0,-.02,.72),'#f0c040')]),mt);lid.position.set(0,.5,-.35);g.add(lid);g.position.set(x,height(x,z),z);g.rotation.y=hash(x,z)*6;this.g.add(g);this.chests.push({g,lid,open:0,x,z})}
  }
  // grass and flowers that follow the player
  grass(){const P=[],L=[];for(let i=0;i<7;i++){const a=i*2.4,x=Math.cos(a)*.16,z=Math.sin(a)*.16,h=.34+hash(i,1)*.3,w=.035,c=Math.cos(a+1),s=Math.sin(a+1);P.push(x-c*w,0,z-s*w,x+c*w,0,z+s*w,x*1.9,h,z*1.9);L.push(.55,.55,.55,.55,.55,.55,1.15,1.15,1.15)}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('color',new T.Float32BufferAttribute(L,3));g.setAttribute('normal',new T.Float32BufferAttribute(P.map((_,i)=>i%3==1?1:0),3));
    const n=this.gn=1500,mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});mat.onBeforeCompile=s=>{s.uniforms.t=this.time;s.vertexShader='uniform float t;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfloat wv=sin(t*2.+instanceMatrix[3].x*.4+instanceMatrix[3].z*.3)*.12*position.y;transformed.x+=wv;transformed.z+=wv*.6;')};
    const m=this.gm=new T.InstancedMesh(g,mat,n);m.frustumCulled=false;m.instanceColor=new T.InstancedBufferAttribute(new Float32Array(n*3),3);this.g.add(m);
    const fl=mergeGeometries([plain(new T.CylinderGeometry(.012,.012,.3,4).translate(0,.15,0),'#5a9a3a'),...[0,1,2,3,4].map(i=>plain(new T.SphereGeometry(.055,6,4).scale(1,.4,1).translate(.07,.31,0).rotateY(i*1.257),'#ffffff')),plain(new T.SphereGeometry(.04,6,4).translate(0,.32,0),'#ffd24a')]);
    const f=new T.InstancedMesh(fl,new T.MeshLambertMaterial({vertexColors:true}),1500),R=rnd(9),M=new T.Matrix4(),c=new T.Color(),p=PLACES.flowers;for(let i=0;i<1500;i++){let x,z;if(i<1100){const a=R()*6.28,r=Math.sqrt(R())*42;x=p.x+Math.cos(a)*r;z=p.z+Math.sin(a)*r}else do{const a=R()*6.28,r=35+R()*150;x=C.x+Math.cos(a)*r;z=C.z+Math.sin(a)*r}while(height(x,z)<.7);const s=1+R()*.9;M.makeRotationY(R()*6).scale(new T.Vector3(s,s,s)).setPosition(x,height(x,z),z);f.setMatrixAt(i,M);f.setColorAt(i,c.set(['#ff7fa8','#ffffff','#ffd84d','#b58cff','#ff8b5a'][R()*5|0]))}f.computeBoundingSphere();this.g.add(f);
    this.gp=Array.from({length:n},(_,i)=>[hash(i,1)*54,hash(i,2)*54,1e9,1e9])}
  update(t,p,cam){this.time.value=t;const m=this.gm,W=54,c=this.colors;let ch=false;for(let i=0;i<this.gn;i++){const g=this.gp[i],x=p.x+((g[0]-p.x)%W+W*1.5)%W-W/2,z=p.z+((g[1]-p.z)%W+W*1.5)%W-W/2;if(Math.abs(x-g[2])<.01&&Math.abs(z-g[3])<.01)continue;g[2]=x;g[3]=z;ch=true;const y=height(x,z),s=!wild(x,z)||y<.7||y>50?0:.8+hash(i,4)*.9;MM.makeScale(s,s,s).setPosition(x,y-.03,z);m.setMatrixAt(i,MM);const k=(Math.round((z-Z0)/S)*(N+1)+Math.round((x-X0)/S))*3;if(c[k]!==undefined)m.instanceColor.setXYZ(i,c[k]*1.7,c[k+1]*1.65,c[k+2]*1.4)}
    if(ch){m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true}
    for(const o of this.cells){const b=o.boundingSphere;o.visible=b.center.distanceTo(cam)-b.radius<235}
    for(const h of this.chests)h.lid.rotation.x+=((h.open?-1.9:0)-h.lid.rotation.x)*.1}
  mapImage(){const c=document.createElement('canvas');c.width=c.height=N+1;const x=c.getContext('2d'),d=x.createImageData(N+1,N+1);for(let i=0;i<G.length;i++){const w=G[i]<WATER,o=i*3,k=1.2-.35*clamp((G[Math.min(G.length-1,i+1)]-G[i])*.5+.3,0,1);const v=w?[70,150,190]:[0,1,2].map(j=>255*Math.pow(this.colors[o+j],1/2.2)*k);d.data.set([...v,255],i*4)}x.putImageData(d,0,0);return{c,X0,Z0,S}}
}
const MM=new T.Matrix4();

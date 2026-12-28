// 庭と畑。家の北の畑、車庫、藤棚、果樹、裏の林などの並びは、現地の写真を家の寸法に重ねて割り出しました。
// 門まわり、キウイのアーチ、土間、砂利、照明の位置と、野菜の種類は推測です。
// 座標は間取り図と同じで x が東、y が北、z が高さ(m)。形はすべてここで作ります。
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {patch} from './life-light.js';
export const FIELD={x0:-4.6,x1:9.9,y0:11.7,y1:20.9,path:3.1};               // 畑と、真ん中の防草シートの通路
export const GARAGE={x0:13.2,x1:18.2,y0:14.8,y1:21.4};
const PI=Math.PI, SUN=new T.Vector3(.4,.75,.45).normalize(), UP=new T.Vector3(0,1,0), V=(x,y,z=0)=>new T.Vector3(x,z,-y);
const random=s=>()=>(s=(s*16807)%2147483647)/2147483647;
const lerp=(a,b,t)=>a+(b-a)*t, smooth=T.MathUtils.smoothstep;
// 地面の高さ: y=23 から北は林の斜面
export const ground=(x,y)=>y<23?0:7*smooth(y,23,40)+.25*Math.sin(x*.5)*smooth(y,23,27);

// 色と影を頂点に焼きこんで、1つの形にまとめる
class Kit{
  constructor(){this.list=[];this.solid=[]}
  add(g,color,m,hard){
    if(g.index)g=g.toNonIndexed(); else g=g.clone(); if(m)g.applyMatrix4(m);
    const n=g.attributes.normal,c=new T.Color(color),C=new Float32Array(n.count*3),v=new T.Vector3();
    for(let i=0;i<n.count;i++){v.fromBufferAttribute(n,i);const l=.5+.62*Math.max(0,v.dot(SUN))+.1*v.y;C[i*3]=c.r*l;C[i*3+1]=c.g*l;C[i*3+2]=c.b*l}
    const o=new T.BufferGeometry();o.setAttribute('position',g.attributes.position);o.setAttribute('color',new T.BufferAttribute(C,3));this.list.push(o);
    if(hard)this.block(g);
  }
  block(g){const p=g.attributes.position,o=new T.BufferGeometry();o.setAttribute('position',p);o.setIndex([...Array(p.count).keys()]);this.solid.push(o)}
  // x0..x1, y0..y1, z0..z1 の箱
  box(x0,x1,y0,y1,z0,z1,color,hard){this.add(new T.BoxGeometry(x1-x0,z1-z0,y1-y0).translate((x0+x1)/2,(z0+z1)/2,-(y0+y1)/2),color,null,hard)}
  // 2点を結ぶ棒。w があれば角材
  bar(a,b,r,color,w){const d=b.clone().sub(a),L=d.length();this.add(w?new T.BoxGeometry(w,L,r*2):new T.CylinderGeometry(r,r,L,8,1),color,new T.Matrix4().compose(a.clone().add(b).multiplyScalar(.5),new T.Quaternion().setFromUnitVectors(UP,d.normalize()),new T.Vector3(1,1,1)))}
  tube(pts,r,color,n=20){this.add(new T.TubeGeometry(new T.CatmullRomCurve3(pts),n,r,6),color)}
  wall(x0,y0,x1,y1,h){const g=new T.BoxGeometry(Math.hypot(x1-x0,y1-y0),h,.1).rotateY(Math.atan2(y1-y0,x1-x0)).translate((x0+x1)/2,h/2,-(y0+y1)/2);this.block(g.toNonIndexed())}
  mesh(){return new T.Mesh(mergeGeometries(this.list),patch(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})))}
}
// 葉のかたまり。1種類の形を、大きさと色を変えて何度も使う
class Leaves{
  constructor(n,size,seed){const R=random(seed),P=[],C=[],o=new T.Vector3(),d=new T.Vector3(),e=new T.Vector3();
    for(let i=0;i<n;i++){o.set(R()-.5,R()-.5,R()-.5).normalize();const l=.32+.68*smooth(o.dot(SUN)*.55+o.y*.3+R()*.35,-.6,.95);o.multiplyScalar(.62+R()*.42);d.set(R()-.5,R()-.5,R()-.5).normalize();e.set(R()-.5,R()-.5,R()-.5).cross(d).normalize();const s=size*(.7+R()*.6),v=[[d,-s],[e,s*.5],[d,s],[e,-s*.5]].map(([a,k])=>o.clone().addScaledVector(a,k));for(const k of[0,1,2,0,2,3]){P.push(...v[k].toArray());C.push(l,l,l)}}
    this.g=new T.BufferGeometry();this.g.setAttribute('position',new T.Float32BufferAttribute(P,3));this.g.setAttribute('color',new T.Float32BufferAttribute(C,3));this.at=[]}
  put(x,y,z,r,color,h=r){this.at.push([x,y,z,r,h,color])}
  mesh(){const k=new T.InstancedMesh(this.g,patch(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})),this.at.length),M=new T.Matrix4(),Q=new T.Quaternion(),c=new T.Color();
    this.at.forEach(([x,y,z,r,h,color],i)=>{k.setMatrixAt(i,M.compose(V(x,y,z),Q.setFromAxisAngle(UP,i*2.4),new T.Vector3(r,h,r)));k.setColorAt(i,c.set(color))});k.frustumCulled=false;return k}
}

export function garden(){
  const root=new T.Group(), kit=new Kit(), R=random(11), big=new Leaves(170,.2,5), small=new Leaves(46,.3,9), fine=new Leaves(330,.12,3), fruit=[], shadows=[];
  const steel='#a9adad', dark='#3b3029', timber='#5a4334', grey='#6c7073', autumn='#5b4030', mocha='#6a5140';
  const tint=(a,b)=>'#'+new T.Color(a).lerp(new T.Color(b),R()).getHexString();
  // 影は日の反対側(西と北)へずらして地面に置く
  const shade=(x0,x1,y0,y1,h=0,o=.3)=>shadows.push([x0,x1,y0,y1,h,o]);
  const post=(x,y,h,r=.03,c=steel)=>kit.bar(V(x,y,ground(x,y)),V(x,y,ground(x,y)+h),r,c);

  // ---- 地面。畑の土はうねの形に波うたせる
  const flat=(x0,x1,y0,y1,z,color,noise=.08,step=.5)=>{const nx=Math.max(1,Math.round((x1-x0)/step)),ny=Math.max(1,Math.round((y1-y0)/step)),g=new T.PlaneGeometry(x1-x0,y1-y0,nx,ny).rotateX(-PI/2).translate((x0+x1)/2,z,-(y0+y1)/2),n=g.attributes.position.count,C=new Float32Array(n*3),c=new T.Color(color);for(let i=0;i<n;i++){const l=1-noise+R()*noise*2;C.set([c.r*l,c.g*l,c.b*l],i*3)}g.setAttribute('color',new T.BufferAttribute(C,3));return g.toNonIndexed()};
  const lay=[];
  const F=FIELD;
  for(const[a,b]of[[F.x0,F.path-.65],[F.path+.65,F.x1]]){
    const nx=Math.round((b-a)/.1),ny=Math.round((F.y1-F.y0)/.075),g=new T.PlaneGeometry(b-a,F.y1-F.y0,nx,ny).rotateX(-PI/2).translate((a+b)/2,0,-(F.y0+F.y1)/2),p=g.attributes.position;
    for(let i=0;i<p.count;i++){const x=p.getX(i),y=-p.getZ(i),edge=smooth(Math.min(x-a,b-x,y-F.y0,F.y1-y),0,.25);p.setY(i,.03+edge*(.09+.075*Math.sin((y-F.y0)*2*PI/.9)+(R()-.5)*.05))}
    g.computeVertexNormals();const n=g.attributes.normal,C=new Float32Array(p.count*3),c=new T.Color('#50362a'),v=new T.Vector3();for(let i=0;i<p.count;i++){v.fromBufferAttribute(n,i);const l=.3+.8*Math.max(0,v.dot(SUN))+R()*.14;C.set([c.r*l,c.g*l,c.b*l],i*3)}
    g.setAttribute('color',new T.BufferAttribute(C,3));g.deleteAttribute('normal');g.deleteAttribute('uv');lay.push(g.toNonIndexed());
  }
  const put=(...a)=>{const g=flat(...a);g.deleteAttribute('normal');g.deleteAttribute('uv');lay.push(g)};
  put(F.path-.65,F.path+.65,F.y0-.5,F.y1+.4,.05,'#3a3d40',.1,.25);                  // 防草シート
  put(10.3,11.4,11,21.4,.03,'#7d7350',.14,.3);                                       // 畑と棚の間の、踏まれた草の道
  put(12.9,18.5,12.1,14.6,.05,'#a9a69e',.03,.4);                                     // 土間コンクリート 5.6 x 2.5m
  put(18.6,24,9.2,12,.04,'#9a978f',.22,.12);                                         // 化粧砂利 15㎡
  const soil=new T.Mesh(mergeGeometries(lay),patch(new T.MeshBasicMaterial({vertexColors:true,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})));
  // 芝。もとのモデルの芝には、北にあった生け垣の影が焼きこまれているので、縁をぼかした芝でおおう
  {const x0=-9.1,x1=18.9,y0=10.6,y1=23.6,g=new T.PlaneGeometry(x1-x0,y1-y0,56,26).rotateX(-PI/2).translate((x0+x1)/2,.012,-(y0+y1)/2),p=g.attributes.position,C=[],U=[];
    for(let i=0;i<p.count;i++){const x=p.getX(i),y=-p.getZ(i),l=.74+R()*.1;C.push(l,l,l,smooth(Math.min(x-x0,x1-x,y-y0,y1-y),0,1));U.push(x/2.5,y/2.5)}
    g.setAttribute('color',new T.Float32BufferAttribute(C,4));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));const map=new T.TextureLoader().load('tex/lawn.jpg');map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    const m=new T.Mesh(g,patch(new T.MeshBasicMaterial({map,vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})));m.renderOrder=-1;root.add(m)}
  // 北の斜面
  {const g=new T.PlaneGeometry(70,24,70,24).rotateX(-PI/2).translate(6,0,-35),p=g.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,ground(p.getX(i),-p.getZ(i))+.02);g.computeVertexNormals();kit.add(g,'#4d5a2c')}

  // ---- 野菜。うねに沿って並べる(種類は飾り)
  const row=i=>F.y0+.225+.9*i, W=[F.x0+.5,F.path-1.05], E=[F.path+1.05,F.x1-.5];
  const line=(r,[a,b],gap,f)=>{for(let x=a;x<=b;x+=gap)f(x+(R()-.5)*.06,row(r)+(R()-.5)*.05)};
  for(const r of[1,2])line(r,W,.48,(x,y)=>{small.put(x,y,.24,.2,tint('#7fa05a','#a3bd72'),.13);fruit.push([x,y,.26,.1,'#a9c578'])});  // キャベツ
  for(const r of[4,5])line(r,W,.3,(x,y)=>small.put(x,y,.27,.13,tint('#4c7a34','#6d9a45'),.17));                                          // 大根
  for(const r of[7,8])line(r,W,.36,(x,y)=>small.put(x,y,.24,.15,tint('#6b8f3c','#8c4f4a'),.12));                                        // レタス
  for(const r of[1,2])line(r,E,.16,(x,y)=>{for(let k=0;k<3;k++)kit.bar(V(x,y,.15),V(x+(R()-.5)*.14,y+(R()-.5)*.14,.5+R()*.12),.008,k?'#5e8f4c':'#86ad6a')});  // ねぎ
  for(const r of[4,5])line(r,E,.42,(x,y)=>small.put(x,y,.29,.2,tint('#4a7436','#5f8c42'),.17));                                         // ブロッコリー
  line(7,E,.6,(x,y)=>{kit.bar(V(x,y,.1),V(x,y+.45,1.75),.012,'#8f9a72');for(let k=0;k<4;k++)small.put(x,y+.05+k*.1,.35+k*.36,.17,tint('#527d38','#79a04c'),.22)});  // 支柱のえんどう
  line(8,E,.6,(x,y)=>kit.bar(V(x,y,.1),V(x,y-.45,1.75),.012,'#8f9a72')); kit.bar(V(E[0],row(7)+.45,1.72),V(E[1],row(7)+.45,1.72),.012,'#8f9a72');

  // ---- キウイのアーチ13基。1基に2株
  for(let i=0;i<13;i++){const y=F.y0+.25+i*.72,q=[];for(let k=0;k<=14;k++){const a=PI*k/14;q.push(V(F.path+Math.cos(a)*.68,y,1.55+Math.sin(a)*.62))}
    kit.tube([V(F.path+.68,y,0),V(F.path+.68,y,.8),...q,V(F.path-.68,y,.8),V(F.path-.68,y,0)],.014,'#3f4a3c',36);
    for(const s of[-1,1]){kit.tube([V(F.path+s*.74,y,0),V(F.path+s*.7,y+.05,.7),V(F.path+s*.7,y-.04,1.5)],.016,'#6b513a',8);
      for(let k=0;k<7;k++){const t=k/6,a=t*1.75;const px=k<2?s*.7:s*Math.cos(a-.25)*.7,pz=k<2?.55+k*.5:1.5+Math.sin(a-.25)*.66;small.put(F.path+px,y+(R()-.5)*.35,pz,.2+R()*.07,tint('#54782f','#86a344'),.17)}}}
  for(const s of[-1,1])for(const z of[.7,1.55])kit.bar(V(F.path+s*.68,F.y0+.25,z),V(F.path+s*.68,F.y0+8.89,z),.008,'#3f4a3c');

  // ---- 木の手すり: 畑の南11m、北と東39m
  const rail=(x0,y0,x1,y1)=>{const L=Math.hypot(x1-x0,y1-y0),n=Math.round(L/1.8),P=t=>[lerp(x0,x1,t),lerp(y0,y1,t)];for(let i=0;i<=n;i++){const[x,y]=P(i/n);kit.box(x-.045,x+.045,y-.045,y+.045,0,.92,timber)}for(const z of[.45,.86])kit.bar(V(x0,y0,z),V(x1,y1,z),.055,timber,.04);kit.wall(x0,y0,x1,y1,1)};
  rail(-1,11.1,F.path-.9,11.1); rail(F.path+.9,11.1,9.4,11.1); rail(-8.6,22.2,12.6,22.2); rail(12.6,22.2,23.4,22.2); rail(23.4,22.2,23.4,15.2);
  // ---- メッシュフェンス(アーバングレー)。西に8枚、車庫の裏に8枚
  const net=(x0,y0,x1,y1,n)=>{const P=t=>[lerp(x0,x1,t),lerp(y0,y1,t)];for(let i=0;i<=n;i++){const[x,y]=P(i/n);post(x,y,1.55,.028,grey)}for(let z=.08;z<1.5;z+=.1)kit.bar(V(x0,y0,z),V(x1,y1,z),z<.1||z>1.4?.011:.004,grey);const L=Math.hypot(x1-x0,y1-y0);for(let i=0;i<=L/.1;i++){const[x,y]=P(i*.1/L);kit.bar(V(x,y,.06),V(x,y,1.5),.003,grey)}kit.wall(x0,y0,x1,y1,1.5)};
  net(-9.2,6.6,-9.2,22.6,8); net(7.4,22.7,23.4,22.7,8);

  // ---- コンポスト(ブロック3室)と、そばの柿
  {const x=-8.2,y=18.6,w=1.05,h=.8,c='#a6a5a0';kit.box(x,x+.12,y,y+3*w+.12,0,h,c,true);for(let i=0;i<4;i++)kit.box(x,x+1.15,y+i*w,y+i*w+.12,0,h,c,true);for(let i=0;i<3;i++){kit.box(x+.12,x+1.1,y+i*w+.12,y+(i+1)*w,0,.3+i*.1,i?'#6a4a2c':'#4c3826');for(let k=0;k<4;k++)small.put(x+.35+R()*.5,y+(i+.3+R()*.5)*w,.34+i*.1,.13,tint('#8d5b2a','#a98a3a'),.05)}shade(x,x+1.1,y,y+3.2,.5)}

  // ---- 車庫(約33㎡、えび茶の波板屋根、南がシャッター)
  {const G=GARAGE,c='#d8d2bf',r='#6d4a48';kit.box(G.x0,G.x1,G.y0,G.y1,0,2.35,c,true);
    for(let y=G.y0+.15;y<G.y1;y+=.3)for(const x of[G.x0-.012,G.x1+.0])kit.box(x,x+.012,y,y+.03,.05,2.3,'#b5af9d');
    kit.box(G.x0+.35,G.x1-.35,G.y0-.03,G.y0,.02,2.1,'#cbc6b6');for(let z=.12;z<2.1;z+=.1)kit.box(G.x0+.35,G.x1-.35,G.y0-.042,G.y0-.03,z,z+.018,'#a29d8d');
    const n=26;for(let i=0;i<n;i++){const x=lerp(G.x0-.25,G.x1+.25,(i+.5)/n);kit.bar(V(x,G.y0-.45,2.62),V(x,G.y1+.25,2.4),.03,r,.13)}
    kit.bar(V((G.x0+G.x1)/2,G.y0-.45,2.58),V((G.x0+G.x1)/2,G.y1+.25,2.36),.025,'#5b3d3c',G.x1-G.x0+.5);kit.box(G.x0-.25,G.x1+.25,G.y0-.5,G.y0-.42,2.45,2.68,'#54393a');shade(G.x0-.25,G.x1+.25,G.y0,G.y1,2.4,.42)}

  // ---- 藤棚と、その北のブルーベリー(青いネット)
  {const x0=11.6,x1=12.8;for(const y of[12.6,14.4,16.2])for(const x of[x0,x1])post(x,y,2.05);for(const x of[x0,x1])kit.bar(V(x,12.4,2.05),V(x,16.4,2.05),.024,steel);for(let y=12.6;y<=16.3;y+=.6)kit.bar(V(x0-.3,y,2.09),V(x1+.2,y,2.09),.016,steel);
    for(const[y,s]of[[13.2,1],[15.4,-1]])for(let k=0;k<3;k++)kit.tube([V(12.2+k*.05,y,0),V(12.1-k*.12,y+s*.2,.6),V(12.35-k*.1,y-s*.15,1.3),V(12.2+(k-1)*.45,y+s*(k-1)*.6,2.1)],.045-.008*k,'#6a5844',14);
    for(let i=0;i<54;i++)small.put(lerp(x0-.4,x1+.3,R()),lerp(12.3,16.6,R()),2.12+R()*.22,.26+R()*.14,tint('#7ea13e','#b2bf55'),.16);shade(x0-.4,x1+.3,12.3,16.5,2,.3);
    for(const y of[17,18.6,20.2,21.4])for(const x of[x0,x1])post(x,y,1.45);for(const x of[x0,x1])kit.bar(V(x,17,1.45),V(x,21.4,1.45),.022,steel);for(const y of[17,21.4])kit.bar(V(x0,y,1.45),V(x1,y,1.45),.022,steel);
    for(let i=0;i<6;i++){const y=17.4+i*.72,x=12.2+(i%2?.18:-.18);for(let k=0;k<5;k++)kit.bar(V(x,y,0),V(x+(R()-.5)*.6,y+(R()-.5)*.6,.9+R()*.35),.009,'#6e4a3a');for(let k=0;k<7;k++)small.put(x+(R()-.5)*.6,y+(R()-.5)*.55,.6+R()*.65,.17,tint('#a8352c','#5d7a3a'),.16);for(let k=0;k<9;k++)fruit.push([x+(R()-.5)*.7,y+(R()-.5)*.6,.6+R()*.6,.017,'#2f3f78'])}}
  // ---- 枕木の階段
  for(let i=0;i<4;i++)kit.box(10.4,11.4,12.6+i*.42,12.86+i*.42,0,.07+i*.035,'#4a3428');

  // ---- 木
  const tree=(x,y,h,r,a,b,o={})=>{const z=ground(x,y),n=o.n??9,t=h*(o.trunk??.45);kit.add(new T.CylinderGeometry(h*.012+.02,h*.022+.035,t+h*.2,7).translate(0,(t+h*.2)/2,0),o.bark??'#584637',new T.Matrix4().setPosition(V(x,y,z)));
    for(let i=0;i<n;i++){const q=i*2.4+R(),u=(i+.5)/n,d=o.cone?r*(1-u)*.75:r*.62*Math.sqrt(1-(u*2-1)**2*.8),cx=x+Math.cos(q)*d,cy=y+Math.sin(q)*d,cz=z+t+(h-t)*(o.cone?u*.95:.12+u*.76);if(i%3==0&&!o.cone)kit.bar(V(x,y,z+t*.85),V(cx,cy,cz),h*.007+.008,o.bark??'#584637');(y<23?fine:big).put(cx,cy,cz,r*(o.cone?.72*(1.15-u):.56)*(.85+R()*.3),tint(a,b),r*(o.cone?.55:.44))}
    if(y<23)shade(x-r*.8,x+r*.8,y-r*.8,y+r*.8,t,.24)};
  const ripe=(x,y,z,r,n,s,color)=>{for(let i=0;i<n;i++){const q=R()*2*PI,u=R()*2-1,k=Math.sqrt(1-u*u);fruit.push([x+Math.cos(q)*r*k,y+Math.sin(q)*r*k,z+u*r*.7,s,color])}};
  tree(-6.4,20.6,2.6,1,'#6f7a3a','#a98b3a',{n:6});
  tree(6.6,22.0,4.2,1.7,'#9a8436','#7e8e3c'); ripe(6.6,22.0,3,1.5,46,.045,'#e0701f');         // 柿
  tree(20.6,20.2,4.8,2.1,'#7c8a3c','#a8903e'); tree(21.3,16.6,2.6,1.2,'#40632f','#547a38'); ripe(21.3,16.6,1.85,1.12,40,.04,'#eb9a1e');   // 栗、みかん
  tree(26.5,18,4,1.9,'#b23a22','#d0602c');                                                     // 紅葉
  // 南東の、段に刈りこんだ松と丸い刈りこみ
  const pine=(x,y,h)=>{const q=[V(x,y,0),V(x+.18,y+.05,h*.35),V(x-.12,y-.05,h*.65),V(x+.05,y,h)];kit.tube(q,.06,'#5a4636',14);for(const[dx,dy,z,r]of[[.62,.1,.45,.5],[-.58,.25,.62,.52],[.3,-.5,.78,.45],[-.15,.1,1,.55]]){kit.bar(V(x,y,h*z-.12),V(x+dx,y+dy,h*z),.028,'#5a4636');for(let k=0;k<3;k++)small.put(x+dx+Math.cos(k*2.1)*r*.4,y+dy+Math.sin(k*2.1)*r*.4,h*z+.05,r*.66,tint('#2f5130','#446a36'),r*.32)}shade(x-.9,x+.9,y-.8,y+.8,1,.24)};
  pine(14.9,-4.4,2.3); pine(17.8,-6.2,2.6); pine(20.4,-4.6,2.2);
  for(const[x,y,r]of[[14.2,-1.2,.62],[16.4,-1.9,.5],[19,-2.6,.7],[13.9,10.6,.5]])for(let k=0;k<4;k++)small.put(x+Math.cos(k*1.6)*r*.3,y+Math.sin(k*1.6)*r*.3,r*.55,r*.72,tint('#7a4a34','#5d6b38'),r*.6);

  // ---- 北の林
  for(let i=0;i<46;i++){const x=-24+((i*7.3)%60),y=25+R()*12,c=R();tree(x,y,6+R()*5,2+R()*1.1,...(c<.45?['#2c4a29','#3c5a2e']:c<.75?['#4a6a30','#6b7a34']:c<.9?['#a8842c','#8f7a34']:['#94502c','#a86a34']),{n:c<.45?9:8,cone:c<.3,trunk:.3})}
  for(let i=0;i<70;i++){const x=-24+R()*60,y=23.6+R()*4;big.put(x,y,ground(x,y)+.35,.7+R()*.5,tint('#435c2a','#76803a'),.6)}

  // ---- 門まわり。砂利の車路の東の端に、4mの門扉、タイルの壁、宅配ボックス、目隠しフェンス24m
  {const x=23.8,h=1.8;for(const[y0,y1]of[[2.4,4.4],[8.7,10.7]]){kit.box(x-.09,x+.09,y0,y1,0,1.6,'#a7a8a6',true);for(let z=.3;z<1.6;z+=.3)kit.box(x-.095,x+.095,y0,y1,z,z+.006,'#83847f');for(let y=y0+.6;y<y1-.1;y+=.6)kit.box(x-.095,x+.095,y,y+.006,0,1.6,'#83847f');shade(x-.1,x+.1,y0,y1,1.6)}
    kit.wall(x,4.5,x,8.6,h);for(const y of[4.5,8.6])kit.box(x-.05,x+.05,y-.05,y+.05,0,h+.1,autumn);for(const[a,b]of[[4.55,6.53],[6.57,8.55]]){for(const z of[.1,1.7])kit.box(x-.025,x+.025,a,b,z,z+.05,autumn);for(let y=a;y<=b;y+=.11)kit.box(x-.01,x+.01,y,y+.022,.1,h,autumn)}
    kit.box(x-.45,x-.09,9.3,9.75,.5,1.35,mocha,true);kit.box(x-.46,x-.45,9.34,9.71,.56,.98,'#7d6451');
    for(let i=0;i<5;i++)kit.box(x-.3,x-.23,1.2+i*.22,1.27+i*.22,0,1.5+(i%2)*.3,mocha);
    const blind=(y0,n)=>{for(let i=0;i<=n;i++)kit.box(x-.03,x+.03,y0+i*2-.03,y0+i*2+.03,0,1.22,autumn);for(let z=.12;z<1.15;z+=.11)kit.box(x-.012,x+.012,y0,y0+n*2,z,z+.085,'#6e4c36');kit.wall(x,y0,x,y0+n*2,1.2)};blind(-9.7,6);blind(10.8,6)}
  // ---- 照明。ポールライト3基とスポットライト2基
  const glow=[];for(const[x,y]of[[17.4,3.4],[20.8,9.1],[10.1,11.3]]){post(x,y,.95,.03,dark);kit.add(new T.CylinderGeometry(.06,.06,.03,14).translate(0,1.14,0),dark,new T.Matrix4().setPosition(V(x,y)));glow.push(new T.CylinderGeometry(.045,.045,.17,14).translate(x,1.04,-y))}
  for(const[x,y]of[[14.9,-3.6],[13.2,-1.9]]){kit.bar(V(x,y,0),V(x,y,.2),.012,dark);kit.bar(V(x,y,.2),V(x+.05,y-.1,.3),.035,dark)}

  root.add(soil,kit.mesh(),big.mesh(),small.mesh(),fine.mesh(),new T.Mesh(mergeGeometries(glow),patch(new T.MeshBasicMaterial({color:0xfff0cf,toneMapped:false}),'glow')));
  {const g=new T.IcosahedronGeometry(1,1),k=new T.InstancedMesh(g,patch(new T.MeshStandardMaterial({roughness:.5}),'smooth'),fruit.length),M=new T.Matrix4(),q=new T.Quaternion(),c=new T.Color();fruit.forEach(([x,y,z,r,color],i)=>{k.setMatrixAt(i,M.compose(V(x,y,z),q,new T.Vector3(r,r,r)));k.setColorAt(i,c.set(color))});k.frustumCulled=false;root.add(k)}
  {const P=[],I=[],A=[];for(const[x0,x1,y0,y1,h,o]of shadows){const dx=-h*SUN.x/SUN.y,dy=h*SUN.z/SUN.y,s=.35,n=P.length/3,ring=(e,a)=>{for(const[x,y]of[[x0+Math.min(dx,0)-e,y0-e],[x1+Math.min(0,dx*.2)+e,y0-e],[x1+Math.min(0,dx*.2)+e,y1+dy+e],[x0+Math.min(dx,0)-e,y1+dy+e]]){P.push(x,.075,-y);A.push(0,0,0,a)}};ring(-Math.min(s,(x1-x0)/3),o);ring(s,0);I.push(n,n+1,n+2,n,n+2,n+3);for(let k=0;k<4;k++){const a=n+k,b=n+(k+1)%4;I.push(a,a+4,b+4,a,b+4,b)}}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('color',new T.Float32BufferAttribute(A,4));g.setIndex(I);const m=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4}));m.renderOrder=2;root.add(m)}
  root.userData.solid=kit.solid;                                                               // 歩くときにぶつかる形
  return root;
}

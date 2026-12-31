// The outdoor court, the friend, the player's hands and the ball.
import * as T from 'three';
import {BALL,POST,BOUNCE,at} from './sim.js';
const PI=Math.PI,sin=Math.sin,cos=Math.cos,abs=Math.abs;
export const lerp=(a,b,k)=>a+(b-a)*k, clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const ramp=new T.DataTexture(new Uint8Array([135,200,255,255]),4,1,T.RedFormat);ramp.minFilter=ramp.magFilter=T.NearestFilter;ramp.needsUpdate=true;
const mats={},mat=c=>mats[c]??=new T.MeshToonMaterial({color:c,gradientMap:ramp});
const mesh=(g,c,p,x=0,y=0,z=0,shadow=1)=>{const m=new T.Mesh(g,typeof c=='string'?mat(c):c);m.position.set(x,y,z);m.castShadow=!!shadow;p.add(m);return m};
const box=(w,h,d,c,p,x,y,z,s)=>mesh(new T.BoxGeometry(w,h,d),c,p,x,y,z,s);
const ball=(r,c,p,x,y,z,sx=1,sy=1,sz=1,s)=>{const m=mesh(new T.SphereGeometry(r,18,14),c,p,x,y,z,s);m.scale.set(sx,sy,sz);return m};
const cap=(r,l,c,p,x,y,z,s)=>mesh(new T.CapsuleGeometry(r,l,5,12),c,p,x,y,z,s);
const canvas=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'));const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t};

export function makeStage(cv){
  const R=new T.WebGLRenderer({canvas:cv,antialias:true});R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;
  const S=new T.Scene(),cam=new T.PerspectiveCamera(60,1,.1,140);S.fog=new T.Fog('#c4e4ef',35,110);
  S.background=canvas(4,256,g=>{const l=g.createLinearGradient(0,0,0,256);l.addColorStop(0,'#3d9bd8');l.addColorStop(.62,'#c9e9f3');l.addColorStop(1,'#eaf3e4');g.fillStyle=l;g.fillRect(0,0,4,256)});
  S.add(new T.HemisphereLight('#dff2ff','#b98a62',1.5));
  const sun=new T.DirectionalLight('#fff1d2',2.5);sun.position.set(-7,13,1);sun.target.position.set(0,0,-7);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
  Object.assign(sun.shadow.camera,{left:-9,right:9,top:11,bottom:-11,near:1,far:34});sun.shadow.bias=-.001;sun.shadow.normalBias=.03;S.add(sun,sun.target);
  // painted court: 14 x 24 m, z from 4 to -20
  const court=canvas(896,1536,g=>{const k=64,X=x=>(x+7)*k,Z=z=>(4-z)*k;
    g.fillStyle='#d8683c';g.fillRect(0,0,896,1536);g.fillStyle='#2b74b8';g.fillRect(X(-2.45),Z(-10.6),4.9*k,6*k);g.beginPath();g.arc(X(0),Z(-10.6),1.8*k,0,7);g.fill();
    g.beginPath();g.arc(X(0),Z(-3.2),1.8*k,0,7);g.fill();
    g.strokeStyle='#fdf6e6';g.lineWidth=6;g.strokeRect(X(-6.6),Z(3.6),13.2*k,20.2*k);g.strokeRect(X(-2.45),Z(-10.6),4.9*k,6*k);
    g.beginPath();g.arc(X(0),Z(-10.6),1.8*k,0,7);g.stroke();g.beginPath();g.arc(X(0),Z(-3.2),1.8*k,0,7);g.stroke();g.beginPath();g.moveTo(X(-6.6),Z(-3.2));g.lineTo(X(6.6),Z(-3.2));g.stroke();
    g.beginPath();g.arc(X(0),Z(-15.2),5.9*k,PI,0,true);g.stroke();
    for(let i=0;i<5200;i++){g.fillStyle=i%2?'rgba(255,255,255,.05)':'rgba(40,10,0,.06)';g.fillRect(Math.random()*896,Math.random()*1536,2+Math.random()*3,2)}});
  const flat=(w,h,m,x,y,z)=>{const o=new T.Mesh(new T.PlaneGeometry(w,h),m);o.rotation.x=-PI/2;o.position.set(x,y,z);o.receiveShadow=true;S.add(o);return o};
  flat(220,200,new T.MeshLambertMaterial({color:'#8fbf62'}),0,-.03,-60);flat(14,24,new T.MeshLambertMaterial({map:court}),0,0,-8);
  // fence
  const net=canvas(64,64,g=>{g.strokeStyle='#e8f1ee';g.lineWidth=5;g.beginPath();g.moveTo(0,0);g.lineTo(64,64);g.moveTo(64,0);g.lineTo(0,64);g.stroke()});net.wrapS=net.wrapT=T.RepeatWrapping;
  const fence=(len,x,z,ry)=>{const t=net.clone();t.repeat.set(len*2.6,8);const m=new T.Mesh(new T.PlaneGeometry(len,3),new T.MeshBasicMaterial({map:t,transparent:true,opacity:.6,side:2,depthWrite:false}));m.position.set(x,1.5,z);m.rotation.y=ry;S.add(m);
    for(let i=0;i<=len;i+=3.5){const u=i-len/2;mesh(new T.CylinderGeometry(.05,.05,3.1,8),'#3f8f6d',S,x+cos(ry)*u,1.5,z-sin(ry)*u,0)}
    for(const y of[.06,3])box(len,.07,.07,'#3f8f6d',S,x,y,z,0).rotation.y=ry};
  fence(14,0,-20,0);fence(24.5,-7,-7.75,PI/2);fence(24.5,7,-7.75,PI/2);
  // hoop
  mesh(new T.CylinderGeometry(.11,.14,3.6,12),'#4b5f74',S,0,1.8,-17.6);box(.12,.12,1.3,'#4b5f74',S,0,3.4,-17,0);box(1.9,1.2,.07,'#fdfaf0',S,0,3.6,-16.4);
  for(const[w,h,x,y]of[[.7,.05,0,3.72],[.7,.05,0,3.28],[.05,.48,-.33,3.5],[.05,.48,.33,3.5]])box(w,h,.02,'#d8412f',S,x,y,-16.35,0);
  const rim=mesh(new T.TorusGeometry(.25,.025,8,24),'#ee5a24',S,0,3.2,-16.05);rim.rotation.x=PI/2;
  const hn=mesh(new T.CylinderGeometry(.25,.16,.42,14,4,true),new T.MeshBasicMaterial({color:'#fff',wireframe:true}),S,0,2.98,-16.05,0);
  // trees, bench, houses, hills
  const tree=(x,z,s,c)=>{mesh(new T.CylinderGeometry(.16*s,.24*s,2*s,8),'#7a5234',S,x,s,z,0);ball(1.35*s,c,S,x,2.9*s,z,1,.95,1,0);ball(.95*s,c,S,x+.9*s,2.4*s,z+.3,1,1,1,0);ball(.9*s,c,S,x-.85*s,2.5*s,z+.2,1,1,1,0)};
  [[-9.6,-12,1.3,'#4c9a4a'],[-10.5,-5,1.4,'#5fae52'],[9.8,-14,1.35,'#4c9a4a'],[10,-7,1.2,'#5fae52'],[-6,-24,1.2,'#5fae52'],[5.4,-24.5,1.35,'#4c9a4a'],[10.5,-24,1.5,'#3f8a45'],[-11.5,-23,1.6,'#3f8a45']].forEach(a=>tree(...a));
  box(1.9,.1,.45,'#c98a4b',S,-5.9,.46,-11.5);box(.1,.46,.4,'#4b5f74',S,-6.6,.23,-11.5);box(.1,.46,.4,'#4b5f74',S,-5.2,.23,-11.5);
  [[-3.2,-33,3.6,3,'#f3ead6','#b8513a'],[1.6,-35,4,3.6,'#e4eef2','#44617f'],[-15,-34,5,4,'#f6dfc2','#44617f'],[15,-35,5,3.6,'#f3ead6','#6d7f4c'],[8,-37,4,4.4,'#fff6e2','#b8513a']].forEach(([x,z,w,h,a,b])=>{box(w,h,3.4,a,S,x,h/2,z,0);const r=mesh(new T.CylinderGeometry(.01,w*.78,1.5,4,1),b,S,x,h+.75,z,0);r.rotation.y=PI/4;for(const s of[-1,1])box(.8,.8,.05,'#6fa9c9',S,x+s*w*.22,h*.6,z+1.72,0)});
  const hill=(z,c,h,f)=>{const s=new T.Shape();s.moveTo(-90,-2);for(let x=-90;x<=90;x+=3)s.lineTo(x,h*(.62+.24*sin(x*.07+f)+.14*sin(x*.19+f*3)));s.lineTo(90,-2);const m=new T.Mesh(new T.ShapeGeometry(s),new T.MeshBasicMaterial({color:c,fog:false}));m.position.z=z;S.add(m)};
  hill(-84,'#7fb0c9',21,1.2);hill(-74,'#6fa892',13,3.6);
  for(const[x,y,s]of[[-15,27,2.2],[13,31,2.8],[2,36,1.7]]){const c=new T.Group(),m=new T.MeshBasicMaterial({color:'#fff',fog:false});ball(s,m,c,0,0,0,1.5,.7,.6,0);ball(s*.8,m,c,s*1.4,-.2,0,1.3,.6,.6,0);ball(s*.75,m,c,-s*1.4,-.25,0,1.3,.6,.6,0);c.position.set(x,y,-88);S.add(c)}
  // the three posts
  const posts=[0,1,2].map(()=>{const g=new T.Group();mesh(new T.CylinderGeometry(POST,POST,2.3,22),'#ffd22e',g,0,1.15,0);for(const y of[.45,1.15,1.85])mesh(new T.CylinderGeometry(POST+.008,POST+.008,.24,22),'#17335c',g,0,y,0,0);mesh(new T.CylinderGeometry(POST+.16,POST+.2,.12,22),'#17335c',g,0,.06,0);ball(POST,'#ffd22e',g,0,2.3,0,1,.35,1);g.skins=[...new Set(g.children.map(m=>m.material))].map(m=>{const c=m.clone();c.transparent=true;g.children.forEach(o=>{if(o.material==m)o.material=c});return c});S.add(g);g.w=0;return g});
  // ball
  const skin=canvas(512,256,g=>{g.fillStyle='#ee7420';g.fillRect(0,0,512,256);for(let i=0;i<2500;i++){g.fillStyle='rgba(120,40,0,.16)';g.fillRect(Math.random()*512,Math.random()*256,2,2)}
    g.strokeStyle='#3a1c10';g.lineWidth=7;g.beginPath();g.moveTo(0,128);g.lineTo(512,128);for(const x of[0,256,512]){g.moveTo(x,0);g.lineTo(x,256)}g.stroke();for(const x of[128,384]){g.beginPath();g.ellipse(x,128,62,92,0,0,7);g.stroke()}});
  const B=new T.Mesh(new T.SphereGeometry(BALL,28,20),new T.MeshToonMaterial({map:skin,gradientMap:ramp}));B.castShadow=true;S.add(B);
  // trail
  const trail=[...Array(14)].map((_,i)=>{const m=new T.Mesh(new T.SphereGeometry(BALL*(1-i/16)*.8,10,8),new T.MeshBasicMaterial({color:'#fff',transparent:true,opacity:.34*(1-i/14),depthWrite:false}));m.visible=false;S.add(m);return m});
  // aim: dots, a ring where it bounces, a ring for the player's feet
  const dots=[...Array(26)].map(()=>{const m=new T.Mesh(new T.SphereGeometry(.045,8,6),new T.MeshBasicMaterial({color:'#fff'}));m.visible=false;S.add(m);return m});
  const ring=(a,b,c)=>{const m=new T.Mesh(new T.RingGeometry(a,b,36),new T.MeshBasicMaterial({color:c,transparent:true,depthWrite:false,side:2}));m.rotation.x=-PI/2;m.position.y=.015;m.visible=false;S.add(m);return m};
  const spot=ring(.24,.34,'#fff'),puff=ring(.2,.27,'#fff');
  // friend, facing the player (+z)
  const F=new T.Group(),hip=new T.Group();S.add(F);F.add(hip);hip.position.y=.66;const sk='#f0bd92',jr='#1fa37a',dk='#17335c';
  cap(.2,.3,jr,hip,0,.3,0).scale.z=.8;box(.42,.055,.33,'#fdfaf0',hip,0,.12,0,0);cap(.19,.05,dk,hip,0,.02,0).scale.z=.85;
  const num=mesh(new T.PlaneGeometry(.24,.24),new T.MeshBasicMaterial({transparent:true,map:canvas(64,64,g=>{g.fillStyle='#fdfaf0';g.font='900 58px sans-serif';g.textAlign='center';g.fillText('7',32,54)})}),hip,0,.34,.175,0);
  const H=new T.Group();H.position.y=.86;hip.add(H);ball(.27,sk,H,0,0,0,1,.96,.95);ball(.285,'#5b3018',H,0,.055,-.05,1.02,.95,.98);
  for(let i=0;i<7;i++){const a=(i/6-.5)*2.1,m=mesh(new T.ConeGeometry(.085,.2,8),'#5b3018',H,sin(a)*.22,.2,cos(a)*.17,0);m.rotation.set(2.3,0,-a*.5)}
  mesh(new T.TorusGeometry(.268,.032,8,28),'#e2412f',H,0,.115,-.012,0).rotation.x=PI/2-.1;
  for(const s of[-1,1]){ball(.036,'#22190f',H,s*.095,-.015,.245,.85,1.35,.6,0);ball(.012,'#fff',H,s*.095+.012,.012,.266,1,1,1,0);ball(.05,sk,H,s*.27,-.03,0,.6,1,1,0);ball(.04,'#ee9a7c',H,s*.16,-.09,.205,1,.65,.5,0)}
  const mouth=ball(.045,'#8c2f25',H,0,-.115,.232,1.2,.4,.5,0);
  const limb=(p,x,y,a,b,r,l1,l2,end)=>{const u=new T.Group(),f=new T.Group();u.position.set(x,y,0);p.add(u);cap(r,l1*.75,a,u,0,-l1/2,0);f.position.y=-l1;u.add(f);cap(r*.88,l2*.75,b,f,0,-l2/2,0);end(f,l2);return[u,f]};
  const arms=[1,-1].map(s=>limb(hip,s*.25,.47,jr,sk,.065,.23,.22,(f,l)=>ball(.08,sk,f,0,-l-.03,0))),legs=[1,-1].map(s=>limb(hip,s*.105,0,dk,sk,.088,.28,.26,(f,l)=>{ball(.11,'#fdfaf0',f,0,-l-.06,.05,.85,.62,1.4);box(.15,.04,.3,'#e2412f',f,0,-l-.115,.05,0)}));
  // the player's hands
  const P=new T.Group();S.add(P);const hand=s=>{const g=new T.Group(),h=new T.Group();g.add(h);ball(.115,sk,h,0,0,0,.55,1,1.05);
    for(let i=0;i<4;i++){const f=cap(.031,.12,sk,h,-s*.035,.1-.0*i,-.095+i*.062);f.rotation.set(-.5+.3*i,0,s*.35)}
    const t=cap(.034,.08,sk,h,-s*.06,.02,.115);t.rotation.set(.9,0,s*.5);
    const a=mesh(new T.CylinderGeometry(.06,.085,.7,12),sk,h,s*.12,-.34,.2);a.rotation.set(-.5,0,s*.32);const w=mesh(new T.CylinderGeometry(.075,.075,.09,14),'#e2412f',h,s*.055,-.16,.095);w.rotation.copy(a.rotation);P.add(g);return g};
  const hands=[hand(1),hand(-1)];

  const st={S,cam,R,B,F,P,posts,dots,spot,puff,trail,hands,twist:0,px:0,fx:0,run:0,reach:0,talk:0,squash:0,shake:0,hist:[]};
  st.size=()=>{const w=innerWidth,h=innerHeight,a=w/h;R.setPixelRatio(Math.min(devicePixelRatio||1,2));R.setSize(w,h,false);cam.aspect=a;cam.fov=clamp(2*Math.atan(.29/a)*180/PI,46,70);cam.updateProjectionMatrix()};
  st.setPosts=(p,now)=>posts.forEach((g,i)=>{g.to=p[i];if(now)g.position.set(p[i].x,0,p[i].z)});
  st.preview=(path,share)=>{dots.forEach((d,i)=>{const u=.16+.84*(i+1)/dots.length;d.visible=!!path&&u<=share&&!(path.hit&&u*path.total>path.hit.t);if(d.visible){const q=at(path,u*path.total);d.position.set(q.x,Math.max(.06,q.y-.1),q.z)}});spot.visible=!!path;if(path)spot.position.set(path.bx,.015,BOUNCE)};
  st.dust=(x,z)=>{puff.position.set(x,.016,z);puff.t=0;puff.visible=true};
  st.holdPos=()=>({x:P.position.x,y:P.position.y,z:P.position.z});
  // s: {dt, time, px, friendTo, lookX, holding, twist, friendArms, throwK}
  st.update=s=>{const{dt,time}=s,k=v=>1-Math.exp(-dt*v);
    st.px=lerp(st.px,s.px,k(14));st.twist=lerp(st.twist,s.twist,k(14));
    st.shake=Math.max(0,st.shake-dt*2.4);const q=st.shake*st.shake*.12;
    cam.position.set(st.px*.86+sin(time*71)*q,2.25+sin(time*57)*q,2.3);cam.lookAt(st.px*.8,.62,-9);
    // hands
    const push=s.throwK||0;P.position.set(st.px,1.13+sin(time*2.4)*.012+push*.22,-.35-push*.5);
    hands.forEach((h,i)=>{const d=i?-1:1,open=s.holding?.215:.3+push*.02;h.position.set(d*open,s.holding?0:.02,.04);h.children[0].rotation.set(-push*1.1,0,0)});
    // curving hands: one hand comes over the top, both roll with it
    P.rotation.z=-st.twist*.85*(1+push*.9);P.rotation.y=-st.twist*.25;
    // friend
    const dx=s.friendTo-st.fx,sp=clamp(dx*9,-5.2,5.2);st.fx+=abs(dx)<.01?dx:sp*dt;const mv=Math.min(1,abs(sp)/3)*(abs(dx)>.03);st.run+=dt*13*mv;st.mv=lerp(st.mv||0,mv,k(12));
    F.position.set(st.fx,0,-13);F.rotation.y=clamp(sp*.17,-.8,.8)*st.mv;
    const hop=abs(sin(time*4.2))*.05*(1-st.mv)+(s.cheer?abs(sin(time*11))*.24:0);F.position.y=hop;
    legs.forEach(([u,f],i)=>{const w=sin(st.run+i*PI);u.rotation.x=w*.95*st.mv-.16*(1-st.mv);u.rotation.z=(i?-1:1)*.13*(1-st.mv);f.rotation.x=(.35+.6*Math.max(0,-w))*st.mv+.24*(1-st.mv)});
    st.reach=lerp(st.reach,s.friendArms,k(12));
    arms.forEach(([u,f],i)=>{const d=i?-1:1,w=sin(st.run+PI+i*PI)*st.mv;let a=lerp(w*.8,-1.25,st.reach),z=lerp(d*.25,-d*.1,st.reach),b=lerp(-.9,-.45,st.reach);
      if(s.cheer){a=-2.8;z=d*.3;b=-.2}else if(s.point&&d==Math.sign(s.point)){a=-.1;z=d*1.5;b=-.05}
      u.rotation.x=lerp(u.rotation.x,a,k(16));u.rotation.z=lerp(u.rotation.z,z,k(16));f.rotation.x=lerp(f.rotation.x,b,k(16))});
    st.talk=Math.max(0,st.talk-dt);mouth.scale.set(1.2+.2*sin(time*20)*(st.talk>0),st.talk>0?.9+.5*sin(time*24):.4,.5);H.rotation.y=clamp((st.px-st.fx)*.08,-.4,.4);
    // posts
    posts.forEach((g,i)=>{if(g.to){g.position.x=lerp(g.position.x,g.to.x,k(5));g.position.z=lerp(g.position.z,g.to.z,k(5))}g.w=Math.max(0,g.w-dt*1.6);g.rotation.x=-sin(g.w*22)*g.w*.2});
    // a post in front of the friend turns see-through
    posts.forEach(g=>{const c=cam.position,x=c.x+(st.fx-c.x)*(c.z-g.position.z)/(c.z+13),o=lerp(g.skins[0].opacity,abs(x-g.position.x)<.5?.42:1,k(9));g.skins.forEach(m=>{m.opacity=o;m.depthWrite=o>.9})});
    // ball trail and dust
    if(s.flying){st.hist.unshift(B.position.clone());st.hist.length=Math.min(st.hist.length,29)}else st.hist.length=0;
    trail.forEach((m,i)=>{const h=st.hist[i*2+1];m.visible=!!h;if(h)m.position.copy(h)});
    if(puff.visible){puff.t+=dt*3;puff.scale.setScalar(1+puff.t*2.4);puff.material.opacity=Math.max(0,.9-puff.t);if(puff.t>.9)puff.visible=false}
    spot.scale.setScalar(1+.12*sin(time*8));
    R.render(S,cam)};
  st.toScreen=(x,y,z)=>{const v=new T.Vector3(x,y,z).project(cam);return[(v.x+1)/2*innerWidth,(1-v.y)/2*innerHeight]};
  st.size();return st}

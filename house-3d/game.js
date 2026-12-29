// 鬼ごっこ。遊び方は2つ: 鬼2人と逃げる8人、または鬼16人と自分1人。鬼の速さは逃げる人の70%。60秒逃げきれば勝ち。
// 人の形と歩ける場所は暮らしモード (life.js) のものを使う。
import * as T from 'three';
const $=i=>document.getElementById(i), rnd=(a,b)=>a+Math.random()*(b-a), pick=a=>a[Math.random()*a.length|0], hyp=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const SEC=60, RUN=3, ONI=RUN*.7, TOUCH=.55, START=[[5.6,-4.4],[3.1,10.5],[4,3],[15.4,13.3]];
const MODES=[{b:'gstart',oni:2,run:8,key:'oni-best',mark:.62},{b:'gstart16',oni:16,run:1,key:'oni16-best',mark:.46}], NAMES=['8人で逃げる','1人で16人から逃げる'];
const tag=(text,bg,fg='#fff')=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.fillStyle=bg;g.strokeStyle='#fff';g.lineWidth=7;g.beginPath();g.moveTo(64,122);g.lineTo(44,92);g.arc(64,54,46,2.2,.94);g.closePath();g.fill();g.stroke();g.fillStyle=fg;g.font=`900 ${text.length>1?34:60}px sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText(text,64,57);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return new T.SpriteMaterial({map:t,toneMapped:false,depthTest:false,depthWrite:false})};

export class Game{
  constructor(life,people,app){Object.assign(this,{life,people,app,on:false,state:'off',keys:{},stick:null,v:new T.Vector3()}); this.ui()}
  async start(m=0){
    if(this.on||this.busy)return; this.busy=true; this.m=MODES[m]; const L=this.life; for(const q of MODES)$(q.b).disabled=true;
    document.body.classList.add('playing'); $('game').hidden=false; this.panel('よういしています');
    try{this.was=await this.app.enter(); if(!L.ready||!L.nav)throw new Error('not ready')}catch(e){console.error(e);this.busy=false;this.on=true;this.panel('始められませんでした。通信を確かめて、もう一度ためしてください',1);return}
    this.on=true; this.busy=false; L.game=this; this.mark??=[tag('鬼','#c8301b'),tag('自分','#2f6fae')].map((m,i)=>i?[this.sprite(m)]:Array.from({length:16},()=>this.sprite(m)));
    this.safe=[...L.lawn,...L.open.filter(p=>p[2]<.7&&p[1]>-2)]; this.round();
  }
  sprite(m){const s=new T.Sprite(m);s.scale.set(.62,.62,1);s.renderOrder=12;s.visible=false;this.life.stage.g.add(s);return s}
  round(){
    const L=this.life,all=this.people,kids=all.filter(w=>w.kid).sort(()=>Math.random()-.5),s=pick(START),n=L.nav; const M=this.m,N=M.run; this.me=kids[0]; this.run=kids.slice(0,N); this.oni=kids.slice(N,N+M.oni); this.field=[];this.fieldT=0;this.last=null; this.t=SEC; this.count=3; this.state='ready'; this.stick=null; this.out=[];
    for(const w of all){L.release(w);w.goal=null;w.state='go';w.phase='game';w.hide=true;w.path=null;w.x=w.y=99;w.z=0;w.base??=w.speed;w.hi=0;w.was=w.home=w.gz=undefined;w.hop=0}
    const put=(w,x,y)=>{const p=n.pos(n.near(x,y,Math.abs(y-3)<4&&x<11&&x>0?.57:0,3));Object.assign(w,{x:p[0],y:p[1],z:p[2],hide:false,state:'act',goal:{k:'walk',pose:'stand'},yaw:0,run:true,act:0,stuck:0,think:rnd(.1,.6),slow:0,gz:undefined})};
    this.run.forEach((w,i)=>{const a=i*2.4,r=i?.7+i*.22:0;put(w,s[0]+Math.cos(a)*r,s[1]+Math.sin(a)*r);w.speed=RUN/1.75*(i?rnd(.94,1):1)});
    const many=M.oni>2,far=this.safe.filter(p=>{const d=Math.hypot(p[0]-s[0],p[1]-s[1]);return d>(many?13:9.5)&&(many||d<14)}),took=[],home=pick(far); this.oni.forEach((w,j)=>{let p=pick(far);if(many)for(let i=0,b=1e9;i<40;i++){const q=pick(far),v=Math.hypot(q[0]-home[0],q[1]-home[1])+(took.some(t=>Math.hypot(q[0]-t[0],q[1]-t[1])<.8)?50:0);if(v<b){b=v;p=q}}took.push(p);w.wind=rnd(5,10);put(w,p[0],p[1]);w.speed=ONI/1.75;w.prey=null;w.slow=1.5}); this.cam(1); this.panel(''); this.hud();
  }
  // one step of the game
  update(dt){
    const L=this.life; L.t+=dt; L.tick(dt); if(!L.ready)return;
    if(this.state=='ready'){this.count-=dt;$('gbig').textContent=this.count>0?Math.ceil(this.count):'';if(this.count<=0){this.state='play';$('gbig').textContent='にげろ！';this.shout=1;this.tip=4}}
    else if(this.state=='play'){
      if(this.shout>0&&(this.shout-=dt)<=0)$('gbig').textContent=''; this.t-=dt; if(this.tip>0&&(this.tip-=dt)<=0)$('ghelp').hidden=true; this.move(dt);
      for(const w of this.run)if(w!=this.me&&!this.out.includes(w))this.flee(w,dt); if(this.m.oni>2)this.hunt(dt);else for(const o of this.oni)this.chase(o,dt);
      for(const o of this.oni)for(const w of this.run)if(this.state=='play'&&!(o.slow>0)&&!this.out.includes(w)&&hyp(o,w)<TOUCH&&Math.abs(o.z-w.z)<.45)this.caught(w,o);
      if(this.state=='play'&&this.t<=0){this.t=0;this.end(true)}
    }
    this.hud(); L.moveDoors(dt); L.warm=0; L.render(dt); this.marks(); this.cam(Math.min(1,dt*5));
  }
  idle(w,pose,face){w.state='act';w.path=null;w.goal={k:'walk',pose,group:'game'};w.act=9}
  // the player: the stick or the keys, sliding along walls
  move(dt){
    const w=this.me,k=this.keys; let x=(k.r?1:0)-(k.l?1:0),y=(k.f?1:0)-(k.b?1:0); if(this.stick){x=this.stick.x;y=this.stick.y} const m=Math.min(1,Math.hypot(x,y)); if(m<.15){if(w.state=='go')this.idle(w,'stand');return}
    const a=Math.atan2(y,x),d=RUN*(.45+.55*m)*dt,n=this.life.nav; for(const b of[0,.5,-.5,1,-1,1.4,-1.4]){const ex=Math.cos(a+b)*d*Math.cos(b*.6),ey=Math.sin(a+b)*d*Math.cos(b*.6),h=n.height(w.x+ex,w.y+ey,w.gz??w.z); if(h===null||h>.75||Math.abs(h-(w.gz??w.z))>.36)continue;
      w.x+=ex;w.y+=ey;w.gz=h;w.z+=(h-w.z)*Math.min(1,dt*14);w.state='go';w.goal=null;w.onStairs=false;this.life.aim(w,Math.atan2(ex,-ey),dt*1.6);w.ph+=Math.hypot(ex,ey)/(w.b.leg*3)*2*Math.PI;return}
    if(w.state=='go')this.idle(w,'stand');
  }
  to(w,x,y,z){const n=this.life.nav,p=n.path(n.near(w.x,w.y,w.gz??w.z),n.near(x,y,z)); if(p&&p.length>1){w.path=p;w.pi=1;w.state='go';w.goal=null;w.stuck=0;return true} return false}
  step(w,dt){ // follow the path; a bump against someone costs a moment
    if(w.path&&w.path[w.pi]){this.life.follow_(w,dt);if(w.state=='trouble'){w.path=null;w.slow=.5;this.idle(w,'stand')}return true} w.path=null;return false}
  flee(w,dt){ const L_=Math.round(this.life.t*1e4);
    if(w.slow>0){w.slow-=dt;if(w.slow<=0)w.think=0;else return} w.think-=dt; const near=Math.min(...this.oni.map(o=>hyp(o,w)));
    if(near<5){if(!w.path)w.think=Math.min(w.think,.12);else if((w.look=(w.look||0)-dt)<0){w.look=.25;const q=w.path,i=w.pi;w.path=[[w.x,w.y,w.z],...q.slice(i)];if(this.margin(w)<.1)w.think=Math.min(w.think,0);w.path=q}}
    if(w.think<=0&&this.turn!=L_&&(near<5.5||!w.path&&Math.random()<.35)){this.turn=L_; w.think=near<5.5?rnd(.5,1):rnd(1.5,3); if(near<3&&Math.random()<.05){w.slow=1.3;w.path=null;w.goal=null;w.state='trouble';w.say='';return}      // trips over
      const L=[]; for(let i=0;i<24;i++){const p=pick(this.safe),d=Math.hypot(p[0]-w.x,p[1]-w.y); if(d<2||d>14)continue; let v=-d*.2-(p[2]>.3?1.5:0); for(const o of this.oni)v+=Math.min(Math.hypot(p[0]-o.x,p[1]-o.y),9)-Math.max(0,((p[0]-w.x)*(o.x-w.x)+(p[1]-w.y)*(o.y-w.y))/(d*Math.max(.1,hyp(o,w))))*(hyp(o,w)<5?7:1); L.push([v,p])}
      L.sort((a,b)=>b[0]-a[0]); let best=null,bv=-9; const T0=performance.now(); for(const[,p]of L.slice(0,near<6?9:4)){if(!this.to(w,...p))continue; const v=this.margin(w); if(v>bv){bv=v;best=w.path} if(v>.4||performance.now()-T0>7)break} if(best){w.path=best;w.pi=1;w.state='go';w.goal=null}}
    else if(w.think<=0&&this.turn!=L_)w.think=.4;
    if(!this.step(w,dt)&&w.state=='go')this.idle(w,'stand');
  }
  // sixteen at once: one map of distances for all of them. Most run at the player, every fourth at where the player is heading. They stop for breath now and then
  hunt(dt){
    const n=this.life.nav,w=this.me; this.fieldT-=dt; if(this.fieldT<=0){this.fieldT=.3; const v=this.last?[(w.x-this.last[0])/.3,(w.y-this.last[1])/.3]:[0,0]; this.last=[w.x,w.y]; this.turnF=!this.turnF;
      this.field[0]=n.flow(n.near(w.x,w.y,w.gz??w.z),this.field[0]); if(this.turnF||!this.field[1]){const L=this.run_=v.map((q,i)=>(this.run_?.[i]??0)*.6+q*.4),k=n.near(w.x+L[0]*2.2,w.y+L[1]*2.2,w.gz??w.z,2.5); this.field[1]=n.flow(k<0?n.near(w.x,w.y,w.gz??w.z):k,this.field[1])}}
    this.oni.forEach((o,i)=>{ if(o.slow>0){o.slow-=dt;return} if((o.wind-=dt)<0){o.wind=rnd(5,9);o.slow=rnd(1.8,3.2);this.idle(o,'stand');return} o.think-=dt; const d=hyp(o,w); if(o.think<=0||!o.path){o.think=.3+.1*(i%3); const a=n.near(o.x,o.y,o.gz??o.z),f=this.field[i%4==1&&d>3.5?1:0]; o.path=n.down(a,f); o.pi=1; o.state='go'; o.goal=null; o.stuck=0}
      if(!this.step(o,dt)&&d<1.2&&d>.05){o.x+=(w.x-o.x)/d*ONI*dt;o.y+=(w.y-o.y)/d*ONI*dt;this.life.aim(o,Math.atan2(w.x-o.x,-(w.y-o.y)),dt)} });
  }
  // how much earlier than any oni someone gets along their path, in seconds
  margin(w){let s=0,m=9,q=w.path[0]; for(let i=1;i<w.path.length&&s<9;i++){const p=w.path[i],d=Math.hypot(p[0]-q[0],p[1]-q[1]),n=Math.ceil(d); for(let k=1;k<=n;k++){const x=q[0]+(p[0]-q[0])*k/n,y=q[1]+(p[1]-q[1])*k/n; for(const o of this.oni)m=Math.min(m,(Math.hypot(o.x-x,o.y-y)-TOUCH)/ONI-(s+d*k/n)/RUN)} s+=d;q=p} return m}
  chase(o,dt){
    if(o.slow>0){o.slow-=dt;return} o.think-=dt; const live=this.run.filter(w=>!this.out.includes(w)); if(!live.length)return;
    if(o.think<=0||!o.path){o.think=.45; const other=this.oni.find(q=>q!=o),cost=w=>hyp(o,w)*(w==this.me?.8:1)*(w==o.prey?.75:1)+(other.prey==w&&live.length>1?3:0); o.prey=live.reduce((a,b)=>cost(b)<cost(a)?b:a); const w=o.prey; this.to(o,w.x,w.y,w.gz??w.z)}
    if(!this.step(o,dt)){const w=o.prey,d=hyp(o,w); if(d<1.2&&d>.05){o.x+=(w.x-o.x)/d*ONI*dt;o.y+=(w.y-o.y)/d*ONI*dt;this.life.aim(o,Math.atan2(w.x-o.x,-(w.y-o.y)),dt)}}
  }
  caught(w,o){o.slow=1.2;this.idle(o,'dance');o.path=null; this.out.push(w); this.idle(w,w==this.me?'trouble':'hug'); w.low=true; if(w==this.me)this.end(false,o); else{$('gbig').textContent=`${w.name}が つかまった`;this.shout=1.1}}
  end(win,o){
    this.state='over';this.stick=null;$('gstick').hidden=true;const M=this.m,left=M.run-this.out.length,s=SEC-this.t; for(const w of[...this.run,...this.oni])if(!this.out.includes(w))this.idle(w,win==this.run.includes(w)?'dance':'stand');
    let best=0;try{best=+localStorage.getItem(M.key)||0;if(s>best)localStorage.setItem(M.key,s.toFixed(1))}catch{} $('gbig').textContent='';
    this.panel(win?`逃げきった！<small>${M.run>1?left+'人が のこりました':'16人から 60秒 逃げました'}</small>`:`${o.name}に つかまった<small>${s.toFixed(1)}秒 逃げました${s>best?'。新記録！':`　最高 ${best>=SEC?'逃げきり':best.toFixed(1)+'秒'}`}</small>`,2);
  }
  async quit(){ if(this.busy)return; this.state='off';this.on=false;const L=this.life; L.game=null; for(const w of this.people){w.hide=false;w.speed=w.base??w.speed;w.path=null;w.goal=null;w.state='act';w.gz=undefined;w.low=false} for(const g of this.mark||[])for(const s of g)s.visible=false;
    document.body.classList.remove('playing');$('game').hidden=true;for(const q of MODES)$(q.b).disabled=false;this.keys={}; if(this.was)await this.app.leave(this.was); this.was=null; $((this.m||MODES[0]).b).scrollIntoView({block:'center'}) }
  // ---- picture
  cam(k){const{cam,oc}=this.life.ctx,w=this.me,tall=T.MathUtils.clamp(1.25/cam.aspect,1,1.75),t=this.v.set(w.x,.5,-w.y-.6*tall); oc.target.lerp(t,k); cam.position.set(oc.target.x,oc.target.y+8.4*tall,oc.target.z+4.6*tall); cam.lookAt(oc.target)}
  marks(){const p=this.life.ctx.cam,A=$('game').querySelectorAll('.near'),r=$('view').getBoundingClientRect(),v=new T.Vector3(); const at=(s,w,on)=>{s.visible=on&&!!w.top;if(s.visible){s.position.copy(w.top);s.position.y+=w.b.hr+.42}}; at(this.mark[1][0],this.me,true);
    this.mark[0].forEach((s,i)=>{s.scale.set(this.m.mark,this.m.mark,1);if(i>=this.oni.length)s.visible=false}); const L=[...this.oni].sort((a,b)=>hyp(a,this.me)-hyp(b,this.me)); this.oni.forEach((o,i)=>at(this.mark[0][i],o,true)); let n=0,px,py; A.forEach(e=>e.hidden=true); L.forEach(o=>{if(n>=A.length)return; v.set(o.x,o.z+.5,-o.y).project(p); const out=Math.abs(v.x)>.96||Math.abs(v.y)>.94, e=A[n]; if(!out||this.state!='play')return; const dx=o.x-this.me.x,dy=o.y-this.me.y,a=Math.atan2(-dy,dx),R=[r.width/2-34,r.height/2-60],c=Math.cos(a),s=Math.sin(a),k=Math.min(R[0]/Math.max(.001,Math.abs(c)),R[1]/Math.max(.001,Math.abs(s))),x=r.width/2+c*k-26,y=Math.max(84,r.height/2+s*k-26); if(n&&Math.hypot(x-px,y-py)<64)return; px=x;py=y;n++; e.hidden=false; e.style.transform=`translate(${x}px,${y}px)`; e.firstElementChild.style.transform=`rotate(${a}rad)`; e.lastElementChild.textContent=Math.round(Math.hypot(dx,dy))+'m'})}
  hud(){const t=Math.ceil(this.t); if(t!=this.shown){this.shown=t;$('gtime').textContent=t} const n=this.m.run>1?`のこり ${this.m.run-this.out.length}人`:'鬼 16人'; if(n!=this.shownN){this.shownN=n;$('gleft').textContent=n}}
  panel(html,b=0){$('gpanel').hidden=!html;$('gmsg').innerHTML=html;$('gagain').hidden=b!=2;$('gquit2').hidden=!b;$('ghelp').hidden=!!html}
  // ---- controls
  ui(){
    // the button may have been pressed before this program arrived
    MODES.forEach((q,i)=>{$(q.b).textContent=NAMES[i];$(q.b).onclick=()=>this.start(i)}); if(window.WANT)setTimeout(()=>this.start(window.WANT-1)); $('gquit').onclick=$('gquit2').onclick=()=>this.quit(); $('gagain').onclick=()=>this.round();
    const v=$('game'),k=$('gstick'),R=52; let id=null,o=null; const set=e=>{let x=(e.clientX-o[0])/R,y=(e.clientY-o[1])/R;const m=Math.hypot(x,y);if(m>1){x/=m;y/=m}this.stick={x,y:-y};k.lastElementChild.style.transform=`translate(${x*R}px,${y*R}px)`}, off=e=>{if(e.pointerId!==id)return;id=null;this.stick=null;k.hidden=true};
    v.addEventListener('pointerdown',e=>{if(e.target.closest('button')||id!==null||!/ready|play/.test(this.state))return;id=e.pointerId;o=[e.clientX,e.clientY];k.hidden=false;k.style.left=o[0]+'px';k.style.top=o[1]+'px';k.lastElementChild.style.transform='';try{v.setPointerCapture(id)}catch{}});
    v.addEventListener('pointermove',e=>{if(e.pointerId===id)set(e)}); for(const n of['pointerup','pointercancel'])v.addEventListener(n,off); v.addEventListener('touchmove',e=>e.preventDefault(),{passive:false}); v.addEventListener('contextmenu',e=>e.preventDefault());
    const M={ArrowUp:'f',KeyW:'f',ArrowDown:'b',KeyS:'b',ArrowLeft:'l',KeyA:'l',ArrowRight:'r',KeyD:'r'}; addEventListener('keydown',e=>{if(!this.on)return;if(e.code=='Escape'){this.quit();return}if(M[e.code]){this.keys[M[e.code]]=1;e.preventDefault()}}); addEventListener('keyup',e=>{this.keys[M[e.code]]=0}); addEventListener('blur',()=>this.keys={});
  }
}

// 暮らしモード: 30 children and 6 adults living in the renovated house, following the real clock.
import * as T from 'three';
import {Nav} from './life-nav.js';
import {setSky,sun,U,patch} from './life-light.js';
import {season,work,dayOf,dateOf} from './crops.js';
import {FIELD} from './garden.js';
import {Stage,POSE,REST,body,draw} from './life-people.js';
const $=i=>document.getElementById(i), PI=Math.PI, rnd=(a=1,b)=>b===undefined?Math.random()*a:a+Math.random()*(b-a), pick=a=>a[Math.random()*a.length|0], clamp=T.MathUtils.clamp;
const face=(dx,dy)=>Math.atan2(dx,-dy), N_=face(0,1), S_=face(0,-1), E_=face(1,0), W_=face(-1,0);     // plan directions as headings

// ---- who lives here (made-up names)
const C=h=>new T.Color(h), SKIN=['#f6d3b8','#f1c7a6','#e9ba96','#f8dcc6','#dfa983'].map(C), HAIRC=['#2b211d','#3a2a22','#1f1a1b','#4d3527','#2f2622'].map(C);
const TOPS=['#d9a13b','#3f6f9f','#c4553f','#6f9a6a','#f0e6d2','#7fb2cf','#e08a6d','#8a78ad','#4f8f8a','#e7c65a','#d77f92','#5a6e8c'].map(C), LOWS=['#3b4a63','#6b5a48','#8a8f6a','#2f3a3f','#a9764c','#54718f'].map(C), SOCK=['#f3efe6','#c9d6dc','#e9d2a8','#d7b1a6'].map(C);
const KIDS=['そら','ゆい','りく','ひな','はると','めい','たける','さくら','けんた','あおい','ふみ','れん','もも','なお','つむぎ','だいち','いろは','かなた','すず','ともや','みお','ゆうた','ほのか','しゅん','あん','たくみ','ことね','いつき','まお','こうた'], ADULTS=[['ようこ',1.58,5,0],['まこと',1.72,7,1],['ちえ',1.55,6,0],['ひろし',1.70,0,1],['みちこ',1.52,1,0],['しんじ',1.68,7,1]];
export const people=[...KIDS.map((name,i)=>{const age=4+(i*7)%7,girl=i%2==1,style=girl?[2,1,3,2,1,6,3][i%7]:[0,4,0,4][i%4];return{name,age,kid:true,b:body(.90+(age-4)*.058+(i%3)*.012,false),c:{skin:SKIN[i%5],hair:HAIRC[(i*3)%5],style,top:TOPS[(i*5)%12],low:LOWS[(i*7)%6],sock:SOCK[i%4],skirt:girl&&i%4==1,shorts:i%3!=0,stripe:i%5==2,long:i%4==3}}}),
  ...ADULTS.map(([name,H,style],i)=>({name,b:body(H,true),c:{skin:SKIN[(i*2+1)%5],hair:C(['#3a2a22','#2b211d','#4d3527','#5a5552','#b9b4ae','#33251e'][i]),style,top:TOPS[[4,1,8,3,7,0][i]],low:LOWS[[0,3,1,5,3,2][i]],sock:SOCK[0],long:i!=2,apron:i==0?C('#cfd8c8'):i==4?C('#e6d6bb'):null,specs:i==1||i==4?C('#3a3634'):null}}))];
people.forEach((w,i)=>Object.assign(w,{i,o:i*2.399,q:{...REST},x:3,y:3,z:.57,yaw:0,ph:0,j:((i*37)%36/36-.5)*.12,speed:(w.kid?.95:.85)+(i%5)*.05}));

// ---- the day, by the real clock. hours
const FOLD=[[3.2,2.55],[1.4,6.4],[8.75,1.78]];                                                         // where the folding tables go at meal times
const DAY=[[0,'sleep','就寝'],[6.5,'wash','朝のしたく'],[7,'eat','朝ごはん'],[7.9,'play','あそびの時間'],[12,'eat','昼ごはん'],[12.9,'relax','くつろぎの時間'],[14,'play','あそびの時間'],[15,'eat','おやつ'],[15.5,'play','あそびの時間'],[17.5,'relax','くつろぎの時間'],[18.5,'eat','夕ごはん'],[19.5,'relax','くつろぎの時間'],[20.5,'wash','歯みがき'],[21,'sleep','就寝']];
const slot=h=>{let r=DAY[0];for(const d of DAY)if(h>=d[0])r=d;return r};
const phaseOf=(w,h)=>{const p=slot((h+w.j+24)%24)[1];return !w.kid&&(p=='sleep'||p=='wash')&&h>12&&h+w.j<22.5?'relax':p};
const PREVIEW=[['いまの時刻',null],['朝ごはん',7.4],['あそび',10],['夕ごはん',18.9],['くつろぎ',19.9],['就寝',23.2]];
const CAMS=[['1階ぜんぶ','f1',null],['庭','ext',[12.6,-10.6,6.6,4.6,-3.4,.2]],['畑','ext',[1,8.2,8.2,2.8,15.4,0]],['大広間','f1',[4.0,-1.5,8.0,3.9,2.75,.6]],['食卓','f1',[10.2,-.1,6.6,9.6,3.7,.7]],['北西の部屋','f1',[3.4,3.3,6.6,1.6,6.6,.7]],['デッキ','f1',[6.4,-7.4,4.6,6.0,-.6,.8]],['2階','f2',[4.1,.1,11.7,4.1,2.75,4]]];

const ICON=(()=>{const mk=f=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');g.lineCap=g.lineJoin='round';f(g);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return new T.SpriteMaterial({map:t,toneMapped:false,depthWrite:false})};
  const bub=(g,ring)=>{g.fillStyle='#fff';g.strokeStyle=ring;g.lineWidth=5;g.beginPath();g.arc(64,56,46,0,7);g.fill();g.stroke();g.beginPath();g.moveTo(52,98);g.lineTo(64,120);g.lineTo(76,98);g.fill()}, L=(g,p,w,c)=>{g.strokeStyle=c;g.lineWidth=w;g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke()};
  const z=(g,x,y,s,w)=>{L(g,[[x,y],[x+s,y],[x,y+s],[x+s,y+s]],w+8,'#26314acc');L(g,[[x,y],[x+s,y],[x,y+s],[x+s,y+s]],w,'#fff')};
  return{zzz:mk(g=>{z(g,18,72,26,7);z(g,54,42,30,8);z(g,92,14,24,7)}),trouble:mk(g=>{bub(g,'#c8401b');g.fillStyle='#c8401b';g.font='900 66px sans-serif';g.textAlign='center';g.fillText('?',64,80)}),alarm:mk(g=>{bub(g,'#c8401b');g.fillStyle='#c8401b';g.fillRect(58,26,12,38);g.beginPath();g.arc(64,80,7.5,0,7);g.fill()}),
    note:mk(g=>{g.fillStyle='#fff';g.strokeStyle='#8a4a2ccc';for(const p of[1,0]){g.lineWidth=p?14:0;g.beginPath();g.ellipse(48,92,15,11,-.3,0,7);p?g.stroke():g.fill()}L(g,[[60,88],[60,34],[88,44]],16,'#8a4a2ccc');L(g,[[60,88],[60,34],[88,44]],8,'#fff');g.fillStyle='#fff';g.beginPath();g.ellipse(48,92,15,11,-.3,0,7);g.fill()})}})();

export class Life{
  constructor(ctx){Object.assign(this,{ctx,on:false,t:0,seed:0,navs:{},spots:[],doors:new Map(),balls:[],bubbles:[],alarm:0,preview:null,follow:null,ready:false}); this.ui()}
  // ---- clock
  hour(){const n=this.now(); return n.getHours()+n.getMinutes()/60+n.getSeconds()/3600}
  now(){const n=new Date(); if(season.pick!==null){const[m,d]=dateOf(season.day());n.setMonth(m-1,d)} if(!this.preview)return n; const d=new Date(n); d.setHours(0,0,0,0); return new Date(+d+this.preview.h*36e5+(performance.now()-this.preview.t0))}
  // ---- switching on and off
  async set(on){
    this.on=on; U.uOn.value=on?1:0; $('lifeui').hidden=$('lifebar').hidden=!on; document.querySelectorAll('[data-life]').forEach(b=>b.setAttribute('aria-pressed',(b.dataset.life=='1')==on)); $('lwho').hidden=true; this.follow=null;
    if(on&&!this.stage){this.stage=new Stage(this.ctx.sc,people.length); this.props(); this.shadow()} if(this.stage){this.stage.g.visible=on&&this.ready; this.sun.visible=on; this.marks.forEach(m=>m.visible=false)}
    if(!on){this.moveDoors(9,true);this.ctx.redraw();return}
    this.tick(); await this.house();
  }
  // a new variant of the house is on screen: work out where people can go
  async house(){
    const{cur,part}=this.ctx.get(); if(!this.on||!cur)return; const id=++this.seed, solids=[cur.userData.col,...(part?[part.userData.col]:[])], key=this.ctx.key();
    let nav=this.navs[key]; if(!nav){$('lphase').textContent='みんなを呼んでいます'; nav=await new Nav(solids,keep).build([[4,3,.57],[6,-1.5,.55]],()=>id==this.seed,land); if(!nav)return; this.navs[key]=nav}
    if(id!=this.seed||!this.on)return; const moved=this.nav&&this.nav!=nav; this.nav=nav; this.cutDoors(cur); this.makeSpots(); this.ready=true; this.stage.g.visible=true; this.snap(moved); this.clockText='';
  }
  snap(){ for(const w of people)this.release(w); this.balls=[{c:null,g:'up',col:C('#c4553f')},{c:null,g:'deck',col:C('#e7c65a')},{c:null,g:'lawn',col:C('#d9563f')},{c:null,g:'grass',col:C('#4f8fc0')}]; this.oni={}; for(const w of people)this.plan(w,true); this.warm=3 }

  // ---- places to be
  add(k,x,y,z,yaw,o){const s={k,x,y,z,yaw,who:null,...o},a=o.ap||[x,y]; s.ap=this.nav.near(a[0],a[1],o.floor??(z>3?3.97:z<.3?0:.57),1.5); this.spots.push(s); return s}
  makeSpots(){
    const nav=this.nav, F=.57, U2=3.97, add=(...a)=>this.add(...a), surf=(x,y,top)=>nav.drop(x,y,top,2)??top;
    this.spots=[]; nav.block=null;
    // meals: 8 at the dining table, 8 at the low table, 8 at each of three folding tables put out for the meal
    const din=[]; for(const x of[8.83,9.47,10.03])din.push([x,4.17,S_]); for(const x of[8.78,9.37,9.97])din.push([x,3.08,N_]); din.push([8.06,3.62,E_],[10.64,3.62,W_]);
    this.seats=din.map(([x,y,a],i)=>add('eat',x,y,i<6?surf(x,y,1.2):F+.46,a,{pose:'eat',seat:1,top:1.305,table:0,ap:i<3?[x,4.72]:i<6?[x,2.6]:i==6?[7.8,3.6]:[10.82,3.6],plate:[x+[0,0,0,0,0,0,.52,-.52][i],i<3?3.86:i<6?3.4:3.62],say:'テーブルで食べています'}));
    for(const[cx,cy,t]of[[6,2.55,1],...FOLD.map(([x,y])=>[x,y,2])]){const L=[[-.5,.62,S_],[0,.62,S_],[.5,.62,S_],[-.5,-.62,N_],[0,-.62,N_],[.5,-.62,N_],[-1.0,0,E_],[1.0,0,W_]]; for(const[dx,dy,a]of L){const x=cx+dx,y=cy+dy; this.seats.push(add('eat',x,y,surf(x,y,1.0),a,{pose:'eat',low:1,top:t==1?.94:F+.355,table:t,plate:[cx+dx*(dy?1:.6),cy+dy*.42],say:'座卓で食べています'}))}}
    // beds: 7 built-in, the rest on futons
    this.beds=[]; const bed=(x,y,hx,hy,z,o)=>this.beds.push({x,y,hx,hy,z,...o}), bay=(x,y,hx,hy,ap,top)=>bed(x,y,hx,hy,surf(x,y,top),{ap,len:1.6,built:1});
    bay(.5,2.9,0,1,[1.3,3.7],F+1.2);bay(.5,2.9,0,1,[1.3,3.7],F+2.15);bay(.5,2.55,0,-1,[1.3,1.8],F+1.2);bay(.5,2.55,0,-1,[1.3,1.8],F+2.15);bay(1.68,8.6,-1,0,[1.0,7.85],F+1.2);bay(1.68,8.6,-1,0,[1.0,7.85],F+2.15);bay(5.62,5.0,1,0,[6.2,4.1],U2+1.75);
    const kid=(x,y,hy,z)=>bed(x,y,0,hy,z,{len:1.42}), grown=(x,y,hy,z)=>bed(x,y,0,hy,z,{len:1.88,big:1});
    for(const x of[1.48,2.27,3.06,3.85,4.64,6.15])kid(x,2.5,-1,U2); for(let i=0;i<6;i++)kid(1.48+i*.79,2.72,1,U2);                      // upstairs: 12 children, 1 adult
    for(let i=0;i<7;i++)kid(1.95+i*.79,3.0,1,F); for(const[x,y]of[[4.72,2.66],[5.55,2.1],[6.34,2.1]])kid(x,y,-1,F); kid(2.32,5.7,1,F);  // big room and north-west room: 11 children, 5 adults
    for(const x of[1.98,2.92,3.86])grown(x,2.68,-1,F); for(const x of[.62,1.5])grown(x,5.62,1,F); grown(6.3,2.55,1,U2);
    this.beds.forEach((b,i)=>{const w=people[i],d=(w.b.leg+w.b.foot+(b.big?.1:.14)),m=b.built?0:.09; b.s=add('sleep',b.x+b.hx*d,b.y+b.hy*d,b.z+m,face(-b.hx,-b.hy),{pose:'sleep',bed:b,ap:b.ap||[b.x+b.hx*d,b.y+b.hy*d],floor:b.z>3?U2:F,climb:b.built&&(b.z>1.5&&b.z<3||b.z>4.5),say:b.built?'造り付けの寝床で寝ています':'布団で寝ています'}); b.w=w});
    // free time
    const R='relax',P='play';
    for(const y of[4.1,3.55,2.95,2.3])add(R,11.42,y,surf(11.42,y,1.4),W_,{pose:pick(['read','chair']),seat:1,ap:[10.95,y],say:'窓辺のベンチでくつろいでいます'});
    for(const s of this.seats.slice(0,6))add(R,s.x,s.y,s.z,s.yaw,{pose:'tea',seat:1,adult:1,ap:s.y>3.6?[s.x,4.72]:[s.x,2.6],share:s,say:'お茶を飲んでいます',top:1.305});
    for(const s of this.seats.slice(8,16))add(R,s.x,s.y,s.z,s.yaw,{pose:pick(['tea','read','seiza']),low:1,share:s,say:'座卓でくつろいでいます',top:.94});
    for(const[x,y,a]of[[2.2,3.7,1],[3.6,1.6,4],[1.9,1.5,2.4],[3.9,3.6,5.2]])add(R,x,y,F,a,{pose:'belly',low:1,kid:1,say:'畳に寝ころんで本を読んでいます'});
    for(const[x,y,a,p]of[[2.4,6.1,W_,'hug'],[1.7,5.6,N_,'read'],[.75,7.3,E_,'read'],[5.0,.55,N_,'legs'],[5.9,.5,N_,'legs'],[3.4,.5,N_,'hug'],[2.5,4.9,S_,'hug'],[6.4,4.9,S_,'read'],[8.0,5.6,E_,'legs'],[1.3,4.9,E_,'seiza']])add(R,x,y,F,a,{pose:p,low:1,say:p=='read'?'本を読んでいます':'ぼんやりくつろいでいます'});
    for(const[x,y,a,p]of[[4.55,2.45,E_,'read'],[5.9,2.7,S_,'hug'],[1.5,3.8,E_,'belly'],[6.6,3.4,W_,'read'],[1.5,1.4,N_,'legs'],[4.2,1.4,N_,'hug']])add(R,x,y,surf(x,y,U2+.5),a,{pose:p,low:1,say:'2階でのんびりしています'});
    for(const[x,y]of[[8.75,-.3],[10.02,-.45],[9.28,-1.5]])add(R,x,y,surf(x,y,1.35),face(9.37-x,-.73-y),{pose:'tea',seat:1,adult:1,day:1,deck:1,ap:[x+(x-9.37)*.8,y+(y+.73)*.8],say:'デッキで見守っています',top:1.2});
    for(const[x,y]of[[10.0,2.0],[10.75,1.5],[10.8,2.6]])add(P,x,y,F,face(10.45-x,2.1-y),{pose:'blocks',low:1,kid:1,blocks:1,say:'つみきで遊んでいます'});
    for(const x of[7.75,8.12])add(P,x,1.3,F,S_,{pose:'draw',kid:1,chalk:1,say:'黒板に絵をかいています'}); for(const x of[3.92,4.35])add(P,x,4.2,U2,N_,{pose:'draw',kid:1,chalk:1,say:'2階の黒板に絵をかいています'});
    const ring=(g,cx,cy,r,n,z,o)=>{for(let i=0;i<n;i++){const a=i/n*2*PI+.5;add(P,cx+r*Math.cos(a),cy+r*Math.sin(a),z,face(-Math.cos(a),-Math.sin(a)),{kid:1,group:g,...o})}};
    ring('up',2.5,2.6,1.05,4,U2,{pose:'toss',say:'ボールを投げ合っています'}); ring('deck',4.6,-1.2,.85,4,.55,{pose:'toss',day:1,deck:1,say:'デッキでボール遊びをしています'}); ring('lawn',11.7,-4.9,1.5,5,0,{pose:'toss',out:1,say:'庭で輪になってボールを投げ合っています'}); ring('grass',4.6,10.35,.62,3,0,{pose:'toss',out:1,say:'畑の前でボール遊びをしています'}); ring('dance',5.7,3.5,.62,3,U2,{pose:'dance',say:'2階でおどっています'}); ring('song',1.6,6.7,.6,3,F,{pose:'dance',say:'歌っておどっています'});
    for(const[x,y]of[[7.4,-1.3],[2,-1.2]])add(P,x,y,.55,S_+rnd(-.6,.6),{pose:'blow',kid:1,day:1,deck:1,blow:1,say:'シャボン玉を吹いています'});
    for(let i=0;i<4;i++)add(P,2.2+i*.7,i%2?1.7:3.6,F,0,{pose:'walk',kid:1,tag:'hall',say:'おにごっこで走り回っています'});
    // out in the garden, only while the sun is up
    const out=(k,x,y,yaw,o)=>add(k,x,y,land(x,y),yaw,{out:1,floor:land(x,y),...o});
    for(let i=0;i<7;i++)out(P,1.6+i*1.0,i%2?-3.4:-5.6,0,{pose:'walk',kid:1,tag:'lawn',say:'庭でおにごっこをしています'});
    for(let i=0;i<3;i++)out(P,-1.4+Math.cos(i*2.1)*.55,-6.5+Math.sin(i*2.1)*.55,face(-Math.cos(i*2.1),-Math.sin(i*2.1)),{pose:'blocks',low:1,kid:1,say:'草の上にすわって遊んでいます'});
    out(P,9.6,-3.5,S_+.5,{pose:'blow',kid:1,blow:1,say:'庭でシャボン玉を吹いています'}); out(P,-3.9,-2.6,S_,{pose:'blow',kid:1,blow:1,say:'庭でシャボン玉を吹いています'});
    for(const[x,y]of[[14.1,12.9],[15.3,13.6],[16.7,12.8]])out(P,x,y,rnd(0,6),{pose:'scrawl',kid:1,scrawl:1,say:'コンクリートにチョークで絵をかいています'}); for(const x of[14.7,17.6])out(P,x,14.1,W_,{pose:'hopper',kid:1,say:'けんけんぱをしています'});
    for(const[x,y,a]of[[20.0,19.2,1],[21.6,19.8,4],[20.3,16.4,2]])out(P,x,y,a,{pose:'pick',kid:1,basket:1,say:'木の下で、葉っぱや木の実をひろっています'});
    for(const[x,y,a]of[[2.75,14.2,E_],[3.45,17.4,W_]])out(P,x,y,a,{pose:'lookup',kid:1,say:'キウイのトンネルで上を見ています'});
    for(const[x,y,a]of[[-.7,-3.2,S_],[.2,-3.1,S_],[9.6,-6.9,N_]])out(R,x,y,a,{pose:'legs',low:1,say:'芝にすわって、みんなを見ています'}); for(const[x,y,a]of[[12.05,14.3,W_],[12.35,13.8,W_]])out(R,x,y,a,{pose:'legs',low:1,say:'藤棚の下で休んでいます'}); out('chore',10.85,16.2,W_,{pose:'stand',adult:1,say:'畑のみんなを見守っています'});
    this.fieldSpots();
    out('chore',-6.6,19.4,W_,{pose:'hoe',adult:1,say:'コンポストをまぜています'});
    // chores
    this.cook=[add('chore',8.7,7.74,F,S_,{pose:'cook',adult:1,pan:0,say:'台所で料理をしています'}),add('chore',8.2,8.62,F,W_,{pose:'cook',adult:1,say:'コンロの前に立っています'})];
    for(const x of[4.0,4.45,4.9])add('wash',x,7.42,F,N_,{pose:'brush',ap:[x,7.3],say:'歯をみがいています'});
    const ok=nav.list.filter(k=>nav.wide[k]).map(k=>nav.pos(k)); this.open=ok.filter(p=>p[1]>.3&&p[2]>.44); this.lawn=ok.filter((p,i)=>p[2]<.1&&i%9==0&&yard(p[0],p[1]));
  }
  // field work: people stand in the furrow and face the row. What they do follows the crop calendar
  fieldSpots(){ this.fieldDay=season.day(); for(const sd of['W','E'])for(let r=0;r<10;r++){const j=work(sd,r,this.fieldDay); if(!j)continue; const[a,b]=sd=='W'?[FIELD.x0+.7,FIELD.path-1.3]:[FIELD.path+1.3,FIELD.x1-.7],n=r%3==0?2:1; for(let i=0;i<n;i++){const h=(r*.37+i*.5+(sd=='W'?.1:.4))%1,x=a+(b-a)*h,y=FIELD.y0+.225+.9*r+(r==9||r%2?-.42:.42),weed=j.weed&&(r+i)%2; this.add(i||r%4==1?'chore':'play',x,y,land(x,y),r==9||r%2?N_:S_,{out:1,floor:land(x,y),...j,...(weed?{pose:'pick',basket:0,say:j.say2}:{}),field:1})}} }
  // the date moved on: the same places in the field, with the work of that day
  refield(){const busy=people.filter(w=>w.goal?.field); this.spots=this.spots.filter(s=>!s.field); this.fieldSpots(); for(const w of busy){const o=w.goal,n=this.spots.find(s=>s.field&&!s.who&&Math.abs(s.x-o.x)<.01&&Math.abs(s.y-o.y)<.01); if(n){n.who=o.who==w?w:null;w.goal=n;w.say=n.say}else if(w.state=='act')w.act=0}}
  release(w){if(w.goal?.who==w)w.goal.who=null; w.goal=null}
  busy(s,w){return s.ap<0||s.who&&s.who!=w||s.share?.who&&s.share.who!=w||this.spots.some(o=>o.share==s&&o.who&&o.who!=w)}
  choose(w,ph){
    if(ph=='sleep')return this.beds[w.i].s;
    if(ph=='eat'){ if(w.i==KIDS.length)return this.cook[0]; const g=w.kid?w.i/6|0:w.i-KIDS.length-1; return this.seats[g*8+(w.kid?w.i%6:g?7:6)] }
    const day=sun(this.now(),this.hour())>0, ok=s=>(!s.kid||w.kid)&&(!s.adult||!w.kid)&&(!s.deck&&!s.out||day)&&s!=w.last, away=w.z<.4&&w.k_out, some=l=>{if(!l.length)return; if(!day)return pick(l); const o=l.filter(s=>!!s.out==(away?Math.random()<.8:Math.random()<.68)); let b=pick(o.length?o:l); for(let i=0;i<2&&o.length;i++){const c=pick(o); if(Math.hypot(c.x-w.x,c.y-w.y)<Math.hypot(b.x-w.x,b.y-w.y))b=c} return b}, free=this.spots.filter(s=>ok(s)&&!this.busy(s,w)), of=k=>free.filter(s=>s.k==k);
    if(ph=='wash'){const l=of('wash'); if(l.length&&!w.washed&&Math.random()<.5){w.washed=1;return pick(l)} if(Math.random()<.5)return null; return pick(of('relax'))}
    w.washed=0;
    if(w.kid&&Math.random()<.13){const l=this.spots.filter(s=>ok(s)&&s.k==(ph=='play'?'play':'relax')&&!s.tag&&s.who&&s.who!=w&&s.who.kid); if(l.length)return pick(l)} // goes for a place without noticing it is taken
    const h=this.hour(), meal=(h>17.4&&h<18.6)||(h>11.2&&h<12)||(h>6.4&&h<7.1);
    if(!w.kid){{const c=of('chore').filter(s=>!s.out); if(meal&&w.i<KIDS.length+2&&c.length)return pick(c)} const yd=of('chore').filter(s=>s.out); if(ph=='play'&&yd.length&&Math.random()<.45)return some(yd); const c=of('chore').filter(s=>!s.out); return Math.random()<.2?null:Math.random()<.12&&c.length?pick(c):some(of('relax'))}
    if(ph=='play'){if(Math.random()<.1)return null; const g=of('play').filter(s=>s.group&&this.spots.some(o=>o.group==s.group&&o.who)); if(g.length&&Math.random()<.4)return some(g); return some(of(Math.random()<.88?'play':'relax'))}
    return Math.random()<.14?null:some(of('relax'));
  }
  // decide what to do next; snapped = already there (used when the mode starts or the hour is jumped)
  plan(w,snapped){
    w.last=w.goal; this.release(w); const ph=w.phase=phaseOf(w,this.hour()); let s=this.choose(w,ph);
    if(!s&&w.k_out&&w.z<.4&&ph!='wash'&&sun(this.now(),this.hour())>0){const l=this.lawn.filter(p=>Math.hypot(p[0]-w.x,p[1]-w.y)<9),p=pick(l.length?l:this.lawn);s={k:'walk',out:1,x:p[0],y:p[1],z:p[2],yaw:rnd(0,6.28),pose:'stand',say:'庭を歩いています',ap:this.nav.near(...p)}}
    if(!s){const f=w.z>3?1:0,l=this.open.filter(p=>(p[2]>3?1:0)==f&&Math.abs(p[2]-w.z)<.4),p=pick(l.length?l:this.open); s={k:'walk',x:p[0],y:p[1],z:p[2],yaw:rnd(0,6.28),pose:'stand',say:'家の中を歩いています',ap:this.nav.near(...p)}}
    if(snapped&&s.who&&s.who!=w)s=this.spots.find(o=>o.k=='relax'&&!this.busy(o,w)&&(!o.adult||!w.kid)&&!o.kid&&!o.deck&&!o.out)||s;
    w.goal=s; if(!s.who)s.who=w; const until=ph=='eat'||ph=='sleep'?1e9:s.k=='walk'?rnd(1.5,4):s.k=='wash'?rnd(9,14):s.out?rnd(28,75):rnd(18,48);
    w.act=until; w.run=ph=='play'&&w.kid&&Math.random()<.45; w.say=s.say;
    if(snapped){Object.assign(w,{x:s.x,y:s.y,z:s.z,yaw:s.yaw,state:'act',path:null}); w.act*=rnd(.2,1); if(s.k=='walk'){const h=this.nav.height(s.x,s.y,s.z); if(h!==null)w.z=h}
      if(ph!='sleep'&&Math.random()<.3&&s.ap>=0){const near=(s.out?this.lawn:this.open).filter(p=>Math.abs(p[2]-w.z)<(s.out?.2:.6)&&Math.hypot(p[0]-w.x,p[1]-w.y)<3&&Math.hypot(p[0]-w.x,p[1]-w.y)>1.2); if(near.length){const p=pick(near);[w.x,w.y,w.z]=p;this.go(w)}} w.k_out=!!s.out; return}
    this.go(w);
  }
  go(w){ // walk to the goal, stepping down from a seat or a bunk first
    const nav=this.nav, z=w.home??w.z; w.home=w.gz=undefined; let a=nav.near(w.x,w.y,z,1.6); if(a<0)a=nav.near(w.x,w.y,z>3?3.97:.57,1.6); const p=nav.path(a,w.goal.ap); if(!p){this.fail(w,'行き方がわからなくて困っています');return}
    const st=nav.pos(a); w.path=p; w.pi=1; w.stuck=0; if(Math.hypot(st[0]-w.x,st[1]-w.y)>.12||Math.abs(st[2]-w.z)>.05)this.hopTo(w,st,'go',w.was?.climb); else w.state='go' }
  hopTo(w,to,next,climb){w.state='hop';w.from=[w.x,w.y,w.z];w.to=to;w.next=next;w.climb=climb;w.k=0;w.dur=climb?1.7:clamp(Math.hypot(to[0]-w.x,to[1]-w.y)/.9,.35,.9)}
  fail(w,say){this.release(w);w.state='trouble';w.act=3.4;w.say=say;w.path=null}
  error(msg,sec=7){if(!this.on)return; this.alarm=sec; this.alarmMsg=msg}          // something in the app itself went wrong: everybody looks worried

  // ---- one step of life
  tick(dt=0){
    const h=this.hour(), el=sun(this.now(),h), n=this.now(), s=slot(h), dark=clamp((9-el)/7,0,1), late=s[1]=='sleep', up=h>=22.5||h<6.5;
    this.ctx.date=n; const lv=late?[up?.09:.14,up?.09:.8,.09,up?.02:.3]:s[1]=='wash'?[.6,.8,.5,.5]:[1,1,1,.8], want=lv.map(v=>v*dark), z=this.zones??=want.slice(); want.forEach((v,i)=>z[i]+=(v-z[i])*(dt?Math.min(1,dt*1.5):1)); this.el=this.el===undefined||!dt||Math.abs(el-this.el)<.5?el:this.el+(el-this.el)*Math.min(1,dt*2); setSky(this.el,z); this.night=clamp((3-el)/12,0,1); if(this.sun)this.sun.intensity=.55+.35*(1-this.night);
    const p=v=>String(v).padStart(2,'0'), tx=`${p(n.getHours())}:${p(n.getMinutes())}:${p(n.getSeconds())}`; if(tx!=this.clockText){this.clockText=tx;$('lclock').innerHTML=`${tx.slice(0,5)}<small>${tx.slice(5)}</small>`;$('lclock').dateTime=tx; if(this.ready)$('lphase').textContent=(this.preview?'見本　':'')+(this.alarm>0?this.alarmMsg:s[2]); $('lphase').classList.toggle('bad',this.alarm>0)}
  }
  update(dt){
    if(!this.on)return; if(this.game){for(let r=Math.min(dt,.2);r>.001&&this.game;r-=.05)this.game.update(Math.min(r,.05));return} if(dt>4&&this.ready)this.snap(); dt=Math.min(dt,.1); this.t+=dt; this.tick(dt); if(!this.ready)return; const h=this.hour(); this.alarm=Math.max(0,this.alarm-dt); this.warm=Math.max(0,(this.warm||0)-dt);
    if(season.day()!=this.fieldDay&&(this.fieldT=(this.fieldT||0)+dt)>.8){this.fieldT=0;this.refield()} for(const w of people)this.live(w,dt,h); this.group(dt); this.moveDoors(dt); this.render(dt); this.followCam(dt); if(this.follow)this.who();
  }
  live(w,dt,h){
    const nav=this.nav; if(w.state!='trouble'&&w.state!='hop'&&phaseOf(w,h)!=w.phase){w.leaving=1; if(w.state=='go'){w.was=null;this.plan(w)}else this.leave(w)}
    if(w.state=='go')this.follow_(w,dt);
    else if(w.state=='hop'){w.k=Math.min(1,w.k+dt/w.dur); const k=w.k,e=k*k*(3-2*k),[a,b]=[w.from,w.to]; if(w.climb){const up=b[2]>a[2],v=clamp(up?k/.7:(k-.3)/.7,0,1),s=clamp(up?(k-.62)/.38:k/.38,0,1);w.x=a[0]+(b[0]-a[0])*s;w.y=a[1]+(b[1]-a[1])*s;w.z=a[2]+(b[2]-a[2])*v;w.ph+=dt*8}else{w.x=a[0]+(b[0]-a[0])*e;w.y=a[1]+(b[1]-a[1])*e;w.z=a[2]+(b[2]-a[2])*e;w.ph+=dt*5} if(w.goal&&w.next=='act')this.aim(w,w.goal.yaw,dt*1.4); if(k==1){w.state=w.next;w.hop=0;}}
    else if(w.state=='act'){w.act-=dt; const s=w.goal; if(s.out&&w.act>2&&this.el<-1)w.act=rnd(0,2); if(s.tag)this.tag(w,dt); else this.aim(w,s.yaw,dt); if(w.act<=0)this.leave(w)}
    else if(w.state=='trouble'){w.act-=dt; if(w.act<=0){w.was=null;this.plan(w)}}
  }
  leave(w){w.was=w.goal;w.home=w.goal&&w.goal.ap>=0?nav_z(this.nav,w.goal.ap):undefined;this.plan(w)}
  aim(w,yaw,dt){let d=(yaw-w.yaw)%(2*PI);if(d>PI)d-=2*PI;if(d<-PI)d+=2*PI;w.yaw+=d*Math.min(1,dt*7)}
  follow_(w,dt){
    const nav=this.nav,p=w.path[w.pi]; if(!p){this.arrive(w);return}
    let dx=p[0]-w.x,dy=p[1]-w.y,d=Math.hypot(dx,dy); if(d<.07){w.pi++;return}
    const slope=Math.abs(p[2]-w.z)>.13&&Math.abs(p[2]-w.z)>d*.4; w.onStairs=slope; const v=(w.run&&!slope?w.speed*1.75:slope?w.speed*.55:w.speed)*(w.hurry||1), st=Math.min(d,v*dt); dx/=d;dy/=d;
    let sx=0,sy=0; for(const o of people){if(o==w||o.state=='hop'||Math.abs(o.z-w.z)>.5)continue;const ex=w.x-o.x,ey=w.y-o.y,e=Math.hypot(ex,ey);if(e<.42&&e>.001){const f=(.42-e)/.42*(o.state=='go'?1:.5);sx+=(ex/e-dy*.6)*f;sy+=(ey/e+dx*.6)*f}}
    let nx=w.x+dx*st+(slope?0:sx*dt*.9),ny=w.y+dy*st+(slope?0:sy*dt*.9),g=nav.height(nx,ny,w.gz??w.z); if(g===null){nx=w.x+dx*st;ny=w.y+dy*st;g=nav.height(nx,ny,w.gz??w.z)}
    const gone=Math.hypot(nx-w.x,ny-w.y); w.stuck=gone<st*.25?w.stuck+dt:0; if(w.stuck>2.5){this.fail(w,'こみあっていて通れません');return}
    w.x=nx;w.y=ny;if(g!==null)w.gz=g;w.z+=((w.gz??w.z)-w.z)*Math.min(1,dt*(slope?9:14)); this.aim(w,Math.atan2(dx,-dy),dt*1.3); w.ph+=gone/(w.b.leg*(w.run?3:1.95))*2*PI*(slope?1.6:1);
  }
  arrive(w){const s=w.goal; w.path=null; w.gz=undefined; if(!s){this.plan(w);return} if(s.who&&s.who!=w){this.fail(w,'先に使われていて困っています');return} s.who=w; w.k_out=!!s.out; if(s.k=='walk'||s.tag){w.state='act';return} this.hopTo(w,[s.x,s.y,s.z],'act',s.climb)}
  // tag: one child chases, the others keep away
  tag(w,dt){const g=w.goal.tag,L=g=='lawn',l=people.filter(o=>o.goal?.tag==g&&o.state=='act'); if(!l.includes(this.oni[g]))this.oni[g]=pick(l); w.run=true; w.rest=Math.max(0,(w.rest||0)-dt); if(w.rest>0||l.length<2)return;
    if(w==this.oni[g]){let b=null,bd=9;for(const o of l)if(o!=w&&o!=w.just){const d=Math.hypot(o.x-w.x,o.y-w.y);if(d<bd){bd=d;b=o}} if(b&&bd<.48){this.oni[g]=b;b.rest=1.3;b.just=w;b.path=null;w.path=null;w.rest=.2;return} if(b&&(!w.path||(w.re=(w.re||0)-dt)<0)){w.path=this.nav.path(this.nav.near(w.x,w.y,w.z),this.nav.near(b.x,b.y,b.z));w.pi=1;w.re=.6}}
    else if(!w.path){const o=this.oni[g],c=[...Array(6)].map(()=>L?[rnd(.6,8.2),rnd(-6,-2.9)]:[rnd(1.6,4.9),rnd(.7,4.9)]).sort((a,b)=>Math.hypot(b[0]-o.x,b[1]-o.y)-Math.hypot(a[0]-o.x,a[1]-o.y))[0];w.path=this.nav.path(this.nav.near(w.x,w.y,w.z),this.nav.near(c[0],c[1],L?0:.57));w.pi=1}
    if(w.path){if(!w.path[w.pi])w.path=null;else{this.follow_(w,dt);if(w.state!='act'){w.state='act';w.goal??=null;if(!w.goal)this.plan(w)}}}}
  group(dt){ // balls go round their circle, bubbles drift
    for(const b of this.balls){const l=people.filter(w=>w.state=='act'&&w.goal?.group==b.g); b.show=l.length>0; if(!l.length){b.from=null;continue} if(!l.includes(b.at)){b.at=l[0];b.f=null} const hand=w=>[w.x+Math.sin(w.yaw)*.3,w.y-Math.cos(w.yaw)*.3,w.z+w.b.H*.55];
      if(!b.f){b.wait=(b.wait??.6)-dt;const p=hand(b.at);b.at.throw=clamp(.25-b.wait,0,.25)*4;if(l.length<2){p[2]=b.at.z+.11+Math.abs(Math.sin(this.t*3.2))*(b.at.b.H*.45);b.p=p}else{b.p=p;if(b.wait<=0){const to=pick(l.filter(w=>w!=b.at));b.f={a:p,to,k:0};b.at.throw=1}}}
      else{b.f.k+=dt/.75;const q=hand(b.f.to),k=Math.min(1,b.f.k);b.p=[0,1,2].map(i=>b.f.a[i]+(q[i]-b.f.a[i])*k);b.p[2]+=Math.sin(k*PI)*.55;b.at.throw=Math.max(0,1-k*2);if(k==1){b.at.throw=0;b.at=b.f.to;b.f=null;b.wait=rnd(.4,1.1)}}}
    for(const w of people)if(w.state=='act'&&w.goal?.blow&&Math.random()<dt*2.4&&this.bubbles.length<36)this.bubbles.push({p:[w.x+Math.sin(w.yaw)*.3,w.y-Math.cos(w.yaw)*.3,w.z+w.b.H*.8],v:[Math.sin(w.yaw)*rnd(.2,.5)+rnd(-.1,.1),-Math.cos(w.yaw)*rnd(.2,.5)+rnd(-.1,.1)],r:rnd(.02,.055),a:rnd(3.5,7)});
    for(const b of this.bubbles){b.a-=dt;b.p[0]+=b.v[0]*dt;b.p[1]+=b.v[1]*dt;b.p[2]+=(.13+Math.sin(this.t*2+b.r*99)*.08)*dt} this.bubbles=this.bubbles.filter(b=>b.a>0);
  }
  // ---- drawing
  see(z){const m=this.ctx.mode();return m=='f1'?z<3.2:m=='f2'?z>2.6:m=='walk'?Math.abs(z+1-this.ctx.eye.y)<2.4:true}
  render(dt){
    const S=this.stage,t=this.t,M=this.M??=new T.Matrix4(),Q=this.Q??=new T.Quaternion(),UP=new T.Vector3(0,1,0),one=new T.Vector3(1,1,1),at=(x,y,z,yaw=0)=>M.compose(new T.Vector3(x,z,-y),Q.setFromAxisAngle(UP,yaw),one); S.begin(); const put_=(k,x,y,z)=>S.put(k,at(x,y,z,x*9),1,1,1,this.col.wood), hand=m=>[m.elements[12],-m.elements[14],m.elements[13]]; const mode=this.ctx.mode(); this.fold??=0;
    for(const w of people){
      const s=w.goal,act=w.state=='act',alarm=this.alarm>0; w.low=!!s?.low; w.sit=null; let p='stand',f='calm';
      if(w.state=='go'){p=w.onStairs?'stairs':'walk';if(w.run)f='happy'}else if(w.state=='hop')p=w.climb?'climb':w.next=='act'&&s&&w.k>.45?s.pose:'walk';else if(w.state=='trouble'){p='trouble';f=(t+w.o)%2.4<.5?'cry':'trouble'}
      else if(act){p=s.tag?(w.path?'walk':'stand'):s.pose;f={eat:'chew',tea:'calm',read:'down',belly:'down',sleep:'sleep',blocks:'happy',draw:'down',brush:'talk',cook:'down',toss:'happy',dance:s.group=='song'?'sing':'happy',blow:'talk',legs:'happy',scrawl:'down',hopper:'happy',pick:'down',sow:'down',water:'happy',hoe:'talk',lookup:'wow'}[p]||'calm';if(s.tag)f=w==this.oni[s.tag]?(w.rest>0?'wow':'talk'):'happy';if(w.path&&s.tag)w.onStairs=false}
      if(p=='toss'&&!this.balls.some(b=>b.g==s.group&&b.show))p='stand';
      if(!alarm&&act&&['seiza','hug','legs','chair','tea'].includes(p)&&(t*.2+w.o)%3<1.1)f=(t*3+w.o)%1<.5?'talk':'happy';
      const wave=w.hi>0||!alarm&&mode=='walk'&&(w.state=='act')&&['stand','walk','legs','hug','seiza'].includes(p)&&Math.hypot(this.ctx.eye.x-w.x,-this.ctx.eye.z-w.y)<1.6; w.hi=Math.max(0,(w.hi||0)-dt);
      if(alarm){if(p!='sleep'&&w.state!='hop'){if(act&&['eat','tea','read','seiza','hug','legs','chair','blocks'].includes(p)){w.sit=p=='tea'||p=='eat'||p=='read'?(s.low?'seiza':'chair'):p;p='worry'}else if(p!='belly'&&w.state!='go')p='trouble'}f=(t+w.o)%3<.4?'cry':'trouble'}
      w.hop=p=='hopper'?Math.abs(Math.sin(t*4.2+w.o))*.16:0; const goal=POSE[p](w,t),q=w.q,k=1-Math.exp(-dt*(p=='walk'||p=='stairs'||p=='climb'?16:8)),kk=this.warm>2.9?1:k; for(const n in REST)q[n]+=((goal[n]??REST[n])-q[n])*kk;
      if(wave&&p!='sleep'&&p!='belly'){const v=POSE.wave(w,t);q.aR+=(v.aR-q.aR)*Math.min(1,k*2);q.aRo=v.aRo;q.eR=.35;f='happy'}
      if(q.lie&&Math.abs(q.lie)<.01)q.lie=0; if(p=='eat'){const u=clamp(Math.sin(t*1.35+w.o)*1.3+.1,0,1);f=u>.72?'bite':(t+w.o)%5<1.6?'happy':'chew'} if(f=='calm'&&(t*.9+w.o*3.1)%3.4<.13)f='blink'; w.face=f;
      const vis=w.vis=!w.hide&&this.see(w.z), mk=this.marks[w.i]; mk.visible=false; if(!vis)continue; w.out=w.z<.44&&!(s?.k=='sleep'&&act); draw(S,w,q); if(w.z<.3&&!indoor(w.x,w.y)&&this.night<.9){const L=w.b.H*(q.hip>0||q.lL>1.2?.34:.55);S.put('shade',at(w.x-L*.32,w.y+L*.36,w.z+.03,-.73),w.b.sw*2.6,1,L+w.b.sw*1.2)}
      const icon=alarm&&f!='sleep'?(w.i%3==0?'alarm':'trouble'):w.state=='trouble'?'trouble':f=='sleep'?'zzz':f=='sing'?'note':null; if(icon&&!(icon=='zzz'&&(t*.5+w.o)%3<1)){const z=icon=='zzz',r=z?(t*.5+w.o)%3-1:0;mk.visible=true;mk.material=ICON[icon];const v=z?.2+.05*r:.21;mk.scale.set(v,v,1);mk.position.copy(w.top);mk.position.y+=w.b.hr+(z?.1+r*.13:.18+Math.sin(t*4+w.o)*.015)}
      if(act&&p!='worry'){const h=w.handR; if(p=='eat')S.put('stick',h,1,1,1,this.col.wood); if(p=='draw'||p=='brush')S.put(p=='draw'?'chalk':'stick',h,1,1,p=='draw'?1:.8,p=='draw'?this.col.cream:this.col.aqua); if(p=='blow')S.put('stick',h,1,1,1,this.col.aqua); if(p=='scrawl')S.put('chalk',h,1,1,1,TOPS[w.i%12]);
        if(p=='water'){S.put('can',at(...hand(h),w.yaw).multiply(TILT),1,1,1,TOPS[(w.i*3)%12]);const f=[Math.sin(w.yaw),-Math.cos(w.yaw)],a=hand(h);for(let i=0;i<5;i++){const k=(t*1.9+i/5)%1;S.put('drop',at(a[0]+f[0]*(.27+k*.16)+Math.sin(i*9)*.03,a[1]+f[1]*(.27+k*.16)+Math.cos(i*9)*.03,w.z+(a[2]-w.z-.1)*(1-k*k)+.02),1,1,1,this.col.water)}}
        if(p=='hoe'){const u=.5+.5*Math.sin(t*2.3+w.o),e=-.95+u*1.75,k=w.kid?.72:1;S.put('hoe',M.compose(new T.Vector3().setFromMatrixPosition(h),Q.setFromUnitVectors(UP,new T.Vector3(Math.sin(w.yaw)*Math.cos(e),Math.sin(e),Math.cos(w.yaw)*Math.cos(e))),one),k,k,k,this.col.wood)} if(p=='sow')S.put('trowel',h,1,1,1,this.col.red);
        if(s.basket){const a=w.yaw+1.15;put_('basket',w.x+Math.sin(a)*.36,w.y-Math.cos(a)*.36,w.z)}
        if(s.scrawl)for(let i=0;i<3;i++){const a=w.yaw+(i-1)*.7;S.put('scrawl',at(w.x+Math.sin(a)*.5,w.y-Math.cos(a)*.5,w.z+.012,a+i),.8+i*.15,1,.8+i*.15,TOPS[(w.i+i*4)%12])}
        if(p=='read'){M.copy(w.handR);const a=new T.Vector3().setFromMatrixPosition(w.handR).add(new T.Vector3().setFromMatrixPosition(w.handL)).multiplyScalar(.5);Q.setFromEuler(new T.Euler(.75,w.yaw,0,'YXZ'));S.put('book',M.compose(a,Q,one),1,1,1,TOPS[w.i%12])} if(p=='belly'){S.put('book',at(w.x+Math.sin(w.yaw)*w.b.H*.72,w.y-Math.cos(w.yaw)*w.b.H*.72,w.z+.01,w.yaw),1,1,1,TOPS[(w.i+3)%12])}
        if(p=='tea')S.put('bowl',M.copy(h),.7,1.1,.7,this.col.tea); if(s.blocks)for(let i=0;i<4;i++){const a=w.i*2+i*1.9;S.put('block',at(s.x+Math.sin(w.yaw)*.42+Math.cos(a)*.1*(i%3),s.y-Math.cos(w.yaw)*.42+Math.sin(a)*.1*(i%3),s.z+(i==3?.105:.035),a),1,1,1,TOPS[(i*3+w.i)%12])}}
    }
    const h=this.hour(), meal=slot(h)[1]=='eat', put=(k,x,y,z,yaw,sx,sy,sz,c)=>{if(this.see(z))S.put(k,at(x,y,z,yaw),sx,sy,sz,c)}, g=(o,on,sp=3)=>{o.g=clamp((o.g??(on?1:0))+(on?dt:-dt)*sp,0,1);return this.warm>2.9?o.g=on?1:0:o.g};
    const tb=g(this.tableG??={},meal,1.6); if(tb>.02){for(const[x,y]of FOLD)put('table',x,y,.57+.355*tb,0,1,tb,1);for(const x of[8.06,10.64])put('stool',x,3.62,.57+.46*tb,0,1,tb,1)}
    this.seats.forEach((s,i)=>{const w=s.who,e=g(s.m??={},meal&&!!w,2); if(e<.03)return; const[x,y]=s.plate,a=s.yaw,fx=Math.sin(a),fy=-Math.cos(a),rx=Math.cos(a),ry=Math.sin(a),snack=h>14.9&&h<15.6,z=s.top+.002; put('plate',x+fx*.07,y+fy*.07,z,a,e,e,e,this.col.cream); put('dish',x+fx*.07,y+fy*.07,z+.012,a,e,e,e,snack?this.col.cookie:this.col.meat); if(!snack){put('greens',x+fx*.07,y+fy*.07,z+.012,a,e,e,e,this.col.green);put('bowl',x-rx*.09-fx*.05,y-ry*.09-fy*.05,z,a,e,e,e,TOPS[(i*5)%12]);put('rice',x-rx*.09-fx*.05,y-ry*.09-fy*.05,z,a,e,e,e,this.col.white)} put('bowl',x+rx*.1-fx*.05,y+ry*.1-fy*.05,z,a,e*.8,e,e*.8,snack?this.col.white:this.col.soup)});
    for(const b of this.beds){const w=b.w,e=g(b,w.phase=='sleep',1.8); if(e<.03||!this.see(b.z))continue; const inn=w.state=='act'&&w.goal==b.s,ln=b.len,wd=b.big?.86:b.built?.74:.76,yaw=face(-b.hx,-b.hy),cx=b.x+b.hx*ln/2,cy=b.y+b.hy*ln/2,m=b.built?0:.09; if(!b.built)put('mat',cx,cy,b.z,yaw,wd,m*e,ln,this.col.cream);
      const hd=w.b.leg+w.b.foot+.12+w.b.torso+w.b.hr; put('pillow',b.x+b.hx*(b.big?hd-.02:hd),b.y+b.hy*hd,b.z+m-.005,yaw,.36*e,.075*e,.24*e,this.col.white);
      const ql=w.b.leg+w.b.foot+w.b.torso*(b.big?.86:.72)+.16; b.q=(b.q??.1)+((inn?(b.big?.4:.27)+Math.sin(t*1.25+w.o)*.012:.1)-(b.q??.1))*Math.min(1,dt*5+(this.warm>2.9?1:0)); put('quilt',b.x+b.hx*ql/2,b.y+b.hy*ql/2,b.z+m-.01,yaw,(wd+.03)*e,b.q*e,ql,TOPS[(w.i*5+2)%12])}
    for(const b of this.balls)if(b.show&&b.p)put('toy',b.p[0],b.p[1],b.p[2],t,1,1,1,b.col); for(const b of this.bubbles){const r=b.r*Math.min(1,b.a*4);put('bubble',b.p[0],b.p[1],b.p[2],0,r,r,r)}
    if(this.cook[0].who||this.cook[1].who)put('pan',7.68,8.72,.57+.93,0,1,1,1,this.col.pan);
    const n=this.now(),hm=n.getHours()%12+n.getMinutes()/60,mm=n.getMinutes()+n.getSeconds()/60,ss=n.getSeconds(); for(const[x,y,z,yaw]of this.dials()){if(!this.see(z-1.5))continue; put('dial',x,y,z,yaw,1,1,1,this.col.white);put('rim',x,y,z,yaw,1,1,1,this.col.wood);[[hm/12,.016,.095,.022],[mm/60,.011,.14,.026],[ss/60,.005,.145,.03]].forEach(([a,wd,ln,d],i)=>{at(x,y,z,yaw).multiply(new T.Matrix4().makeTranslation(0,0,d)).multiply(new T.Matrix4().makeRotationZ(-a*2*PI));S.put('hand',M,wd,ln,1,i==2?this.col.red:this.col.ink)})}
    S.end(); const m=mode; this.floors[0].visible=m!='f2'&&(m!='walk'||this.ctx.eye.y<3.6); this.floors[1].visible=m=='f2'||m=='walk'&&this.ctx.eye.y>=3.6; for(const f of this.floors)f.material.opacity=.34-.14*this.night;
  }
  dials(){return this.dial??=[[5.62,5.45,2.05,0,-1],[11.6,3.1,3.0,1,0]].map(([x,y,z,dx,dy])=>{const rc=new T.Raycaster(new T.Vector3(dx?10.5:x,z,dy?-4.9:-y),new T.Vector3(dy?0:1,0,dy?-1:0),0,2);const h=rc.intersectObject(this.ctx.get().cur.userData.col,false).sort((a,b)=>a.distance-b.distance)[0];const d=h?h.distance-.02:.5;return dx?[10.5+d,y,z,W_]:[x,4.9+d,z,S_]})}
  props(){this.col=Object.fromEntries(Object.entries({wood:'#a9764c',cream:'#f1ead9',white:'#fbfaf5',tea:'#6d8f86',aqua:'#7fc4c9',meat:'#b5673a',cookie:'#d9a25e',green:'#6f9a3f',soup:'#6b2b22',pan:'#c8553d',ink:'#2a2624',red:'#c8401b',water:'#9fd0e6'}).map(([k,v])=>[k,C(v)])); this.marks=people.map(()=>{const s=new T.Sprite(ICON.zzz);s.visible=false;s.renderOrder=9;this.ctx.sc.add(s);return s})}
  shadow(){ // people cast a soft shadow on see-through sheets laid over the floors
    const s=this.sun=new T.DirectionalLight(0xfff4e2,.9); s.position.set(3.2,14,3.4); s.target.position.set(6,0,-3); s.castShadow=true; s.shadow.mapSize.set(2048,2048); s.shadow.radius=5; s.shadow.normalBias=.02; Object.assign(s.shadow.camera,{left:-8.5,right:8.5,top:7.5,bottom:-7.5,near:3,far:19}); this.ctx.sc.add(s,s.target); this.ctx.rd.shadowMap.enabled=true; this.ctx.rd.shadowMap.type=T.PCFSoftShadowMap;
    const sheet=(L,z)=>{const g=new T.Group();const m=new T.ShadowMaterial({opacity:.34,color:0x2a1c10});g.material=m;for(const[x0,x1,y0,y1,dz=0]of L){const p=new T.Mesh(new T.PlaneGeometry(x1-x0,y1-y0).rotateX(-PI/2),m);p.position.set((x0+x1)/2,z+dz,-(y0+y1)/2);p.receiveShadow=true;g.add(p)}this.ctx.sc.add(g);return g};
    this.floors=[sheet([[.05,7.25,.05,5.4],[.05,2.65,5.4,8.15],[2.65,4.5,5.4,6.35],[3.7,5.4,6.4,7.6],[7.25,11.75,1,4.55],[7.25,10.9,4.55,9],[0,11.8,-2.1,-.1,-.02],[7.3,11.8,-.1,.75,-.02]],.578),sheet([[1,7.2,.98,4.5],[2.75,5.4,4.6,5.42,-.02]],3.978)] }
  // ---- doors people use slide or swing open for them
  cutDoors(g){
    if(this.doors.has(g))return; const L=[];
    for(const[x0,x1,y0,y1,z0,z1,cx,mv]of[[2.5,3.24,-.05,.006,.58,2.45,2.87,-.6],[3.13,3.87,-.05,.006,.58,2.45,3.5,.6],[8.85,9.59,.87,.916,.58,2.6,9.22,-.58],[9.48,10.22,.87,.916,.58,2.6,9.85,.58],[2.8,3.6,4.44,4.66,3.95,5.92,null,[2.84,4.55]],[4.6,5.4,4.44,4.66,3.95,5.92,null,[4.64,4.55]],[12.69,12.815,5.2,6.62,.14,2.1,null,{y:-.58,at:5.605}],[12.69,12.815,5.2,6.62,.14,2.1,null,{y:.58,at:6.225}]]){
      const sd=mv.y!==undefined, d={x:(x0+x1)/2,y:sd?5.91:(y0+y1)/2,z:sd?.3:z0,mv,m:[],k:0};
      for(const m of[...g.children]){const u=m.userData; if(!/^f[12]$/.test(u.l)||!(Array.isArray(mv)?/white0|iron/:sd?/alu|frost/:/alu|glass/).test(u.m))continue; const P=m.geometry.attributes.position,I=m.geometry.index.array,box=i=>{const x=P.getX(i),y=-P.getZ(i),z=P.getY(i);return x>x0&&x<x1&&y>y0&&y<y1&&z>z0&&z<z1},tri=[];
        for(let i=0;i<I.length;i+=3)if(box(I[i])&&box(I[i+1])&&box(I[i+2]))tri.push(i); if(!tri.length)continue;
        const id=i=>Math.round(P.getX(i)*500)+','+Math.round(P.getY(i)*500)+','+Math.round(P.getZ(i)*500),par={},find=a=>{while(par[a]!=a)a=par[a];return a}; for(const i of tri){const a=[0,1,2].map(j=>id(I[i+j]));a.forEach(k=>par[k]??=k);par[find(a[1])]=find(a[0]);par[find(a[2])]=find(a[0])} const ex={}; for(const i of tri)for(let j=0;j<3;j++){const r=find(id(I[i+j])),x=sd?-P.getZ(I[i+j]):P.getX(I[i+j]),e=ex[r]??=[9,-9];e[0]=Math.min(e[0]==9?x:e[0],x);e[1]=Math.max(e[1]==-9?x:e[1],x)}
        const take=new Set(tri.filter(i=>{const e=ex[find(id(I[i]))];return sd?Math.abs((e[0]+e[1])/2-mv.at)<.32&&e[1]-e[0]<.8:cx===null||Math.abs((e[0]+e[1])/2-cx)<.04})); if(!take.size)continue; const A=[],B=[]; for(let i=0;i<I.length;i+=3)(take.has(i)?A:B).push(I[i],I[i+1],I[i+2]);
        m.geometry.setIndex(new T.BufferAttribute(new Uint32Array(B),1)); const n=m.geometry.clone(); n.setIndex(A); const o=new T.Mesh(n,m.material); o.userData={...u}; o.renderOrder=m.renderOrder; o.visible=m.visible; g.add(o); d.m.push(o)}
      L.push(d)}
    this.doors.set(g,L) }
  moveDoors(dt,shut){const g=this.ctx.get().cur,L=shut?[...this.doors.values()].flat():g&&this.doors.get(g); if(!L)return; for(const d of L){const on=!shut&&people.some(w=>Math.abs(w.z-d.z)<.4&&Math.abs(w.x-d.x)<.75&&Math.abs(w.y-d.y)<.7&&(w.state=='go'||w.state=='hop')),k=d.k=clamp(d.k+(on?dt:-dt)*2.6,0,1),e=k*k*(3-2*k); for(const m of d.m){if(Array.isArray(d.mv)){const a=e*1.45,[x,y]=d.mv;m.rotation.y=a;m.position.set(x-x*Math.cos(a)+y*Math.sin(a),0,-y+x*Math.sin(a)+y*Math.cos(a))}else if(d.mv.y!==undefined)m.position.z=-d.mv.y*e;else m.position.x=d.mv*e}}}
  // ---- controls
  ui(){
    const chip=(host,l,f)=>{l.forEach((r,i)=>{const b=document.createElement('button');b.type='button';b.textContent=r[0];b.onclick=()=>f(r,i);host.append(b)})};
    chip($('lcams'),CAMS,(r,i)=>this.cam(i)); chip($('ltimes'),PREVIEW,r=>{this.preview=r[1]===null?null:{h:r[1],t0:performance.now()};this.alarm=0;this.zones=null;this.tick();if(this.ready)this.snap();this.press()}); this.press();
    addEventListener('offline',()=>this.error('通信エラー。みんな困っています',9)); let down=null; const cv=this.ctx.cv;
    cv.addEventListener('pointerdown',e=>down=[e.clientX,e.clientY]); cv.addEventListener('pointerup',e=>{if(this.on&&this.ready&&down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<7)this.tap(e);down=null}); $('lwho').onclick=()=>{this.follow=null;$('lwho').hidden=true};
  }
  press(){[...$('ltimes').children].forEach((b,i)=>b.setAttribute('aria-pressed',(this.preview?.h??null)===PREVIEW[i][1])); [...$('lcams').children].forEach((b,i)=>b.setAttribute('aria-pressed',i==this.camI&&this.ctx.mode()==CAMS[i][1]))}
  cam(i){const[,m,c]=CAMS[i]; this.follow=null;$('lwho').hidden=true; this.ctx.go(m); this.camI=i; if(!c){const{cam,oc}=this.ctx;cam.position.sub(oc.target).multiplyScalar(clamp(1/cam.aspect,1,1.3)).add(oc.target);oc.update()} if(c){const{cam,oc,V}=this.ctx,w=clamp(1.15/cam.aspect,1,1.9),t=V(...c.slice(3)),p=V(...c.slice(0,3)).sub(t).multiplyScalar(w).add(t);cam.position.copy(p);oc.target.copy(t);oc.update()} this.press();this.ctx.redraw()}
  tap(e){if(this.game)return;const r=this.ctx.cv.getBoundingClientRect(),v=new T.Vector3();let b=null,bd=1e9;for(const w of people){if(!w.vis||!w.top)continue;v.copy(w.top);v.y-=w.goal?.pose=='sleep'?0:w.b.H*.15;const z=v.distanceTo(this.ctx.cam.position);v.project(this.ctx.cam);if(v.z>1)continue;const d=Math.hypot((v.x+1)/2*r.width-(e.clientX-r.left),(1-v.y)/2*r.height-(e.clientY-r.top));if(d<34&&d+z*.6<bd){bd=d+z*.6;b=w}} if(!b)return; this.follow=b;b.hi=1.6;this.who();$('lwho').hidden=false}
  who(){const w=this.follow,s=w.goal,x=`<b>${w.name}</b>${w.kid?w.age+'さい':'おとな'}<span>${this.alarm>0?'エラーが起きて困っています':w.state=='trouble'?w.say:w.state=='act'?(s?.say||''):w.phase=='sleep'?'寝床へ向かっています':w.phase=='eat'?'ごはんに向かっています':w.run?'走っています':'歩いています'}</span>`; if(x!=this.whoText){this.whoText=x;$('lwho').firstElementChild.innerHTML=x}}
  followCam(dt){const w=this.follow,{oc,cam}=this.ctx; if(!w||this.ctx.mode()=='walk')return; if(!w.vis&&w.state=='go'){const m=w.z>2.9?'f2':'f1';if(this.ctx.mode()!=m&&(m=='f2'||w.z<2.7))this.ctx.go(m)} const d=new T.Vector3(w.x,w.z+.5,-w.y).sub(oc.target).multiplyScalar(Math.min(1,dt*3));oc.target.add(d);cam.position.add(d)}
}
const nav_z=(n,k)=>n.pos(k)[2], TILT=new T.Matrix4().makeRotationX(.5), indoor=(x,y)=>x>-.1&&x<12.7&&y>-2.1&&y<9.3;
// ---- where people may walk outside: the lawn, the ways round the house, the field's furrows and the paved yard.
// Not the drive, the gate, the garage or anywhere by the bath house
const crest=y=>{const k=(y-FIELD.y0-.225)/.9;return Math.abs(k-Math.round(k))*.9}, inField=(x,y)=>x>FIELD.x0&&x<FIELD.x1&&y>FIELD.y0&&y<FIELD.y1&&Math.abs(x-FIELD.path)>.65;
const land=(x,y)=>{ // height of the ground
  if(inField(x,y)){const F=FIELD,W=x<F.path,e=T.MathUtils.smoothstep(Math.min(x-(W?F.x0:F.path+.65),(W?F.path-.65:F.x1)-x,y-F.y0,F.y1-y),0,.25);return .03+e*(.09+.075*Math.sin((y-F.y0)*2*PI/.9))}
  return Math.abs(x-FIELD.path)<=.65&&y>FIELD.y0-.5&&y<FIELD.y1+.4||x>12.8&&x<16&&y>4&&y<8||x>12.9&&x<18.5&&y>12.1&&y<14.6?.05:x>10.3&&x<11.4&&y>11?.03:0};
const BUSH=[[-3.2,-3.8,.6],[-2.3,-4.6,.5],[15.8,-2.2,.7],[16.6,-3,.5],[15.6,2.4,.6],[1.2,-6.6,.6],[6.2,-7.6,.6],[13.4,-6.8,.7],[14.4,-7.3,.5],[16.6,9.2,.6],[-5.5,-5.5,.35],[14.9,-4.4,.5],[17.8,-6.2,.5],[14.2,-1.2,.75],[16.4,-1.9,.6],[13.9,10.6,.6],[14.9,-3.6,.2],[13.2,-1.9,.2],[17.4,3.4,.15],[10.1,11.3,.15],[-6.4,20.6,.25],[6.6,22,.3],[20.6,20.2,.3],[21.3,16.6,.25],[12.2,13.2,.25],[12.2,15.4,.25],...[12.6,14.4,16.2].flatMap(y=>[[11.6,y,.12],[12.8,y,.12]])];
const yard=(x,y)=>{
  if(!(y<-2.2&&y>-8.1&&x>-6.6&&x<18.2||x>12&&x<18.3&&y>-8.1&&y<14.5||y>9.75&&y<21.8&&x>-1&&x<13||y>11.2&&y<21.8&&x>-8&&x<=-1||x>18.2&&x<23&&y>12.3&&y<21.8||x<0&&x>-6.6&&y<-.4&&y>-8.1))return false;
  if(x>11.4&&x<13.1&&y>16.8||y>11.95&&y<20.8&&Math.abs(Math.abs(x-FIELD.path)-.72)<.16||x>10.25&&x<11.5&&y>12.4&&y<14.2)return false;         // blueberries, the kiwi hoops, the sleeper steps
  if(inField(x,y)&&crest(y)<.2)return false;                                                                                                // the rows themselves
  return !BUSH.some(([a,b,r])=>(x-a)**2+(y-b)**2<(r+.12)**2)};
// rooms nobody walks into: toilets, the bath, the futon closet and everything west of the house
const keep=(x,y,z)=>z<.28&&!(x>.1&&x<12.9&&y>-2.1&&y<9.3)?(yard(x,y)||y>-2.7&&y<-2&&x>6.3&&x<9.2):x>.12&&x<12.9&&y>(x>6.3&&x<9.2?-2.6:-2.02)&&!(z<3&&(y>6.38&&x>2.66&&x<3.68||x>5.42&&x<7.3&&y>6.36||x>1.82&&x<2.7&&y>7.95||z<1.3&&x>4.42&&x<5.62&&y>5.42&&y<6.36||x<1.9&&y<.95&&y>-.05))&&!(z>3&&y>4.47&&x<2.7);

{
// ルールと つよさの数字
const GOAL=10,TIME=90,RIVALS=29,
 TOP=[50,4],EASYTOP=[40,3.2], // いちばん強い相手の点 = [0] + [1]×つづけて1いの回数
 MIX=5,ODD=1.5,SHAPE=5,LIKE=10,BORED=2;
const $=i=>document.getElementById(i),rnd=n=>Math.floor(Math.random()*n),pick=a=>a[rnd(a.length)],calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const NAMES='ぬるりん ボヨヨン モジャぞう ペロきち グニャ子 ドテまる ムニョス へそ太 ピロリ ゲロッパ トンカチ ビヨンド ワカメちゃん モゴモゴ ズコー プルルン ガチャぴこ のびすけ タコじい もちお ブリキン ふわりこ バナナン ゴロすけ チョビひげ ネバネバ ポコたろう ギョロ美 くねくね'.split(' ');
const SIZEW=[[0,1,'あたまが でっかい'],[0,-1,'あたまが ちっちゃい'],[1,1,'くびが ながーい'],[2,1,'おなかが まんまる'],[2,-1,'からだが ほそーい'],[3,1,'てあしが ながーい'],[3,-1,'てあしが みじかい']];
const plain=()=>({p:Array(10).fill(0),z:[0,0,0,0],s:0,c:0}),copy=o=>JSON.parse(JSON.stringify(o));
let S={streak:0,easy:false,mute:false,last:null,looks:[],wins:0,best:0};
try{const o=JSON.parse(localStorage.getItem('hen-chara'));if(o&&typeof o.streak=='number')S={...S,...o}}catch(e){}
const save=()=>{try{localStorage.setItem('hen-chara',JSON.stringify(S))}catch(e){}};

// しんさいん
function makeJudges(){const ks=[1,2,3,4,5,6,7].sort(()=>Math.random()-.5),sz=pick(SIZEW),sk=rnd(2),co=1+rnd(6);
 const a=[{t:'k',k:ks[0]},{t:'z',k:sz},rnd(2)?{t:'k',k:ks[1]}:{t:sk?'s':'c',k:co}];return a}
const wish=j=>j.t=='k'?`${KINDS[j.k]}を 3つ`:j.t=='z'?j.k[2]:`${j.t=='s'?'はだ':'ふく'}が ${COLORS[j.k][0]}`;
const like=(j,L)=>j.t=='k'?Math.min(1,L.p.filter(k=>k==j.k).length/3):j.t=='z'?clamp(L.z[j.k[0]]*j.k[1]/.8,0,1):+(L[j.t]==j.k);
function score(L,J,last){const odd=L.p.filter(k=>k),mix=new Set(odd).size*MIX+odd.length*ODD,shape=L.z.reduce((a,v)=>a+Math.abs(v)*SHAPE,0),
 jd=J.reduce((a,j)=>a+like(j,L)*LIKE,0),bore=last?L.p.filter((k,i)=>k&&k==last.p[i]).length*BORED:0;
 return{mix:Math.round(mix),shape:Math.round(shape),jd:Math.round(jd),bore,sum:Math.max(0,Math.round(mix)+Math.round(shape)+Math.round(jd)-bore)}}
const randLook=(h=.1)=>({p:Array.from({length:10},()=>Math.random()<h?0:1+rnd(7)),z:[0,0,0,0].map(()=>+(Math.random()*2-1).toFixed(2)),s:rnd(3)?0:rnd(7),c:rnd(3)?0:rnd(7)});
// あいても おなじ点のつけかた。ねらいの点に近い かっこうを さがす
function rival(target,J){let L=randLook(1-clamp(target/75,.1,1)),d=Math.abs(score(L,J).sum-target);
 for(let i=0;i<400&&d>.5;i++){const M=copy(L),r=rnd(16);if(r<10)M.p[r]=rnd(8);else if(r<14)M.z[r-10]=+(Math.random()*2-1).toFixed(2);else M[r==14?'s':'c']=rnd(7);const e=Math.abs(score(M,J).sum-target);if(e<=d){L=M;d=e}}return L}
function makeRivals(J){const t=S.easy?EASYTOP:TOP,top=t[0]+t[1]*S.streak+rnd(5)-2,nm=[...NAMES].sort(()=>Math.random()-.5);
 return Array.from({length:RIVALS},(_,i)=>{const L=rival(Math.round(top-(i?(3+i*(top-12)/RIVALS):0)),J);return{n:nm[i],L,v:score(L,J).sum}})}

// おと
let ac;const wake=()=>{try{ac=ac||new(window.AudioContext||webkitAudioContext)();ac.resume()}catch(e){}};
function beep(f,t=0,d=.12,type='triangle',v=.16,to){if(!ac||S.mute)return;const o=ac.createOscillator(),g=ac.createGain(),n=ac.currentTime+t;o.type=type;o.frequency.setValueAtTime(f,n);if(to)o.frequency.exponentialRampToValueAtTime(to,n+d);g.gain.setValueAtTime(v,n);g.gain.exponentialRampToValueAtTime(.001,n+d);o.connect(g).connect(ac.destination);o.start(n);o.stop(n+d)}
const boing=()=>beep(180+rnd(260),0,.2,'sine',.25,500+rnd(500)),tune=a=>a.forEach((f,i)=>beep(f,i*.13,.26,'square',.08));

let G=null,screen='',tab=0,chip=0,timers=[];
const TABS=[['かお',[0,1,2,3]],['からだ',[4,5,6,'z','s']],['ふく',[7,8,9,'c']]],CH={z:'のばす',s:'いろ',c:'いろ'};
const later=(f,t)=>timers.push(setTimeout(f,calm?Math.min(t,50):t)),stop=()=>{timers.forEach(clearTimeout);timers=[]};
function go(n){stop();$('conf').innerHTML='';screen=n;for(const e of document.querySelectorAll('.scr'))e.classList.toggle('on',e.id==n)}
const crown=f=>`<svg viewBox="0 0 30 26"><path d="M4 23L2 7l8 6 5-10 5 10 8-6-2 16z" fill="${f?'#ffd21f':'#b3245a'}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/></svg>`;
function judge(i,m){const s=['#ffcf9e','#c98a50','#f6b9a0'][i],h=['<path d="M8 34Q4 6 32 6T56 34Q50 20 32 20T8 34Z" fill="#8d8aa0"/>','<circle cx="32" cy="9" r="9" fill="#3b2333"/><path d="M9 32Q8 10 32 10T55 32Q44 18 32 20T9 32Z" fill="#3b2333"/>','<path d="M12 18H52V12H44V0H20V12H12Z" fill="#9a5be0"/>'][i];
 return `<svg viewBox="0 0 64 64" aria-hidden="true"><g stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"><circle cx="32" cy="36" r="25" fill="${s}"/>${h}${m>1?'<path d="M17 34q5-7 10 0M37 34q5-7 10 0" fill="none"/><path d="M19 42Q32 46 45 42Q43 57 32 57T19 42Z" fill="#f0343c"/>':`<circle cx="23" cy="34" r="2"/><circle cx="41" cy="34" r="2"/><path d="${m?'M23 46Q32 53 41 46':'M24 50Q32 43 40 50'}" fill="none"/>`}</g></svg>`}

function title(){go('title');const D=[{p:[1,5,4,2,3,5,7,6,5,6],z:[.3,.5,.4,.3],s:0,c:0},{p:[6,1,2,7,7,6,2,4,1,2],z:[.6,.2,.3,.2],s:0,c:0},{p:[3,6,7,6,1,2,3,7,6,1],z:[.2,.7,-.3,.5],s:0,c:0}];
 $('who').innerHTML=D.map(d=>`<div>${doll(d)}</div>`).join('');$('tS').textContent=S.streak?`いま ${S.streak}かい つづけて 1い！`:S.wins?`おうさまに なった かず：${S.wins}`:'';$('tS').hidden=!S.streak&&!S.wins;
 $('start').textContent=S.streak?'つづける':'はじめる';$('easy').textContent=S.easy?'やさしい：オン':'やさしい：オフ';$('easy').className=S.easy?'on2':''}
function round(){const J=makeJudges();G={J,L:plain(),hist:[],left:TIME,done:false};tab=chip=0;go('play');
 $('cr').innerHTML=Array.from({length:GOAL},(_,i)=>crown(i<S.streak)).join('');$('cr').setAttribute('aria-label',`つづけて1い ${S.streak}かい`);icon();clock();panel();draw()}
function icon(){$('snd').setAttribute('aria-label',S.mute?'おとを だす':'おとを けす');$('snd').innerHTML=`<svg width="26" viewBox="0 0 26 24"><path d="M2 8h5l7-6v20l-7-6H2z" fill="${INK}"/><path d="${S.mute?'M18 8l7 8m0-8l-7 8':'M18 7q4 5 0 10M21 4q7 8 0 16'}" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/></svg>`}
function clock(){$('tm').hidden=S.easy;$('tm').textContent=Math.ceil(G.left);$('tm').className=G.left<=10?'hot big':'big'}
function draw(pop){$('me').innerHTML=doll(G.L);if(pop){$('me').classList.remove('pop');void $('me').offsetWidth;$('me').classList.add('pop')}
 $('mi').style.clipPath=`inset(${100-Math.min(100,score(G.L,G.J,S.last).sum)}% 0 0)`;
 $('jd').innerHTML=G.J.map((j,i)=>{const v=like(j,G.L),m=v>=1?2:v>0?1:0;return `<div class="j ${m>1?'ok':''}">${judge(i,m)}<span>${wish(j).replace('うちゅう','うちゅう<wbr>')}</span></div>`}).join('');$('undo').disabled=!G.hist.length}
function panel(){const s=TABS[tab][1][chip];
 $('tabs').innerHTML=TABS.map((t,i)=>`<button data-t="${i}" aria-pressed="${i==tab}">${t[0]}</button>`).join('');
 $('chips').innerHTML=TABS[tab][1].map((c,i)=>`<button data-c="${i}" aria-pressed="${i==chip}">${CH[c]||SLOTS[c]}</button>`).join('');
 $('opt').innerHTML=s=='z'?['あたま','くび','おなか','てあし'].map((n,i)=>`<label class="sl"><span>${n}</span><input type="range" id="z${i}" data-z="${i}" min="-1" max="1" step=".05" value="${G.L.z[i]}"></label>`).join(''):
  '<div class="grid">'+(typeof s=='string'?COLORS.map((c,i)=>`<button data-o="${i}" aria-pressed="${G.L[s]==i}"><span class="sw" style="background:${c[1]||'conic-gradient(#f0443a,#ffd21f,#3dbb4a,#2f86ff,#9a5be0,#f0443a)'}"></span>${c[0]}</button>`):
  KINDS.map((k,i)=>`<button data-o="${i}" aria-pressed="${G.L.p[s]==i}">${thumb(s,i,G.L)}${k}${i&&S.last&&S.last.p[s]==i?'<em>あきた</em>':''}</button>`)).join('')+'</div>'}
const keep=()=>{G.hist.push(copy(G.L));if(G.hist.length>60)G.hist.shift()};
$('tabs').onclick=e=>{const b=e.target.closest('button');if(b){tab=+b.dataset.t;chip=0;beep(520);panel()}};
$('chips').onclick=e=>{const b=e.target.closest('button');if(b){chip=+b.dataset.c;beep(620);panel()}};
$('opt').onclick=e=>{const b=e.target.closest('[data-o]');if(!b||G.done)return;const s=TABS[tab][1][chip],o=+b.dataset.o;keep();if(typeof s=='string')G.L[s]=o;else G.L.p[s]=o;boing();
 for(const q of $('opt').querySelectorAll('button'))q.setAttribute('aria-pressed',q==b);draw(1)};
let sliding=false;
$('opt').addEventListener('input',e=>{const i=e.target.dataset.z;if(i==null||G.done)return;if(!sliding){keep();sliding=true}G.L.z[i]=+e.target.value;draw()});
$('opt').addEventListener('change',()=>{sliding=false;boing()});
$('undo').onclick=()=>{if(G.hist.length){G.L=G.hist.pop();beep(300);panel();draw(1)}};
$('rnd').onclick=()=>{keep();G.L=randLook(.25);boing();panel();draw(1)};
$('done').onclick=()=>finish();
$('snd').onclick=()=>{S.mute=!S.mute;save();icon()};
$('easy').onclick=()=>{S.easy=!S.easy;save();title()};
$('start').onclick=()=>{wake();tune([523,659,784]);round()};

function finish(){if(G.done)return;G.done=true;const me={n:'きみ',me:true,L:copy(G.L),...score(G.L,G.J,S.last)};me.v=me.sum;
 G.all=[me,...makeRivals(G.J)].sort((a,b)=>b.v-a.v||(b.me?1:0)-(a.me?1:0));G.me=me;G.rank=G.all.indexOf(me)+1;
 if(G.rank==1){S.streak++;S.looks.push(me.L)}else{G.lost=S.streak;S.streak=0;S.looks=[]}
 S.best=Math.max(S.best,S.streak);S.last=me.L;G.win=S.streak>=GOAL;if(G.win){G.looks=S.looks;S.wins++;S.streak=0;S.looks=[];S.last=null}save();
 go('show');$('star').innerHTML='';$('star').innerHTML=doll(me.L);$('star').style.animation='none';void $('star').offsetWidth;$('star').style.animation='';
 $('cards').innerHTML=[['まぜこぜ',me.mix],['かたち',me.shape],['しんさいん',me.jd]].map(([n,v])=>`<div>${n}<b>${v}</b></div>`).join('');$('sum').textContent='';$('see').style.visibility='hidden';
 [...$('cards').children].forEach((c,i)=>later(()=>{c.classList.add('up');beep(330+i*110,0,.2,'square',.1)},1200+i*450));
 later(()=>{$('sum').textContent=`${me.v}てん`+(me.bore?`（あきた −${me.bore}）`:'');$('sum').style.fontSize=me.bore?'26px':'';$('see').style.visibility='';tune([392,523,659])},2700)}
$('see').onclick=ranking;
function ranking(){go('rank');const l=$('list');l.innerHTML=G.all.map((e,i)=>i?`<button data-i="${i}" class="${e.me?'mine':''}"><span class="n">${i+1}い</span><span class="d">${doll(e.L)}</span><span>${e.n}</span><span>${e.v}てん</span></button>`:
  `<button data-i="0" class="top ${e.me?'mine':''}"><span class="n">1い ${e.n}</span><span class="d" style="display:block">${doll(e.L,{crown:1})}</span>${e.v}てん</button>`).join('');
 const top=G.all[0];$('home').hidden=G.win;$('next').textContent=G.win?'おうさまに なる！':G.rank==1?'つぎの ショーへ':'もういちど';
 $('rT').textContent='30いから 見ていくよ…';
 const end=()=>{if(G.seen)return;G.seen=true;$('rT').textContent=G.rank==1?(G.win?'10かい つづけて 1い！':`やった！ つづけて ${S.streak}かい 1い！ あと ${GOAL-S.streak}かい`):`きみは ${G.rank}い。1いまで あと ${top.v-G.me.v}てん！`+(G.lost?' 0かいから やりなおし。':'');if(G.rank==1){tune([523,659,784,1047,784,1047]);party()}else tune([440,392,349])};
 G.end=end;if(calm){l.scrollTop=0;end();return}
 l.scrollTop=l.scrollHeight;G.roll={y:l.scrollHeight-l.clientHeight,t:0,from:l.scrollHeight-l.clientHeight}}
const halt=()=>{if(G&&G.roll){G.roll=null;G.halted=performance.now();G.end()}};
for(const e of['pointerdown','wheel'])$('list').addEventListener(e,halt,{passive:true});
$('list').onclick=e=>{const b=e.target.closest('button');if(!b||performance.now()-(G.halted||-999)<500)return;const q=G.all[b.dataset.i];$('vN').textContent=`${+b.dataset.i+1}い ${q.n}　${q.v}てん`;$('vD').innerHTML=doll(q.L,{crown:b.dataset.i=='0'});$('view').classList.add('on')};
$('vX').onclick=()=>$('view').classList.remove('on');
$('mine').onclick=()=>{halt();document.querySelector('#list .mine').scrollIntoView({block:'center',behavior:calm?'auto':'smooth'})};
$('home').onclick=()=>{halt();title()};
$('next').onclick=()=>{halt();G.win?ending():round()};
function ending(){go('win');$('wH').innerHTML=doll(G.me.L,{crown:1});$('wA').innerHTML=G.looks.map(L=>`<div>${doll(L)}</div>`).join('');party();later(party,1500);tune([523,523,659,784,784,1047,988,1047,1319])}
$('again').onclick=title;
function party(){if(calm)return;$('conf').innerHTML=Array.from({length:50},()=>`<i style="left:${rnd(100)}%;background:${COLORS[1+rnd(6)][1]};animation-delay:${Math.random()}s"></i>`).join('');setTimeout(()=>$('conf').innerHTML='',3800)}
let was=0;function frame(t){const dt=Math.min(.1,(t-was)/1000);was=t;
 if(screen=='play'&&!S.easy&&!G.done&&!document.hidden){const o=Math.ceil(G.left);G.left-=dt;if(Math.ceil(G.left)!=o){clock();if(G.left<=10)beep(880,0,.06)}if(G.left<=0)finish()}
 if(screen=='rank'&&G.roll){const r=G.roll;r.t=Math.min(1,r.t+dt/7);const y=r.from*(1-r.t*r.t*(3-2*r.t)),l=$('list');if(Math.floor(y/92)!=Math.floor(r.y/92))beep(240+r.t*600,0,.05,'square',.06);r.y=y;l.scrollTop=y;if(r.t>=1)halt()}
 requestAnimationFrame(frame)}
requestAnimationFrame(frame);title();
if(location.hash=='#test')window.GAME={get G(){return G},S,score,makeJudges,makeRivals,randLook,like,finish,round,draw,panel,ranking,plain,save};
}

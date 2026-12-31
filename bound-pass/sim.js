// Where the ball goes, and rounds that can always be solved. No drawing here.
// The player stands at z=0 and looks toward -z. +x is the player's right.
export const HOLD=.4, BOUNCE=-5.5, FRIEND=-13, AIM=1.9, BALL=.2, POST=.26, RUN=1.9;
const DIR={left:-1,straight:0,right:1};
const rnd=(a,b)=>a+Math.random()*(b-a), pick=a=>a[Math.floor(Math.random()*a.length)];

// One pass: straight to the bounce at bx, then on with its spin. slow stretches the time only.
export function makePath(from,bx,dir,back,slow,posts){
  const z0=back?FRIEND+.4:-HOLD, z2=back?-HOLD:FRIEND+.4, d1=Math.abs(BOUNCE-z0), d2=Math.abs(z2-BOUNCE);
  const s=DIR[dir]*(back?.75:1), p={from,bx,dir,back,z0,z2,s,r:d2/d1,t1:d1/9.6*slow,t2:d2/9.6*slow};
  p.end=bx+(bx-from)*p.r+2.6*s; p.total=p.t1+p.t2; p.hit=null;
  for(let i=1;i<=160&&!p.hit;i++){const t=p.total*i/160,q=at(p,t),k=posts.findIndex(o=>Math.hypot(q.x-o.x,q.z-o.z)<POST+BALL);if(k>=0)p.hit={t,post:k}}
  return p}
export function at(p,t){
  if(t<p.t1){const u=t/p.t1;return{x:p.from+(p.bx-p.from)*u,y:1.1+(BALL-1.1)*u+.8*u*(1-u),z:p.z0+(BOUNCE-p.z0)*u}}
  const u=(t-p.t1)/p.t2;
  return{x:p.bx+(p.bx-p.from)*p.r*u+p.s*(1.15*u+1.45*u*u),y:BALL+(1.1-BALL)*u+2.6*u*(1-u),z:BOUNCE+(p.z2-BOUNCE)*u}}

export const makePosts=()=>[-1.9,0,1.9].map(x=>({x:x+rnd(-.4,.4),z:-8.5+rnd(-.7,.7)}));

// Where every aim ends up with one hand, in 4 cm steps, leaving out those that hit a post
const ends=(dir,posts)=>{const l=[];for(let b=-AIM;b<=AIM;b+=.04){const p=makePath(0,b,dir,false,1,posts);if(!p.hit)l.push(p.end)}return l};
const wide=(l,x,reach)=>l.filter(e=>Math.abs(e-x)<reach).length*.04;
// How much of the aiming range (in metres) reaches a friend standing at fx
export const windowFor=(fx,dir,posts,reach)=>wide(ends(dir,posts),fx,reach);

// A place for the friend where the called hand works and the other two mostly do not
export function makeCall(dir,posts,reach){const ok=[],E={};for(const d in DIR)E[d]=ends(d,posts);
  for(let x=-3;x<=3.01;x+=.2){
    if(dir=='right'&&x<.6||dir=='left'&&x>-.6||dir=='straight'&&Math.abs(x)>1.9)continue;
    if(wide(E[dir],x,reach)<.4||Object.keys(DIR).some(d=>d!=dir&&wide(E[d],x,reach)>.2))continue;
    ok.push(x)}
  return ok.length?pick(ok):null}

// The friend's pass back: never into a post, and it ends on the side that was called.
// The friend may take a few steps first; path.from says where to.
export function makeReturn(dir,posts,slow){const ok=[];
  for(let x=-1.8;x<=1.81;x+=.3)for(let b=-2.4;b<=2.4;b+=.12){const p=makePath(x,b,dir,true,slow,posts),e=p.end;
    if(p.hit)continue;
    if(dir=='right'?e>.8&&e<RUN:dir=='left'?e<-.8&&e>-RUN:Math.abs(e)<.45)ok.push(p)}
  return ok.length?pick(ok):null}

// Keeps the posts where they are whenever that can be solved
export function makeRound(dir,posts,reach){
  for(let i=0;i<60;i++){const fx=makeCall(dir,posts,reach);if(fx!=null)return{fx,posts};posts=makePosts()}
  return null}

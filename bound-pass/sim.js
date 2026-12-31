// Where the ball goes, and posts that always leave a way through. No drawing here.
// The player stands at z=0 and looks toward -z. +x is the player's right.
export const HOLD=.4, BOUNCE=-6.5, FRIEND=-16, BALL=.2, POST=.26, RUN=1.9;
const DIR={left:-1,straight:0,right:1};
const rnd=(a,b)=>a+Math.random()*(b-a), pick=a=>a[Math.floor(Math.random()*a.length)];

// One pass: straight to the bounce at bx, then on with its spin. slow stretches the time only.
export function makePath(from,bx,dir,back,slow,posts){
  const z0=back?FRIEND+.4:-HOLD, z2=back?-HOLD:FRIEND+.4, d1=Math.abs(BOUNCE-z0), d2=Math.abs(z2-BOUNCE);
  const s=DIR[dir]*(back?.58:1), p={from,bx,dir,back,z0,z2,s,r:d2/d1,t1:d1/9.6*slow,t2:d2/9.6*slow};
  p.end=bx+(bx-from)*p.r+3.4*s; p.total=p.t1+p.t2; p.hit=null;
  for(let i=1;i<=240&&!p.hit;i++){const t=p.total*i/240,q=at(p,t),k=posts.findIndex(o=>Math.hypot(q.x-o.x,q.z-o.z)<POST+BALL);if(k>=0)p.hit={t,post:k}}
  return p}
export function at(p,t){
  if(t<p.t1){const u=t/p.t1;return{x:p.from+(p.bx-p.from)*u,y:1.1+(BALL-1.1)*u+.8*u*(1-u),z:p.z0+(BOUNCE-p.z0)*u}}
  const u=(t-p.t1)/p.t2;
  return{x:p.bx+(p.bx-p.from)*p.r*u+p.s*(1.7*u+1.7*u*u),y:BALL+(1.1-BALL)*u+2.6*u*(1-u),z:BOUNCE+(p.z2-BOUNCE)*u}}

// The ball a button throws: always the same three lanes
export const lane=(dir,slow,posts)=>makePath(0,0,dir,false,slow,posts);
const near=(dir,o)=>{const p=lane(dir,1,[]);let m=9;for(let i=0;i<=60;i++){const q=at(p,p.t1+p.t2*i/60);m=Math.min(m,Math.hypot(q.x-o.x,q.z-o.z))}return m};

// Three posts with wide gaps. One or two of the lanes are open, and none is a close call.
export function makePosts(){
  const want=pick(['101','010','110','011']);
  for(let i=0;i<3000;i++){
    const a=rnd(2.6,4.2),b=rnd(2.6,4.2),x=rnd(-4.4,4.4-a-b);if(a+b>8.8)continue;const posts=[x,x+a,x+a+b].map(x=>({x,z:-11.6+rnd(-.5,.5)}));
    const gap=Object.keys(DIR).map(d=>Math.min(...posts.map(o=>near(d,o)))),hit=POST+BALL;
    if(gap.map(g=>g>hit+.22?1:g<hit-.12?0:'x').join('')==want)return posts}
  return[-2.8,0,2.8].map(x=>({x,z:-11.6}))}

// The friend's pass back: never into a post, and it ends on the side that was called.
// The friend may take a few steps first; path.from says where to.
export function makeReturn(dir,posts,slow){const ok=[];
  for(let x=-1.8;x<=1.81;x+=.3)for(let b=-2.4;b<=2.4;b+=.12){const p=makePath(x,b,dir,true,slow,posts),e=p.end;
    if(p.hit)continue;
    if(dir=='right'?e>.8&&e<RUN:dir=='left'?e<-.8&&e>-RUN:Math.abs(e)<.45)ok.push(p)}
  return ok.length?pick(ok):null}

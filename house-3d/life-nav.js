// Where people can walk: a 10 cm grid over the model's own collision mesh.
// In and around the house it is flood-filled from the main hall and heights come from the mesh, so stairs and the
// raised deck need no special data. The open garden is too large for that: there big empty squares are taken whole.
import * as T from 'three';
export const CELL=.1;
const X0=-9.2,Y0=-8.4,W=326,H=306,LEV=1.3,N=4;                      // plan rectangle in metres, one key per 1.3 m of height
const NEAR=(x,y)=>x>-.2&&x<12.9&&y>-2.6&&y<9.4;                     // the part that is flood-filled
const STAIR=(x,y)=>x>3.55&&x<7.3&&y>5.35&&y<6.45;
// the sliding windows and upstairs doors open for people (life.js moves them), so the grid runs straight through
const OPEN=(x,y)=>(x>2.6&&x<3.78&&y>-.36&&y<.3)||(x>8.98&&x<10.1&&y>.6&&y<1.25)||(x>12.4&&x<12.95&&y>5.4&&y<6.42);
// how high a step may be: the stairs, the deck's garden step and the entrance hall are higher than the rest
const RISE=(x,y)=>STAIR(x,y)?.45:y<-1.9||x>11&&y>4.5&&y<7?.35:.26;
const key=(i,j,z)=>(Math.max(0,Math.min(N-1,Math.floor(z/LEV)))*H+j)*W+i;
const D8=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.414],[1,-1,1.414],[-1,1,1.414],[-1,-1,1.414]];

// scratch for the path search, shared by all grids
const G=new Float32Array(W*H*N),P=new Int32Array(W*H*N),S=new Uint32Array(W*H*N),done=new Uint32Array(W*H*N); let RUN=0;

export class Nav{
  // solids: BVH-backed meshes; keep(x,y,z): false for places nobody should enter
  constructor(solids,keep){this.solids=solids;this.keep=keep;this.z=new Float32Array(W*H*N).fill(-1);this.wide=new Uint8Array(W*H*N);this.list=[];}
  at(i,j){return[X0+(i+.5)*CELL,Y0+(j+.5)*CELL]}
  cell(x,y){return[Math.floor((x-X0)/CELL),Math.floor((y-Y0)/CELL)]}
  drop(x,y,top,far=3){ // height of the first surface below `top`
    const rc=this.rc??=Object.assign(new T.Raycaster(),{firstHitOnly:true}); rc.set(new T.Vector3(x,top,-y),new T.Vector3(0,-1,0)); rc.far=far; let d=1/0;
    for(const s of this.solids){const h=rc.intersectObject(s,false)[0]; if(h)d=Math.min(d,h.distance)} return d<1/0?top-d:null}
  clear(x,y,lo,hi,r){const b=this.box??=new T.Box3(),I=this.I??=new T.Matrix4(); b.min.set(x-r,lo,-y-r); b.max.set(x+r,hi,-y+r); return !this.solids.some(s=>s.geometry.boundsTree.intersectsBox(b,I))}
  async build(seeds,alive=()=>true,land=()=>0){
    const q=[]; const put=(i,j,z)=>{const k=key(i,j,z); if(this.z[k]>=0)return; this.z[k]=-2-z; q.push([i,j,z,k])};
    for(const[x,y,z]of seeds){const[i,j]=this.cell(x,y),g=this.drop(x,y,z+.6); if(g!==null)put(i,j,g)}
    let t=performance.now();
    for(let n=0;n<q.length;n++){
      if(n%64==0&&performance.now()-t>12){await new Promise(r=>setTimeout(r)); if(!alive())return null; t=performance.now()}
      const[i,j,z,k]=q[n],[x,y]=this.at(i,j),st=STAIR(x,y);
      if(!this.keep(x,y,z)||!OPEN(x,y)&&!(st?this.clear(x,y,z+.5,z+1.05,.06):this.clear(x,y,z+.3,z+1.1,.13)))continue;
      this.z[k]=z; this.list.push(k); this.wide[k]=!st&&this.clear(x,y,z+.15,z+1.1,.3)?1:0;
      for(const[a,b]of D8.slice(0,4)){const u=i+a,v=j+b; const[x2,y2]=this.at(u,v); if(!NEAR(x2,y2))continue; const g=this.drop(x2,y2,z+.75,1.4); if(g===null||Math.abs(g-z)>Math.max(RISE(x,y),RISE(x2,y2)))continue; const kk=key(u,v,g); if(this.z[kk]==-1)put(u,v,g)}
    }
    for(let k=0;k<this.z.length;k++)if(this.z[k]<-1)this.z[k]=-1;
    // the garden: a square with nothing in it needs one test, otherwise it is cut in four
    const box=(i,j,n,r)=>{const b=this.box,[x,y]=this.at(i,j),a=CELL/2; b.min.set(x-a-r+.05,.3,-(y-a+n*CELL)-r+.05); b.max.set(x-a+n*CELL+r-.05,1.1,-y+a+r-.05); return !this.solids.some(s=>s.geometry.boundsTree.intersectsBox(b,this.I))};
    const fill=(i,j,n,r,f)=>{if(i>=W||j>=H)return; if(box(i,j,n,r)){for(let b=j;b<Math.min(H,j+n);b++)for(let a=i;a<Math.min(W,i+n);a++)f(a,b)}else if(n>1){const h=n/2;fill(i,j,h,r,f);fill(i+h,j,h,r,f);fill(i,j+h,h,r,f);fill(i+h,j+h,h,r,f)}};
    for(let j=0;j<H;j+=32)for(let i=0;i<W;i+=32){ if(performance.now()-t>12){await new Promise(r=>setTimeout(r)); if(!alive())return null; t=performance.now()}
      fill(i,j,32,.13,(a,b)=>{const[x,y]=this.at(a,b),k=b*W+a; if(NEAR(x,y)||!this.keep(x,y,0))return; this.z[k]=land(x,y); this.list.push(k)});
      fill(i,j,32,.3,(a,b)=>{const k=b*W+a,[x,y]=this.at(a,b); if(this.z[k]>=0&&!NEAR(x,y))this.wide[k]=1}) }
    return this}
  near(x,y,z,max=1.2){ // closest walkable cell
    const[i,j]=this.cell(x,y),R=Math.ceil(max/CELL); let best=-1,bd=1/0;
    for(let b=-R;b<=R;b++)for(let a=-R;a<=R;a++){const u=i+a,v=j+b; if(u<0||v<0||u>=W||v>=H)continue; for(let l=0;l<N;l++){const k=(l*H+v)*W+u,h=this.z[k]; if(h<0||Math.abs(h-z)>1)continue; const d=a*a+b*b+Math.abs(h-z)*(h<.3&&z>.45?120:20); if(d<bd){bd=d;best=k}}} return best}
  pos(k){const c=k%(W*H); return[...this.at(c%W,c/W|0),this.z[k]]}
  height(x,y,z){const[i,j]=this.cell(x,y); if(i<0||j<0||i>=W||j>=H)return null; let r=null,bd=.5; for(let l=0;l<N;l++){const h=this.z[(l*H+j)*W+i]; if(h>=0&&Math.abs(h-z)<bd){bd=Math.abs(h-z);r=h}} return r}
  step(k,d){const c=k%(W*H),i=c%W+d[0],j=(c/W|0)+d[1]; if(i<0||j<0||i>=W||j>=H)return-1; const z=this.z[k]; let r=-1,bd=.46; for(let l=0;l<N;l++){const n=(l*H+j)*W+i,h=this.z[n]; if(h>=0&&Math.abs(h-z)<bd){bd=Math.abs(h-z);r=n}} return r}
  path(a,b){ // A*; returns [[x,y,z],...] or null when there is no way
    if(a<0||b<0)return null; if(a==b)return[this.pos(b)]; const A0=this.pos(a),T0=this.pos(b); if(A0[2]<.3&&T0[2]<.3&&this.sees(A0,T0))return[A0,T0];
    const run=++RUN, far=Math.hypot(A0[0]-T0[0],A0[1]-T0[1])>9?1.25:1;
    const hq=[],hp=[], push=(k,p)=>{let i=hq.length;hq.push(k);hp.push(p);while(i){const q=(i-1)>>1;if(hp[q]<=p)break;hq[i]=hq[q];hp[i]=hp[q];i=q}hq[i]=k;hp[i]=p}, pop=()=>{const r=hq[0],k=hq.pop(),p=hp.pop(),n=hq.length;if(n){let i=0;for(;;){let c=2*i+1;if(c>=n)break;if(c+1<n&&hp[c+1]<hp[c])c++;if(hp[c]>=p)break;hq[i]=hq[c];hp[i]=hp[c];i=c}hq[i]=k;hp[i]=p}return r};
    const h=k=>{const p=this.pos(k); return Math.hypot(p[0]-T0[0],p[1]-T0[1])/CELL*far}; G[a]=0;S[a]=run;P[a]=-1;push(a,h(a));
    while(hq.length){const k=pop(); if(done[k]==run)continue; done[k]=run; if(k==b)break;
      for(const d of D8){const n=this.step(k,d); if(n<0||done[n]==run)continue; if(d[0]&&d[1]&&(this.step(k,[d[0],0])<0||this.step(k,[0,d[1]])<0))continue; const g=G[k]+d[2]*(this.wide[n]?1:1.7); if(S[n]!=run||g<G[n]){S[n]=run;G[n]=g;P[n]=k;push(n,g+h(n))}}}
    if(done[b]!=run)return null;
    const raw=[]; for(let k=b;k>=0;k=P[k])raw.push(this.pos(k)); raw.reverse();
    const out=[raw[0]]; let i=0; while(i<raw.length-1){let j=Math.min(raw.length-1,i+45); while(j>i+1&&!this.sees(raw[i],raw[j]))j--; out.push(raw[j]); i=j} return out}
  // distances from one place to every place on the ground floor and outside, for many people going to the same spot
  flow(from,f){
    if(!this.next){const L=this.list.filter(k=>this.z[k]<.75),at=this.slot=new Int32Array(this.z.length).fill(-1); this.low=L; L.forEach((k,i)=>at[k]=i); this.next=new Int32Array(L.length*8).fill(-1);
      L.forEach((k,i)=>D8.forEach((d,j)=>{const n=this.step(k,d); if(n<0||at[n]<0)return; if(d[0]&&d[1]&&(this.step(k,[d[0],0])<0||this.step(k,[0,d[1]])<0))return; this.next[i*8+j]=at[n]}))}
    const n=this.low.length,X=this.next,D=f?.d??new Uint16Array(n),Q=f?.q??new Int32Array(n); D.fill(65535); let h=0,t=0; const s=this.slot[from]; if(s>=0){D[s]=0;Q[t++]=s} while(h<t){const i=Q[h++],d=D[i]+1; for(let j=0;j<8;j++){const m=X[i*8+j]; if(m>=0&&D[m]==65535){D[m]=d;Q[t++]=m}}} return{d:D,q:Q}}
  down(k,f,max=45){ // the next few metres towards the place the distances start from
    let i=this.slot[k]??-1; if(i<0||!f)return null; const p=[this.pos(k)],raw=[]; for(let s=0;s<max&&f.d[i]>0;s++){let b=-1,bd=f.d[i]; for(let j=0;j<8;j++){const m=this.next[i*8+j]; if(m>=0&&f.d[m]<bd){bd=f.d[m];b=m}} if(b<0)break; i=b; raw.push(i)}
    let a=0; while(a<raw.length){let b=raw.length-1; const q=p[p.length-1]; while(b>a&&!this.sees(q,this.pos(this.low[raw[b]])))b=(a+b)>>1; p.push(this.pos(this.low[raw[b]])); a=b+1; if(p.length>4)break} return p.length>1?p:null}
  sees(a,b){const L=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.ceil(L/.06); let z=a[2]; for(let i=1;i<=n;i++){const t=i/n,h=this.height(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,z); if(h===null||Math.abs(h-z)>.12)return false; z=h} return Math.abs(z-b[2])<.05}
}

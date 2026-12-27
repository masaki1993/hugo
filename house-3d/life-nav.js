// Where people can walk: a 10 cm grid flood-filled from the main hall over the model's own collision mesh.
// Heights come from the mesh too, so stairs and the raised garden deck need no special data.
import * as T from 'three';
export const CELL=.1;
const X0=-.2,Y0=-2.4,W=134,H=118,LEV=1.3,N=4;                       // plan rectangle in metres, one key per 1.3 m of height
const STAIR=(x,y)=>x>3.55&&x<7.3&&y>5.35&&y<6.45;
// the sliding windows and upstairs doors open for people (life.js moves them), so the grid runs straight through
const OPEN=(x,y)=>(x>2.6&&x<3.78&&y>-.36&&y<.3)||(x>8.98&&x<10.1&&y>.6&&y<1.25);
const key=(i,j,z)=>(Math.max(0,Math.min(N-1,Math.floor(z/LEV)))*H+j)*W+i;
const D8=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.414],[1,-1,1.414],[-1,1,1.414],[-1,-1,1.414]];

export class Nav{
  // solids: BVH-backed meshes; keep(x,y,z): false for places nobody should enter
  constructor(solids,keep){this.solids=solids;this.keep=keep;this.z=new Float32Array(W*H*N).fill(-1);this.wide=new Uint8Array(W*H*N);this.list=[];}
  at(i,j){return[X0+(i+.5)*CELL,Y0+(j+.5)*CELL]}
  cell(x,y){return[Math.floor((x-X0)/CELL),Math.floor((y-Y0)/CELL)]}
  drop(x,y,top,far=3){ // height of the first surface below `top`
    const rc=this.rc??=Object.assign(new T.Raycaster(),{firstHitOnly:true}); rc.set(new T.Vector3(x,top,-y),new T.Vector3(0,-1,0)); rc.far=far; let d=1/0;
    for(const s of this.solids){const h=rc.intersectObject(s,false)[0]; if(h)d=Math.min(d,h.distance)} return d<1/0?top-d:null}
  clear(x,y,lo,hi,r){const b=this.box??=new T.Box3(),I=this.I??=new T.Matrix4(); b.min.set(x-r,lo,-y-r); b.max.set(x+r,hi,-y+r); return !this.solids.some(s=>s.geometry.boundsTree.intersectsBox(b,I))}
  async build(seeds,alive=()=>true){
    const q=[]; const put=(i,j,z)=>{const k=key(i,j,z); if(this.z[k]>=0)return; this.z[k]=-2-z; q.push([i,j,z,k])};
    for(const[x,y,z]of seeds){const[i,j]=this.cell(x,y),g=this.drop(x,y,z+.6); if(g!==null)put(i,j,g)}
    let t=performance.now();
    for(let n=0;n<q.length;n++){
      if(n%64==0&&performance.now()-t>12){await new Promise(r=>setTimeout(r)); if(!alive())return null; t=performance.now()}
      const[i,j,z,k]=q[n],[x,y]=this.at(i,j),st=STAIR(x,y);
      if(!this.keep(x,y,z)||!OPEN(x,y)&&!(st?this.clear(x,y,z+.5,z+1.05,.06):this.clear(x,y,z+.3,z+1.1,.13)))continue;
      this.z[k]=z; this.list.push(k); this.wide[k]=!st&&this.clear(x,y,z+.15,z+1.1,.3)?1:0;
      for(const[a,b]of D8.slice(0,4)){const u=i+a,v=j+b; if(u<0||v<0||u>=W||v>=H)continue; const[x2,y2]=this.at(u,v),g=this.drop(x2,y2,z+.75,1.4); if(g===null||Math.abs(g-z)>(STAIR(x2,y2)?.45:.26))continue; const kk=key(u,v,g); if(this.z[kk]==-1)put(u,v,g)}
    }
    for(let k=0;k<this.z.length;k++)if(this.z[k]<-1)this.z[k]=-1;
    return this}
  near(x,y,z,max=1.2){ // closest walkable cell
    const[i,j]=this.cell(x,y),R=Math.ceil(max/CELL); let best=-1,bd=1/0;
    for(let b=-R;b<=R;b++)for(let a=-R;a<=R;a++){const u=i+a,v=j+b; if(u<0||v<0||u>=W||v>=H)continue; for(let l=0;l<N;l++){const k=(l*H+v)*W+u,h=this.z[k]; if(h<0||Math.abs(h-z)>1)continue; const d=a*a+b*b+Math.abs(h-z)*20; if(d<bd){bd=d;best=k}}} return best}
  pos(k){const c=k%(W*H); return[...this.at(c%W,c/W|0),this.z[k]]}
  height(x,y,z){const[i,j]=this.cell(x,y); if(i<0||j<0||i>=W||j>=H)return null; let r=null,bd=.5; for(let l=0;l<N;l++){const h=this.z[(l*H+j)*W+i]; if(h>=0&&Math.abs(h-z)<bd){bd=Math.abs(h-z);r=h}} return r}
  step(k,d){const c=k%(W*H),i=c%W+d[0],j=(c/W|0)+d[1]; if(i<0||j<0||i>=W||j>=H)return-1; const z=this.z[k]; let r=-1,bd=.46; for(let l=0;l<N;l++){const n=(l*H+j)*W+i,h=this.z[n]; if(h>=0&&Math.abs(h-z)<bd){bd=Math.abs(h-z);r=n}} return r}
  path(a,b){ // A*; returns [[x,y,z],...] or null when there is no way
    if(a<0||b<0)return null; if(a==b)return[this.pos(b)];
    const G=this.G??=new Float32Array(this.z.length),P=this.P??=new Int32Array(this.z.length),S=this.S??=new Uint32Array(this.z.length),run=this.run=(this.run||0)+1,T0=this.pos(b);
    const hq=[],hp=[], push=(k,p)=>{let i=hq.length;hq.push(k);hp.push(p);while(i){const q=(i-1)>>1;if(hp[q]<=p)break;hq[i]=hq[q];hp[i]=hp[q];i=q}hq[i]=k;hp[i]=p}, pop=()=>{const r=hq[0],k=hq.pop(),p=hp.pop(),n=hq.length;if(n){let i=0;for(;;){let c=2*i+1;if(c>=n)break;if(c+1<n&&hp[c+1]<hp[c])c++;if(hp[c]>=p)break;hq[i]=hq[c];hp[i]=hp[c];i=c}hq[i]=k;hp[i]=p}return r};
    const h=k=>{const p=this.pos(k); return Math.hypot(p[0]-T0[0],p[1]-T0[1])/CELL}; G[a]=0;S[a]=run;P[a]=-1;push(a,h(a));
    const done=this.done??=new Uint32Array(this.z.length);
    while(hq.length){const k=pop(); if(done[k]==run)continue; done[k]=run; if(k==b)break;
      for(const d of D8){const n=this.step(k,d); if(n<0||done[n]==run)continue; if(d[0]&&d[1]&&(this.step(k,[d[0],0])<0||this.step(k,[0,d[1]])<0))continue; const g=G[k]+d[2]*(this.wide[n]?1:1.7); if(S[n]!=run||g<G[n]){S[n]=run;G[n]=g;P[n]=k;push(n,g+h(n))}}}
    if(done[b]!=run)return null;
    const raw=[]; for(let k=b;k>=0;k=P[k])raw.push(this.pos(k)); raw.reverse();
    const out=[raw[0]]; let i=0; while(i<raw.length-1){let j=Math.min(raw.length-1,i+45); while(j>i+1&&!this.sees(raw[i],raw[j]))j--; out.push(raw[j]); i=j} return out}
  sees(a,b){const L=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.ceil(L/.06); let z=a[2]; for(let i=1;i<=n;i++){const t=i/n,h=this.height(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,z); if(h===null||Math.abs(h-z)>.12)return false; z=h} return Math.abs(z-b[2])<.05}
}

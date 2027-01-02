// 30人の なかまと、あたまに のせる かんむり、つかまった 人の ふうせん、やねの ほし。名前は ぜんぶ つくった 名前。
import * as T from 'three';
import {HEROES,hero,monster,TOON} from '../ouchi-guard/actors.js';
const PI=Math.PI, HUE=[0,.3,.62,.47];
const NAMES='アオト,カゲ,ゴウ,ルナ,ゼット,シルバ,ドラコ,コスモ,ロッソ,ミドリ,ソラマメ,クロベエ,タケマル,モモカン,ピコタ,ギンジ,ガブリン,ホシオ,ザブン,コノハ,ラムネ,ヤミー,ダイフク,キララン,ネジタ,テツノ,モグドン,ポンタロ,ナミヘ'.split(',');
// 1 .. 29。0 は あそぶ人
export const PEOPLE=[null,...NAMES.map((name,i)=>({name,kind:HEROES[i%10].id,hue:i/10|0}))];
// the same hero in other colours; skin, white and grey stay as they are
export function person(kind,hue=0){
  const o=hero(kind),c=new T.Color(),h={};
  if(hue)o.root.traverse(m=>{const a=m.geometry?.attributes.color;if(!a)return;for(let i=0;i<a.count;i++){c.fromBufferAttribute(a,i).getHSL(h);if(h.h>.03&&h.h<.1&&h.l>.3)continue;c.setHSL((h.h+HUE[hue])%1,h.s,h.l);a.setXYZ(i,c.r,c.g,c.b)}});
  o.root.scale.setScalar(.8); return o}
export function oni(){const o=monster('oni');o.hand.visible=false;o.root.scale.setScalar(.66);return o} // no club: this oni only touches
const add=(g,geo,color,x=0,y=0,z=0,basic)=>{const m=new T.Mesh(geo,basic?new T.MeshBasicMaterial({color,toneMapped:false}):new T.MeshToonMaterial({color,gradientMap:TOON.gradientMap}));m.position.set(x,y,z);g.add(m);return m};
export function crown(){
  const g=new T.Group(); add(g,new T.CylinderGeometry(.2,.17,.1,12),'#f5b82e',0,.05);
  for(let i=0;i<6;i++){const a=i*PI/3;add(g,new T.ConeGeometry(.06,.17,6),'#f5b82e',Math.sin(a)*.165,.16,Math.cos(a)*.165);add(g,new T.SphereGeometry(.03,8,6),i%2?'#e2472f':'#3f8fe0',Math.sin(a)*.17,.25,Math.cos(a)*.17)}
  return g}
const BALLOON=['#ff5a6a','#3fa7ff','#ffc928','#5fce6a'];
export function balloon(i){const g=new T.Group(),c=BALLOON[i%4];add(g,new T.SphereGeometry(.42,16,12).scale(1,1.15,1),c,0,2.75);add(g,new T.ConeGeometry(.07,.1,8),c,0,2.24);add(g,new T.CylinderGeometry(.01,.01,.9,4),'#ffffff',0,1.78);return g}
const starGeo=(()=>{const s=new T.Shape();for(let i=0;i<10;i++){const r=i%2?.13:.28,a=i*PI/5+PI/2;s[i?'lineTo':'moveTo'](Math.cos(a)*r,Math.sin(a)*r)}return new T.ExtrudeGeometry(s,{depth:.07,bevelEnabled:true,bevelSize:.03,bevelThickness:.03,bevelSegments:1}).translate(0,0,-.035)})();
const starMat=new T.MeshToonMaterial({color:'#ffc81e',emissive:'#8a5a00',gradientMap:TOON.gradientMap});
export const star=()=>new T.Mesh(starGeo,starMat);

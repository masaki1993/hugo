// Day, dusk and night for the baked model. The house keeps its baked light; this multiplies it by a sky colour
// and adds the room lamps on top. With uOn = 0 every material looks exactly as it did before.
import * as T from 'three';
// [plan x, plan y, height, zone, warm colour strength]; zones: 0 west ground floor, 1 east ground floor, 2 upstairs, 3 bath house
const LAMPS=[[5.94,2.55,2.6,0,1.5],[2.72,2.6,2.6,0,1.5],[1.5,6.2,2.5,0,1.2],[4.5,7.3,2.8,0,.6],[4.9,5.5,2.5,0,.4],
  [9.35,3.6,2.1,1,1.7],[8.9,7.9,2.8,1,1.4],[11.5,5.9,2.4,1,.9],[10.9,2.0,2.4,1,.6],
  [2.4,2.7,5.9,2,1.4],[5.8,2.7,5.9,2,1.4],[4,5.1,6.1,2,.7],[-4.3,7,2.6,3,.9],[-1.6,7.6,2.6,3,.7]];
const N=LAMPS.length;
export const U={uOn:{value:0},uDay:{value:new T.Color(1,1,1)},uGlow:{value:1},uDusk:{value:0},uNight:{value:0},
  uLp:{value:LAMPS.map(l=>new T.Vector4(l[0],l[2],-l[1],l[3]))},uLc:{value:LAMPS.map(()=>new T.Vector3())}};
const FRAG=`uniform float uOn,uGlow; uniform vec3 uDay,uLc[${N}]; uniform vec4 uLp[${N}]; varying vec3 vLw;
vec3 lampLight(vec3 p,vec3 n){
  float zone=p.x<-.1?3.:p.y>3.62?2.:p.x<7.28?0.:1., k=1.; if(p.x>12.95||p.z<-9.7)return vec3(0.); if(p.z>.03){k=.5;zone=p.y>3.4?2.:p.x<7.28?0.:1.;if(p.z>5.||p.x>11.88)return vec3(0.);}
  vec3 s=vec3(0.); for(int i=0;i<${N};i++){ if(abs(uLp[i].w-zone)>.5)continue; vec3 d=uLp[i].xyz-p; float r=dot(d,d); s+=uLc[i]*max(dot(n,d)*inversesqrt(r)*.72+.28,0.)/(1.+.3*r); } return s*k; }
`;
export function patch(m,kind=''){ // kind: 'glow' for lamps themselves, 'smooth' for people and props
  const before=m.onBeforeCompile;
  m.onBeforeCompile=(s,r)=>{ before?.call(m,s,r); Object.assign(s.uniforms,U);
    s.vertexShader='varying vec3 vLw;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvec4 lw=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nlw=instanceMatrix*lw;\n#endif\nvLw=(modelMatrix*lw).xyz;');
    const n=kind=='smooth'?'inverseTransformDirection(normal,viewMatrix)':'normalize(cross(dFdx(vLw),dFdy(vLw)))';
    s.fragmentShader=FRAG+s.fragmentShader.replace('#include <opaque_fragment>','float shade=1.;\n#ifdef USE_LIGHTMAP\nshade=mix(.42,1.,smoothstep(0.,.2,dot(lightMapTexel.rgb,vec3(.33))));\n#endif\n'+(kind=='glow'?'if(uOn>.5)outgoingLight*=uGlow;':`if(uOn>.5)outgoingLight=outgoingLight*uDay+diffuseColor.rgb*lampLight(vLw,${n})*shade;`)+'\n#include <opaque_fragment>') };
  const key='life'+kind+(m.lightMap?'L':'')+(m.userData.face?'F':''); m.customProgramCacheKey=()=>key; return m;
}
export const skyMaterial=()=>new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms:U,
  vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`varying vec3 p;uniform float uOn,uDusk,uNight;uniform vec3 uDay;
void main(){vec3 d=normalize(p);float h=max(d.y,0.);vec3 c=mix(vec3(.80,.88,.93),vec3(.30,.52,.78),pow(h,.55));
if(uOn>.5){c=mix(c,mix(vec3(1.,.55,.28),vec3(.30,.30,.52),pow(h,.45)),uDusk);c=mix(c,mix(vec3(.10,.13,.24),vec3(.02,.03,.08),pow(h,.5)),uNight);
vec3 q=d*90.,g=floor(q);float r=fract(sin(dot(g,vec3(12.98,78.23,37.72)))*43758.5);if(r>.988)c+=uNight*smoothstep(.32,.0,length(fract(q)-.5))*vec3(.9,.95,1.)*smoothstep(.05,.3,h);}
gl_FragColor=vec4(c,1.);}`});
// height of the sun in degrees for central Japan
export function sun(date,hour){const n=(date-new Date(date.getFullYear(),0,0))/864e5,dc=.4093*Math.sin(2*Math.PI*(n-81)/365),la=.611,B=2*Math.PI*(n-81)/364,eq=(9.87*Math.sin(2*B)-7.53*Math.cos(B)-1.5*Math.sin(B))/60,ha=(hour-(11.74-eq))*Math.PI/12;
  return Math.asin(Math.sin(la)*Math.sin(dc)+Math.cos(la)*Math.cos(dc)*Math.cos(ha))*180/Math.PI}
const K=[[-90,.22,.27,.45],[-9,.22,.27,.45],[-3,.42,.40,.55],[2,.86,.66,.50],[10,1,.92,.80],[20,1,1,1],[90,1,1,1]], WARM=new T.Vector3(1,.76,.48);
export function setSky(el,zones){ // zones: lamp level 0..1 for each zone
  let i=0; while(el>K[i+1][0])i++; const a=K[i],b=K[i+1],t=(el-a[0])/(b[0]-a[0]),f=j=>a[j]+(b[j]-a[j])*t;
  U.uDay.value.setRGB(f(1),f(2),f(3)); U.uNight.value=T.MathUtils.smoothstep(-el,2,9); U.uDusk.value=T.MathUtils.smoothstep(-el,-12,0)*.9;
  LAMPS.forEach((l,i)=>U.uLc.value[i].copy(WARM).multiplyScalar(l[4]*.85*zones[l[3]])); U.uGlow.value=.25+.75*Math.max(...zones,el>4?.9:0);
}

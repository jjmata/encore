(function(G){
'use strict';
const {sin,cos,PI,atan2,hypot,min,max}=Math;
const norm=a=>{const k=hypot(...a)||1;return a.map(v=>v/k)};
const cross=([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
function multiply(a,b){
 const m=new Float32Array(16);
 for(let j=0;j<16;j++)for(let k=0;k<4;k++)m[j]+=a[(j&3)+k*4]*b[(j&12)+k];
 return m;
}
function view(eye,yaw,pitch){
 const right=[cos(yaw),0,sin(yaw)], back=[-sin(yaw)*cos(pitch),-sin(pitch),cos(yaw)*cos(pitch)];
 const up=cross(back,right);
 return new Float32Array([right[0],up[0],back[0],0,0,up[1],back[1],0,right[2],up[2],back[2],0,-dot(right,eye),-dot(up,eye),-dot(back,eye),1]);
}
function projection(fov,aspect,n=.042,f=130){
 const d=1/Math.tan(fov*PI/360);
 return new Float32Array([d/aspect,0,0,0,0,d,0,0,0,0,(f+n)/(n-f),-1,0,0,2*n*f/(n-f),0]);
}
function look(eye,target,fov){
 const [x,y,z]=target.map((v,i)=>v-eye[i]);
 return {eye,yaw:atan2(x,-z),pitch:atan2(y,hypot(x,z)),fov}
}
let sunset=false;
function setVenue(venue){sunset=venue==='sunset'}
function startCamera(i,aspect=1.7){
 const distance=min(1.32,max(1,1.53/aspect));
 if(sunset){
   if(i===1)return look([.045,1.63,-9.665],[-.85,.65,4.5],max(71,min(118,Math.atan(.62/aspect)*360/PI)));
   if(i===2)return look([-.65,1.64,9.4],[1,-.55,23],73);
   const center=i===0?[0,3.6,-4]:[0,0,-2];
   const eye=i===0?[8.2,12.2*distance,37*distance]:[.02,30,4];
   const fov=i===0?max(43,min(108,Math.atan(.853/(aspect*distance))*360/PI)):max(70,min(125,Math.atan(.8/aspect)*360/PI));
   return {...look(eye,center,fov),center};
 }
 if(i===0)return look([1.38,12.47*distance,28.8*distance-.5],[0,1.69,-3.4],max(42.25,min(105,Math.atan(.532/(aspect*distance))*360/PI)));
 if(i===1)return look([.045,1.63,-9.665],[-.50,1.01,-8.665],max(66,min(126,Math.atan(.56/aspect)*360/PI)));
 if(i===2)return look([10.24,1.64,-.35],[2.4,1.12,-12.85],72);
 if(i===3)return look([.02,21.6,-1.5],[0,0,-4.52],max(72,min(125,Math.atan(.81/aspect)*360/PI)));
 return look([-8,1.64,-6.83],[7,.07,-12.8],72)
}
function onStage(x,z){
 if(sunset){
  // Continuous access to the thrust through both joins, with a margin at exposed edges.
  const u=Math.abs(x);
  return (u<=16.55&&z>=-16.45&&z<=-7.36)||(u<=1.54&&z>=-7.36&&z<=7.36)||
         (u<=4.04&&z>=7.36&&z<=12.64);
 }
 const d=hypot(x,z);
 return (d>=8.76&&d<=13.94&&Math.abs(atan2(x,-z))<=PI*2/3-.031)||(Math.abs(x)<=12.12&&z<=-9.33&&z>=-16.52);
}
function step(pos,dx,dz){
 const n=Math.ceil(hypot(dx,dz)/.06)||1;
 for(let i=0;i<n;i++){
  const x=pos[0],z=pos[2],u=x+dx/n,v=z+dz/n;
  if(onStage(u,v)){pos[0]=u;pos[2]=v;continue}
  if(sunset){
   // Slide along the straight deck edges, without snapping across recesses.
   if(onStage(u,z))pos[0]=u;
   if(onStage(pos[0],v))pos[2]=v;
   continue;
  }
  const r=min(13.94,max(8.76,hypot(u,v))), a=max(-2.063,min(2.063,atan2(u,-v)));
  const candidates=[[sin(a)*r,-cos(a)*r],[max(-12.12,min(12.12,u)),min(-9.33,max(-16.52,v))],[u,z],[x,v]];
  let best=Infinity;
  for(const [X,Z] of candidates){
   const d=hypot(u-X,v-Z);
   if(d<best&&onStage(X,Z)&&hypot(X-x,Z-z)<=.071){best=d;pos[0]=X;pos[2]=Z}
  }
 }
 return pos;
}
// The stand, phone and PA share one setting. Leave the viewer's height alone.
const mic={
 z:-9.16,slope:.35,ball:.105,drops:[0,.1524,.3048,.4572,.6096],level:0,
 get drop(){return this.drops[this.level]},
 cycleHeight(){
  this.level=(this.level+1)%this.drops.length;
  this.center[1]=topY-this.drop;
 }
};
const topY=1.5+mic.ball*sin(mic.slope);
mic.center=[0,topY,mic.z-mic.ball*cos(mic.slope)];
G.EncoreCam={mic,norm,cross,view,multiply,projection,setVenue,startCamera,onStage,step,look};
})(globalThis);

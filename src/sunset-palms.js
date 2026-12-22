// Desert fan palm in the static Sunset mesh, in metres from the service yard.
'use strict';
window.sunsetPalm=function({quad,rgb},x,z,height,seed){
 const {sin,cos,imul}=Math;
 seed=imul(seed,0x9e3779b1)^imul(Math.round(10*x),0x85ebca6b)^Math.round(10*z);
 const rnd=()=>((seed=(imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const angle=rnd()*Math.PI*2,lean=height*(.02+.083*rnd()),scale=.83+.28*rnd();
 const cx=cos(angle)*lean,cz=sin(angle)*lean,top=height-2.26;
 // A broad root flare narrows into a leaning stem with a rough collar of old leaf bases.
 function ring(t,r){
  const bend=t*(1.6-.6*t);
  return Array.from({length:5},(_,i)=>{
   const a=angle+i*2*Math.PI/5;
   return [x+cx*bend+r*scale*cos(a),top-(1-t)*height,z+cz*bend+r*scale*sin(a)];
  });
 }
 let base=ring(0,.41);
 for(const [t,r,bark] of [[.08,.25,0x533d30],[.48,.195,0x715345],[.85,.16,0x65493a],
                           [.95,.34,0x482f21],[1,.23,0x34271c]]){
  const next=ring(t,r);
  for(let i=0;i<5;i++){
   const j=(i+1)%5;
   quad(base[i],next[i],next[j],base[j],rgb(bark));
  }
  base=next;
 }
 // Older brown fans hang down against the stem. Spiral up to the new upright
 // leaves, splitting each arch into three uneven fingers with sky between.
 for(let i=0;i<22;i++){
  const age=i/21,a=angle+i*2.39996+.3*rnd(),u=cos(a),v=sin(a);
  const tilt=-.98+2.19*age+.28*(rnd()-.5),bend=.16+.22*rnd();
  const reach=scale*(1.85+.75*rnd()+.35*sin(age*Math.PI));
  const width=scale*(.43+.29*rnd()),roll=.82*(rnd()-.5);
  const leaf=rgb(i<4?0x634324:i<9?0x39351c:rnd()<.5?0x393e20:0x293518);
  function point(t,s){
   const b=tilt+bend*(1-2*t),radius=.1+t*reach*cos(b),side=width*s;
   return [x+cx+u*radius-v*side,top+.78*age-.54+t*reach*sin(b)+roll*side,z+cz+v*radius+u*side];
  }
  quad(point(0,-.08),point(0,.08),point(.53,.62),point(.53,-.62),leaf);
  for(const j of [-1,0,1]){
   const tip=.94+.11*rnd()-.09*Math.abs(j),shade=.71+.49*rnd();
   quad(point(.53,(j-.5)*.41),point(.53,(j+.5)*.41),
        point(tip-.12,j*.74+.21),point(tip,j*.74-.13),leaf.map(c=>c*shade));
  }
 }
};

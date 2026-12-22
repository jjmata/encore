// Sunset's stage, thrust and satellite deck. +Z looks out over the field.
// This runs once, writing into the same static vertex buffer as the rig.
'use strict';
window.buildSunsetDeck=function({tube,box,light,quad,rgb}){
 const sides=[-1,1],white=[1,1,1];
 const black=0x0f0f13,cloth=0x19181c,steel=0x39393d,alloy=0x888788;

 // One continuous walking surface. Keep enough vertices for the moving
 // pools of light that are sampled per vertex in the headset.
 function deck(half,back,front){
  const cols=Math.ceil(2*half);
  for(let i=0;i<cols;i++)for(let z=back;z<front;z++){
   const x=half*(2*i/cols-1),r=half*(2*(i+1)/cols-1);
   quad([x,0,z],[x,0,z+1],[r,0,z+1],[r,0,z],white,2);
  }
 }
 deck(17,-18,-7);
 deck(1.9,-7,7);
 deck(4.4,7,13);

 // Walk the outside perimeter so there are no lips across the two joins.
 const edge=[[-17,-18],[17,-18],[17,-7],[1.9,-7],[1.9,7],[4.4,7],
             [4.4,13],[-4.4,13],[-4.4,7],[-1.9,7],[-1.9,-7],[-17,-7]];
 edge.forEach(([x,z],i)=>{
  const [x1,z1]=edge[(i+1)%edge.length];
  const len=Math.hypot(x1-x,z1-z),u=(x1-x)/len,v=(z1-z)/len;
  const at=(s,y,d=0)=>[x+s*u+d*v,y,z+s*v-d*u];
  const band=(a,b,top,bottom,d,col,k=0)=>{
   quad(at(a,top,d),at(b,top,d),at(b,bottom,d),at(a,bottom,d),rgb(col),k);
  };
  band(0,len,0,-2.25,0,cloth);
  band(0,len,-.018,-.178,.007,black);
  band(.03,len-.03,-.048,-.072,.012,0xffb075,1);
  const bays=Math.ceil(len/1.5);
  for(let j=0;j<bays;j++){
   const s=len*j/bays;
   band(s,s+.04,-.18,-2.25,.009,black);
   // Recessed amber wayfinding lights in the aluminium nosing.
   const center=s+len/(2*bays);
   box(at(center,.001,-.035),[len/bays-.014,.006,.058],steel,-Math.atan2(v,u));
   quad(at(center-.13,.005,-.046),at(center+.13,.005,-.046),
        at(center+.13,.005,-.022),at(center-.13,.005,-.022),rgb(0xffc58a),1);
  }
 });

 // Festival roof with a deep front valance and cross-braced outer legs.
 const roof=(p,size,color)=>box(p,size,color,0,11); // Omitted in the overhead view.
 roof([0,15.86,-11.5],[38,.72,15],cloth);
 roof([0,15.61,-4],[38.26,1.41,.25],black);
 roof([0,15.01,-3.87],[37.9,.055,.04],steel);
 for(let i=-8;i<=8;i++)roof([i*2.1,15.4,-11.52],[.16,.24,14.68],steel);
 for(const z of [-18,-13,-9,-5])roof([0,15.22,z],[37.4,.18,.28],black);
 function tower(x,z,top){
  box([x,-2.08,z],[1.56,.34,1.65],black);
  for(const s of sides)for(const d of sides)
   box([x+s*.51,(top-2)/2,z+d*.51],[.13,top+2,.13],steel);
  const bays=Math.ceil((top+2)/1.58),inside=x-Math.sign(x)*.51;
  for(let i=0;i<bays;i++){
   const y=-2+(top+2)*i/bays,h=y+(top+2)/bays,r=i%2?.51:-.51;
   tube([x-r,y,z+.51],[x+r,h,z+.51],.056,steel,4);
   tube([inside,y,z-r],[inside,h,z+r],.056,steel,4);
   if(i%2===1)box([x,h,z],[1.19,.11,1.19],cloth);
  }
 }
 // Screens share a top-left UV origin and face the audience. The optional
 // live camera sits just forward of the upstage display at z = -17.33.
 function wall(x,w,z){
  const left=x-w/2,right=x+w/2;
  // Leave 12 cm behind the LEDs so the black backing stays behind the
  // artwork even at the balcony camera's lower depth precision.
  box([x,6.125,z-.28],[w+.26,11.71,.32],black);
  quad([left,11.85,z],[right,11.85,z],[right,.4,z],[left,.4,z],
       white,7,[0,0,1,1],[0,0,1]);
 }
 wall(0,24.7,-17.8);
 box([0,6.54,-18.41],[35.5,17.58,.26],cloth);
 for(const s of sides){
  for(const z of [-18,-5.7])tower(s*18.06,z,15.56);
  tower(s*34.85,-5.65,12.55);
  wall(s*26.5,15,-4.9);
  box([s*26.5,-.99,-5.55],[15.8,2.66,1.06],cloth);
  box([s*26.5,12.28,-5.48],[17.6,.64,1.14],black);
  for(let i=0;i<8;i++){
   const x=s*(19.35+2.04*i);
   box([x,12.66,-5.16],[.68,.24,.39],cloth);
   for(const dx of [-.17,0,.17])light([x+dx,12.66,-4.98],[x+dx,12.66,-4.94],.06,0xffcaa0);
  }
  // Black masking between the hanging array and the LED wall.
  box([s*17.13,5.24,-5.08],[2.84,15,.22],cloth);
 }

 // Downstage foldback speakers. The inclined grilles point back at the
 // singer, with metal edges, a recessed driver and a short cable tail.
 function wedge(x,z,yaw){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const p=(u,y,v)=>[x+c*u+s*v,y,z-s*u+c*v];
  const frame=(u,y,v,w,h,d,color)=>box(p(u,y,v),[w,h,d],color,yaw);
  frame(0,.048,0,.78,.096,.54,black);
  const panel=(a,b,w,color)=>
   quad(p(-w,...b),p(w,...b),p(w,...a),p(-w,...a),rgb(color));
  panel([.09,-.27],[.36,.155],.39,steel);
  panel([.36,.155],[.33,.27],.39,cloth);
  panel([.33,.27],[.09,.27],.39,cloth);
  for(const sign of sides){
   const u=sign*.39;
   quad(p(u,.09,-.27),p(u,.36,.155),p(u,.33,.27),p(u,.09,.27),rgb(cloth));
   tube(p(u,.09,-.27),p(u,.36,.155),.015,black,5);
   frame(u,.144,.082,.022,.054,.133,black);
  }
  for(let i=0;i<12;i++){
   const grille=t=>[.1+t*.25,-.265+t*.4];
   panel(grille(i/12),grille((i+.81)/12),.361,black);
  }
  frame(0,.075,-.275,.089,.03,.014,alloy);
  tube(p(.26,.041,-.27),p(.27,.01,-.43),.009,black,5);
  tube(p(.27,.01,-.43),p(-.24,.01,-.36),.009,black,5);
  tube(p(-.24,.01,-.36),p(-.3,.01,-.26),.009,black,5);
 }
 function flightCase(x,z,h){
  box([x,h*.5,z],[1.22,h,.72],cloth);
  for(const y of [.032,h-.17,h-.027])box([x,y,z],[1.24,.036,.737],alloy);
  for(const s of sides){
   box([x+s*.59,h*.5,z+.353],[.038,h,.032],alloy);
   box([x+s*.38,h-.167,z+.373],[.092,.142,.021],steel);
   box([x+s*.38,h-.15,z+.386],[.053,.085,.018],alloy);
   box([x+s*.613,h*.45,z],[.023,.133,.247],black);
   box([x+s*.628,h*.45,z],[.017,.026,.19],alloy);
  }
 }
 for(const s of sides){
  wedge(s*2.67,-7.5,s*.54);
  wedge(s*7.32,-7.48,s*.22);
  wedge(s*3.3,12.48,s*.27);
  flightCase(s*14.21,-16.97,.78);
  flightCase(s*15.56,-16.88,1.12);
  // Clusters of subwoofers tucked against the deck skirt.
  for(const center of [5,12])for(let i=-1;i<=1;i++){
   const x=s*center+i*1.16;
   box([x,-1.51,-6.59],[1.14,1.48,.82],black);
   for(const y of [-1.87,-1.15]){
    box([x,y,-6.17],[1.03,.628,.036],cloth);
    box([x,y-.254,-6.142],[.085,.03,.018],alloy);
   }
  }
 }
};

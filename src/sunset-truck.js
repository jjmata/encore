// Touring tractor and 14 m box trailer. Local +Z points toward the grille.
'use strict';
window.buildTourTruck=function({box,tube,quad,rgb,shadow},x,z,yaw,variant=0){
 const c=Math.cos(yaw),s=Math.sin(yaw),sides=[-1,1];
 const p=(u,h,v)=>[x+c*u+s*v,h-2.26,z-s*u+c*v];
 const block=(u,h,v,w,t,d,color)=>box(p(u,h,v),[w,t,d],color,yaw);
 function facing(u,h,v,w,t,color){
  const a=Math.sign(v),at=(i,j)=>p(u+i*w/2,h+j*t/2,v);
  quad(at(-1,-1),at(1,-1),at(1,1),at(-1,1),rgb(color),0,undefined,[a*s,0,a*c]);
 }
 const paint=[0xced1d0,0x393e50,0x933528,0xb1b5b8,0x2b434f][variant%5];
 const steel=0x6d7276,trim=0xaeadab,black=0x111116,glass=0x192733;
 shadow(x,z,2.6,19,yaw,4.08);

 // Continuous chassis rails and the kingpin gap behind the sleeper.
 block(0,.93,-2.5,1.48,.46,13.86,black);
 block(0,.75,5.47,1.6,.49,7.9,black);
 block(0,2.63,-2.46,2.54,2.9,14,0xd9d6cf);
 block(0,1.16,-2.46,2.59,.19,14.05,steel);
 block(0,.45,-9.39,2.34,.14,.18,trim);
 for(const side of sides){
  const normal=[side*c,0,-side*s];
  function panel(u,h0,h1,v0,v1,color,kind=0){
   const at=(h,v)=>p(side*u,h,v);
   quad(at(h0,v0),at(h1,v0),at(h1,v1),at(h0,v1),rgb(color),kind,undefined,normal);
  }
  // Alloy cap, vertical ribs and broken reflective tape along the sill.
  block(side*1.246,4.09,-2.46,.107,.11,14.03,trim);
  for(let i=0;i<12;i++){
   const v=-9.42+i*1.26;
   panel(1.303,1.27,4.04,v,v+.062,0xb7b4ac);
   panel(1.32,1.12,1.21,v,v+.53,i%2?0xe2d7c7:0xb64430);
  }
  for(const v of [-9.34,-3.15,4.31])panel(1.32,3.86,3.97,v,v+.16,0xe38c34,1);
  facing(side*.63,2.62,-9.50,1.21,2.69,0xb3b2ad);
  facing(side*.32,2.59,-9.54,.064,2.72,steel);
  facing(side*1.02,1.14,-9.53,.32,.13,0xb11d17);
  block(side*.89,.79,-9.39,.1,.65,.13,steel);
  // Tractor steps, fenders and wing mirrors.
  block(side*1.03,.835,5.87,.46,.61,2.69,steel);
  block(side*1.04,1.245,8.35,.49,.39,1.95,paint);
  block(side*1.17,2.32,7.19,.24,.45,.18,black);
  facing(side*1.02,1.31,9.37,.4,.17,0xddd5bd);
 }

 // Sections run from nose to rear, with the windshield and roof fairing
 // sloping back toward the top of the trailer.
 function body(r,profile){
  for(let i=1;i<profile.length;i++){
   const [h,v]=profile[i-1],[top,end,color]=profile[i];
   quad(p(-r,h,v),p(r,h,v),p(r,top,end),p(-r,top,end),rgb(color));
   if(end===v)continue;
   for(const a of sides){
    quad(p(a*r,1.07,v),p(a*r,h,v),p(a*r,top,end),p(a*r,1.07,end),
         rgb(paint),0,undefined,[a*c,0,-a*s]);
   }
  }
 }
 body(.84,[[1.06,9.34],[1.72,9.34,paint],[2.05,7.48,paint]]);
 body(1.12,[[1.04,7.48],[2.05,7.48,paint],[2.93,7.12,glass],[3.11,7.04,paint],
            [3.94,5.73,paint],[3.94,4.96,paint],[1.04,4.96,black]]);
 facing(0,1.21,9.39,1.32,.96,black);
 for(const h of [.91,1.18,1.45])facing(0,h,9.44,1.27,.055,trim);
 block(0,.605,9.38,2.49,.36,.22,steel);
 for(const a of sides){
  const win=(h,v)=>p(a*1.157,h,v);
  const normal=[a*c,0,-a*s];
  quad(win(2.08,6.09),win(2.92,6.09),win(2.92,7.06),win(2.08,7.38),rgb(glass),0,undefined,normal);
  // Two trailer axles, two drive axles and a single steering axle.
  for(const v of [-8.02,-6.82,2.37,3.59,8.27]){
   tube(p(a*.85,.515,v),p(a*1.242,.515,v),.515,black,8);
   const hub=(h,d)=>p(a*1.27,.515+h,v+d);
   for(const k of sides)quad(hub(0,-.27),hub(.233*k,-.135),hub(.233*k,.135),hub(0,.27),
                              rgb(trim),0,undefined,normal);
  }
 }
};

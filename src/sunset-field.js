// Field equipment, batched with the outdoor stage. The singer sees the
// backs of the delay arrays, which cover the listeners beyond each tower.
'use strict';
window.buildSunsetField=function({box,quad,rgb,light,tube}){
 const black=0x141419,grille=0x24252a,steel=0x45454a,alloy=0x838082;
 const sides=[-1,1];
 function delay(x,z,near){
  const top=near?7.45:6.7;
  const mast=x+Math.sign(x)*.75;
  box([mast,-1.68,z],[1.22,1.14,1.18],black);
  box([mast,(top-1.2)/2,z],[.26,top+1.2,.32],steel);
  box([(mast+x)/2,top,z],[1.56,.18,.47],black);
  tube([mast,top-.94,z],[x,top,z],.06,steel,4);
  for(const s of sides)tube([x+s*.35,top-.38,z],[x+s*.22,top,z],.025,alloy,4);
  const count=near?8:6;
  for(let i=0;i<count;i++){
   // The lower cabinets curl back slightly under the upper ones.
   const y=top-.54-.34*i,d=z-.025*Math.max(0,i-count+4)**2;
   box([x,y,d],[1.01,.326,.58],black);
   box([x,y,d+.29],[.95,.293,.028],grille);
   if(near)box([x,y,d-.3],[.24,.139,.032],steel);
  }
  if(near){
   tube([mast,top-.31,z-.16],[x,top-.81,z-.32],.033,black,4);
   tube([x,top-.81,z-.32],[x,top-2.25,z-.32],.033,black,4);
   tube([x,top-2.25,z-.32],[x,top-2.92,z-.54],.033,black,4);
  }
 }
 for(const side of sides){
  delay(side*20,27,true);
  delay(side*34,53,false);
 }

 // The mixing platform sits just above the crowd, under a low pitched fly.
 box([0,-1.48,46],[7.45,1.54,4.55],black);
 for(const s of sides){
  const eave=46+s*2.5;
  quad([-4,3.38,46],[4,3.38,46],[4,2.49,eave],[-4,2.49,eave],
       rgb(0xddd3c5),0,undefined,[0,.942,.335*s]);
  box([0,2.39,eave-s*.04],[8,.21,.08],grille);
  for(const x of [-3.66,0,3.66]){
   box([x,.88,46+s*2.2],[.085,3.31,.085],alloy);
   tube([x,2.48,eave],[x,3.32,46],.052,steel,4);
  }
  box([s*3.68,.77,46],[.081,.061,4.43],alloy);
  // Console backs and equipment racks peeking above the front scrim.
  box([s*1.45,.02,44.77],[2.45,1.48,.97],grille);
  for(const x of [.9,1.98]){
   box([s*x,.9,44.96],[.09,.34,.07],steel);
   box([s*x,1.19,44.96],[.79,.47,.089],black);
   light([s*x,1.12,44.91],[s*x,1.12,44.9],.019,0xd6be8c,4);
  }
  box([s*3.11,.18,45.14],[.62,1.78,.75],black);
  for(const y of [.62,.81,1])box([s*3.11,y,44.757],[.53,.025,.021],steel);
 }
 box([0,.08,43.82],[7.38,1.56,.07],grille);
};

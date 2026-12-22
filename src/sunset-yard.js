// The production yard starts behind the wing screens. No audience, deck or
// walkable floor is added here. All props share the stage's static mesh.
'use strict';
window.buildSunsetYard=function(kit,glints){
 const {box,tube,quad,rgb}=kit;
 const {sin,cos,abs,min,max,PI}=Math;
 const ground=-2.26,steel=0x68676b,black=0x18171c,canvas=0xece4da;
 const sides=[-1,1];
 const at=(x,h,z)=>[x,ground+h,z];
 let seed=327321;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);

 // Pack sunlight occlusion, contact shadows, work lights and grain in one
 // static map of the 256 x 128 m lot, extending down the sides of the
 // field. See desert() in sunset.js. No extra shadow pass in either eye.
 const width=1024,height=512,scale=width/256;
 const mapX=x=>(128+x)*scale,mapZ=z=>(32-z)*scale;
 const map=new Uint8Array(width*height*4);
 let noise=17773;
 for(let i=3;i<map.length;i+=4){
  noise=(Math.imul(noise,1664525)+1013904223)>>>0;
  map[i]=noise>>>24;
 }
 function shadow(x,z,w,l,yaw,h){
  // Sweep the footprint away from the setting sun. The two local axes
  // and the normal to the sweep bound its six-sided projection.
  const c=cos(yaw),s=sin(yaw),u=-.99*h,v=-2.55*h;
  const a=(c*u-s*v)/2,b=(s*u+c*v)/2;
  const diag=(abs(c*.932+s*.362)*w+abs(s*.932-c*.362)*l)/2;
  const dx=(abs(c)*w+abs(s)*l)/2+1,dz=(abs(c)*l+abs(s)*w)/2+1;
  const x0=max(0,Math.floor(mapX(x-dx+u))),x1=min(width,mapX(x+dx));
  const z0=max(0,Math.floor(mapZ(z+dz))),z1=min(height,mapZ(z-dz+v));
  for(let j=z0;j<z1;j++)for(let i=x0;i<x1;i++){
   const px=(i+.5)/scale-128-x,pz=32-(j+.5)/scale-z,k=(j*width+i)*4;
   const r=c*px-s*pz,t=s*px+c*pz;
   const edge=max(abs(r-a)-abs(a)-w/2,abs(t-b)-abs(b)-l/2,abs(.932*px-.362*pz)-diag);
   const contact=max(abs(r)-w/2,abs(t)-l/2);
   map[k]=max(map[k],min(255,146-255*edge));
   map[k+1]=max(map[k+1],min(255,178-200*contact));
  }
 }
 // Diffuse canopy shadows lose definition as they stretch across the sand.
 function crown(x,z,h){
  const u=mapX(x-h*.99),v=mapZ(z-h*2.55);
  for(let j=max(0,Math.floor(v-25));j<min(height,v+25);j++)for(let i=max(0,Math.floor(u-13));i<min(width,u+13);i++){
   const k=(j*width+i)*4;
   const t=1-((i-u+.38*(j-v))/10)**2-((j-v)/23)**2;
   if(t>0)map[k]=max(map[k],t*(55+map[k+3]*.61));
  }
 }
 function flood(x,z,h){
  box(at(x,.46,z),[1.12,.92,.87],black);
  box(at(x,h/2,z),[.14,h,.14],steel);
  box(at(x,h,z),[1.6,.12,.17],black);
  shadow(x,z,1.1,.88,0,1);
  for(const s of sides){
   box(at(x+s*.46,h+.14,z),[.72,.47,.32],black);
   box(at(x+s*.46,h+.14,z+.17),[.62,.34,.06],0xffe3ae,0,1);
   glints.push(...at(x+s*.46,h+.14,z+.25),1.55,1,.84,.55,.88,0);
  }
  glints.push(...at(x,h,z+.36),6.2,1,.63,.28,.28,-1);
  const u=mapX(x),v=mapZ(z+1.5),r=h*1.27*scale;
  for(let j=max(0,Math.floor(v-r));j<min(height,v+r);j++)for(let i=max(0,Math.floor(u-r));i<min(width,u+r);i++){
   const t=1-((i-u)**2+(j-v)**2)/(r*r),k=4*(j*width+i)+2;
   if(t>0)map[k]=max(map[k],255*t*t);
  }
 }

 // Artist and crew tents. The beveled ridge and dark valance make the
 // stretched fabric catch the low sun differently on each side.
 function tent(x,z,r,h,closed){
  const top=at(x,h+2.13,z),post=(i,y)=>at(x+r*(i===0||i===3?-1:1),y,z+r*(i<2?-1:1));
  for(let i=0;i<4;i++){
   const j=(i+1)%4;
   const peak=k=>at(x+(post(k,h)[0]-x)*.14,h+1.49,z+(post(k,h)[2]-z)*.14);
   quad(post(i,h),peak(i),peak(j),post(j,h),rgb(canvas));
   quad(peak(i),top,top,peak(j),rgb(0xe6dccc),0,undefined,[0,1,0]);
   quad(post(i,h),post(j,h),post(j,h-.23),post(i,h-.23),rgb(0xbdb1a9));
   if(closed||i===0)quad(post(i,h-.23),post(j,h-.23),post(j,0),post(i,0),rgb(0xc8b9ac));
   box(post(i,h/2),[.09,h,.09],steel);
  }
  if(!closed)box(at(x,.51,z),[r*1.58,1.02,r*.82],black);
  shadow(x,z,r*2,r*2,0,h+.35);
 }
 // Road cases and trailer-mounted generators with louvres, bumpers and wheels.
 function power(x,z,accent){
  box(at(x,.55,z),[4.72,.41,1.95],black);
  box(at(x,1.52,z),[4.45,1.61,1.9],accent);
  box(at(x,2.37,z),[4.53,.13,2.02],steel);
  for(const s of sides){
   box(at(x+s*1.17,1.51,z+.961),[1.74,1.18,.04],black);
   for(let i=0;i<4;i++)box(at(x+s*1.17,1.07+i*.26,z+1.0),[1.71,.053,.05],steel);
   tube(at(x+s*1.42,.41,z+.76),at(x+s*1.42,.41,z+1.1),.41,black,7);
  }
  shadow(x,z,4.6,2,0,2.4);
 }
 function cases(x,z,count){
  for(let i=0;i<count;i++){
   const X=x+i*1.41,Z=z+rand()*.45,h=rand()<.4?1.56:.91;
   box(at(X,h*.5,Z),[1.28,h,.93],black);
   for(const y of [.13,h-.21,h])box(at(X,y,Z),[1.3,.04,.96],steel);
   box(at(X,h-.37,Z+.48),[.32,.16,.04],0xd9cc9a);
  }
  shadow(x+(count-1)*.7,z+.25,count*1.4,1.2,0,1.26);
 }
 // The stage roof, side screens and perimeter scrim separate the public
 // barricade from the loading bays. Keep both access lanes clear.
 shadow(0,-11.5,38,15,0,16.5);
 for(const s of sides){
  shadow(s*26.5,-5.1,15,.42,0,13);
  box(at(50*s,1.28,-5.1),[30,2.56,.15],0x242328);
  box(at(50*s,2.59,-5.1),[30,.065,.18],steel);
  for(let i=0;i<=10;i++)box(at((35+3*i)*s,1.31,-5.02),[.095,2.62,.13],steel);
  shadow(s*50,-5.1,30,.2,0,2.56);
 }
 const truckKit={...kit,shadow};
 const truck=(x,z,yaw,variant)=>buildTourTruck(truckKit,x,z,yaw,variant);
 truck(-22,-23,PI+.035,1);
 truck(-27.1,-22,PI,0);
 truck(24,-22.8,PI-.065,2);
 truck(22.6,-50.4,PI/2,0);
 truck(-54.2,-31,PI/2+.045,3);
 truck(54.6,-27.6,-PI/2-.17,4);
 for(const x of [-14,-5.6,2.8])tent(x,-26.9,4.04,3.1,x===-14);
 tent(47,-14.8,3.45,2.64,false);
 tent(54.2,-14.8,3.45,2.64,true);
 tent(-48,-16.2,4.8,3.24,false);
 tent(-58.1,-16.2,4.8,3.24,true);
 power(12,-22.9,0xd29341);power(12,-27.6,0xc0b8a3);
 power(-48,-23.6,0xdfbf73);power(46.2,-21,0x959a96);
 cases(20.7,-9.3,4);cases(-30,-9.1,5);
 cases(28.7,-16.7,3);cases(-15,-20.8,3);cases(7,-19.8,4);
 for(const [x,z,h] of [[-32,-16,7.2],[32,-22,7],[-44,-34,6.5],[44,-32,7.6],
   [-17,-33,6.4],[16,-33,6.5],[-19,-53,7],[8,-52,6.5]])flood(x,z,h);

 // The access road continues past each wing, with a small support camp
 // on its far side. Leave an open strip beside the public barricade.
 for(const s of sides){
  const z=s<0?4:-8;
  tent(86*s,z,4.2,2.95,true);
  tent(86*s,z+8.7,4.2,2.95,false);
  tent(95*s,z+3,4.15,2.95,true);
  power(87*s,z-6.8,0xab9a78);
  flood(81*s,z-6,8.8);
  flood(66*s,-10,7.4);
 }

 // Palm groups and creosote beyond the hardstand. Vary their spacing and
 // height enough to avoid a mirror image across the two wings.
 for(const [x,z,h] of [[-64,-22,10],[-68,-26,13],[-57,-49,11],[-51,-52,13.8],[-31,-57,9],
  [-9,-62,12.4],[-5,-63,9.3],[18,-59,11],[49,-53,13.2],[54,-57,10.5],[63,-18,12.8],[67,-23,9.5],
  [-62,8,12.7],[-65,15,16.8],[-59,11,9.4],[-89,-14,16.4],[-84,-15,12.1],[-68,-2,14.2],
  [67,2,13.6],[65,6,10.1],[62,19,15.6],[83,13,13.5],[87,16,17.6],[83,-20,12.1]]){
  sunsetPalm(kit,x,z,h,Math.floor(rand()*4294967296));
  shadow(x,z,.54,.53,0,h);
  crown(x,z,h);
 }
 for(let i=0;i<235;i++){
  const x=(rand()-.5)*180,z=23-106*rand();
  if((abs(x)<64&&z>-56)||abs(z+39)<8||abs(x-39)<8)continue;
  if(z>-26&&(abs(x)>69||abs(z+10)<2))continue;
  const r=.44+rand()*1.43,h=r*(.38+rand()*.47);
  for(let j=0;j<6;j++){
   const pt=(a,k,v)=>at(x+k*r*sin(a),h*v,z+k*r*cos(a));
   const a=j*PI/3,b=a+PI/3;
   quad(pt(a,1,0),pt(a,.5,.66+rand()*.34),pt(b,.5,.68),pt(b,1,0),rgb(j%2?0x675733:0x454526));
   quad(pt(a,.5,.67),pt(a,0,1),pt(b,0,1),pt(b,.5,.7),rgb(0x77683e),0,undefined,[0,1,0]);
  }
  shadow(x,z,r*1.57,r*1.57,0,h);
 }
 return map;
};

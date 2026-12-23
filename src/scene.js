// ENCORE · geometry is in metres. One reference space for light cues, walks and stereo.
window.createEncore=function(gl,images){
'use strict';
const {PI,sin,cos,min,max,abs,hypot,atan2}=Math, TAU=2*PI,arc=TAU/3;
const {norm,cross}=EncoreCam;
const jumpCrowd=window.createEncoreJumpCrowd();
const rhythm=new Float32Array(2);
function setRhythm(beat,strength){rhythm[0]=beat;rhythm[1]=strength}
let seed=765435;
function random(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
const rnd=(a,b)=>a+(b-a)*random();
const add=(a,b,t=1)=>[a[0]+b[0]*t,a[1]+b[1]*t,a[2]+b[2]*t];
const diff=(a,b)=>add(a,b,-1);
const rgb=c=>[(c>>16)/255,((c>>8)&255)/255,(c&255)/255];
const point=(r,a,y=0)=>[r*sin(a),y,-r*cos(a)];
const texture=gl.TEXTURE_2D;
// Leave 4, 5 and 6 for the lyric screen, XR mixer and camera.
for(let i=0;i<images.length;i++){
 gl.activeTexture(gl.TEXTURE0+(i<4?i:i+3));
 const t=gl.createTexture();gl.bindTexture(texture,t);
 gl.texImage2D(texture,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,images[i]);
 gl.generateMipmap(texture);
 gl.texParameteri(texture,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.texParameteri(texture,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(texture,gl.TEXTURE_WRAP_T,(i===3||i===7)?gl.REPEAT:gl.CLAMP_TO_EDGE);
 if(i===4||i===6)gl.texParameteri(texture,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
}
function program(vs,fs){
 const p=gl.createProgram();
 for(const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
  const s=gl.createShader(type);gl.shaderSource(s,'#version 300 es\nprecision highp float; precision highp int;\n'+src);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));gl.attachShader(p,s);
 }
 gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
 const u={};for(const k of ['dusk','festival','field','horizon','twilight','yard','jumps[0]','rhythm','micLight','vp','eye','clock','pink','blue','gold','beams[0]','lamp[0]','screen','foliage','pit','meadow','mode'])u[k]=gl.getUniformLocation(p,k);
 return {p,u};
}
function mesh(data,format,dynamic=false){
 const vao=gl.createVertexArray(),buf=gl.createBuffer();
 gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);
 const stride=format.reduce((a,b)=>a+b,0);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),dynamic?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);
 let offset=0;
 format.forEach((n,i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride*4,offset);offset+=4*n});
 gl.bindVertexArray(null);
 return {vao,buf,count:data.length/stride};
}
function draw(m,primitive=gl.TRIANGLES){
 gl.bindVertexArray(m.vao);gl.drawArrays(primitive,0,m.count)
}
const shared=`
uniform float dusk;
uniform mat4 vp;
uniform float mode;
uniform vec3 eye,pink,blue,gold;
uniform float clock;
uniform vec4 beams[12];
uniform vec4 lamp[12];
vec3 cue(int id){
 if(id%3==0)return pink;
 if(id%3==1)return gold;
 return blue;
}
float sat(float x){return clamp(x,0.,1.);}
float hash(vec2 p){
 vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
vec3 pool(vec2 p){
 vec3 m=vec3(.0);
 for(int i=0;i<12;i++){
   vec2 diff=beams[i].xz-p;
   float d=dot(diff,diff)*beams[i].w;
   m+=cue(i)*(.52*exp(-d)+.17/(1.+d));
 }
 return m;
}
vec3 exposure(vec3 c){return c/(.88+.33*c);}
`;
// The audience and phone lights share the same beat and section offsets.
// Only the upper body sways or crouches. A jump lifts the entire group.
const crowdMotion=`
uniform vec2 rhythm;
uniform vec4 jumps[24];
vec3 followCrowd(vec2 center,float member,float upper){
 float radius=length(center);
 float angle=atan(center.x,-center.y)+3.141593;
 int wedge=clamp(int(angle*(6./3.141593)),0,11);
 int section=wedge+(radius<14.?0:12);
 float lift=jumps[section][clamp(int(4.*member),0,3)];
 vec3 motion=vec3(0.,lift<0.?lift*upper:lift,0.);
 if(rhythm.y<=0.)return motion;
 float stands=smoothstep(9.,21.,radius);
 float phase=3.141593*(rhythm.x-.05-.11*stands-.13*(member-.5));
 float amount=rhythm.y*smoothstep(.04,.52,member);
 float dip=-cos(2.*phase)*mix(.115,.035,stands);
 float lean=sin(phase)*mix(.055,.235,stands);
 vec2 side=mix(vec2(1.,0.),vec2(center.y,-center.x)/max(1.,radius),stands);
 return motion+upper*amount*vec3(side.x*lean,dip,side.y*lean);
}
`;
const surfaceVS=shared+crowdMotion+`
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 attr;
layout(location=3) in vec3 tint;
layout(location=4) in float kind;
out vec2 uv;
out vec3 w,n,col;
flat out int type;
void main(){
 type=int(kind+.5);uv=attr;n=normal;col=tint;w=pos;
 if(type==2&&mode>0.)n=pool(w.xz);
 if(type==4){
   float wt=clamp(pos.y,0.,1.);
   w.x+=wt*.032*sin(1.26*clock+pos.x+pos.z*.5);
   w.z+=wt*.028*sin(.8*clock+pos.z*.8);
   n=pool(w.xz);
 }
 if(type==6){
   if(eye.y>19.){gl_Position=vec4(0.,0.,2.,1.);return;}
   w.y+=.043*cos(pos.x*3.+pos.z*1.5+clock*2.15);
   // The crowd texture is unlit. Its normal slot holds the group's centre
   // and variation seed, so both ends lean together with feet planted.
   w+=followCrowd(normal.xy,normal.z,(1.-attr.y)/.861);
 }
 if(eye.y>19.&&type==0&&w.y>8.){gl_Position=vec4(0.,0.,2.,1.);return;}
 gl_Position=vp*vec4(w,1.);
}`;
const surfaceFS=shared+`
in vec2 uv;
in vec3 w,n,col;
flat in int type;
uniform sampler2D screen,foliage,pit,meadow;
uniform vec3 micLight;
out vec4 finalColor;
float noise(vec2 p){
 vec2 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);
 return mix(mix(hash(i),hash(i+vec2(1,0)),a.x),mix(hash(i+vec2(0,1)),hash(i+1.),a.x),a.y);
}
vec3 stage(vec3 v){
 vec2 p=w.xz;
 float r=length(p);
 vec2 tiles= r<10.42 && p.y>-10.3?vec2(atan(p.x,-p.y)*7.6394,(r-8.4)*1.02):p*.8;
 vec2 t=abs(fract(tiles)-.5);
 vec2 edge=(.5-t)/max(fwidth(tiles),vec2(.00001));
 float grain=noise(p*vec2(93.,187.));
 vec3 rd=reflect(-v,vec3(0.,1.,0.));
 rd=normalize(rd+vec3(.012*(grain-.5),.013*(noise(p*40.)-.5),.005*(grain-.5)));
 vec3 c=vec3(.035,.030,.047)+.174*(mode>0.?n:pool(p));
 float fres=.17+.83*pow(1.-sat(v.y),3.);
 vec3 refl=texture(screen,vec2(atan(rd.x,rd.z)*.63662,.93-rd.y*1.36),3.5).rgb;
 c+=refl*(.34+.55*fres);
 for(int i=0;i<12;i++){
    vec3 L=normalize(lamp[i].xyz-w);
    float q=max(0.,dot(rd,L));
    // The headset uses rational specular lobes and interpolated pools.
    if(mode>0.){
      float delta=max(0.,1.-q);
      float tight=1./(1.+640.*delta);
      float wash=1./(1.+53.*delta);
      vec2 flatL=L.xz*inversesqrt(max(.00001,dot(L.xz,L.xz)));
      vec2 flatR=rd.xz*inversesqrt(max(.00001,dot(rd.xz,rd.xz)));
      float shaft=1./(1.+1250.*max(0.,1.-dot(flatR,flatL))+4.7*abs(rd.y-L.y));
      c+=cue(i)*(.89*tight*tight+.13*wash*wash+.92*shaft*shaft)*(.76+1.19*fres);
      continue;
    }
    float a=pow(q,1200.)*.92+pow(q,76.)*.17;
    vec2 d=normalize(rd.xz+vec2(.0001))-normalize(L.xz+vec2(.0001));
    float streak=exp(-dot(d,d)*1150.-abs(rd.y-L.y)*7.);
    c+=cue(i)*(a+streak*.97)*(.76+1.19*fres);
 }
 // Reflections of the backline footlights flare along the vinyl.
 vec3 band=normalize(vec3(0.,.87-w.y,-16.56-w.z));
 float rear=smoothstep(.06,.72,-rd.z);
 float xx=p.x+(-16.56-p.y)*rd.x/min(-.001,rd.z);
 float stripe=abs(fract(xx/1.93+.5)-.5);
 vec3 lampTint=mix(pink,gold,.5+.5*cos(xx*2.18));
 c+=rear*(.035+.36*exp(-stripe*stripe*58.))*lampTint*exp(-abs(rd.y-band.y)*4.)*(.58+grain*.51);
 float track=atan(p.x,-p.y);
 float fall=abs(sin(track*6.+clock*.43));
 c+=(.028+.102*pow(fall,14.))*mix(blue,pink,sin(track*9.)*.5+.5)*(.72+grain*.34);
 float rim=abs(r-8.51);
 c+=pink*.066/(1.+rim*6.);
 c*=.9+.17*grain+.058*hash(floor(tiles));
 c*=.57+.43*smoothstep(0.,.97,min(edge.x,edge.y));
 c+=vec3(.046)*smoothstep(.95,.995,max(t.x,t.y)*2.);
 float base=length(p-vec2(0,-9.16));
 c*=.44+.56*smoothstep(.22,.46,base);
 return c;
}
void main(){
 vec3 v=normalize(eye-w);
 float dist=distance(w,eye);
 vec3 c=vec3(0.);
 if(type==9){
   c=micLight;
 }else if(type==8){
    // Shadowed heads and shoulders fill the ground plane beneath the standing rows.
    vec2 tile=w.xz*vec2(2.3,2.1);
    vec2 g=floor(tile),q=fract(tile)-.5;
    q+=vec2(hash(g),hash(g*2.4))*.2-.1;
    float tint=hash(g+5.);
    float edge=length(q*vec2(1.,1.65));
    float head=length(q+vec2(.0,.082));
    c=vec3(.008,.005,.014)+(.35+tint)*(.053+.015*cos(w.x*.39))*mix(pink,blue,tint)*(1.-smoothstep(.33,.62,edge));
    c+=vec3(.103,.067,.09)*exp(-470.*(head-.24)*(head-.24))*(.46+.47*tint);
    c*=.42+.58*smoothstep(.025,.26,head);
 }else if(type==5){
   c=texture(screen,uv).rgb*col;
   c*=vec3(.94,.88,.98)+.18*blue;
   c*=.77+.23*smoothstep(.0,.18,uv.y);
 }else if(type==6){
   vec4 a=texture(pit,uv);
   if(a.a<.42)discard;
   c=pow(a.rgb,vec3(1.26))*col*(.62+.13*pink+.24*blue);
 }else if(type==4||type==3){
   float h=0.;
   if(type==4){
     vec4 a=texture(foliage,uv);
     if(a.a<.42)discard;
     c=a.rgb*col;
     h=clamp(w.y*1.9,0.,1.);
   }else{
     vec2 p=w.xz;
     c=texture(meadow,p*.286).rgb*col;
     h=.12;
   }
   float d=distance(w.xz,vec2(0,-12));
   vec3 wash=.33*blue+.17*pink+vec3(.22,.20,.24)+.15*gold;
   wash+=.29*gold*exp(-.018*d*d)+(type==4?n:pool(w.xz));
   wash+=.42*mix(pink,blue,smoothstep(-.7,.7,sin(w.x*.48+.77*clock)))*exp(-abs(length(w.xz)-13.85)*1.7);
   c*=wash*(.62+.54*h);
   c+=.05*vec3(1.,.64,.48)*h*h;
 }else if(type==2){
   c=stage(v);
 }else if(type==7){
   float fold=.58+.28*cos(w.x*8.)+.12*cos(14.*w.x+sin(w.x))+.1*cos(w.x*17.);
   float u=abs(sin(w.x*.489));
   c=vec3(.018,.012,.022)+fold*mix(blue,pink,u)*(.23*exp(-w.y*.23))*(.22+.8*pow(u,7.));
 }else if(type==1){
   c=col*1.16;
 }else{
   vec3 N=normalize(n);
   float rim=pow(1.-abs(dot(N,v)),3.);
   vec3 l=normalize(vec3(-.35,.9,-.6));
   float spec=pow(max(dot(N,normalize(l+v)),0.),46.);
   c=col*(vec3(.22,.20,.27)+vec3(.43,.38,.39)*max(dot(N,l),0.)+.17*blue*max(dot(N,vec3(.68,.65,.24)),0.));
   c+=col*(.66*rim+.55*spec)*(pink+gold)*.62;
 }
 float fog=1.-exp(-dist*.0035);
 if(type==5)fog*=.47;
 c=mix(c,vec3(.112,.083,.14)+.046*blue,fog);
 finalColor=vec4(exposure(max(vec3(0),c)),1.);
}`;
const surface=program(surfaceVS,surfaceFS);
const geometry=[];
function vert(p,n,uv,c,k){geometry.push(...p,...n,...uv,...c,k)}
function quad(a,b,c,d,t,k=0,uv=[0,0,1,1],n){
 const normal=n||norm(cross(diff(b,a),diff(d,a)));
 const [x,y,u,v]=uv;
 vert(a,normal,[x,y],t,k);vert(b,normal,[u,y],t,k);vert(c,normal,[u,v],t,k);
 vert(c,normal,[u,v],t,k);vert(d,normal,[x,v],t,k);vert(a,normal,[x,y],t,k)
}
function tube(a,b,r,color,m=7,kind=0){
 const c=rgb(color),axis=norm(diff(b,a)),u=norm(cross(axis,abs(axis[1])<.9?[0,1,0]:[0,0,1])),v=cross(axis,u);
 let lastA=add(a,u,r),lastB=add(b,u,r),na=u;
 for(let j=1;j<=m;j++){
   const f=TAU*j/m,q=add(u.map(k=>k*cos(f)),v,sin(f)),pa=add(a,q,r),pb=add(b,q,r);
   const zero=[0,0];
   vert(lastA,na,zero,c,kind);vert(lastB,na,zero,c,kind);vert(pb,q,zero,c,kind);
   vert(pb,q,zero,c,kind);vert(pa,q,zero,c,kind);vert(lastA,na,zero,c,kind);
   const back=axis.map(x=>-x);
   vert(a,back,zero,c,kind);vert(pa,back,zero,c,kind);vert(lastA,back,zero,c,kind);
   vert(b,axis,zero,c,kind);vert(lastB,axis,zero,c,kind);vert(pb,axis,zero,c,kind);
   lastA=pa;lastB=pb;na=q;
 }
}
const light=(a,b,r,c,m=6)=>tube(a,b,r,c,m,1);
function box([x,y,z],[width,h,d],color,angle=0,kind=0){
 const pts=[];
 for(let i=0;i<8;i++){
   const dx=width*((i&1)-.5),dy=h*((i>>1&1)-.5),dz=d*((i>>2&1)-.5);
   pts.push([x+dx*cos(angle)+dz*sin(angle),y+dy,z-dx*sin(angle)+dz*cos(angle)]);
 }
 for(const [a,b,c,d] of [[0,2,3,1],[4,5,7,6],[6,7,3,2],[0,1,5,4],[1,3,7,5],[4,6,2,0]])quad(pts[a],pts[b],pts[c],pts[d],rgb(color),kind)
}
const white=[1,1,1];
function flush(){let m=mesh(geometry,[3,3,2,3,1]);geometry.length=0;return m}
const flares=[];
function star(p,size,color,strength=1,twinkle=0){
 flares.push(...p,size,...color,strength,twinkle)
}
// The ring on the mic stand brightens with the live voice level.
function indicator(a,b,r){
 tube(a,b,r,0xffffff,24,9);
}
// Prepare every stand height at load time to keep mesh generation out of XR frames.
const stands=EncoreCam.mic.drops.map(drop=>{
 buildMicStand({tube,indicator},drop);
 return flush();
});
buildRig({tube,box,light});
const micLight=new Float32Array([.095,.09,.11]);
function setMic(on,level=0){
 const n=.96+level*.85;
 micLight.set(on===1?[.22*n,n,.73*n]:on===-1?[1.4,.14,.22]:[.095,.09,.11]);
}
// Vertical drapery and the shadowed void in place of the video wall.
quad([-15,12.24,-17.83],[15,12.24,-17.83],[15,-2.3,-17.83],[-15,-2.3,-17.83],white,7);
for(let x=-46;x<46;x+=4)for(let z=-46;z<46;z+=4){
 quad([x,-2.29,z],[x+4,-2.29,z],[x+4,-2.29,z+4],[x,-2.29,z+4],[.034,.024,.04],0,undefined,[0,1,0]);
}
for(let i=0;i<48;i++){
 let a=TAU*i/48,b=TAU*(i+1)/48;
 quad(point(44,a,21),point(44,b,21),point(44,b,-2.28),point(44,a,-2.28),white,5,[4*i/48,0,4*(i+1)/48,1]);
}
for(let i=-4;i<=4;i++){
 box([i*8,23.7,0],[.31,.31,75],0x15131a);
 box([0,23.4,i*8],[75,.42,.41],0x15141b)
}
// The front of the catwalk, its curved fascia, electrical trim and vinyl deck.
const segments=168;
for(let i=0;i<segments;i++){
 const a=-arc+2*arc*i/segments,b=-arc+2*arc*(i+1)/segments;
 for(let j=0;j<10;j++){
   const r=8.4+5.9*j/10,s=8.4+5.9*(j+1)/10;
   quad(point(r,a),point(r,b),point(s,b),point(s,a),white,2,undefined,[0,1,0]);
 }
 for(const r of [8.4,14.3]){
   if(r>14&&-cos((a+b)/2)*r< -9.1)continue;
   quad(point(r,a),point(r,b),point(r,b,-2.25),point(r,a,-2.25),rgb(0x24212b));
   for(const [y,v] of [[-.07,.022],[-.29,.009]]){
    const rr=r+(r<10?-.009:.009);
    quad(point(rr,a,y),point(rr,b,y),point(rr,b,y-v),point(rr,a,y-v),[.89,.57,.51],1);
   }
   if(i%4===0){
     const p=point(r,a,-.11);
     star(p,.4,[1,.53,.32],.55);box(point(r,a,-.9),[.06,1.79,.045],0x07070b,-a)
   }
 }
}
for(const a of [-arc,arc]){
 quad(point(8.4,a),point(14.3,a),point(14.3,a,-2.26),point(8.4,a,-2.26),rgb(0x201d26));
 light(point(8.4,a,.002),point(14.3,a,.002),.014,0xffba9a)
}
for(let x=-12.5;x<12.5;x+=1.25)for(let z=-17;z<-9;z++){
 quad([x,-.003,z],[x+1.25,-.003,z],[x+1.25,-.003,z+1],[x,-.003,z+1],white,2,undefined,[0,1,0]);
}
for(const side of [-1,1])box([side*12.5,-1.14,-13],[.06,2.25,8],0x171823);
box([0,-1.16,-17],[25,2.25,.04],0x15131a);
// Each group is planted at a real depth. Sightlines through flowers change as you walk.
function bed(x,z){
 const r=hypot(x,z),a=abs(atan2(x,-z));
 const area=(r<14.16&&a<arc-.011)||(z< -9.36&&z> -16.87&&abs(x)<12.37);
 if(!area||r<10.51)return 0;
 const aisle=abs(x)<.98+.12*sin(z*1.9) && z> -15.55;
 const crosswalk=abs(z+14.65)<.76&&abs(x)<10.6;
 if(aisle||crosswalk)return 0;
 if((a>1.81&&r<12.9)||a>2.01)return 0;
 const h=.44+.12*sin(.8*x+sin(z))+.09*cos(z*1.6-x*.62);
 return h;
}
const baseStep=.24;
for(let x=-14.4;x<=14.4;x+=baseStep)for(let z=-17;z<=7.4;z+=baseStep){
 const h=bed(x,z);if(!h)continue;
 const l=baseStep*.506,y=.016;
 quad([x-l,y,z-l],[x+l,y,z-l],[x+l,y,z+l],[x-l,y,z+l],white,3,undefined,[0,1,0]);
}
const hard=flush();
function bouquet(x,z,h,force){
 const ang=rnd(0,PI),width=h*rnd(.84,1.34),color=rnd(.8,1.11);
 const dice=random(),kind=force??(dice<.19?0:dice<.46?1:dice<.74?2:dice<.86?3:dice<.925?4:5);
 const l=(kind%3+.009)/3,top=(Math.floor(kind/3)+.009)/2;
 for(let i=0;i<2;i++){
   const a=ang+PI*.5*i,c=cos(a)*width*.5,s=sin(a)*width*.5,dx=rnd(-.072,.072),dz=rnd(-.072,.072);
   quad([x-c+dx,h,z-s+dz],[x+c+dx,h,z+s+dz],[x+c,-.027,z+s],[x-c,-.027,z-s],[color,color,color],4,[l,top,l+.982/3,top+.982/2],[0,1,0])
 }
}
for(let i=0;i<10700;i++){
 const x=rnd(-14.27,14.27),z=rnd(-17,7.1),h=bed(x,z);
 if(h)bouquet(x,z,max(.22,h*rnd(.74,1.38))+.06);
}
for(let i=0;i<630;i++){
 const a=rnd(-arc+.018,arc-.018),rad=rnd(8.45,8.82);
 if(abs(a)<.115||abs(a)>1.97||cos(a*5.3)<-.53)continue;
 const [x,,z]=point(rad,a);
 bouquet(x,z,rnd(.115,.286));
}
const garden=flush();

// Raked tiers beyond a standing pit; stagger sections and crop groups to vary silhouettes.
function fans(x,z,angle,width,h,base,lightness=1){
 const dx=cos(angle)*width*.5,dz=-sin(angle)*width*.5;
 const seg=width/(4.2*h);
 const u=rnd(0,1),u2=u+(random()>.5?seg:-seg);
 quad([x-dx,base+h,z-dz],[x+dx,base+h,z+dz],[x+dx,base,z+dz],[x-dx,base,z-dz],[lightness,lightness,lightness],6,[u,.139,u2,1],[x,z,u]);
}
// Curved packed sections read in depth from the balcony and from either wing.
for(let j=0;j<14;j++){
 const r=7.98-j*.55,N=Math.max(4,Math.ceil(r*TAU/2.57)),offset=rnd(0,TAU);
 for(let i=0;i<N;i++){
  const a=TAU*i/N+offset;
  const [x,,z]=point(r+rnd(-.05,.05),a);
  fans(x,z,-a+rnd(-.12,.12),r*TAU/N*1.14,rnd(2.06,2.35),-2.18,rnd(.49,.88));
 }
}
for(let i=0;i<95;i++){
 const x=rnd(-6.9,6.9),z=rnd(-6.8,6.8);
 if(hypot(x,z)<7.45)fans(x,z,rnd(-PI,PI),rnd(1.54,2.55),rnd(1.94,2.32),-2.15,rnd(.45,.93))
}
for(let i=0;i<1440;i++){
 const z=rnd(-7.2,8.5),x=rnd(-7.2,7.2);
 if(z<4&&hypot(x,z)>7.55)continue;
 const t=random();star([x,rnd(-.35,.39),z],rnd(.094,.185),[.93,.91,1],t*.91+.26,random()+.01)
}
function tier(row,r,a){
 const [x,,z]=point(r+rnd(-.42,.42),a);
 const base=-2.03+max(0,row-7)*.21;
 fans(x,z,-a,rnd(4.9,6.35),rnd(2,2.39),base,rnd(.39,.87));
 for(let j=0;j<5;j++){
   const b=a+rnd(-.085,.085),p=point(r+rnd(-.61,.62),b,base+rnd(1.47,2.38));
   star(p,rnd(.06,.24),random()<.23?[1,.66,.51]:[.84,.88,1],rnd(.36,1.33),random()+.01)
 }
}
// Fill the gap opposite the mic last to preserve the existing random
// placements, lighting and motion of the pit and both wings.
const centerRows=[];
for(let row=0;row<18;row++){
 const r=15.36+1.56*row, count=Math.floor(TAU*r/4.28);
 for(let i=0;i<count;i++){
   const a=(i+.5*random())*TAU/count;
   if(abs(a-PI)<.67)centerRows.push([row,r,a]);
   else tier(row,r,a);
 }
}
for(let z=4.5;z<16.5;z+=.64)for(let x=-13;x<=13;x+=3.15){
  if(z>7.6||abs(x)<z*1.72-1.2)fans(x+rnd(-.35,.35),z,rnd(-.55,.55),3.81,rnd(2,2.3),-2.13,rnd(.45,.77));
 }
for(let i=0;i<2250;i++){
 const a=rnd(0,TAU),p=point(42.6,a,rnd(1.8,15));star(p,rnd(.08,.2),[.8,.86,1],rnd(.25,.84),random()+.01)
}
// Follow spots above the rear stalls, facing the vocalist.
for(const sign of [-1,1]){
 for(let j=-1;j<=1;j++){
  const p=[sign*16+j*.85,10.25,28.35];
  star(p,3.6,[1,.91,.8],1.32);
  star(p,11,[1,.63,.62],.33,-1);
  star(p,22,[.86,.45,.78],.106,-1);
 }
}
for(let i=0;i<130;i++){
 const a=i/130*TAU;
 if(Math.abs(a-PI)<.72)continue;
 const p=point(35,a,13.8);
 if(i%13<3){
   star(p,2.3,[.89,.84,1],1.5);
   star(p,8.5,[.68,.66,.99],.18);
 }
}
for(let i=0;i<3;i++)for(let j=-15;j<=24;j++){
    for(let s of [-1,1])fans(s*(16.2+i*1.5),j*.84,rnd(-.39,.39),2.7,rnd(2.,2.26),-2.14,.52)
 }
for(const group of centerRows)tier(...group);
const house=flush();
for(let x=-42;x<42;x+=3)for(let z=-42;z<42;z+=3){
 quad([x,-.94,z],[x+3,-.94,z],[x+3,-.94,z+3],[x,-.94,z+3],white,8);
}
const floorCrowd=flush();
const lamps=[],mist=[];
const rigs=[[-12,11.1,-13],[-7,11.1,-13],[-2.7,11.1,-13],[3.6,11.1,-13],[7.7,11.1,-13],[12,11.1,-13],
 [-13,13.15,2],[-8,13.15,2],[-3.3,13.15,2],[3.3,13.15,2],[8,13.15,2],[13,13.15,2]];
const aim=[[-11,-2],[-7,-9],[1,-13],[-2,-10],[7,-10],[12,-2],[-11,4],[-9,-6],[0,-9.3],[4,-10.8],[9,-4],[11,4]];
function lantern(p,down){
 const [x,y,z]=p,sign=down?1:-1;
 tube([x,y+.13*sign,z],[x,y+.56*sign,z],.25,0x1a1c25,12);
 tube([x,y+.035*sign,z],[x,y+.16*sign,z],.225,0x070710,14);
 for(const side of [-1,1])box([x+side*.28,y+.343*sign,z],[.065,.49,.105],0x20212b);
 box([x,y+sign*.602,z],[.71,.14,.54],0x15161a);
}
rigs.forEach(p=>lantern(p,true));
for(let i=0;i<13;i++){
 const x=(i-6)*1.93;
 lantern([x,.691,-16.56],false);
}
for(const sign of [-1,1]){
 for(let j=0;j<7;j++){
  const a=sign*(.55+j*.236);
  const p=point(14.01,a,.48);
  tube([p[0],.04,p[2]],p,.152,0x0d0e10,10);
 }
}
for(let i=0;i<18;i++){
 const p=[(i-8.5)*1.46,11.73,-17.36];
 box(p,[.63,.3,.28],0x17121a);
 for(let k=-1;k<=1;k++){
  const q=add(p,[k*.171,-.02,.151]);light(q,add(q,[0,0,.03]),.057,0xffdac7);
 }
}
const fixtures=flush();
const glow=program(shared+crowdMotion+`
layout(location=0) in vec3 P;
layout(location=1) in float size;
layout(location=2) in vec3 color;
layout(location=3) in float power;
layout(location=4) in float seed;
out vec3 shade;
out float focus;
void main(){
 vec3 p=P;
 float energy=power;
 if(seed>0.){
   energy*=.6+.4*sin(seed*1119.+clock*1.45+sin(seed*87.+clock*.92));
   p+=followCrowd(P.xz,seed,1.);
   p.x+=.064*sin(seed*191.+clock*1.6);p.y+=.08*cos(clock*1.72+seed*274.);
 }
 vec4 clip=vp*vec4(p,1.);
 float diameter=size*mode/max(.03,clip.w);
 gl_Position=clip;if(eye.y>19.&&P.y>5.)gl_Position=vec4(0.,0.,2.,1.);
 gl_PointSize=clamp(diameter,1.95,440.);
 if(seed>0.)energy*=1.44;
 shade=color*energy*sat(diameter/1.95+.075)*smoothstep(.12,.85,clip.w);
 focus=seed;
}`,`
in vec3 shade;
in float focus;
out vec4 result;
void main(){
 vec2 p=gl_PointCoord*2.-1.;
 float d=length(p);
 if(d>1.)discard;
 float a=focus<-.5 ? (1.-smoothstep(.05,.96,d))*exp(-d*d*4.8) :
    exp(-d*4.95)*(1.-smoothstep(.66,1.,d))+1.48*exp(-d*d*85.);
 if(focus==0.)a+=.16*exp(-abs(p.y)*100.)*exp(-abs(p.x)*4.);
 if(focus>0.)a+=.69*exp(-d*d*10.);
 result=vec4(shade*a,1.);
}`);
const glitter=mesh(flares,[3,1,3,1,1]);
// Prepare both static sets before XR starts. No shader compilation, image upload
// or mesh rebuild inside a stick event, and only the selected venue is drawn.
const festival=window.createSunset({shared,crowdMotion,program,mesh,flush,box,tube,quad,light,rgb,lantern,rigs});
gl.activeTexture(gl.TEXTURE0+11);
gl.bindTexture(texture,gl.createTexture());
gl.texImage2D(texture,0,gl.RGBA,1024,512,0,gl.RGBA,gl.UNSIGNED_BYTE,festival.yard);
gl.generateMipmap(texture);
gl.texParameteri(texture,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
gl.texParameteri(texture,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
festival.yard=null;
gl.activeTexture(gl.TEXTURE0+3);
let outdoor=false,dusk=0;
function setVenue(name,progress=0){
 outdoor=name==='sunset';setDusk(progress);lastT=undefined;
}
function setDusk(progress){dusk=progress*progress*(3-2*progress)}
const beamShader=program(shared+`
layout(location=0) in vec3 start;
layout(location=1) in vec3 finish;
layout(location=2) in vec4 coords;
layout(location=3) in vec3 energy;
out vec3 vLight;
out vec2 vUV;
out float dep,rayWidth;
void main(){
 vec3 axis=normalize(finish-start);
 vec3 h=cross(axis,eye-start);
 float r=length(h);
 vec3 p=mix(start,finish,coords.y)+(h/max(.01,r))*coords.x*mix(coords.z,coords.w,coords.y);
 rayWidth=mix(coords.z,coords.w,coords.y);vUV=vec2(coords.x*rayWidth,coords.y);
 vLight=energy*smoothstep(.06,.78,r);
 dep=distance(p,eye);
 gl_Position=vp*vec4(p,1.);if(eye.y>19.)gl_Position=vec4(0.,0.,2.,1.);
}`,`
uniform float clock; in vec3 vLight;
in vec2 vUV;
in float dep,rayWidth;
out vec4 result;
void main(){
 float s=abs(vUV.x/rayWidth),t=vUV.y;
 float falloff=(1.-smoothstep(.52,1.,s))*(.61+.39*exp(-s*s*7.));
 float grain=1.+.046*sin(34.*vUV.x/rayWidth)+.06*cos(19.*t+clock);
 float taper=(1.-smoothstep(.8,1.,t))*(1.-.56*t);
 result=vec4(vLight*falloff*grain*taper*smoothstep(.2,1.9,dep),1.);
}`);
const paths=mesh(new Float32Array(6*13*96),[3,3,4,3],true);
const lights=mesh(new Float32Array(9*420),[3,1,3,1,1],true);
const spotData=new Float32Array(48),floorData=new Float32Array(48);
const moods=[
 [[1,.28,.56],[.44,.37,1],[1,.73,.36]],
 [[.45,.25,1],[.11,.57,1],[.42,1,.96]],
 [[1,.44,.24],[.99,.26,.48],[1,.84,.54]],
 [[.79,.84,1],[.55,.67,1],[1,.95,.83]]
];
function prepare(m,data,stride){
 gl.bindBuffer(gl.ARRAY_BUFFER,m.buf);gl.bufferSubData(gl.ARRAY_BUFFER,0,new Float32Array(data));m.count=data.length/stride
}
function lightPlot(time,palette){
 lamps.length=0;mist.length=0;
 const cue=i=>palette[[0,2,1][i%3]];
 function shine(p,col,r=1,f=1){
  lamps.push(...p,r*.87,1,.9,.82,1.6*f,0,...p,r*3.7,...col,.69*f,0,...p,r*7.1,...col,.12*f,-1)
 }
 function haze(a,b,c,r1,r2,strength){
  for(const [u,v] of [[-1,0],[1,0],[1,1],[-1,0],[1,1],[-1,1]])mist.push(...a,...b,u,v,r1,r2,c[0]*strength,c[1]*strength,c[2]*strength)
 }
 for(let i=0;i<12;i++){
   const a=(outdoor?festival.outdoorRigs:rigs)[i],b=[aim[i][0]+2.15*sin(time*.26+2*i),0,aim[i][1]+2.42*cos(time*.295+i*2.11)];
   if(outdoor&&i>=6){
     b[0]=aim[i][0]*.5+2.9*sin(time*.26+2*i);
     b[2]=i===8||i===9?3.+7.*cos(time*.295+i):b[2];
   }
   const r=1.44+.39*sin(time*.46+i*.651);
   spotData.set([...a,1],i*4);floorData.set([...b,1.48/(r*r)],i*4);
   shine(a,cue(i),1.68,.85);
   haze(a,b,cue(i),.137,r,.139);
   haze(a,b,cue(i),.43,2*r,.036);
 }
 for(let i=0;i<13;i++){
   const x=(i-6)*1.93,p=[x,.73,-16.56],c=cue(i);
   const q=[x*1.48+3.35*sin(time*.31+i*.82),12.32,-13.3+2.4*cos(time*.53+i)];
   shine(p,c,1.93,.91);
   haze(p,q,c,.089,.81,.23);haze(p,q,c,.29,2.38,.052)
 }
 if(!outdoor)for(const sign of [-1,1]){
  for(let j=0;j<7;j++){
   const a=sign*(.55+j*.236),p=point(14.01,a,.59),c=cue(j);
   shine(p,c,1.49,.81);
   if(j%2===1)haze(p,point(18.4,a+.41*sin(time*.27+j),10.4),c,.088,.79,.16);
  }
 }
 if(!outdoor)for(let i=0;i<18;i++)shine([(i-8.5)*1.46,11.7,-17.08],cue(i),1.26,.78);
 for(let i=0;i<7;i++){
    const p=[(i-3)*3.9,.76,-15.7];
    lamps.push(...p,12.3,...cue(i),.135,-1)
 }
 if(!outdoor)for(const sign of [-1,1])haze([sign*16,10.25,28.35],[sign*(3+sin(time*.325)*7),.04,-11.1],cue(sign+1),.23,2.1,.064);
 if(outdoor){
   // At twilight the wash and haze take over. The light cue is still selectable.
   for(let i=0;i<lamps.length;i+=9)lamps[i+7]*=.36+.65*dusk;
   for(let i=0;i<mist.length;i+=13)for(let j=10;j<13;j++)mist[i+j]*=.21+.88*dusk;
 }
 prepare(paths,mist,13);prepare(lights,lamps,9);
}
let lastT,prev='';let colors,jumpOffsets;
function render(vp,eye,time=0,preset=0,viewportH=gl.drawingBufferHeight,clear=true,immersive=false){
 const key=String(preset);
 if(lastT!==time||prev!==key){
  colors=typeof preset==='number'?moods[preset]:preset;
  lightPlot(time,colors);lastT=time;prev=key;
  jumpOffsets=jumpCrowd.sample(time);
 }
 function use(obj){
  gl.useProgram(obj.p);const u=obj.u;
  gl.uniform3fv(u.pink,colors[0]);gl.uniform3fv(u.blue,colors[1]);gl.uniform3fv(u.gold,colors[2]);
  gl.uniformMatrix4fv(u.vp,false,vp);gl.uniform3fv(u.eye,eye);gl.uniform1f(u.clock,time);
  if(u['jumps[0]']!==null)gl.uniform4fv(u['jumps[0]'],jumpOffsets);
  if(u.dusk!==null)gl.uniform1f(u.dusk,dusk);
  if(u.rhythm!==null)gl.uniform2fv(u.rhythm,rhythm);
  if(u['lamp[0]']!==null)gl.uniform4fv(u['lamp[0]'],spotData);
  if(u['beams[0]']!==null)gl.uniform4fv(u['beams[0]'],floorData);
  return u
 }
 gl.depthMask(true);gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);
 if(clear){gl.clearColor(.018,.012,.034,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)}
 let u=use(outdoor?festival.surface:surface);gl.uniform3fv(u.micLight,micLight);gl.uniform1f(u.mode,immersive?1:0);
 gl.uniform1i(u.screen,0);gl.uniform1i(u.foliage,1);gl.uniform1i(u.pit,2);gl.uniform1i(u.meadow,3);
 if(outdoor){
   gl.uniform1i(u.festival,8);gl.uniform1i(u.field,10);
   draw(festival.structures);
   if(eye[1]<=19)draw(festival.rig);
   draw(stands[EncoreCam.mic.level]);if(eye[1]<=19)draw(festival.audience);
   u=use(festival.sky);gl.uniform1i(u.horizon,7);gl.uniform1i(u.twilight,9);gl.uniform1i(u.yard,11);
   gl.depthFunc(gl.LEQUAL);draw(festival.horizon);gl.depthFunc(gl.LESS);
 }else{
   draw(hard);draw(stands[EncoreCam.mic.level]);draw(fixtures);if(eye[1]>19)draw(floorCrowd);else draw(house);draw(garden);
 }
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);gl.depthMask(false);
 use(beamShader);draw(paths);
 u=use(glow);gl.uniform1f(u.mode,viewportH*.5*hypot(vp[1],vp[5],vp[9]));
 draw(outdoor?festival.glitter:glitter,gl.POINTS);draw(lights,gl.POINTS);
 gl.depthMask(true);gl.disable(gl.BLEND);gl.bindVertexArray(null)
}
return {render,moods,setMic,setRhythm,jumpCrowd,setVenue,setDusk};
};


// Draw one complete display per eye, either the mounted phone or the floor monitor.
window.createCueScreen=function(gl){
 'use strict';
 const {cross,norm}=EncoreCam;
 const add=(a,b,s=1)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s],sub=(a,b)=>add(a,b,-1);
 const dark=[.077,.074,.092],alloy=[.26,.25,.28],rim=[.162,.155,.18],caseColor=[.115,.11,.13];
 let data=null;
 function quad(a,b,c,d,col){
  const normal=norm(cross(sub(b,a),sub(d,a)));
  const v=(p,x,y)=>{
   data.push(...p,...normal,x,y,...col);
  };
  v(a,0,0);v(b,0,1);v(c,1,1);v(c,1,1);v(d,1,0);v(a,0,0);
 }
 function box(space,x,y,z,w,h,d,col){
  const corners=Array.from({length:8},(_,i)=>space(x+((i&1)-.5)*w,y+(((i>>1)&1)-.5)*h,z+((i>>2)-.5)*d));
  for(const [a,b,c,e] of [[0,2,3,1],[4,5,7,6],[6,7,3,2],[0,1,5,4],[1,3,7,5],[4,6,2,0]])quad(corners[a],corners[b],corners[c],corners[e],col);
 }
 function rod(a,b,r,col,sides=7){
  const n=norm(sub(b,a)),i=norm(cross(n,Math.abs(n[1])<.92?[0,1,0]:[0,0,1])),j=cross(n,i);
  let p=add(a,i,r),q=add(b,i,r);
  for(let k=1;k<=sides;k++){
   const angle=k*Math.PI*2/sides;
   const t=add(i.map(x=>x*Math.cos(angle)),j,Math.sin(angle));
   const u=add(a,t,r),v=add(b,t,r);
   quad(p,u,v,q,col);quad(q,v,b,b,col);
   p=u;q=v;
  }
 }
 // Each profile row gives half-width, half-height, depth and corner radius.
 function housing(at,profile,colors){
  const rings=profile.map(([w,h,z,rr=.012])=>
   Array.from({length:24},(_,k)=>{
    const angle=(Math.floor(k/6)+(k%6)/5)*Math.PI/2;
    return at((k<6||k>=18?w-rr:rr-w)+rr*Math.cos(angle),
      (k<12?h-rr:rr-h)+rr*Math.sin(angle),z);
   }));
  const back=rings.at(-1),p=at(0,0,profile.at(-1)[2]);
  for(let i=0;i<24;i++){
   const k=(i+1)%24;
   for(let m=0;m<colors.length;m++)quad(rings[m][i],rings[m+1][i],rings[m+1][k],rings[m][k],colors[m]);
   quad(back[k],back[i],p,p,dark);
  }
 }
 function handset({width,height}){
  // Clamp to the same shaft as the microphone, just below its LED ring.
  const z=EncoreCam.mic.z,y=1.285,angle=38*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
  const at=(u,v,d=0)=>[-u,y+v*c+d*s,z-.096+v*s-d*c];
  const pivot=at(0,0,-.032),collar=y-.041;
  const band=(a,b,r,col)=>rod([0,collar+a,z],[0,collar+b,z],r,col,18);
  band(-.019,.019,.015,alloy);
  band(-.016,.016,.018,caseColor);
  rod([0,collar,z-.012],pivot,.009,rim,12);
  rod([-.019,pivot[1],pivot[2]],[.019,pivot[1],pivot[2]],.012,dark,16);
  rod([.019,pivot[1],pivot[2]],[.024,pivot[1],pivot[2]],.007,alloy,10);
  rod(pivot,at(0,0,-.012),.012,caseColor,16);

  // The jaws, side keys and speaker rotate with the handset about the hub.
  const body=width>height?(u,v,d)=>at(v,-u,d):at;
  const w=Math.min(width,height)/2,h=Math.max(width,height)/2;
  const metal=[.47,.45,.48],black=[.028,.026,.035];
  box(body,0,0,-.017,2*w+.013,.026,.009,dark);
  for(const side of [-1,1]){
   box(body,side*(w+.006),0,-.006,.005,.026,.021,rim);
   box(body,side*(w+.004),0,.002,.005,.026,.004,dark);
   box(body,side*(w+.0045),.04,-.005,.0015,.018,.003,metal);
  }
  housing(body,[[w-.0002,h-.0002,.00015,.008],[w+.003,h+.003,.0003,.011],
    [w+.0045,h+.0045,-.001,.012],[w+.0045,h+.0045,-.010,.012],
    [w+.003,h+.003,-.012,.011]],[black,metal,alloy,rim]);
  box(body,0,h+.0017,.0004,.018,.0011,.0004,dark);
  // The texture stays upright in both orientations and the rim masks its corners.
  const a=width/2,b=height/2;
  quad(at(-a,b),at(-a,-b),at(a,-b),at(a,b),[-1,0,0]);
 }
 function floorMonitor(fit){
  const hub=fit?[fit.x,fit.y,fit.z]:[-.88,.57,-8.48];
  const yaw=(fit?.yaw||0)*Math.PI/180,tilt=(fit?.tilt||0)*Math.PI/180;
  const facing=[Math.sin(yaw),0,-Math.cos(yaw)];
  const front=fit?add([0,Math.sin(tilt),0],facing,Math.cos(tilt)):norm(sub([.045,1.63,-9.665],hub));
  const right=norm(cross([0,1,0],fit?facing:front)),up=cross(front,right);
  const sx=fit?fit.width/1.15:1,sy=fit?fit.height/.575:1;
  const at=(x,y,z=0)=>add(add(add(hub,right,x*sx),up,y*sy),front,z);
  housing(at,[[.574,.2865,.0008],[.58,.2925,.007],[.596,.3085,.007],[.601,.3135,.002],
    [.601,.3135,-.044],[.593,.3055,-.052]],[rim,dark,alloy,caseColor,rim]);
  quad(at(-.575,.2875),at(-.575,-.2875),at(.575,-.2875),at(.575,.2875),[-1,0,0]);
  box(at,0,-.008,-.072,.744,.335,.052,caseColor);
  for(let k=-9;k<=9;k++)box(at,k*.033,.104,-.099,.01,.05,.004,dark);
  for(const s of [-1,1]){
   for(const t of [-1,1])rod(at(.587*s,.299*t,.006),at(.587*s,.299*t,.009),.0036,alloy,9);
   box(at,s*.231,-.038,-.109,.042,.266,.028,rim);
  }
  box(at,0,-.065,-.133,.514,.048,.039,caseColor);
  box(at,.503,-.3,.008,.037,.006,.004,[0,-1,0]);
  const world=(x,y,z)=>[x,y,z];
  // Both feet land on the deck even where the panel overhangs the pit.
  const feet=fit?[-1,1].map(side=>{
    const [x,,z]=at(.23*side,0);
    return [x,.041,Math.min(-8.66,z-.14)];
  }):[[-.606,.041,-8.63],[-1.174,.041,-8.79]];
  for(const [index,foot] of feet.entries()){
   const [x,y,z]=foot,knuckle=at(index ? .23 : -.23,-.065,-.15);
   box(world,x,.015,z,.112,.03,.395,dark);
   box(world,x,.036,z,.082,.019,.344,rim);
   rod([x,y,z-.074],knuckle,.025,caseColor,10);
   rod([x,y,z+.142],knuckle,.013,alloy);
   rod(add(knuckle,right,-.042),add(knuckle,right,.042),.036,rim,12);
  }
  rod(feet[0],feet[1],.014,caseColor);
  const lead=(x,y,z)=>fit?[feet[0][0]+x+.606,y,feet[0][2]+z+8.63]:[x,y,z];
  const cable=[at(-.158,-.163,-.098),at(-.158,-.241,-.098),...[[-.665,.114,-8.536],
   [-.68,.021,-8.64],[-.71,.008,-8.83],[-.78,.008,-8.989],[-.945,.008,-9.096],
   [-1.44,.008,-9.24],[-2.12,.008,-9.72],[-2.87,.008,-10.12]].map(p=>lead(...p))];
  cable.slice(1).forEach((b,k)=>rod(cable[k],b,k===0 ? .014 : .007,dark));
  box(world,...lead(-.779,.014,-8.99),.127,.004,.039,caseColor);
 }

 const program=gl.createProgram();
 function shader(type,src){
  const obj=gl.createShader(type);
  gl.shaderSource(obj,'#version 300 es\nprecision highp float;\n'+src);
  gl.compileShader(obj);
  if(!gl.getShaderParameter(obj,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(obj));
  gl.attachShader(program,obj);gl.deleteShader(obj);
 }
 shader(gl.VERTEX_SHADER,`
 layout(location=0) in vec3 position;
 layout(location=1) in vec3 normal;
 layout(location=2) in vec2 texCoord;
 layout(location=3) in vec3 tint;
 uniform mat4 vp;
 uniform float standDrop;
 out vec3 N,P,T;
 out vec2 uv;
 void main(){P=position;P.y-=standDrop;N=normal;T=tint;uv=texCoord;gl_Position=vp*vec4(P,1.);}`);
 shader(gl.FRAGMENT_SHADER,`
 in vec3 N,P,T;
 in vec2 uv;
 uniform vec3 eye;
 uniform sampler2D panel;
 uniform vec2 videoFit;
 uniform mat2 orient;
 out vec4 outColor;
 void main(){
  vec3 V=normalize(eye-P),n=normalize(N);
  float edge=1.-clamp(abs(dot(n,V)),0.,1.);
  vec3 col;
  if(T.r<0.){
   vec2 st=(uv-.5)*videoFit+.5;
   vec3 glass=texture(panel,orient*(st-.5)+.5).rgb;
   if(any(greaterThan(abs(st-.5),vec2(.5))))glass=vec3(0.);
   col=glass*(1.-.28*edge*edge)+vec3(.02,.014,.026)*pow(1.-clamp(uv.y,0.,1.),2.);
  }else if(T.g<0.){col=vec3(.38,1.,.74);}
  else{
   float pink=max(0.,dot(n,normalize(vec3(.63,.8,.2))));
   float blue=max(0.,dot(n,normalize(vec3(-.6,.5,-.75))));
   col=T*(vec3(.33,.31,.4)+pink*vec3(.63,.25,.47)+blue*vec3(.45,.43,.65)+.54*edge*edge);
  }
  outColor=vec4(col,1.);
 }`);
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 const vpLoc=gl.getUniformLocation(program,'vp'),eyeLoc=gl.getUniformLocation(program,'eye');
 const dropLoc=gl.getUniformLocation(program,'standDrop');
 const texLoc=gl.getUniformLocation(program,'panel'),fitLoc=gl.getUniformLocation(program,'videoFit');
 const orientLoc=gl.getUniformLocation(program,'orient'),upright=[1,0,0,1];
 const tex=gl.createTexture(),vao=gl.createVertexArray(),buffer=gl.createBuffer();
 gl.bindVertexArray(vao);
 gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 let count=0,pose;
 let off=0,previous=null;
 [3,3,2,3].forEach((n,i)=>{
   gl.enableVertexAttribArray(i);
   gl.vertexAttribPointer(i,n,gl.FLOAT,false,44,off);off+=n*4;
 });
 gl.bindVertexArray(null);
 const t=gl.TEXTURE_2D,limit=gl.getParameter(gl.MAX_TEXTURE_SIZE);
 gl.activeTexture(gl.TEXTURE0+4);gl.bindTexture(t,tex);
 gl.texParameteri(t,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(t,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
 gl.texParameteri(t,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 const black=new Uint8Array([5,4,8,255]);
 let stamp=-1,width=0,height=0,kind='',probeUpdate=false,rejected=null;
 function blank(){
   gl.texImage2D(t,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,black);
   gl.texParameteri(t,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   previous=null;stamp=-1;width=height=0;kind='';
 }
 blank();gl.activeTexture(gl.TEXTURE0+3);
 function upload(source,fit,onUpload){
   // A new frame can arrive on the same video element after an XR transition.
   // Only immutable frames and bitmaps are permanently rejected.
   if(source&&source===rejected&&!('videoWidth' in source))return false;
   rejected=null;
   let nextKind='',w=0,h=0,nextStamp=-1;
   if(fit&&source){
     // VideoFrame and ImageBitmap are immutable. The caller owns their lifetimes.
     const element='videoWidth' in source,raw='displayWidth' in source;
     w=element?source.videoWidth:raw?source.displayWidth:source.width;
     h=element?source.videoHeight:raw?source.displayHeight:source.height;
     if(source.ended)source=null;
     else if(!w||!h||(element&&source.readyState<2)){
       // An XR focus transition can briefly drop readyState. Keep valid pixels
       // and their aspect ratio until fresh data arrives or sharing stops.
       if(kind){stamp=-1;return true}
       source=null;
     }else{
       nextKind=element?'video':raw?'frame':'bitmap';
       if(element)nextStamp=source.getVideoPlaybackQuality?.().totalVideoFrames||source.currentTime;
       else if(source.getContext)nextStamp=fit.revision;
     }
   }
   if(!source&&!previous)return true;
   if(source===previous&&kind===nextKind&&stamp===nextStamp&&width===w&&height===h)return true;
   const update=nextKind&&kind===nextKind&&width===w&&height===h;
   // Probe each video upload path once per format or size. Querying the GPU on
   // every frame can stall the headset. Some unsupported sources only flag GL errors.
   const probe=nextKind&&(!update||probeUpdate);
   gl.activeTexture(gl.TEXTURE0+4);gl.bindTexture(t,tex);
   try{
     if(!source){blank();return true}
     if(w>limit||h>limit)throw Error('Mirror exceeds texture limit');
     if(probe)gl.getError?.();
     if(update)gl.texSubImage2D(t,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,source);
     else{
       gl.texImage2D(t,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
       gl.texParameteri(t,gl.TEXTURE_MIN_FILTER,nextKind?gl.LINEAR:gl.LINEAR_MIPMAP_LINEAR);
       if(!nextKind)gl.generateMipmap(t);
     }
     if(probe&&gl.getError?.())throw Error('Unsupported mirror source');
     previous=source;stamp=nextStamp;width=w;height=h;kind=nextKind;probeUpdate=!update;
   }catch{
     rejected=source;blank();return false;
   }finally{gl.activeTexture(gl.TEXTURE0+3)}
   if(nextKind)onUpload?.(source);
   return true;
 }
 function draw(vp,eye,fit,unit,ratio,orient){
   if(pose!==fit){
     // Both eyes reuse this buffer until the display or its orientation changes.
     data=[];
     if(fit?.mount==='mic')handset(fit);
     else floorMonitor(fit);
     gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
     gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
     count=data.length/11;data=null;pose=fit;
   }
   gl.useProgram(program);gl.uniformMatrix4fv(vpLoc,false,vp);gl.uniform3fv(eyeLoc,eye);gl.uniform1i(texLoc,unit);
   gl.uniformMatrix2fv(orientLoc,false,orient);
   gl.uniform1f(dropLoc,fit?.mount==='mic'?EncoreCam.mic.drop:0);
   gl.uniform2f(fitLoc,Math.max(1,ratio),Math.max(1,1/ratio));
   gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);
   gl.bindVertexArray(vao);gl.drawArrays(gl.TRIANGLES,0,count);gl.bindVertexArray(null);
 }
 function render(vp,eye,source,fit=null,onUpload){
   if(!fit&&!source)return;
   const ok=upload(source,fit,onUpload);
   if(fit&&!source)return ok; // No empty floor cabinet while waiting for a tab.
   draw(vp,eye,fit,4,kind?(fit.width/fit.height)*(height/width):1,upright);
   return ok;
 }
 // The Videowall owns the texture on unit 6, including uploads for both eyes.
 function renderWall(vp,eye,fit,frame){
   if(!frame?.width||!frame.height)return;
   const {width,height,quarter,orient}=frame;
   draw(vp,eye,fit,6,(fit.width/fit.height)*(quarter?width/height:height/width),orient);
 }
 return {render,renderWall};
};

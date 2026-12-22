// A distant cylindrical panorama supplies the horizon. Everything nearer,
// including the front rows, thrust and delay towers, sits in shared stage space.
'use strict';
window.createSunset=function(kit){
 const {shared,crowdMotion,program,mesh,flush,box,tube,quad,light,rgb,lantern,rigs}=kit;
 const {cos,sin,min,ceil}=Math;
 const surface=program(shared+crowdMotion+`
 layout(location=0) in vec3 pos;
 layout(location=1) in vec3 normal;
 layout(location=2) in vec2 attr;
 layout(location=3) in vec3 tint;
 layout(location=4) in float kind;
 out vec2 uv;
 out vec3 w,n,col;
 flat out int type;
 void main(){
   type=int(kind+.5); w=pos;n=normal;uv=attr;col=tint;
   if(type==2)n=pool(w.xz);
   if(type==8&&eye.y<8.)w.y-=.65;
   if(type==6){
     // From the field camera show the backs of heads toward the stage,
     // without exposing the thin edges of the side sections.
     if(eye.y>8.){
       vec2 facing=normalize(eye.xz-normal.xy+vec2(.0001));
       w.xz=normal.xy+vec2(facing.y,-facing.x)*sign(pos.x-normal.x)*length(pos.xz-normal.xy);
     }
     float extent=1.-attr.y;
     float phase=normal.z*137.+pos.z*.43;
     w+=followCrowd(normal.xy,normal.z,extent);
     w.y+=extent*(.062*cos(1.9*clock+phase)+.032*sin(clock*2.5+pos.x*4.));
     w.x+=extent*.06*sin(clock*1.35+phase);
   }
   gl_Position=vp*vec4(w,1.);
   if(type==11&&eye.y>19.)gl_Position=vec4(0.,0.,2.,1.);
 }`,shared+`
 in vec2 uv;
 in vec3 w,n,col;
 flat in int type;
 uniform vec3 micLight;
 uniform sampler2D pit,festival,field;
 out vec4 result;

 // The disc in the horizon is 21 degrees left of the runway.
 const vec3 sun=vec3(.357,.148,.922);
 const vec3 amber=vec3(1.,.60,.245);
 vec3 vinyl(vec3 view){
   vec2 p=w.xz;
   vec2 tile=(p+vec2(.02,.03))*vec2(.82,.41);
   vec2 seam=abs(fract(tile+.5)-.5)/max(vec2(.00001),fwidth(tile));
   float joints=1.-smoothstep(.1,1.05,min(seam.x,seam.y));
   float grain=hash(floor(p*vec2(96.,251.)));
   vec3 r=reflect(-view,vec3(0.,1.,0.));
   float fresnel=pow(1.-sat(view.y),3.);
   float shade=smoothstep(-11.,-8.7,p.y)*(1.-dusk);
   float gleam=max(dot(r,sun),0.);
   float streak=1./(1.+630.*pow(abs(r.x*sun.z-r.z*sun.x),2.)+15.*abs(r.y-sun.y));
   vec3 c=vec3(.065,.054,.069)+(.16+.17*dusk)*n+.054*blue;
   c+=shade*(.052+.21*fresnel)*vec3(1.,.78,.58);
   c+=shade*(.45+.73*grain)*amber*(pow(gleam,95.)*.46+streak*.92+pow(gleam,9.)*.16);
   c+=.17*mix(pink,gold,.5+.5*cos(p.x*2.3))*max(0.,-r.z)*fresnel;
   float guide=smoothstep(-8.,-6.,p.y)*exp(-3.3*abs(abs(p.x)-(p.y<7.?1.85:4.34)));
   c+=guide*mix(amber,pink,.35)*(.19+.26*dusk);
   c+=dusk*.056*mix(pink,blue,.5+.5*sin(clock*.64+.62*p.y));
   // The mic and its base cast long evening shadows across the panels.
   vec2 m=p-vec2(0.,-9.16);
   float shaft=abs(m.x-.378*m.y);
   float shadow=(1.-smoothstep(.008,.04+.018*abs(m.y),shaft))*step(m.y,0.);
   c*=1.-.52*shadow*(1.-dusk);
   c*=.46+.54*smoothstep(.13,.32,length(m));
   return c*(.87+.2*grain)*(1.-.32*joints);
 }
 // Slow layers of luminous rolling terrain continue across all three LED panels.
 vec3 visuals(){
   vec2 p=vec2(w.x/11.45,(w.y-.4)/11.45);
   float t=clock*.093;
   float d=length(vec2(p.x,p.y-.49));
   vec3 c=mix(blue*.41,pink*.95,1.-smoothstep(.15,1.,p.y));
   c+=mix(amber,gold,.45)*(.22/(d+.15)+1.15*(1.-smoothstep(.301,.304,d)));
   for(int i=0;i<5;i++){
     float k=float(i);
     float h=.43-.089*k+.059*sin(4.*p.x+k+t)+.044*sin(p.x*7.5+2.*k-t)+.021*cos(p.x*16.+t*1.4*k+k);
     vec3 ridge=mix(pink*.44,blue*.13,k*.25);
     c=mix(c,ridge,1.-smoothstep(h-.002,h+.002,p.y));
     c+=exp(-abs(p.y-h)*93.)*gold*.3;
   }
   return c*(.94+.06*cos(w.y*218.)*(1.-smoothstep(.005,.032,fwidth(w.y))));
 }
 void main(){
   vec3 v=normalize(eye-w);
   float dist=distance(eye,w);
   float low=sat(dot(sun,-v));
   float glow=pow(low,21.)*(1.-dusk);
   vec3 c;
   if(type==8){
     // At high angles fill the tops of the packed rows between silhouettes.
     vec2 p=w.xz/11.5;
     p+=.012*sin(6.*p.yx)+.003*cos(14.*p.xy);
     float wash=.5+.5*sin(.19*w.x+.28*w.z+clock*.57);
     vec3 spill=mix(blue,vec3(1.,.12,.16),wash);
     c=texture(field,p).rgb*mix(vec3(.79),.17+.68*spill,dusk);
     c*=eye.y<8. ? .23 : 1.;
   }else if(type==6){
     vec4 a;
     if(col.z>0.)a=texture(festival,uv);
     else a=texture(pit,uv);
     if(a.a<.43)discard;
     c=a.rgb*col.x*(.79+.09*blue+.10*pink);
     // Directional rim and air between the layers of heads.
     c+=amber*(.067+.42*glow)*smoothstep(.14,.6,a.r);
     float wash=.5+.5*sin(w.x*.17+w.z*.3+clock*.58+1.5*sin(.21*w.z-clock*.42));
     vec3 spill=mix(blue,vec3(1.,.065,.1)*.76+.24*pink,wash);
     c=mix(c,(c+.04)*(.19+1.12*spill),dusk);
     c*=.17+.83*smoothstep(.0,.39,1.-uv.y);
     if(eye.y>8.)c*=vec3(.69,.61,.67);
   }else if(type==2)c=vinyl(v);
   else if(type==7)c=visuals();
   else if(type==9)c=micLight;
   else if(type==1)c=col*1.35;
   else{
     vec3 N=normalize(n);
     float rim=pow(1.-abs(dot(N,v)),3.);
     float spec=pow(max(dot(N,normalize(sun+v)),0.),48.);
     c=col*(vec3(.33,.31,.36)+vec3(.77,.51,.29)*sat(dot(N,sun))*(1.-dusk)+.15*blue*sat(N.y));
     c+=col*amber*(.39*rim+.72*spec);
     if(w.z< -19.6||(abs(w.x)>19.&&w.z< -6.)){
       // A warm key on the yard gives way to blue skylight after sunset.
       c*=mix(vec3(1.05,.94,.86),vec3(.62,.69,.98),dusk);
     }
   }
   vec3 dust=vec3(.64,.398,.268)+glow*vec3(.72,.28,.03);
   dust=mix(dust,vec3(.135,.072,.19)+.09*pink,dusk);
   float fog=1.-exp(-max(0.,dist-4.)*(.004+.005*glow));
   if(eye.y>6.)fog*=.48;
   c=mix(c,dust,fog)+amber*glow*.19*smoothstep(2.,16.,dist);
   result=vec4(exposure(c),1.);
 }`);

 const sky=program(shared+`
 layout(location=0) in vec3 unit;
 out vec3 direction;
 void main(){
   direction=unit;
   vec4 p=vp*vec4(eye+unit,1.);
   gl_Position=p.xyww;
 }`,shared+`
 in vec3 direction;
 uniform sampler2D horizon,twilight,yard;
 out vec4 result;
 // Project the desert on the same floor as the 3D props, including beyond
 // the XR far plane. The static map supplies shadows and pools of light.
 vec3 desert(vec2 p,float distanceToGround){
   vec2 uv=p/vec2(256.,-128.)+vec2(.5,.25);
   vec3 lighting=texture(yard,uv).rgb;
   lighting*=1.-smoothstep(.46,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
   float grain=texture(yard,uv*1.87).a-.5;
   float sand=texture(yard,uv*.109).a-.5;
   float flats=texture(yard,uv*.024).a-.5;
   float brush=texture(yard,uv*.43).a-.5;
   float wash=texture(yard,uv*vec2(.004,.009)).a-.5;
   float rough=smoothstep(45.,87.,length(p)+sand*5.);
   float creosote=smoothstep(.06,.33,brush+flats*.42+sand*.76+wash*.4);
   vec3 soil=mix(vec3(.49,.312,.205),vec3(.118,.104,.155),dusk);
   soil*=1.+.24*grain+.14*flats+.13*sand+rough*(.26*wash+.3*sand+.27*flats);
   soil*=1.-rough*creosote*vec3(.56,.48,.46);
   // Cross road and two spurs to the loading bays. The east road curves
   // out of the compound. Worn shoulders and wheel tracks follow the bend.
   float crossRoad=abs(p.y+39.+.105*max(abs(p.x)-58.,0.));
   float bypass=max(abs(abs(p.x)-75.-18.*smoothstep(12.,100.,p.y)),-p.y-41.);
   float east=abs(p.x-38.-23.*smoothstep(53.,145.,-p.y));
   float west=max(abs(p.x+38.),-p.y-39.);
   float access=min(bypass,max(min(east,west),p.y+14.));
   float road=min(crossRoad,access);
   float shoulder=1.-smoothstep(3.45,5.25,road+grain*.47+brush*.47);
   float feather=clamp(.55*fwidth(road),.15,2.);
   float pavement=1.-smoothstep(3.1-feather,3.1+feather,road+grain*.16);
   float wear=.08*(1.-smoothstep(.06,.39,abs(abs(road-1.51)-.88)));
   float stripe=(1.-smoothstep(.018,.105,abs(road-2.82)))*
                 smoothstep(3.1,4.3,max(crossRoad,access));
   vec3 asphalt=mix(vec3(.203,.155,.146),vec3(.053,.056,.092),dusk);
   soil=mix(soil*(1.+.16*shoulder),asphalt*(1.+.25*grain+.08*sand+wear+stripe*.88),pavement);
   soil*=1.-.51*lighting.r*(1.-dusk);
   soil*=1.-.53*lighting.g;
   soil+=vec3(.48,.285,.119)*lighting.b*(.21+dusk*.92);
   vec3 haze=mix(vec3(.429,.273,.207),vec3(.102,.09,.164),dusk);
   float dust=.28*smoothstep(45.,190.,distanceToGround)+.7*smoothstep(145.,840.,distanceToGround);
   return mix(soil,haze,dust);
 }
 void main(){
   vec3 d=normalize(direction);
   float theta=atan(-d.x,d.z);
   // Only the front arc includes the wheel and sun. Extend the flanking
   // ridges around the wings, fading the far join behind the stage.
   float s=abs(theta)/2.25;
   float u=.5+sign(theta)*(s<=.5?s:.5-abs(mod(s-.5+.22,.44)-.22));
   float y=.81-asin(clamp(d.y,-1.,1.))/.75;
   vec2 dayUV=vec2(u,clamp(y,.002,.998));
   // Align the wheel's hub and rim in both exposures. The lower field
   // and ridge use their own vertical offsets to keep the horizon level.
   vec2 delta=dayUV-vec2(.668,.704);
   float wheel=1.-smoothstep(.10,.18,length(delta*vec2(3.,1.)));
   vec2 nightUV=mix(dayUV+vec2(0.,.039+.052*(1.-smoothstep(.62,.79,y))),
                    vec2(.670,.753)+delta*.946,wheel);
   vec3 c=texture(horizon,dayUV).rgb;
   vec3 night=texture(twilight,nightUV).rgb;
   // Blend the rear longitude before it wraps, behind the festival canopy.
   if(theta>2.75){
     float seam=smoothstep(2.75,3.14,theta);
     c=mix(c,textureLod(horizon,vec2(1.-u,dayUV.y),0.).rgb,seam);
     night=mix(night,textureLod(twilight,vec2(1.-u,nightUV.y),0.).rgb,seam);
   }
   float phase=mix(dusk,1.-pow(1.-dusk,2.),smoothstep(.12,.64,.7-y));
   c=mix(c,night,phase);
   float reverse=smoothstep(1.1,2.9,abs(theta));
   c=mix(c,c*vec3(.72,.87,1.05),reverse);
   c=mix(c,mix(vec3(.26,.42,.55),vec3(.006,.032,.119),dusk),smoothstep(-.08,.84,-y));
   c=mix(c,vec3(.12,.082,.096),smoothstep(.905,.995,y));
   // Both panoramas have a photographed audience below the palm line.
   // Confine it to the field in front of the stage. Use the actual eye
   // position so the back lot holds still as the balcony orbits.
   if(y>.782){
     float dist=min(900.,(eye.y+2.26)/max(.0001,-d.y));
     vec2 p=eye.xz+d.xz*dist;
     if(d.z<.53||p.y<44.){
       float field=smoothstep(.16,.53,d.z)*smoothstep(18.,44.,p.y);
       vec3 earth=desert(p,dist);
       // A low, ragged line of distant scrub ties the palms into the plain.
       // Use a direction here so the skyline is stable for both eyes.
       if(y<.91){
         float grove=textureLod(yard,d.xz*vec2(.064,.128)+d.y*vec2(.06,.46),0.).a;
         float leaves=textureLod(yard,d.xz*vec2(.72,1.44)+d.y*vec2(.54,2.8),0.).a;
         float edge=.812+.025*grove+.017*leaves;
         earth*=1.-(.29-.13*leaves)*(1.-smoothstep(edge-.012,edge+.031,y));
       }
       c=mix(c,earth,smoothstep(.782,.802,y)*(1.-field));
     }
   }
   result=vec4(c,1.);
 }`);
 // Cube directions only. The shader projects this behind the last depth.
 box([0,0,0],[2,2,2],0xffffff);
 const horizon=flush();

 buildRig({box,tube,light},true);
 const outdoorRigs=rigs.map(([x,y,z])=>[x,y,z===2?-5:z]);
 outdoorRigs.forEach(p=>lantern(p,true));
 const rig=flush();
 buildSunsetDeck(kit);
 buildSunsetField(kit);
 const glints=[];
 const yard=buildSunsetYard(kit,glints);
 for(let i=-6;i<=6;i++)lantern([i*1.93,.691,-16.56],false);
 // Keep the dark floor under the audience only, inside the perimeter.
 quad([-34,-2.26,-4.3],[-57,-2.26,28],[57,-2.26,28],[34,-2.26,-4.3],rgb(0x231d24));
 quad([-57,-2.26,28],[-57,-2.26,73],[57,-2.26,73],[57,-2.26,28],rgb(0x231d24));
 // Audience beds follow the rails, leaving the pit and the centre aisle clear.
 for(const s of [-1,1]){
   const edge=z=>s*min(57,34+(z+4.3)*.712);
   const bed=(left,z0,z1)=>{
     const l=s*left,h=-.96;
     quad([l,h,z0],[edge(z0),h,z0],[edge(z1),h,z1],[l,h,z1],[1,1,1],8);
   };
   bed(3.56,-4.23,5.5);bed(5.96,5.5,14.66);
   bed(.91,14.66,28);bed(.91,28,43.5);bed(4.1,43.5,48.6);bed(0,48.6,73);
 }
 // Low crowd-control fence follows all four turns of the thrust.
 function rail(x,z,x1,z1){
   const length=Math.hypot(x1-x,z1-z),count=ceil(length/1.65);
   const at=(i,y)=>[x+(x1-x)*i/count,y,z+(z1-z)*i/count];
   tube(at(0,-1.12),at(count,-1.12),.043,0x908480,5);
   quad(at(0,-1.18),at(count,-1.18),at(count,-2.25),at(0,-2.25),rgb(0x28262a));
   for(let i=0;i<=count;i++)tube(at(i,-1.12),at(i,-2.25),.042,0x827976,4);
 }
 for(const s of [-1,1]){
   rail(31*s,-4.3,3.5*s,-4.3);rail(3.5*s,-4.3,3.5*s,5.5);
   rail(3.5*s,5.5,5.9*s,5.5);rail(5.9*s,5.5,5.9*s,14.6);
   rail(5.9*s,14.6,.85*s,14.6);rail(.85*s,14.6,.85*s,43.5);
 }
 const structures=flush();

 // Stagger small groups in beds, changing crop and depth to break up repeats.
 // A separate seed keeps Bloom's arrangements fixed as this stage evolves.
 let seed=64821;
 function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 function section(x,z,angle,width,near=false){
   const dx=cos(angle)*width/2,dz=sin(angle)*width/2;
   const fresh=random()<(near ? .52 : .37);
   const h=1.80+random()*.38, bottom=-1.58+random()*.2;
   const u=random(),span=width/(h*(fresh?4.4:4.75))*(random()<.5?-1:1);
   const value=(.59+.38*random())*(fresh ? .71 : 1.37);
   quad([x-dx,bottom+h,z-dz],[x+dx,bottom+h,z+dz],[x+dx,bottom,z+dz],[x-dx,bottom,z-dz],
        [value,0,fresh?1:0],6,[u,fresh?0:.139,u+span,1],[x,z,random()]);
   if(random()<.36)glints.push(x,.12+random()*.65,z,.07+random()*.19,1,.84,.62,.6+random()*.7,.01+random()*.95);
 }
 // Two banks wrap tightly around the barricade, with overlapping ends.
 // Face these rows along the rail, so the singer can walk past the fans.
 for(const s of [-1,1]){
   function flank(x,z0,z1){
     for(let row=0;row<2;row++){
       const n=ceil((z1-z0)/2.65),step=(z1-z0)/n;
       for(let i=0;i<n;i++){
         const sign=i%2?1:-1;
         section(s*(x+.23+row*.27+random()*.05),z0+step*(i+.5),s*(1.54+sign*.071),step*1.17,true);
       }
     }
   }
   flank(3.5,-4.12,5.26);flank(5.9,5.62,14.33);flank(.85,14.92,43.41);
   for(let i=0;i<10;i++)section(s*(5.02+i*2.74),-3.98+random()*.11,s*.036,3.01,true);
   section(s*4.72,5.89,s*.05,2.46,true);
   for(const x of [2.2,4.57])section(s*x,14.97,s*.04,2.59,true);
 }
 for(let z=-3.76;z<64;z+=z<25 ? .68 : 1.30){
   const inset=z<4.52?3.82:z<15.3?6.05:z<43.1?1.12:z<49?4.6:0;
   const end=min(57,32+(z+4)*.78);
   for(const s of [-1,1]){
     for(let x=inset;x<end;){
       const width=2.23+random()*1.68;
       const front=s*min(1.11,Math.atan2(x,8+z))*(.57+random()*.4);
       const a=front+(random()-.5)*.33;
       section(s*(x+width*.44*cos(a)),z+random()*.32,-a,width);
       x+=width*.78*cos(a);
     }
   }
 }
 const audience=flush();
 return {surface,sky,horizon,rig,structures,audience,glitter:mesh(glints,[3,1,3,1,1]),outdoorRigs,yard};
};

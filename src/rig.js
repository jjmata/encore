// All stage dimensions are in metres. The optical axis of the house camera is -Z.
(() => {
  'use strict';
  const pi=Math.PI, sin=Math.sin, cos=Math.cos;
  const graphite=0x22232a, enamel=0x15161b, rubber=0x0b0b0e, steel=0x3a3d46,
        alloy=0x656873, bright=0xb5b7ba, powder=0x1b1c21;
  const sides=[-1,1];
  const add=(a,b,s=1)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s];
  const lerp=(p,q,t)=>p.map((n,i)=>n+(q[i]-n)*t);
  const wireFor=tube=>(a,b,c,d,r=.012,color=rubber,n=9,facets=5)=>{
    let p=a;
    for(let i=1;i<=n;i++){
      const t=i/n,ab=lerp(a,b,t),bc=lerp(b,c,t),cd=lerp(c,d,t);
      const q=lerp(lerp(ab,bc,t),lerp(bc,cd,t),t);
      tube(p,q,r,color,facets);
      p=q;
    }
  };

window.buildRig = function buildRig({box,tube,light},outdoor=false) {
  const ceiling=outdoor?15.5:24,frontTruss=outdoor?-5:2;
  const wire=wireFor(tube);
  // Standard four-chord truss, with bracing facing opposite ways on paired webs.
  // s runs along the truss, a,b across the two axes of the box section.
  function truss(P,span,bays,half) {
    const step=span/bays,pt=[[1,1],[-1,1],[-1,-1],[1,-1]];
    const corner=(s,i)=>P(s,pt[i%4][0]*half,pt[i%4][1]*half);
    for(let j=0;j<4;j++)tube(corner(0,j),corner(span,j),.041,steel,7);
    for(let k=0;k<=bays;k++){
      const s=k*step;
      for(let j=0;j<4;j++){
        const a=corner(s,j),b=corner(s,j+1);
        if(k===bays||k%2===0)tube(a,b,.026,graphite,5);
        if(k<bays){
          const flip=(j+k)%2;
          tube(flip?b:a,corner(s+step,j+1-flip),.022,steel,5);
        }
        if(k%4===0||k===bays){
          tube(corner(s-.057,j),corner(s+.057,j),.051,alloy,6);
        }
      }
    }
  }
  function hoist(x,y,z) {
    for(const k of sides){
      tube([x,y+1.08,z],[x,y+.34,z+.34*k],.018,steel,5);
      tube([x+.11,y+.34,z+.34*k],[x-.11,y+.34,z+.34*k],.057,enamel,6);
    }
    // Chain motor and its canvas chain bag.
    box([x,y+1.28,z],[.34,.37,.27],powder);
    box([x+.166,y+1.36,z],[.035,.14,.17],steel);
    tube([x-.151,y+1.17,z],[x-.187,y+.75,z],.108,enamel,7);
    tube([x,y+1.46,z],[x,ceiling,z],.016,steel,5);
    tube([x+.075,y+1.46,z],[x+.075,ceiling,z],.009,rubber,4);
  }
  for(const [y,z] of [[12,-13],[14,frontTruss]]) {
    truss((s,a,b)=>[s-17,y+a,z+b],34,32,.34);
    for(const x of [-16,-8,0,8,16])hoist(x,y,z);
    for(let i=-16;i<16;i+=8){
      // Two bundled electrical runs with different amounts of slack.
      for(const [h,sag,r] of [[.17,.44,.035],[.27,.22,.02]])
        wire([i,y+h,z],[i+2,y+h-sag,z+.09],[i+6,y+h-sag,z],[i+8,y+h,z],r,rubber,7);
    }
    for(let i=-16;i<=16;i+=4){
      box([i,y-.12,z-.17],[.45,.24,.22],powder);
      box([i,y-.12,z-.28],[.29,.16,.017],steel);
      wire([i,y-.12,z-.31],[i,y-.66,z-.51],[i+.25,y-.65,z-.14],[i+.28,y-.28,z],.016,rubber,6);
    }
  }
  // Upstage uprights and curtain track. Leave the full portal empty.
  for(const side of sides){
    const x=13*side;
    truss((s,a,b)=>[x+a,s-2.25,-17.5+b],14.4,14,.36);
    box([x,-2.18,-17.5],[1.4,.14,1.4],enamel);
    box([x,12.18,-17.5],[.93,.18,.93],graphite);
    tube([x,12.15,-17.5],[x,ceiling,-17.5],.025,steel,6);
    for(const d of sides){
      tube([x+.34*d,-2.18,-17.86],[x+2*d,-2.18,-19.55],.055,powder);
      tube([x+.34*d,1.28,-17.86],[x+2*d,-2.18,-19.55],.042,steel);
    }
    for(let j=0;j<3;j++)
      wire([x+side*(.26+.08*j),12.12,-17.27],[x+side*(.1+.05*j),8,-17],[x+side*.48,2,-17.18],[x+side*.55,-2,-17.42],.026,rubber,7);
  }
  box([0,12.19,-17.5],[26.04,.21,.23],powder);
  tube([-13,11.98,-17.4],[13,11.98,-17.4],.046,steel);
  for(let x=-12;x<=12;x+=2)box([x,12.025,-17.5],[.065,.185,.24],graphite);

  // A shallow J-shaped flown array on each wing. Each cabinet pitches down
  // individually, covering the near seats without tilting the top cabinets.
  function array(side){
    const yaw=-side*.29, xo=side*15;
    const p=(x,y,z)=>[xo+x*cos(yaw)+z*sin(yaw),y,-5+z*cos(yaw)-x*sin(yaw)];
    const block=(x,y,z,w,h,d,c)=>box(p(x,y,z),[w,h,d],c,yaw);
    const h=.381,half=.64;
    let y=5.50,z=-.56;
    const loom=[];
    for(let i=0;i<13;i++){
      const a=.020+.635*Math.exp(-i*.45),ca=cos(a),sa=sin(a);
      // Lower and upper edges of each grille touch; pivot about the front.
      const front=(x,v,u=0)=>p(x,y+v*ca-u*sa,z+v*sa+u*ca);
      const depth=.55,steps=i<4?6:2;
      for(let j=0;j<steps;j++){
        const d=(j+.5)*depth/steps;
        block(0,y+h*.5*ca+d*sa,z+h*.5*sa-d*ca,1.28,h*ca-.016,depth*ca/steps+.008,enamel);
      }
      const midY=y+h*.5*ca,midZ=z+h*.5*sa;
      for(let k=0;k<6;k++){
        const v=h*(k+.5)/6;
        block(0,y+v*ca,z+v*sa+.005,1.208,.064*ca,.045,k===5?graphite:0x1f2025);
      }
      for(const k of sides){
        tube(front(k*half,0),front(k*half,h),.023,steel,5);
        tube(front(k*.388,.035,.028),front(k*.388,h-.035,.028),.009,rubber,4);
        tube(front(k*half,.04,-.48),front(k*half,h-.04,-.48),.024,steel,5);
        const rr=front(k*(half-.002),h*.51,-.27);
        box(rr,[.025,.063,.221],rubber,yaw);
        tube(front(k*.661,.084,-.075),front(k*.635,.084,-.075),.018,alloy,5);
      }
      tube(front(-half,.01,.018),front(half,.01,.018),.017,rubber,5);
      block(.018,midY+.1*ca,midZ+.10*sa+.036,.059,.027,.012,alloy);
      box(front(-side*.27,h*.5,-depth),[.23,.18,.036],steel,yaw);
      loom.push(front(-side*.27,h*.45,-.592));
      y+=h*ca;z+=h*sa;
    }
    for(let k=1;k<loom.length;k++) {
      const a=loom[k-1],b=loom[k];
      wire(a,add(a,[side*.075,-.06,-.145]),add(b,[side*.09,-.11,-.15]),b,.016,rubber,4);
    }
    block(0,y+.07,z-.256,1.44,.14,.72,powder);
    for(const k of sides){
      const splice=p(k*.46,y+1.13,z-.25);
      for(const m of sides)tube(p(k*.62,y+.15,z-.25+m*.29),splice,.021,steel,6);
      tube(splice,p(k*.46,ceiling,z-.25),.017,steel,6);
      block(k*.46,y+1.32,z-.25,.19,.28,.24,graphite);
    }
    wire(loom[12],p(-side*.59,y+1,z-1.7),p(-side*1.4,13,outdoor?z:z+4),p(-side*1.4,14,frontTruss+5),.033,rubber,18);
  }
  sides.forEach(array);

  function monitor(x,z,yaw){
    const f=(u,y,v)=>[x+u*cos(yaw)+v*sin(yaw),y,z+v*cos(yaw)-u*sin(yaw)];
    const b=(u,y,v,w,h,d,c)=>box(f(u,y,v),[w,h,d],c,yaw);
    b(0,.029,0,.665,.054,.452,rubber);
    // Long narrow strips keep the wedge and its perforated grille sloping.
    for(let i=0;i<16;i++){
      const t=i/15, y=.329-t*.244, v=-.226+t*.448;
      b(0,.035+y/2,v,.692,y,.032,powder);
      b(0,.036+y,v,.63,.014,.031,i%2===0?steel:graphite);
    }
    for(const d of sides) {
      tube(f(d*.331,.371,-.226),f(d*.331,.124,.228),.019,enamel,6);
      b(d*.343,.138,-.092,.022,.046,.125,rubber);
      b(d*.352,.138,-.092,.012,.014,.104,steel);
    }
    b(0,.112,.242,.70,.032,.021,enamel);
    b(0,.11,.257,.084,.019,.008,alloy);
    b(0,.159,-.25,.176,.112,.034,rubber);
    light(f(.05,.175,-.267),f(.05,.175,-.271),.005,0x8dc5a9);
    wire(f(-.044,.139,-.265),f(-.044,.126,-.406),f(-.024,.012,-.38),f(-.098,.012,-.57),.009,rubber,8);
  }
  for(const s of sides){
    monitor(s*11.7,-10.07,-s*1.77);
    monitor(s*11.56,-15.98,-s*1.09);
    // Discreet stage switcher on the upstage side.
    box([s*11.32,.031,-15.47],[.392,.056,.147],rubber);
    box([s*11.32,.064,-15.47],[.381,.015,.132],graphite);
    for(let i=-1;i<=1;i++){
      const x=s*11.32+.116*i;
      tube([x,.069,-15.444],[x,.089,-15.444],.012,alloy);
      tube([x,.087,-15.444],[x,.096,-15.444],.018,bright);
      light([x,.072,-15.512],[x,.076,-15.512],.006,i?0x244638:0x66d796);
    }
  }
};

// Each stand position shares the same base and cable route across the deck.
window.buildMicStand = function buildMicStand({tube,indicator},drop=EncoreCam.mic.drop) {
  const wire=wireFor(tube);
  const {z:z0,slope,ball}=EncoreCam.mic;
  const column=(ya,yb,r,c,n=18)=>tube([0,ya,z0],[0,yb,z0],r,c,n);
  column(.002,.018,.148,rubber,36);
  column(.018,.028,.146,powder,36);
  column(.028,.033,.133,graphite,36);
  column(.033,.041,.049,enamel,24);
  column(.041,.087,.026,graphite);
  column(.087,.095,.023,alloy);
  // Retract both sections, keeping the sleeve below the upper cable clip.
  const slide=.8*drop;
  column(.095,.827-slide,.0145,graphite);
  column(.805-slide,.896-slide,.021,steel);
  column(.815-slide,.889-slide,.022,rubber);
  column(.893-slide,.898-slide,.019,alloy);
  column(.898-slide,1.414-drop,.0107,graphite);
  column(1.389-drop,1.402-drop,.014,alloy);
  const hinge=1.439-drop;
  column(1.402-drop,hinge,.016,enamel);
  tube([-.02,hinge,z0],[.02,hinge,z0],.016,powder,16);
  tube([-.022,hinge,z0],[.022,hinge,z0],.009,alloy,10);
  tube([-.023,hinge,z0],[.023,hinge,z0],.004,enamel,6);
  tube([0,hinge,z0],[0,1.486-drop,z0],.013,graphite,12);
  const c=cos(slope),s=sin(slope);
  const axis=(d,r=0,ang=0)=>[r*cos(ang),1.5-drop+d*s+r*sin(ang)*c,z0-d*c+r*sin(ang)*s];
  const sleeve=(a,b,r,col,n=20)=>tube(axis(a),axis(b),r,col,n);
  sleeve(-.135,-.089,.0095,rubber);
  sleeve(-.117,-.081,.011,alloy);
  for(let i=0;i<4;i++)sleeve(-.136+i*.005,-.133+i*.005,.0105,graphite,12);
  sleeve(-.081,-.076,.013,bright);
  for(let j=0;j<7;j++)sleeve(-.076+j*.022,-.054+j*.022,.0127+j*.00091,graphite);
  sleeve(-.023,.024,.0213,enamel);
  sleeve(.041,.043,.0176,alloy);
  sleeve(.066,.072,.019,steel);
  indicator?.([0,1.391-drop,z0],[0,1.399-drop,z0],.0149);
  sleeve(.072,.077,.021,bright);
  sleeve(.077,.084,.0215,rubber);
  // Basket, metal equator and fine, crossed grille filaments.
  const rr=u=>Math.sqrt(Math.max(.000001,.026*.026-u*u));
  for(let i=0;i<23;i++){
    const a=-.022+i*.00206;
    sleeve(ball+a,ball+a+.0021,rr(a+.001),i%2===0?0x64666c:0x868991,28);
  }
  for(const d of sides)for(let j=0;j<18;j++){
    let prev;
    for(let i=0;i<=8;i++){
      const a=-1.08+i*.323,t=a*d*.82+2*pi*j/18;
      const xyz=axis(ball+.0261*sin(a),.0263*cos(a),t);
      if(prev)tube(prev,xyz,.00054,bright,4);
      prev=xyz;
    }
  }
  sleeve(.099,.105,.0274,0xc9cace,30);
  sleeve(.104,.105,.0275,steel,30);
  // The cable hangs in a loose loop before being clipped against the pole.
  const clip=[.016,1.044-drop,z0+.012];
  wire(axis(-.135),axis(-.26),[.026,1.13-drop,z0+.14],clip,.0043,rubber,15,7);
  for(const h of [.204,1.036-drop]){
    column(h,h+.014,.022,steel,12);
    column(h+.002,h+.012,.0225,rubber,12);
  }
  // The slack bows away from the sleeve as the clips move closer.
  wire(clip,[.024,.788-.7*drop,z0+.033+.026*drop],[.021,.55-.4*drop,z0+.013],[.019,.207,z0+.016],.0043,rubber,9);
  wire([.019,.207,z0+.016],[.043,.043,z0+.016],[.181,.014,z0+.04],[.293,.008,z0+.044],.005,rubber,14);
  wire([.293,.008,z0+.044],[1.55,.008,-9],[1.31,.008,-9.47],[1.56,.008,-9.72],.005,rubber,24);
  wire([1.56,.008,-9.72],[2.08,.008,-10.09],[1.1,.008,-10.48],[1.48,.008,-9.86],.005,rubber,23);
  wire([1.48,.008,-9.86],[1.92,.008,-9.42],[4.26,.008,-10.28],[5.43,.008,-11.39],.005,rubber,32);
  wire([5.43,.008,-11.39],[8.42,.008,-14],[10.93,.008,-13.49],[12.46,.008,-14.06],.005,rubber,25);
};
})();

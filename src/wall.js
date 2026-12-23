// A flown LED wall in front of the rear curtain. Its only input is the camera
// receiver. The lyric display and the XR mixer keep texture units 4 and 5.
window.createEncoreWall = function(gl) {
  'use strict';
  const x=9, y=5.0625, center=6.17, z=-17.33; // 18 m, 16:9. The lighting rail is at 11.98 m.
  const t=gl.TEXTURE_2D;
  let program, texture, vao, buffer, vpLoc, eyeLoc, fitLoc, rotationLoc, warmLoc, coolLoc, opacityLoc;
  let count=0, limit=0, previous=null, stamp, kind='', probeUpdate=false;
  // Both displays sample unit 6. Correct only the rotation that WebGL
  // hasn't already applied via the frame's own metadata.
  const orientations={0:[1,0,0,1],90:[0,-1,1,0],180:[-1,0,0,-1],270:[0,1,-1,0]};
  const frame={width:0,height:0,orient:orientations[0],quarter:false};
  const warm=[1,.28,.56], cool=[.44,.37,1];

  // Test the entire housing against all six clip planes, including an
  // asymmetric XR projection. Do this before touching a video or GL object.
  function visible(m){
    for(let i=0;i<3;i++)for(let s=-1;s<=1;s+=2){
      const a=m[3]+s*m[i],b=m[7]+s*m[4],c=m[11]+s*m[8],d=m[15]+s*m[12];
      if(b*6.45+c*(z-.14)+d+Math.abs(a)*9.16+Math.abs(b)*5.6+Math.abs(c)*.22<0)return false;
    }
    return true;
  }
  function dispose(){
    if(texture)gl.deleteTexture(texture);
    if(buffer)gl.deleteBuffer(buffer);
    if(vao)gl.deleteVertexArray(vao);
    if(program)gl.deleteProgram(program);
    texture=buffer=vao=program=previous=null;
  }

  // Negative material adds spill to the existing velvet curtain, zero is
  // the display itself, positive values are the metalwork's reflectance.
  function geometry(){
    const vertices=[];
    function quad(a,b,c,d,material){
      for(const v of [a,b,c,a,c,d])vertices.push(v[0],v[1]+center,v[2]+z,material);
    }
    function face(l,b,r,u,depth,material){
      quad([l,b,depth],[r,b,depth],[r,u,depth],[l,u,depth],material);
    }
    function rail(l,b,r,u){
      const front=.032,back=-.24;
      face(l,b,r,u,front,.105);
      for(const h of [u,b]){
        quad([l,h,back],[r,h,back],[r,h,front],[l,h,front],h===u ? .19 : .048);
      }
      for(const w of [l,r])quad([w,b,back],[w,u,back],[w,u,front],[w,b,front],.074);
    }
    for(let n=-8;n<=8;n+=2){
      const top=11.99-center;
      face(n-.039,y,n+.039,top,-.155,.077);
      face(n-.032,y,n-.016,top,-.15,.22);
      face(n-.142,y+.102,n+.142,y+.18,-.12,.19);
    }
    for(const side of [-1,1]){
      const a=side*x,h=side*y;
      rail(a-.062,-y,a+.062,y);
      rail(-x-.062,h-.062,x+.062,h+.062);
      // A black reveal, a narrow bevel catching the stage lights, and
      // retaining plates over the joints in the perimeter extrusion.
      face(a-.035,-y,a+.035,y,.036,.036);
      face(-x,h-.035,x,h+.035,.036,.036);
      face(a+.039*side,-y,a+.05*side,y,.039,.33);
      face(-x,h+.039*side,x,h+.05*side,.039,.33);
      for(let i=-8;i<=8;i+=2){
        face(i-.07,h-.057,i+.07,h+.057,.042,.17);
        face(i-.04,h-.032,i+.04,h+.032,.044,.06);
      }
    }
    face(-x,-y,x,y,0,0);
    // Depth testing masks out the screen, rig, flowers and front lights.
    face(-x-1.35,-y-.95,x+1.35,y+.72,-.345,-1);
    count=vertices.length/4;
    return new Float32Array(vertices);
  }

  function shader(type,code){
    const obj=gl.createShader(type);
    try{
      gl.shaderSource(obj,'#version 300 es\nprecision highp float;\n'+code);
      gl.compileShader(obj);
      if(!gl.getShaderParameter(obj,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(obj));
      gl.attachShader(program,obj);
    }finally{gl.deleteShader(obj)}
  }
  function setup(){
    program=gl.createProgram();
    const shared=`
      uniform sampler2D cameraFeed;
      uniform vec3 warm,cool;
      const vec2 halfSize=vec2(${x.toFixed(1)},${y});
    `;
    shader(gl.VERTEX_SHADER,shared+`
      layout(location=0) in vec4 vertex;
      uniform mat4 vp;
      out vec3 world,light;
      flat out float finish;
      void main(){
        world=vertex.xyz;
        gl_Position=vp*vec4(world,1.);
        finish=vertex.w;
        vec2 uv=(world.xy-vec2(0.,${center}))/halfSize*vec2(.5,-.5)+.5;
        // Only the display and halo sample the feed here. Blend four taps
        // per corner into a soft wash without a blur pass or GPU readback.
        light=mix(warm,cool,clamp(uv.x,.0,1.));
        if(finish<=0.){
          vec2 p=mix(vec2(.21),vec2(.79),step(vec2(.5),uv));
          vec3 shade=textureLod(cameraFeed,p+vec2(.11,0.),0.).rgb
                    +textureLod(cameraFeed,p-vec2(.11,0.),0.).rgb
                    +textureLod(cameraFeed,p+vec2(.0,.13),0.).rgb
                    +textureLod(cameraFeed,p-vec2(.0,.13),0.).rgb;
          light=light*.38+shade*.155;
        }
      }
    `);
    shader(gl.FRAGMENT_SHADER,shared+`
      uniform vec3 eye;
      uniform vec2 fit;
      uniform mat2 orient;
      uniform float panelOpacity;
      in vec3 world,light;
      flat in float finish;
      out vec4 result;
      void main(){
        vec2 p=world.xy-vec2(0.,${center});
        vec2 q=p/halfSize;
        if(finish>0.){
          result=vec4(finish*(vec3(.61,.58,.63)+.34*light),1.);
          return;
        }
        if(finish<0.){
          vec2 edge=max(abs(p)-halfSize,vec2(0.));
          float r=length(edge);
          float haze=.22*(1.-smoothstep(0.,.72,r))/(1.+6.*r);
          result=vec4(light*haze,0.);
          return;
        }
        vec2 uv=q*vec2(.5,-.5)+.5;
        vec2 st=(uv-.5)*fit+.5;
        vec3 image=texture(cameraFeed,orient*(st-.5)+.5).rgb;
        // Contain the whole shot. On narrow phones the unused cabinets carry
        // a low-key wash in colors drawn from the singer and the lighting rig.
        vec2 outside=abs(st-.5)-.5;
        if(max(outside.x,outside.y)>0.){
          float falloff=1.-.65*dot(q,q)*.5;
          image=light*falloff*(.12+.14*falloff);
        }
        // Fade out subpixel detail before it can shimmer in either eye.
        vec2 led=uv*vec2(1920.,1080.);
        vec2 footprint=fwidth(led);
        vec2 cell=fract(led)-.5;
        float closeUp=1.-smoothstep(.28,.74,max(footprint.x,footprint.y));
        float mask=1.-.25*closeUp*smoothstep(.08,.265,dot(cell,cell));
        vec2 tile=uv*vec2(36.,20.);
        vec2 pitch=max(fwidth(tile),vec2(.0001));
        vec2 seam=(.5-abs(fract(tile)-.5))/pitch;
        mask*=1.-.105*(1.-smoothstep(0.,.87,min(seam.x,seam.y)))
                      *(1.-smoothstep(.013,.095,max(pitch.x,pitch.y)));
        vec3 view=normalize(eye-world);
        float angle=1.-max(0.,view.z);
        vec3 color=image*(1.+.06*(1.-image))*(.976-.14*angle*angle)*mask;
        result=vec4(color+light*.027+vec3(.009,.006,.013),panelOpacity);
      }
    `);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    const uniform=name=>gl.getUniformLocation(program,name);
    vpLoc=uniform('vp');eyeLoc=uniform('eye');fitLoc=uniform('fit');rotationLoc=uniform('orient');
    warmLoc=uniform('warm');coolLoc=uniform('cool');
    opacityLoc=uniform('panelOpacity');
    gl.useProgram(program);
    gl.uniform1i(uniform('cameraFeed'),6);
    vao=gl.createVertexArray();buffer=gl.createBuffer();
    if(!vao||!buffer)throw Error('Unable to allocate rear screen geometry');
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,geometry(),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0,4,gl.FLOAT,false,16,0);
    gl.bindVertexArray(null);
    texture=gl.createTexture();
    if(!texture)throw Error('Unable to allocate rear screen texture');
    gl.activeTexture(gl.TEXTURE0+6);gl.bindTexture(t,texture);
    gl.texParameteri(t,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(t,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(t,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(t,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    limit=gl.getParameter(gl.MAX_TEXTURE_SIZE);
  }

  function upload(src,onUpload){
    const {width,height}=frame;
    const element='videoWidth' in src, raw='displayWidth' in src;
    const w=element?src.videoWidth:raw?src.displayWidth:src.width;
    const h=element?src.videoHeight:raw?src.displayHeight:src.height;
    if(!w||!h||(element&&src.readyState<2))return true;
    if(w>limit||h>limit)return false;
    const next=element?(src.getVideoPlaybackQuality?.().totalVideoFrames||src.currentTime):0;
    if(src===previous&&stamp===next&&width===w&&height===h)return true;
    const format=element?'video':raw?'frame':'bitmap';
    const update=kind===format&&width===w&&height===h;
    const probe=!update||probeUpdate;
    gl.activeTexture(gl.TEXTURE0+6);
    try{
      gl.bindTexture(t,texture);
      if(probe)gl.getError();
      if(update)gl.texSubImage2D(t,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,src);
      else gl.texImage2D(t,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,src);
      if(probe&&gl.getError())return false;
      previous=src;stamp=next;frame.width=w;frame.height=h;kind=format;probeUpdate=!update;
    }finally{gl.activeTexture(gl.TEXTURE0+3)}
    onUpload?.();
    return true;
  }
  function clearFrame(){
    previous=null;frame.width=frame.height=0;
  }
  function render(vp,eye,source,onUpload,palette,venue,rotation=0,mirror=false){
    if(!program)return true;
    if(!source){clearFrame();return true}
    const draw=eye[2]>z&&visible(vp);
    if(!draw&&!mirror)return true;
    try{
      if(!upload(source,onUpload)){clearFrame();return false}
      // Keep the monitor current even when the singer faces away from the wall.
      frame.orient=orientations[rotation]||orientations[0];
      frame.quarter=rotation===90||rotation===270;
      if(!draw||!frame.width)return true;
      gl.useProgram(program);
      gl.uniformMatrix4fv(vpLoc,false,vp);gl.uniform3fv(eyeLoc,eye);
      gl.uniform3fv(warmLoc,palette?.[0]||warm);gl.uniform3fv(coolLoc,palette?.[1]||cool);
      // Block Sunset's animated backdrop across the whole panel, including
      // portrait sidebars. Bloom keeps its hint of moving stage beams.
      gl.uniform1f(opacityLoc,venue==='sunset'?1:.78);
      const {width,height,quarter,orient}=frame;
      const ratio=(x/y)*(quarter?width/height:height/width);
      gl.uniformMatrix2fv(rotationLoc,false,orient);
      gl.uniform2f(fitLoc,Math.max(1,ratio),Math.max(1,1/ratio));
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      try{
        gl.bindVertexArray(vao);gl.drawArrays(gl.TRIANGLES,0,count);
      }finally{
        gl.bindVertexArray(null);gl.disable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
      }
      return true;
    }catch{clearFrame();return false}
  }
  try{setup()}catch(err){
    dispose();console.warn('Camera wall unavailable',err);
    return null;
  }finally{
    gl.bindVertexArray(null);gl.bindBuffer(gl.ARRAY_BUFFER,null);
    gl.activeTexture(gl.TEXTURE0+3);
  }
  return {render,dispose,get frame(){return program&&frame.width?frame:null}};
};

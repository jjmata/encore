// A temporary soundcheck panel in the headset's reference space. The desktop
// range controls own the values and both interfaces update the same PA graph.
(function(G){
'use strict';
const labels=['PA level','Arena echo','Echo delay'];
const W=896,H=696;
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));

// Place it once, just to the right of the singer's sightline. Ignore roll so
// the text stays level. Looking around does not drag the panel across the stage.
function place(head){
 const yaw=Math.atan2(-head[8],head[10])+.41;
 const pitch=clamp(Math.asin(clamp(-head[9],-1,1))-.09,-.95,.85);
 const s=Math.sin(yaw),c=Math.cos(yaw),u=Math.sin(pitch),v=Math.cos(pitch);
 const width=.74,height=width*H/W,d=1.15;
 return new Float32Array([
  c*width,0,s*width,0,
  -s*u*height,v*height,c*u*height,0,
  -s*v,-u,c*v,0,
  head[12]+d*s*v,head[13]+d*u,head[14]-d*c*v,1
 ]);
}

function drawCard(g,sliders,selected,status){
 const white='#fff9fc',pink='#ffb7d3',plum='#271423';
 function box(x,y,w,h,r,fill){
  g.beginPath();g.roundRect(x,y,w,h,r);g.fillStyle=fill;g.fill();
 }
 function text(label,x,y,font,color,align='left'){
  g.font=font;g.fillStyle=color;g.textAlign=align;g.textBaseline='middle';g.fillText(label,x,y);
 }
 const bg=g.createLinearGradient(0,0,W,H);
 bg.addColorStop(0,'#372236');bg.addColorStop(.7,'#191420');bg.addColorStop(1,'#241b30');
 g.clearRect(0,0,W,H);
 box(2,2,W-4,H-4,48,bg);
 g.lineWidth=4;g.strokeStyle='#ffffff4a';g.stroke();
 text('Stage mic',55,75,'italic 68px Georgia, serif',white);
 const indicator={Live:'#8cffd9',Muted:'#ffadc1',Paused:'#ffc99a'}[status]||'#d5c7dd';
 text(status,W-54,75,'600 40px system-ui',indicator,'right');
 box(W-92-g.measureText(status).width,64,22,22,11,indicator);
 sliders.forEach((slider,i)=>{
  const y=137+i*150,selectedRow=i===selected;
  const value=Number(slider.value);
  const amount=(value-Number(slider.min))/(Number(slider.max)-Number(slider.min));
  const ink=selectedRow?plum:white,track=selectedRow?'#8b345b':pink;
  if(selectedRow)box(30,y,W-60,138,30,'#ffcee0');
  text(labels[i],65,y+48,'600 44px system-ui',ink);
  const readout=i===2?(value?value+' ms':'0 ms · Direct'):value+'%';
  text(readout,W-65,y+48,'650 44px system-ui',selectedRow?ink:pink,'right');
  const x=73,length=W-2*x;
  box(x,y+92,length,14,7,selectedRow?'#ca91a8':'#665569');
  if(amount)box(x,y+92,length*amount,14,7,track);
  box(x+length*amount-17,y+82,34,34,17,track);
 });
 box(52,598,W-104,2,1,'#ffffff42');
 text('↕  Select',60,646,'550 36px system-ui',white);
 text('↔  Adjust',295,646,'550 36px system-ui',white);
 text('Click to close',W-60,646,'550 36px system-ui',pink,'right');
}

// The arena occupies units 0–3 and the lyric/phone surface uses 4. Upload
// only on a control or status change, then reuse the same texture in both eyes.
function makeRenderer(gl){
 const card=document.createElement('canvas');card.width=W;card.height=H;
 const g=card.getContext('2d');
 const program=gl.createProgram();
 function shader(type,source){
  const obj=gl.createShader(type);
  gl.shaderSource(obj,'#version 300 es\nprecision highp float;\n'+source);
  gl.compileShader(obj);
  if(!gl.getShaderParameter(obj,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(obj));
  gl.attachShader(program,obj);gl.deleteShader(obj);
 }
 shader(gl.VERTEX_SHADER,`
  uniform mat4 mvp;
  out vec2 uv;
  void main(){
   vec2 p=vec2(gl_VertexID & 1,gl_VertexID >> 1);
   uv=vec2(p.x,1.-p.y);
   gl_Position=mvp*vec4(p-.5,0.,1.);
  }`);
 shader(gl.FRAGMENT_SHADER,`
  in vec2 uv;
  uniform sampler2D card;
  out vec4 color;
  void main(){color=texture(card,uv);}`);
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 const mvp=gl.getUniformLocation(program,'mvp'),tex=gl.createTexture(),t=gl.TEXTURE_2D;
 gl.useProgram(program);gl.uniform1i(gl.getUniformLocation(program,'card'),5);
 gl.activeTexture(gl.TEXTURE0+5);gl.bindTexture(t,tex);
 gl.texParameteri(t,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(t,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.texParameteri(t,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
 gl.texParameteri(t,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.texImage2D(t,0,gl.RGBA,W,H,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
 gl.activeTexture(gl.TEXTURE0+3);
 return {
  update(sliders,selected,status){
   drawCard(g,sliders,selected,status);
   gl.activeTexture(gl.TEXTURE0+5);
   gl.texSubImage2D(t,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,card);
   gl.generateMipmap(t);gl.activeTexture(gl.TEXTURE0+3);
  },
  draw(view,anchor){
   const mul=G.EncoreCam.multiply;
   const modelView=mul(view.transform.inverse.matrix,anchor);
   gl.useProgram(program);
   gl.uniformMatrix4fv(mvp,false,mul(view.projectionMatrix,modelView));
   gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
   gl.depthMask(false);
   gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
   gl.depthMask(true);gl.disable(gl.BLEND);
  }
 };
}

G.createEncoreXRMixer=function(gl,sliders,apply){
 let controller=null,pressed=false,waitCenter=false,direction=0,next=0,since=0;
 let anchor=null,selected=0,renderer=null,dirty=true,lastStatus='';
 function reset(){
  controller=null;anchor=null;pressed=waitCenter=false;direction=0;
 }
 function adjust(delta){
  const field=sliders[selected],old=Number(field.value);
  const value=clamp(old+delta*Number(field.step||1),Number(field.min),Number(field.max));
  if(value===old)return;
  field.value=String(value);apply();dirty=true;
 }
 // Return true while this stick belongs to the mixer. On close, wait for
 // release and center before handing it back to turning and lyric paging.
 function input(source,x,y,now,head){
  const pad=source?.gamepad;
  const button=!source?.hand&&pad?.mapping==='xr-standard'&&pad.buttons?.[3];
  if(!button){reset();return false}
  const down=button.pressed||button.value>=.75;
  const ax=Math.abs(x),ay=Math.abs(y),size=Math.max(ax,ay);
  if(source!==controller){
   reset();controller=source;pressed=down;waitCenter=down||size>.28;
  }
  if(G.EncoreTests?.mixer&&down&&!pressed){
   anchor=anchor?null:place(head);
   direction=0;dirty=waitCenter=true;
  }
  pressed=down;
  if(waitCenter){
   if(!down&&size<.28)waitCenter=false;
   return true;
  }
  if(!anchor)return false;
  if(size<.28)direction=0;
  if(!direction&&size>=.65){
   if(ay>ax){
    selected=clamp(selected+Math.sign(y),0,sliders.length-1);
    direction=2;dirty=true;
   }else{
    direction=Math.sign(x);since=now;next=now+360;adjust(direction);
   }
  }else if(Math.abs(direction)===1&&x*direction>.52&&now>=next){
   adjust(direction);
   next=now+(selected===2?120:now-since>1050?40:75);
  }
  return true;
 }
 function paint(view,status){
  if(!anchor||!gl.createShader)return;
  renderer??=makeRenderer(gl);
  if(dirty||lastStatus!==status){
   renderer.update(sliders,selected,status);
   lastStatus=status;dirty=false;
  }
  renderer.draw(view,anchor);
 }
 return {input,paint,reset,restore(){renderer=null;reset()}};
};
})(window);

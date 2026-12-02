import {useEffect,useRef,useState} from 'react';
export function Fluid({mode,paused}){
  const canvas=useRef(null),[failed,setFailed]=useState(false);
  useEffect(()=>{if(paused||matchMedia('(prefers-reduced-motion: reduce)').matches)return;let dispose,cancelled=false;import('./fluid.js').then(({mountFluid})=>{if(cancelled)return;try{dispose=mountFluid(canvas.current,{mode});}catch(error){console.error("Fluid initialization failed",error);setFailed(true);}}).catch(()=>setFailed(true));return()=>{cancelled=true;dispose?.();};},[mode,paused]);
  return <><canvas key={`${mode}-${paused}`} ref={canvas} className="fluid-canvas" aria-hidden="true"/>{failed&&<span className="effect-notice">当前设备使用静态画面</span>}</>;
}
export function ParticlePortrait({src,reduced=false}){
 const ref=useRef(null),[failed,setFailed]=useState(false);
 useEffect(()=>{
  if(!src||reduced)return;const canvas=ref.current,gl=canvas?.getContext('webgl',{alpha:true,antialias:false,premultipliedAlpha:false});if(!gl){setFailed(true);return;}
  let frame=0,stopped=false,ready=false,ratio=1,mouse=[9,9],active=0,targetActive=0;const targetMouse=[9,9];let program,vs,fs,buffer,tex;
  const shader=(type,source)=>{const result=gl.createShader(type);gl.shaderSource(result,source);gl.compileShader(result);if(!gl.getShaderParameter(result,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(result));return result;};
  try{
   vs=shader(gl.VERTEX_SHADER,`attribute vec2 a_uv;uniform vec2 u_mouse;uniform vec2 u_scale;uniform float u_time;uniform float u_active;uniform float u_point;varying vec2 v_uv;varying float v_strength;void main(){v_uv=a_uv;vec2 p=(a_uv-.5)*u_scale;vec2 delta=p-u_mouse;float local=exp(-dot(delta,delta)*55.)*u_active;v_strength=local;p+=normalize(delta+vec2(.0001))*local*.018;float phase=dot(a_uv,vec2(127.1,311.7));p+=vec2(sin(phase+u_time*.4),cos(phase+u_time*.35))*local*.002;gl_Position=vec4(p,0.,1.);gl_PointSize=u_point;}`);
   fs=shader(gl.FRAGMENT_SHADER,`precision mediump float;uniform sampler2D u_image;varying vec2 v_uv;varying float v_strength;void main(){if(v_strength<.02)discard;float radius=length(gl_PointCoord-.5);if(radius>.45)discard;vec3 colour=texture2D(u_image,vec2(v_uv.x,1.-v_uv.y)).rgb;gl_FragColor=vec4(colour,v_strength*.28);}`);
   program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Particle linking failed');gl.useProgram(program);
   const cols=innerWidth<700?160:300,rows=innerWidth<700?110:200,vertices=[];for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)vertices.push(x/(cols-1),y/(rows-1));
   buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);const attribute=gl.getAttribLocation(program,'a_uv');gl.enableVertexAttribArray(attribute);gl.vertexAttribPointer(attribute,2,gl.FLOAT,false,0,0);
   gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
   tex=gl.createTexture();const img=new Image();img.onload=()=>{if(stopped)return;ratio=img.width/img.height;gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);ready=true;};img.onerror=()=>setFailed(true);img.src=src;
   const uniform=name=>gl.getUniformLocation(program,name),pointer=uniform('u_mouse'),scale=uniform('u_scale'),time=uniform('u_time'),strength=uniform('u_active'),point=uniform('u_point');
   const render=ms=>{if(stopped)return;frame=requestAnimationFrame(render);if(!ready||document.hidden)return;const rect=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,1.5);if(canvas.width!==Math.round(rect.width*dpr)||canvas.height!==Math.round(rect.height*dpr)){canvas.width=Math.round(rect.width*dpr);canvas.height=Math.round(rect.height*dpr);}gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);active+=(targetActive-active)*.12;mouse=mouse.map((v,i)=>v+(targetMouse[i]-v)*.2);if(active<.002)return;const screen=rect.width/rect.height;const cover=screen>ratio?[2,screen/ratio*2]:[ratio/screen*2,2];gl.uniform2fv(pointer,mouse);gl.uniform2fv(scale,cover);gl.uniform1f(time,ms*.001);gl.uniform1f(strength,active);gl.uniform1f(point,2*dpr);gl.drawArrays(gl.POINTS,0,vertices.length/2);};frame=requestAnimationFrame(render);
  }catch{setFailed(true);}
  const move=e=>{if(e.pointerType==='touch')return;const rect=canvas.getBoundingClientRect();targetMouse[0]=(e.clientX-rect.left)/rect.width*2-1;targetMouse[1]=1-(e.clientY-rect.top)/rect.height*2;targetActive=1;};const leave=()=>{targetActive=0;};canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerleave',leave);
  return()=>{stopped=true;cancelAnimationFrame(frame);canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerleave',leave);gl.deleteTexture(tex);gl.deleteBuffer(buffer);gl.deleteProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);gl.getExtension('WEBGL_lose_context')?.loseContext();};
 },[src,reduced]);
 return <div className="portrait-composite">{src&&<img className="portrait-original" src={src} alt="冬日人像原图"/>}{!failed&&!reduced&&<canvas ref={ref} className="particle-canvas" aria-label="原图上随指针轻微浮动的粒子"/>}</div>;
}

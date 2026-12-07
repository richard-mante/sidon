import { useEffect, useRef } from "react";
type PresenceState = "ready" | "thinking" | "unavailable";
type AssistantPresenceProps = { state: PresenceState; provider: string };
const copy = {
  ready: { label: "Model selected", title: "I'm here.", detail: "Bring an idea, a question or a problem." },
  thinking: { label: "Thinking", title: "Working through it.", detail: "The selected model is generating a response." },
  unavailable: { label: "Model unavailable", title: "Let's get connected.", detail: "Choose or install an available model in Model Hub." }
};
const vertex = [
"attribute vec3 aPosition; attribute float aSeed; uniform float uTime; uniform float uState; uniform float uAspect; uniform float uPixelRatio; varying float vSeed; varying float vDepth; varying float vEnergy;",
"void main(){ float thinking=1.0-abs(uState-1.0); vec3 p=aPosition; float flow=sin(uTime*0.34+aSeed*31.0+p.y*5.0); float ripple=cos(uTime*0.72+aSeed*13.0+p.z*6.0);",
"p+=normalize(p)*(sin(uTime*0.52)*0.018+flow*0.035+thinking*ripple*0.09); float r=uTime*(0.075+thinking*0.18); float c=cos(r); float s=sin(r); p.xz=mat2(c,-s,s,c)*p.xz;",
"float perspective=2.7-p.z*0.46; gl_Position=vec4(p.x/uAspect*0.88,p.y*0.88,p.z*0.2, perspective); gl_PointSize=uPixelRatio*(1.8+aSeed*2.3)*(1.0+p.z*0.24); vSeed=aSeed; vDepth=p.z; vEnergy=0.55+flow*0.15+ripple*0.1+thinking*0.2; }"
].join("\n");
const fragment = [
"precision mediump float; varying float vSeed; varying float vDepth; varying float vEnergy;",
"void main(){ vec2 q=gl_PointCoord-vec2(0.5); float d=length(q); float core=exp(-d*22.0); float halo=exp(-d*8.0);",
"vec3 color=mix(vec3(0.08,0.35,0.34),vec3(0.55,1.0,0.82),clamp(vSeed*0.72+vEnergy*0.42,0.0,1.0)); float alpha=(core*0.82+halo*0.22)*vEnergy*(0.72+(vDepth+1.0)*0.18); gl_FragColor=vec4(color*alpha,alpha); }"
].join("\n");
function shader(gl: WebGLRenderingContext, type: number, code: string) {
  const item=gl.createShader(type); if(!item) throw new Error("No shader");
  gl.shaderSource(item,code); gl.compileShader(item);
  if(!gl.getShaderParameter(item,gl.COMPILE_STATUS)){const error=gl.getShaderInfoLog(item);gl.deleteShader(item);throw new Error(error??"Shader error");}
  return item;
}
function ParticleFormation({state}:{state:PresenceState}) {
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const canvas=ref.current; const gl=canvas?.getContext("webgl",{alpha:true,antialias:false,depth:false,powerPreference:"high-performance"});
  if(!canvas||!gl){if(canvas)canvas.dataset.renderer="unavailable";return;}
  let program:WebGLProgram;
  try{const vs=shader(gl,gl.VERTEX_SHADER,vertex);const fs=shader(gl,gl.FRAGMENT_SHADER,fragment);const linked=gl.createProgram();if(!linked)throw new Error("No program");gl.attachShader(linked,vs);gl.attachShader(linked,fs);gl.linkProgram(linked);gl.deleteShader(vs);gl.deleteShader(fs);if(!gl.getProgramParameter(linked,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(linked)??"Link error");program=linked;}catch{canvas.dataset.renderer="unavailable";return;}
  const mobile=matchMedia("(max-width: 760px)").matches;const count=mobile?7200:24000;const positions=new Float32Array(count*3);const seeds=new Float32Array(count);const golden=Math.PI*(3-Math.sqrt(5));
  for(let i=0;i<count;i++){const y=1-i/Math.max(1,count-1);const ring=Math.sqrt(Math.max(0,1-y*y));const angle=golden*i;const seed=((i*16807)%2147483647)/2147483647;const radius=.73+seed*.29;positions[i*3]=Math.cos(angle)*ring*radius;positions[i*3+1]=y*radius;positions[i*3+2]=Math.sin(angle)*ring*radius;seeds[i]=seed;}
  const pb=gl.createBuffer();const sb=gl.createBuffer();if(!pb||!sb){gl.deleteProgram(program);return;}
  gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,pb);gl.bufferData(gl.ARRAY_BUFFER,positions,gl.STATIC_DRAW);const p=gl.getAttribLocation(program,"aPosition");gl.enableVertexAttribArray(p);gl.vertexAttribPointer(p,3,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ARRAY_BUFFER,sb);gl.bufferData(gl.ARRAY_BUFFER,seeds,gl.STATIC_DRAW);const s=gl.getAttribLocation(program,"aSeed");gl.enableVertexAttribArray(s);gl.vertexAttribPointer(s,1,gl.FLOAT,false,0,0);
  const time=gl.getUniformLocation(program,"uTime");const mode=gl.getUniformLocation(program,"uState");const aspect=gl.getUniformLocation(program,"uAspect");const ratio=gl.getUniformLocation(program,"uPixelRatio");const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;const started=performance.now();let frame=0;let w=1;let h=1;let dpr=1;canvas.dataset.renderer="webgl";
  const draw=(now:number)=>{gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.useProgram(program);if(time)gl.uniform1f(time,reduced?0:(now-started)/1000);if(mode)gl.uniform1f(mode,state==="thinking"?1:state==="unavailable"?2:0);if(aspect)gl.uniform1f(aspect,w/Math.max(1,h));if(ratio)gl.uniform1f(ratio,dpr);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.drawArrays(gl.POINTS,0,count);};
  const resize=()=>{const bounds=canvas.getBoundingClientRect();dpr=Math.min(devicePixelRatio||1,mobile?1.35:1.6);w=Math.max(1,bounds.width);h=Math.max(1,bounds.height);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);gl.viewport(0,0,canvas.width,canvas.height);draw(performance.now());};
  const animate=(now:number)=>{draw(now);if(!reduced&&!document.hidden)frame=requestAnimationFrame(animate);};const visibility=()=>{cancelAnimationFrame(frame);if(!document.hidden&&!reduced)frame=requestAnimationFrame(animate);};
  const observer=new ResizeObserver(resize);observer.observe(canvas);document.addEventListener("visibilitychange",visibility);resize();if(!reduced)frame=requestAnimationFrame(animate);
  return()=>{observer.disconnect();document.removeEventListener("visibilitychange",visibility);cancelAnimationFrame(frame);gl.deleteBuffer(pb);gl.deleteBuffer(sb);gl.deleteProgram(program);};
 },[state]);
 return <canvas ref={ref} className="sidon-particle-canvas" aria-hidden="true"/>;
}
export function AssistantPresence({state,provider}:AssistantPresenceProps){
 const compact=state==="thinking";const status=copy[state];
 return <section className={compact?"sidon-presence sidon-presence-compact":"sidon-presence"} data-state={state} aria-label={"SIDON status: "+status.label}>
  <div className="sidon-presence-visual"><ParticleFormation state={state}/></div>
  <div className="sidon-presence-copy"><span className="sidon-presence-status"><i/>{status.label} <span>·</span> {provider}</span><h3>{status.title}</h3>{!compact&&<p>{status.detail}</p>}</div>
 </section>;
}
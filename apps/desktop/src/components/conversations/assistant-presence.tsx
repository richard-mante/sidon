import { useEffect, useRef } from "react";

type PresenceState = "ready" | "thinking" | "unavailable";
type AssistantPresenceProps = { state: PresenceState; provider: string };

const copy = {
  ready: { label: "Presence online", title: "I'm here.", detail: "Ready for your next instruction." },
  thinking: { label: "Processing", title: "Working through it.", detail: "The selected model is processing this request." },
  unavailable: { label: "Model unavailable", title: "Connection required.", detail: "Choose or install an available model in Model Hub." }
};

const vertexShader = `
attribute vec3 aSphere;
attribute vec3 aVortex;
attribute vec3 aHalo;
attribute vec3 aDrift;
attribute float aSeed;
attribute float aScale;
uniform float uTime;
uniform float uShape;
uniform float uAspect;
uniform float uPixelRatio;
uniform float uPointSize;
uniform float uEnergy;
varying float vSeed;
varying float vDepth;
varying float vEnergy;

void main() {
  float vortexMix = clamp(uShape, 0.0, 1.0);
  float haloMix = clamp(uShape - 1.0, 0.0, 1.0);
  vec3 p = mix(aSphere, aVortex, vortexMix);
  p = mix(p, aHalo, haloMix);

  float slowWave = sin(uTime * 0.46 + aSeed * 17.0 + p.y * 4.0);
  float fastWave = cos(uTime * 0.83 + aSeed * 31.0 + p.x * 5.0);
  float breath = 1.0 + sin(uTime * 0.62) * (0.018 + uEnergy * 0.012);
  p *= breath;
  p += aDrift * (0.012 + uEnergy * 0.035);
  p += vec3(slowWave, fastWave, slowWave * fastWave) * (0.009 + uEnergy * 0.018);

  float rotation = uTime * (0.055 + uEnergy * 0.045);
  float c = cos(rotation);
  float s = sin(rotation);
  p.xz = mat2(c, -s, s, c) * p.xz;

  float depth = 3.2 - p.z * 0.42;
  gl_Position = vec4(p.x * 1.28 / max(uAspect, 0.5), p.y * 1.28, p.z * 0.18, depth);
  gl_PointSize = uPointSize * uPixelRatio * aScale * (3.2 / depth);
  vSeed = aSeed;
  vDepth = p.z;
  vEnergy = uEnergy;
}`;

const fragmentShader = `
precision mediump float;
uniform float uTime;
varying float vSeed;
varying float vDepth;
varying float vEnergy;

void main() {
  vec2 point = gl_PointCoord - vec2(0.5);
  float radius = length(point);
  float core = exp(-radius * 24.0);
  float bloom = exp(-radius * 7.0);
  float pulse = 0.82 + 0.18 * sin(uTime * 1.2 + vSeed * 39.0);
  vec3 deep = vec3(0.035, 0.28, 0.38);
  vec3 cyan = vec3(0.20, 0.82, 0.86);
  vec3 ice = vec3(0.68, 1.0, 0.96);
  vec3 color = mix(deep, cyan, clamp(0.46 + vDepth * 0.25 + vEnergy * 0.22, 0.0, 1.0));
  color = mix(color, ice, core * 0.52);
  float alpha = (core * 0.92 + bloom * 0.28) * pulse;
  alpha *= 0.68 + (vDepth + 1.0) * 0.13;
  gl_FragColor = vec4(color * alpha * 1.65, alpha);
}`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Unable to create SIDON presence shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) ?? "SIDON presence shader compilation failed";
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function createProgram(gl: WebGLRenderingContext) {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexShader);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentShader);
  const program = gl.createProgram();
  if (!program) throw new Error("Unable to create SIDON presence program");
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program) ?? "SIDON presence program linking failed";
    gl.deleteProgram(program);
    throw new Error(message);
  }
  return program;
}

function createMorphTargets(count: number) {
  const sphere = new Float32Array(count * 3);
  const vortex = new Float32Array(count * 3);
  const halo = new Float32Array(count * 3);
  const drift = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  const scales = new Float32Array(count);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let index = 0; index < count; index += 1) {
    const offset = index * 3;
    const t = (index + 0.5) / count;
    const y = 1 - 2 * t;
    const radial = Math.sqrt(Math.max(0, 1 - y * y));
    const angle = index * goldenAngle;
    const shellNoise = Math.sin(index * 12.9898) * 43758.5453;
    const shell = 0.56 + 0.44 * (shellNoise - Math.floor(shellNoise));
    const sx = Math.cos(angle) * radial * shell;
    const sy = y * shell;
    const sz = Math.sin(angle) * radial * shell;
    sphere.set([sx, sy, sz], offset);

    const vortexAngle = angle * 1.7 + y * 7.5;
    const vortexRadius = 0.24 + (1 - Math.abs(y)) * 0.62;
    vortex.set([
      Math.cos(vortexAngle) * vortexRadius,
      y * 0.92 + Math.sin(vortexAngle * 0.45) * 0.08,
      Math.sin(vortexAngle) * vortexRadius
    ], offset);

    const haloAngle = angle * 1.15;
    const ring = 0.72 + 0.13 * Math.sin(index * 0.17);
    const tube = (t - 0.5) * 0.34;
    halo.set([
      Math.cos(haloAngle) * ring + Math.cos(haloAngle) * tube,
      Math.sin(index * 0.31) * 0.13 + tube * 0.35,
      Math.sin(haloAngle) * ring + Math.sin(haloAngle) * tube
    ], offset);

    const driftSeed = Math.sin(index * 78.233) * 43758.5453;
    const randomA = driftSeed - Math.floor(driftSeed);
    const randomBSeed = Math.sin((index + 17) * 39.425) * 9631.517;
    const randomB = randomBSeed - Math.floor(randomBSeed);
    const randomCSeed = Math.sin((index + 91) * 17.113) * 23121.631;
    const randomC = randomCSeed - Math.floor(randomCSeed);
    drift.set([(randomA - 0.5) * 2, (randomB - 0.5) * 2, (randomC - 0.5) * 2], offset);
    seeds[index] = randomA;
    scales[index] = 0.55 + randomB * 1.05;
  }

  return { sphere, vortex, halo, drift, seeds, scales };
}

function ParticleMorph({ state }: { state: PresenceState }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  const redrawRef = useRef<(() => void) | null>(null);
  stateRef.current = state;

  useEffect(() => {
    redrawRef.current?.();
  }, [state]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", { alpha: true, antialias: false, powerPreference: "high-performance" });
    if (!gl) {
      canvas.dataset.renderer = "unavailable";
      return;
    }

    let program: WebGLProgram;
    try {
      program = createProgram(gl);
    } catch {
      canvas.dataset.renderer = "unavailable";
      return;
    }

    const count = window.innerWidth < 760 ? 5200 : 14500;
    const particles = createMorphTargets(count);
    const attributes = [
      { name: "aSphere", data: particles.sphere, size: 3 },
      { name: "aVortex", data: particles.vortex, size: 3 },
      { name: "aHalo", data: particles.halo, size: 3 },
      { name: "aDrift", data: particles.drift, size: 3 },
      { name: "aSeed", data: particles.seeds, size: 1 },
      { name: "aScale", data: particles.scales, size: 1 }
    ];
    const buffers: WebGLBuffer[] = [];
    gl.useProgram(program);
    for (const attribute of attributes) {
      const buffer = gl.createBuffer();
      if (!buffer) continue;
      buffers.push(buffer);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, attribute.data, gl.STATIC_DRAW);
      const location = gl.getAttribLocation(program, attribute.name);
      if (location < 0) continue;
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, attribute.size, gl.FLOAT, false, 0, 0);
    }

    const uniforms = {
      time: gl.getUniformLocation(program, "uTime"),
      shape: gl.getUniformLocation(program, "uShape"),
      aspect: gl.getUniformLocation(program, "uAspect"),
      pixelRatio: gl.getUniformLocation(program, "uPixelRatio"),
      pointSize: gl.getUniformLocation(program, "uPointSize"),
      energy: gl.getUniformLocation(program, "uEnergy")
    };
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const startedAt = performance.now();
    let frame = 0;
    let width = 1;
    let height = 1;
    let pixelRatio = 1;
    let disposed = false;
    let shape = 0.12;
    let targetShape = 0.12;
    let energy = 0.2;
    let targetEnergy = 0.2;
    canvas.dataset.renderer = "webgl";

    const draw = (now: number) => {
      if (disposed) return;
      const currentState = stateRef.current;
      targetShape = currentState === "thinking" ? 1.18 : currentState === "unavailable" ? 0.02 : 0.12;
      targetEnergy = currentState === "thinking" ? 0.92 : currentState === "unavailable" ? 0.12 : 0.24;
      const transitionSpeed = reducedMotion.matches ? 1 : 0.035;
      shape += (targetShape - shape) * transitionSpeed;
      energy += (targetEnergy - energy) * (reducedMotion.matches ? 1 : 0.045);

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      if (uniforms.time) gl.uniform1f(uniforms.time, reducedMotion.matches ? 0 : (now - startedAt) / 1000);
      if (uniforms.shape) gl.uniform1f(uniforms.shape, shape);
      if (uniforms.aspect) gl.uniform1f(uniforms.aspect, width / Math.max(1, height));
      if (uniforms.pixelRatio) gl.uniform1f(uniforms.pixelRatio, pixelRatio);
      if (uniforms.pointSize) gl.uniform1f(uniforms.pointSize, Math.min(height * 0.019, 11));
      if (uniforms.energy) gl.uniform1f(uniforms.energy, energy);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.drawArrays(gl.POINTS, 0, count);
    };
    redrawRef.current = () => draw(performance.now());

    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      pixelRatio = Math.min(window.devicePixelRatio || 1, bounds.width < 420 ? 1.25 : 1.65);
      width = Math.max(1, bounds.width);
      height = Math.max(1, bounds.height);
      canvas.width = Math.round(width * pixelRatio);
      canvas.height = Math.round(height * pixelRatio);
      gl.viewport(0, 0, canvas.width, canvas.height);
      draw(performance.now());
    };
    const animate = (now: number) => {
      draw(now);
      if (!reducedMotion.matches && !document.hidden) frame = requestAnimationFrame(animate);
    };
    const resume = () => {
      cancelAnimationFrame(frame);
      if (!document.hidden && !reducedMotion.matches) frame = requestAnimationFrame(animate);
      else draw(performance.now());
    };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    document.addEventListener("visibilitychange", resume);
    reducedMotion.addEventListener("change", resume);
    resize();
    if (!reducedMotion.matches) frame = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      redrawRef.current = null;
      observer.disconnect();
      document.removeEventListener("visibilitychange", resume);
      reducedMotion.removeEventListener("change", resume);
      cancelAnimationFrame(frame);
      buffers.forEach(buffer => gl.deleteBuffer(buffer));
      gl.deleteProgram(program);
    };
  }, []);

  return <canvas ref={canvasRef} className="sidon-particle-canvas" aria-hidden="true" />;
}

export function AssistantPresence({ state, provider }: AssistantPresenceProps) {
  const status = copy[state];
  return (
    <section className="sidon-presence" data-state={state} aria-label={`SIDON status: ${status.label}`}>
      <div className="sidon-presence-visual">
        <ParticleMorph state={state} />
        <span className="sidon-presence-aura" aria-hidden="true" />
      </div>
      <div className="sidon-presence-copy">
        <span className="sidon-presence-status"><i />{status.label} <span>·</span> {provider}</span>
        <h3>{status.title}</h3>
        <p>{status.detail}</p>
      </div>
    </section>
  );
}

import { useEffect, useRef } from "react";

type PresenceState = "ready" | "thinking" | "unavailable";
type AssistantPresenceProps = { state: PresenceState; provider: string };

const copy = {
  ready: { label: "Model selected", title: "I'm here.", detail: "Bring an idea, a question or a problem." },
  thinking: { label: "Thinking", title: "Working through it.", detail: "The selected model is generating a response." },
  unavailable: { label: "Model unavailable", title: "Let's get connected.", detail: "Choose or install an available model in Model Hub." }
};

const vertexShader = \`
attribute vec3 aPosition;
attribute vec3 aRandom;
attribute float aSeed;
attribute float aEdge;
attribute float aType;
attribute float aBright;
uniform float uTime;
uniform float uThinking;
uniform float uAspect;
uniform float uPixelRatio;
uniform float uSize;
varying float vSeed;
varying float vHeat;
varying float vEye;
varying float vDepth;

void main() {
  float thinking = uThinking;
  vec3 p = aPosition;
  float waveA = sin(uTime * 0.72 + aSeed * 11.0 + p.y * 5.0);
  float waveB = cos(uTime * 0.46 + aSeed * 17.0 + p.x * 4.0);
  float waveC = sin(uTime * 0.31 + p.z * 8.0 + aSeed * 23.0);
  vec3 flow = vec3(waveA, waveB, waveC);
  float breath = 1.0 + sin(uTime * 0.8) * 0.018;
  p *= breath;
  p += flow * (0.012 + aEdge * 0.035 + thinking * 0.045);
  p += aRandom * (0.006 + thinking * 0.018);
  float rotation = sin(uTime * 0.12) * 0.12;
  float c = cos(rotation);
  float s = sin(rotation);
  p.xz = mat2(c, -s, s, c) * p.xz;
  float depth = 2.85 - p.z * 0.34;
  gl_Position = vec4(p.x * 1.04 / uAspect, p.y * 1.04, p.z * 0.16, depth);
  gl_PointSize = uSize * uPixelRatio * (0.72 + aSeed * 0.95) * (2.85 / depth) * (aType > 0.5 ? 1.35 : 1.0);
  vSeed = aSeed;
  vHeat = clamp(0.35 + aEdge * 0.48 + waveA * 0.10 + waveC * 0.08 + aBright * 0.08, 0.0, 1.0);
  vEye = aType;
  vDepth = p.z;
}\`;

const fragmentShader = \`
precision mediump float;
uniform float uTime;
uniform float uOpacity;
uniform float uGlow;
uniform float uThinking;
varying float vSeed;
varying float vHeat;
varying float vEye;
varying float vDepth;

void main() {
  vec2 point = gl_PointCoord - vec2(0.5);
  float distanceFromCenter = length(point);
  float core = exp(-distanceFromCenter * 22.0);
  float halo = exp(-distanceFromCenter * 7.5);
  float sparkle = 0.78 + 0.22 * sin(uTime * 1.7 + vSeed * 43.0);
  vec3 deep = vec3(0.025, 0.22, 0.20);
  vec3 mid = vec3(0.12, 0.68, 0.53);
  vec3 hot = vec3(0.58, 1.0, 0.83);
  vec3 color = mix(deep, mid, smoothstep(0.05, 0.72, vHeat));
  color = mix(color, hot, smoothstep(0.68, 1.0, vHeat) * 0.72);
  vec3 eyeColor = vec3(0.44, 0.96, 1.0) * (0.8 + 0.2 * sin(uTime * 1.4));
  color = mix(color, eyeColor, vEye * 0.92);
  float alpha = (core * 0.92 + halo * 0.26 * uGlow) * sparkle;
  alpha *= uOpacity * (0.72 + (vDepth + 1.0) * 0.14);
  alpha *= 1.0 + uThinking * 0.22;
  gl_FragColor = vec4(color * alpha * (1.0 + uGlow * 0.7), alpha);
}\`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Unable to create particle shader");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message = gl.getShaderInfoLog(shader) ?? "Particle shader compilation failed";
    gl.deleteShader(shader);
    throw new Error(message);
  }
  return shader;
}

function smoothstep(edge0: number, edge1: number, value: number) {
  const t = Math.max(0, Math.min(1, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function createFaceParticles() {
  const positions: number[] = [];
  const randoms: number[] = [];
  const seeds: number[] = [];
  const edges: number[] = [];
  const types: number[] = [];
  const brightness: number[] = [];
  const sx = 1;
  const sy = 1.18;
  const sz = 0.92;
  const leftEye = [-0.33 * sx, 0.15 * sy, 0.93 * sz] as const;
  const rightEye = [0.33 * sx, 0.15 * sy, 0.93 * sz] as const;
  const eyeLength = Math.hypot(...leftEye);
  const eyeL = leftEye.map(value => value / eyeLength);
  const eyeR = rightEye.map(value => value / eyeLength);
  const socketRadius = 0.30;

  const relief = (x: number, y: number, z: number) => {
    if (z <= 0.12) return 0;
    let depth = 0;
    depth += Math.exp(-(x * x) / 0.012) * Math.exp(-((y - 0.02) ** 2) / 0.06) * 0.13;
    depth += Math.exp(-(x * x) / 0.006) * Math.exp(-((y + 0.06) ** 2) / 0.004) * 0.05;
    depth += Math.exp(-((y - 0.34) ** 2) / 0.004) * Math.exp(-(x * x) / 0.12) * 0.05;
    depth += Math.exp(-((Math.abs(x) - 0.42) ** 2) / 0.02) * Math.exp(-((y + 0.04) ** 2) / 0.05) * 0.045;
    depth += Math.exp(-((y + 0.34) ** 2) / 0.006) * Math.exp(-(x * x) / 0.05) * 0.04;
    depth += Math.exp(-((y + 0.62) ** 2) / 0.01) * Math.exp(-(x * x) / 0.04) * 0.05;
    return depth * smoothstep(0.12, 0.4, z);
  };

  const addParticle = (x: number, y: number, z: number, type: number, bright: number, edge: number) => {
    positions.push(x, y, z);
    const radius = 0.6 + Math.random();
    randoms.push((Math.random() * 2 - 1) * radius, (Math.random() * 2 - 1) * radius, (Math.random() * 2 - 1) * radius);
    seeds.push(Math.random());
    edges.push(edge);
    types.push(type);
    brightness.push(bright);
  };

  const count = 9000;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let index = 0; index < count; index += 1) {
    const unitY = 1 - (index / (count - 1)) * 2;
    const ring = Math.sqrt(1 - unitY * unitY);
    const angle = goldenAngle * index;
    const unitX = Math.cos(angle) * ring;
    const unitZ = Math.sin(angle) * ring;
    const radius = Math.random() < 0.3 ? 0.45 + Math.random() * 0.5 : 1;
    let x = unitX * radius * sx;
    let y = unitY * radius * sy;
    let z = unitZ * radius * sz;
    const normalLength = Math.hypot(x, y, z) || 1;
    const nx = x / normalLength;
    const ny = y / normalLength;
    const nz = z / normalLength;
    const elevation = relief(x, y, z);
    x += nx * elevation;
    y += ny * elevation;
    z += nz * elevation;

    const distance = Math.min(
      Math.hypot(x - eyeL[0], y - eyeL[1], z - eyeL[2]),
      Math.hypot(x - eyeR[0], y - eyeR[1], z - eyeR[2])
    );
    let bright = 0.8 + Math.random() * 0.25;
    if (distance < socketRadius && z > 0.2) {
      const socket = 1 - distance / socketRadius;
      x -= nx * socket * socket * 0.30;
      y -= ny * socket * socket * 0.30;
      z -= nz * socket * socket * 0.30;
      bright = 0.8 * (1 - socket * 0.95);
    }
    let edge = Math.pow(smoothstep(-0.6, 1.05, unitY), 1.05);
    if (radius >= 1) edge = Math.max(edge, 0.32 * (0.5 + 0.5 * Math.abs(unitX)));
    if (z > 0.35 && unitY < 0.4) edge *= 0.4;
    addParticle(x, y, z, 0, bright, edge);
  }

  for (const eye of [eyeL, eyeR]) {
    const center = eye.map(value => value * 0.8);
    for (let index = 0; index < 160; index += 1) {
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.sqrt(Math.random()) * 0.075;
      addParticle(
        center[0] + Math.cos(angle) * radius,
        center[1] + Math.sin(angle) * radius * 0.9,
        center[2] + (Math.random() - 0.5) * 0.04,
        1,
        2.4,
        0
      );
    }
  }

  return {
    positions: new Float32Array(positions),
    randoms: new Float32Array(randoms),
    seeds: new Float32Array(seeds),
    edges: new Float32Array(edges),
    types: new Float32Array(types),
    brightness: new Float32Array(brightness),
    count: positions.length / 3
  };
}

function ParticleFormation({ state }: { state: PresenceState }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const canvas = canvasRef.current;
    const gl = canvas?.getContext("webgl", {
      alpha: true,
      antialias: false,
      depth: false,
      powerPreference: "high-performance",
      premultipliedAlpha: false
    });
    if (!canvas || !gl) {
      if (canvas) canvas.dataset.renderer = "unavailable";
      return;
    }

    let program: WebGLProgram;
    try {
      const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexShader);
      const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentShader);
      const linked = gl.createProgram();
      if (!linked) throw new Error("Unable to create particle program");
      gl.attachShader(linked, vertex);
      gl.attachShader(linked, fragment);
      gl.linkProgram(linked);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
      if (!gl.getProgramParameter(linked, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(linked) ?? "Particle program link failed");
      }
      program = linked;
    } catch (error) {
      canvas.dataset.renderer = "unavailable";
      canvas.dataset.error = error instanceof Error ? error.message : "Particle renderer failed";
      return;
    }

    const particles = createFaceParticles();
    const attributes = [
      { name: "aPosition", data: particles.positions, size: 3 },
      { name: "aRandom", data: particles.randoms, size: 3 },
      { name: "aSeed", data: particles.seeds, size: 1 },
      { name: "aEdge", data: particles.edges, size: 1 },
      { name: "aType", data: particles.types, size: 1 },
      { name: "aBright", data: particles.brightness, size: 1 }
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
      thinking: gl.getUniformLocation(program, "uThinking"),
      aspect: gl.getUniformLocation(program, "uAspect"),
      pixelRatio: gl.getUniformLocation(program, "uPixelRatio"),
      size: gl.getUniformLocation(program, "uSize"),
      opacity: gl.getUniformLocation(program, "uOpacity"),
      glow: gl.getUniformLocation(program, "uGlow")
    };
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const startedAt = performance.now();
    let frame = 0;
    let width = 1;
    let height = 1;
    let pixelRatio = 1;
    let disposed = false;
    canvas.dataset.renderer = "webgl";

    const draw = (now: number) => {
      if (disposed) return;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      if (uniforms.time) gl.uniform1f(uniforms.time, reducedMotion.matches ? 0 : (now - startedAt) / 1000);
      if (uniforms.thinking) gl.uniform1f(uniforms.thinking, stateRef.current === "thinking" ? 1 : 0);
      if (uniforms.aspect) gl.uniform1f(uniforms.aspect, width / Math.max(1, height));
      if (uniforms.pixelRatio) gl.uniform1f(uniforms.pixelRatio, pixelRatio);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);

      if (uniforms.size) gl.uniform1f(uniforms.size, height * 0.024);
      if (uniforms.opacity) gl.uniform1f(uniforms.opacity, 0.19);
      if (uniforms.glow) gl.uniform1f(uniforms.glow, 1);
      gl.drawArrays(gl.POINTS, 0, particles.count);

      if (uniforms.size) gl.uniform1f(uniforms.size, height * 0.011);
      if (uniforms.opacity) gl.uniform1f(uniforms.opacity, stateRef.current === "unavailable" ? 0.55 : 0.88);
      if (uniforms.glow) gl.uniform1f(uniforms.glow, 0);
      gl.drawArrays(gl.POINTS, 0, particles.count);
    };

    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      pixelRatio = Math.min(window.devicePixelRatio || 1, bounds.width < 420 ? 1.2 : 1.55);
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
    const onMotionChange = () => resume();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    document.addEventListener("visibilitychange", resume);
    reducedMotion.addEventListener("change", onMotionChange);
    resize();
    if (!reducedMotion.matches) frame = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      observer.disconnect();
      document.removeEventListener("visibilitychange", resume);
      reducedMotion.removeEventListener("change", onMotionChange);
      cancelAnimationFrame(frame);
      buffers.forEach(buffer => gl.deleteBuffer(buffer));
      gl.deleteProgram(program);
    };
  }, []);

  return <canvas ref={canvasRef} className="sidon-particle-canvas" aria-hidden="true" />;
}

export function AssistantPresence({ state, provider }: AssistantPresenceProps) {
  const compact = state === "thinking";
  const status = copy[state];
  return (
    <section className={compact ? "sidon-presence sidon-presence-compact" : "sidon-presence"} data-state={state} aria-label={\`SIDON status: \${status.label}\`}>
      <div className="sidon-presence-visual">
        <ParticleFormation state={state} />
        <span className="sidon-presence-aura" aria-hidden="true" />
      </div>
      <div className="sidon-presence-copy">
        <span className="sidon-presence-status"><i />{status.label} <span>·</span> {provider}</span>
        <h3>{status.title}</h3>
        {!compact && <p>{status.detail}</p>}
      </div>
    </section>
  );
}

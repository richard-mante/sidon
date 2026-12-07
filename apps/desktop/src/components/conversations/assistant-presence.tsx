import { useEffect, useRef } from "react";

type PresenceState = "ready" | "thinking" | "unavailable";

type AssistantPresenceProps = {
  state: PresenceState;
  provider: string;
};

type Particle = { x: number; y: number; z: number; size: number; phase: number };

const presenceCopy: Record<PresenceState, { label: string; title: string; detail: string }> = {
  ready: {
    label: "Model selected",
    title: "I'm here.",
    detail: "Bring an idea, a question or a problem. SIDON will use the selected provider and report connection issues clearly."
  },
  thinking: {
    label: "Thinking",
    title: "Working through it.",
    detail: "The selected model is generating a response."
  },
  unavailable: {
    label: "Model unavailable",
    title: "Let's get connected.",
    detail: "Choose or install an available model in Model Hub before starting a conversation."
  }
};

function createParticles(count: number): Particle[] {
  const points: Particle[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let index = 0; index < count; index += 1) {
    const y = 1 - (index / Math.max(1, count - 1)) * 2;
    const ring = Math.sqrt(Math.max(0, 1 - y * y));
    const angle = goldenAngle * index;
    const shell = 0.58 + ((index * 37) % 43) / 100;
    points.push({
      x: Math.cos(angle) * ring * shell,
      y: y * shell,
      z: Math.sin(angle) * ring * shell,
      size: 0.55 + ((index * 17) % 10) / 10,
      phase: (index % 29) / 29
    });
  }

  return points;
}

function ParticleFormation({ state, compact }: { state: PresenceState; compact: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d", { alpha: true });
    if (!canvas || !context) return;

    const particles = createParticles(compact ? 180 : 760);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let width = 0;
    let height = 0;
    let start = performance.now();

    const resize = () => {
      const bounds = canvas.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      width = Math.max(1, bounds.width);
      height = Math.max(1, bounds.height);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw(performance.now());
    };

    const draw = (now: number) => {
      if (!width || !height) return;
      const elapsed = (now - start) / 1000;
      const thinking = state === "thinking";
      const unavailable = state === "unavailable";
      const speed = reducedMotion ? 0 : thinking ? 0.34 : 0.085;
      const rotation = elapsed * speed;
      const pulse = thinking ? 1 + Math.sin(elapsed * 2.8) * 0.055 : 1 + Math.sin(elapsed * 0.65) * 0.018;
      const scale = Math.min(width, height) * (compact ? 0.39 : 0.39) * pulse;
      const cosine = Math.cos(rotation);
      const sine = Math.sin(rotation);
      const tilt = Math.cos(rotation * 0.63);
      const tiltSine = Math.sin(rotation * 0.63);

      context.clearRect(0, 0, width, height);
      const centerX = width / 2;
      const centerY = height / 2;
      const glow = context.createRadialGradient(centerX, centerY, 0, centerX, centerY, scale * 1.2);
      glow.addColorStop(0, unavailable ? "rgba(100,130,125,0.09)" : "rgba(74,221,177,0.16)");
      glow.addColorStop(0.55, "rgba(38,151,132,0.055)");
      glow.addColorStop(1, "rgba(12,24,30,0)");
      context.fillStyle = glow;
      context.beginPath();
      context.arc(centerX, centerY, scale * 1.2, 0, Math.PI * 2);
      context.fill();

      const projected = particles.map((particle, index) => {
        const drift = reducedMotion ? 0 : Math.sin(elapsed * 0.7 + particle.phase * Math.PI * 2) * 0.018;
        const convergence = thinking ? 0.84 + Math.sin(elapsed * 1.45 + particle.phase * Math.PI * 2) * 0.035 : 1;
        const x = particle.x * (1 + drift) * convergence;
        const y = particle.y * (1 + drift) * convergence;
        const z = particle.z * (1 + drift) * convergence;
        const rotatedX = x * cosine - z * sine;
        const rotatedZ = x * sine + z * cosine;
        const rotatedY = y * tilt - rotatedZ * tiltSine;
        const depth = y * tiltSine + rotatedZ * tilt;
        const perspective = 1.45 / (1.45 + depth * 0.35);
        return {
          x: centerX + rotatedX * scale * perspective,
          y: centerY + rotatedY * scale * perspective,
          depth,
          radius: Math.max(0.45, particle.size * (compact ? 0.62 : 1) * perspective),
          alpha: (0.28 + (depth + 1) * 0.28) * (unavailable ? 0.45 : 1),
          index
        };
      });

      context.lineWidth = compact ? 0.35 : 0.55;
      context.strokeStyle = unavailable ? "rgba(125,151,145,0.10)" : "rgba(99,224,184,0.13)";
      context.beginPath();
      for (let index = 0; index < projected.length - 8; index += 12) {
        const first = projected[index];
        const next = projected[index + 8];
        context.moveTo(first.x, first.y);
        context.lineTo(next.x, next.y);
      }
      context.stroke();

      for (const point of projected) {
        context.beginPath();
        context.fillStyle = unavailable
          ? `rgba(148,166,160,${point.alpha})`
          : `rgba(${point.depth > 0 ? "112,244,199" : "55,174,157"},${point.alpha})`;
        context.arc(point.x, point.y, point.radius, 0, Math.PI * 2);
        context.fill();
      }
    };

    const animate = (now: number) => {
      draw(now);
      if (!reducedMotion) frame = window.requestAnimationFrame(animate);
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();
    if (!reducedMotion) frame = window.requestAnimationFrame(animate);

    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frame);
    };
  }, [compact, state]);

  return <canvas ref={canvasRef} className="sidon-particle-canvas" aria-hidden="true" />;
}

export function AssistantPresence({ state, provider }: AssistantPresenceProps) {
  const copy = presenceCopy[state];
  const compact = state === "thinking";

  return (
    <section className={compact ? "sidon-presence sidon-presence-compact" : "sidon-presence"} data-state={state} aria-label={`SIDON status: ${copy.label}`}>
      <div className="sidon-presence-visual">
        <ParticleFormation state={state} compact={compact} />
      </div>
      <div className="sidon-presence-copy">
        <span className="sidon-presence-status"><i />{copy.label} <span>·</span> {provider}</span>
        <h3>{copy.title}</h3>
        {!compact && <p>{copy.detail}</p>}
      </div>
    </section>
  );
}

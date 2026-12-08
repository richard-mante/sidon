import { ParticleMorph, type ShapeStage } from "@sidon/particle-morph";

type PresenceState = "ready" | "thinking" | "unavailable";
type AssistantPresenceProps = { state: PresenceState; provider: string };

const copy = {
  ready: { label: "Presence online", title: "I'm here.", detail: "Ready for your next instruction." },
  thinking: { label: "Processing", title: "Working through it.", detail: "The selected model is processing this request." },
  unavailable: { label: "Model unavailable", title: "Connection required.", detail: "Choose or install an available model in Model Hub." }
};

const morphStages: ShapeStage[] = [
  { shape: { type: "sphere", size: 2.35 }, scrollStart: 0, scrollEnd: 0.34, color: "#d7ffff" },
  { shape: { type: "torus", size: 2.15 }, scrollStart: 0.34, scrollEnd: 0.68, color: "#65dbe9" },
  { shape: { type: "dodecahedron", size: 2.3 }, scrollStart: 0.68, scrollEnd: 1, color: "#8aabff" }
];

const progressByState: Record<PresenceState, number> = {
  ready: 0.12,
  thinking: 0.51,
  unavailable: 0.88
};

export function AssistantPresence({ state, provider }: AssistantPresenceProps) {
  const status = copy[state];

  return (
    <section className="sidon-presence" data-state={state} aria-label={`SIDON status: ${status.label}`}>
      <div className="sidon-presence-visual">
        <ParticleMorph
          stages={morphStages}
          progress={progressByState[state]}
          targetParticleCount={{ 0: 3200, 760: 6400, 1200: 9200 }}
          particleColor="#8cecf1"
          particleSize={2.6}
          particleSizeRange={{ min: 0.25, max: 1.65 }}
          camera={{ position: [0, 0, 9], fov: 48 }}
          rotation={{ autoRotate: { enabled: true, dampingFactor: 0.035, speed: { y: 0.0015, x: 0.00025 } } }}
          particleAnimation={{ enabled: true, dampingFactor: 0.78, driftSpeed: 0.24, driftAmplitude: 0.28 }}
          glow={{ enabled: true, intensity: 2.1, frequency: 1.15, coverage: 0.42 }}
          className="sidon-particle-morph"
        />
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

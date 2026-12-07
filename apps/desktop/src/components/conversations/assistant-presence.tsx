import type { CSSProperties } from "react";

type AssistantPresenceProps = {
  state: "ready" | "thinking" | "unavailable";
  provider: string;
};

const presenceCopy = {
  ready: { label: "Ready", title: "I'm here.", detail: "Bring me an idea, a question or a problem. We can work through it together." },
  thinking: { label: "Thinking", title: "Working through it.", detail: "The selected model is generating a response." },
  unavailable: { label: "Model unavailable", title: "Let's get connected.", detail: "Choose or install an available model in Model Hub before starting a conversation." }
} as const;

export function AssistantPresence({ state, provider }: AssistantPresenceProps) {
  const copy = presenceCopy[state];

  return (
    <section className="sidon-presence" data-state={state} aria-label={`SIDON status: ${copy.label}`}>
      <div className="sidon-presence-orb" aria-hidden="true">
        <span className="sidon-presence-orb-core" />
        <span className="sidon-presence-orbit sidon-presence-orbit-one" />
        <span className="sidon-presence-orbit sidon-presence-orbit-two" />
        <span className="sidon-presence-orb-glow" />
      </div>
      <div className="sidon-presence-copy">
        <span className="sidon-presence-status"><i />{copy.label} <span>·</span> {provider}</span>
        <h3>{copy.title}</h3>
        <p>{copy.detail}</p>
      </div>
    </section>
  );
}

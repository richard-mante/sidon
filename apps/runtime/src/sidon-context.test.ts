import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSidonSystemPrompt } from "./sidon-context.js";

const context = {
  organizationName: "Community Workspace",
  ventureName: "Field Services",
  scope: { organizationId: "org-1", ventureId: "venture-1" },
  target: { type: "central" as const }
};

test("conversation identity is general-purpose and does not assume a founder or CEO", () => {
  const prompt = buildSidonSystemPrompt(context);
  assert.match(prompt, /people and organizations/);
  assert.match(prompt, /freelancer, tradesperson, professional/);
  assert.match(prompt, /Never assume the user is the founder or CEO/);
  assert.doesNotMatch(prompt, /The person speaking to you is the founder and CEO/);
  assert.doesNotMatch(prompt, /founder’s private AI-operated organization/);
});

test("conversation prompt preserves the active workspace boundary", () => {
  const prompt = buildSidonSystemPrompt(context);
  assert.match(prompt, /Organization Community Workspace \(ID org-1\)/);
  assert.match(prompt, /venture Field Services \(ID venture-1\)/);
  assert.match(prompt, /Current authorization is limited to the active venture scope/);
  assert.match(prompt, /Never bypass runtime authorization, workspace isolation/);
});

test("agent and department targets do not claim unavailable execution", () => {
  const departmentPrompt = buildSidonSystemPrompt({
    ...context,
    target: { type: "department", targetId: "operations" }
  });
  const agentPrompt = buildSidonSystemPrompt({
    ...context,
    target: { type: "agent", targetId: "researcher" }
  });
  assert.match(departmentPrompt, /live department routing is not yet connected/);
  assert.match(agentPrompt, /does not yet route chat into an executable agent harness/);
});

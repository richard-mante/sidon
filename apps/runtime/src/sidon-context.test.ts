import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSidonSystemPrompt } from "./sidon-context.js";

const context = { organizationName: "Founder Organization", ventureName: "Northstar", scope: { organizationId: "org-1", ventureId: "venture-1" }, target: { type: "venture" as const } };
test("provides SIDON identity, CEO role and active venture context", () => {
  const prompt = buildSidonSystemPrompt(context);
  assert.match(prompt, /You are SIDON, not a generic chatbot/);
  assert.match(prompt, /founder and CEO/);
  assert.match(prompt, /Founder Organization/);
  assert.match(prompt, /Northstar/);
  assert.match(prompt, /Never ask what SIDON is/);
});
test("describes actual platform limits instead of fabricating execution", () => {
  const prompt = buildSidonSystemPrompt(context);
  assert.match(prompt, /secure tool broker/);
  assert.match(prompt, /end-to-end repository scanning are not yet connected/);
  assert.match(prompt, /A model response is not an operation/);
});
test("keeps central access venture-scoped and avoids fake agent impersonation", () => {
  const central = buildSidonSystemPrompt({ ...context, target: { type: "central" } });
  assert.match(central, /venture-scoped; do not imply portfolio-wide access/);
  const agent = buildSidonSystemPrompt({ ...context, target: { type: "agent", targetId: "research" } });
  assert.match(agent, /Do not impersonate that specialist/);
});
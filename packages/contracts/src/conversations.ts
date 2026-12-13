import { z } from "zod";
import { principalScopeSchema } from "./organization.js";

export const conversationTargetTypeSchema = z.enum(["central", "venture", "department", "agent"]);

export const conversationTargetSchema = z.object({
  type: conversationTargetTypeSchema,
  targetId: z.string().trim().min(1).max(128).optional()
}).strict().superRefine((target, ctx) => {
  if ((target.type === "department" || target.type === "agent") && !target.targetId) {
    ctx.addIssue({ code: "custom", path: ["targetId"], message: "Department and agent conversations require a target identifier." });
  }
  if ((target.type === "central" || target.type === "venture") && target.targetId) {
    ctx.addIssue({ code: "custom", path: ["targetId"], message: "Central and venture conversations do not accept a separate target identifier." });
  }
});

export const conversationRecordSchema = z.object({
  id: z.string().uuid(),
  scope: principalScopeSchema,
  target: conversationTargetSchema,
  title: z.string().trim().min(1).max(160),
  createdBy: z.string().trim().min(1).max(128),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  messageCount: z.number().int().nonnegative(),
  lastMessageAt: z.string().datetime().optional(),
  lastMessagePreview: z.string().max(240).optional()
}).strict();

export const conversationMessageSchema = z.object({
  id: z.string().uuid(),
  conversationId: z.string().uuid(),
  role: z.enum(["user", "assistant", "agent", "system"]),
  content: z.string().min(1).max(16000),
  authorId: z.string().trim().min(1).max(384),
  createdAt: z.string().datetime()
}).strict();

export const conversationCreateCommandSchema = z.object({
  scope: principalScopeSchema,
  target: conversationTargetSchema,
  title: z.string().trim().min(1).max(160).default("New conversation"),
  idempotencyKey: z.string().uuid()
}).strict();

export const conversationListCommandSchema = z.object({
  scope: principalScopeSchema,
  limit: z.number().int().min(1).max(100).default(50)
}).strict();

export const conversationIdCommandSchema = z.object({
  conversationId: z.string().uuid()
}).strict();

export const conversationMessagesListCommandSchema = z.object({
  conversationId: z.string().uuid(),
  limit: z.number().int().min(1).max(100).default(50)
}).strict();

export const conversationMessageCreateCommandSchema = z.object({
  conversationId: z.string().uuid(),
  content: z.string().trim().min(1).max(16000),
  idempotencyKey: z.string().uuid()
}).strict();

export type ConversationTarget = z.infer<typeof conversationTargetSchema>;
export type ConversationRecord = z.infer<typeof conversationRecordSchema>;
export type ConversationMessage = z.infer<typeof conversationMessageSchema>;

export const conversationReplyCommandSchema = z.object({
  providerType: z.enum(["ollama", "nvidia-nim"]).default("ollama"),
  conversationId: z.string().uuid(),
  userMessageId: z.string().uuid(),
  modelId: z.string().trim().min(1).max(256),
  apiKey: z.string().min(24).max(512).optional()
}).strict().superRefine((value, ctx) => {
  if (value.providerType === "nvidia-nim" && !value.apiKey) {
    ctx.addIssue({ code: "custom", path: ["apiKey"], message: "The native host must provide the stored NVIDIA credential." });
  }
  if (value.providerType === "ollama" && value.apiKey) {
    ctx.addIssue({ code: "custom", path: ["apiKey"], message: "Local Ollama requests must not contain cloud credentials." });
  }
});


export const workspaceConversationRecordSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().trim().min(1).max(128),
  title: z.string().trim().min(1).max(160),
  createdBy: z.string().trim().min(1).max(128),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  messageCount: z.number().int().nonnegative(),
  lastMessageAt: z.string().datetime().optional(),
  lastMessagePreview: z.string().max(240).optional()
}).strict();

export const workspaceConversationCreateCommandSchema = z.object({
  workspaceId: z.string().trim().min(1).max(128),
  title: z.string().trim().min(1).max(160).default("New conversation"),
  idempotencyKey: z.string().uuid()
}).strict();

export const workspaceConversationListCommandSchema = z.object({
  workspaceId: z.string().trim().min(1).max(128),
  limit: z.number().int().min(1).max(100).default(50)
}).strict();

export const workspaceConversationMessagesListCommandSchema = z.object({
  workspaceId: z.string().trim().min(1).max(128),
  conversationId: z.string().uuid(),
  limit: z.number().int().min(1).max(100).default(50)
}).strict();

export const workspaceConversationMessageCreateCommandSchema = z.object({
  workspaceId: z.string().trim().min(1).max(128),
  conversationId: z.string().uuid(),
  content: z.string().trim().min(1).max(16000),
  idempotencyKey: z.string().uuid()
}).strict();

export type WorkspaceConversationRecord = z.infer<typeof workspaceConversationRecordSchema>;


export const workspaceConversationReplyCommandSchema = z.object({
  workspaceId: z.string().trim().min(1).max(128),
  providerType: z.enum(["ollama", "nvidia-nim"]).default("ollama"),
  conversationId: z.string().uuid(),
  userMessageId: z.string().uuid(),
  modelId: z.string().trim().min(1).max(256),
  apiKey: z.string().min(24).max(512).optional()
}).strict().superRefine((value, ctx) => {
  if (value.providerType === "nvidia-nim" && !value.apiKey) {
    ctx.addIssue({ code: "custom", path: ["apiKey"], message: "The native host must provide the stored NVIDIA credential." });
  }
  if (value.providerType === "ollama" && value.apiKey) {
    ctx.addIssue({ code: "custom", path: ["apiKey"], message: "Local Ollama requests must not contain cloud credentials." });
  }
});

import { z } from "zod";
import { principalScopeSchema } from "./organization.js";

const emailSchema = z.string().trim().email().max(254).transform(value => value.toLowerCase());
const passwordSchema = z.string().min(12).max(128);

export const identityBootstrapSchema = z.object({
  displayName: z.string().trim().min(2).max(120),
  email: emailSchema,
  password: passwordSchema
}).strict();

export const identityLoginSchema = z.object({
  email: emailSchema,
  password: passwordSchema
}).strict();

export const identityCreateSchema = z.object({
  displayName: z.string().trim().min(2).max(120),
  email: emailSchema,
  password: passwordSchema,
  scope: principalScopeSchema
}).strict();

export const identityStatusChangeSchema = z.object({
  identityId: z.string().trim().min(1).max(128),
  status: z.enum(["active", "suspended"]),
  reason: z.string().trim().min(3).max(500)
}).strict();

export const identityCredentialResetSchema = z.object({
  identityId: z.string().trim().min(1).max(128),
  newPassword: passwordSchema,
  reason: z.string().trim().min(3).max(500)
}).strict();

export const identityRecordSchema = z.object({
  id: z.string().trim().min(1).max(128),
  displayName: z.string().trim().min(2).max(120),
  email: emailSchema,
  actorType: z.enum(["founder", "human"]),
  status: z.enum(["active", "suspended"]),
  createdAt: z.string().datetime()
}).strict();

export type IdentityBootstrap = z.infer<typeof identityBootstrapSchema>;
export type IdentityLogin = z.infer<typeof identityLoginSchema>;
export type IdentityCreate = z.infer<typeof identityCreateSchema>;
export type IdentityRecord = z.infer<typeof identityRecordSchema>;

export const identitySessionRevokeSchema = z.object({
  sessionId: z.string().uuid()
}).strict();

export const identityPasswordChangeSchema = z.object({
  currentPassword: passwordSchema,
  newPassword: passwordSchema
}).strict().refine(value => value.currentPassword !== value.newPassword, {
  path: ["newPassword"],
  message: "Choose a password different from your current password."
});

export const identitySessionRecordSchema = z.object({
  id: z.string().uuid(),
  issuedAt: z.string().datetime(),
  expiresAt: z.string().datetime(),
  status: z.enum(["active", "revoked", "expired"]),
  current: z.boolean()
}).strict();

export type IdentitySessionRecord = z.infer<typeof identitySessionRecordSchema>;

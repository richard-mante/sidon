import { z } from "zod";
import { principalScopeSchema } from "./organization.js";

export const trustedIdentityRoleSchema = z.enum(["reviewer", "approver"]);

const usernameSchema = z.string().trim().min(3).max(32).regex(/^[a-zA-Z0-9._-]+$/).transform(value => value.toLowerCase());

export const trustedIdentityCreateSchema = z.object({
  username: usernameSchema,
  displayName: z.string().trim().min(2).max(80),
  role: trustedIdentityRoleSchema,
  scope: principalScopeSchema,
  initialPassword: z.string().min(12).max(128)
}).strict();

export const trustedIdentityLoginSchema = z.object({
  username: usernameSchema,
  password: z.string().min(1).max(128)
}).strict();

export const trustedIdentitySuspendSchema = z.object({
  actorId: z.string().trim().min(1).max(128),
  reason: z.string().trim().min(1).max(1000)
}).strict();

export type TrustedIdentityRole = z.infer<typeof trustedIdentityRoleSchema>;
export type TrustedIdentityCreate = z.infer<typeof trustedIdentityCreateSchema>;

import { z } from "zod";

export const principalScopeSchema = z.object({
  organizationId: z.string().trim().min(1).max(128),
  ventureId: z.string().trim().min(1).max(128)
}).strict();

const slugSchema = z.string().trim().min(2).max(64).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

export const organizationCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: slugSchema
}).strict();

export const workspaceCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: slugSchema,
  initialVenture: z.object({
    name: z.string().trim().min(2).max(120),
    slug: slugSchema
  }).strict()
}).strict();

export const ventureCreateSchema = z.object({
  organizationId: z.string().trim().min(1).max(128),
  name: z.string().trim().min(2).max(120),
  slug: slugSchema
}).strict();

export const organizationRecordSchema = z.object({
  id: z.string().trim().min(1).max(128),
  name: z.string().trim().min(2).max(120),
  slug: slugSchema,
  status: z.enum(["active", "suspended"]),
  createdBy: z.string().trim().min(1).max(128),
  createdAt: z.string().datetime()
}).strict();

export const ventureRecordSchema = z.object({
  id: z.string().trim().min(1).max(128),
  organizationId: z.string().trim().min(1).max(128),
  name: z.string().trim().min(2).max(120),
  slug: slugSchema,
  status: z.enum(["active", "archived"]),
  createdBy: z.string().trim().min(1).max(128),
  createdAt: z.string().datetime()
}).strict();

export const accessibleScopeSchema = principalScopeSchema.extend({
  organizationName: z.string().trim().min(1).max(120),
  organizationSlug: slugSchema,
  ventureName: z.string().trim().min(1).max(120),
  ventureSlug: slugSchema
}).strict();

export type PrincipalScope = z.infer<typeof principalScopeSchema>;
export type AccessibleScope = z.infer<typeof accessibleScopeSchema>;
export type OrganizationCreate = z.infer<typeof organizationCreateSchema>;
export type VentureCreate = z.infer<typeof ventureCreateSchema>;
export type WorkspaceCreate = z.infer<typeof workspaceCreateSchema>;
export const workspaceRoleChangeSchema = z.object({
  actorId: z.string().trim().min(1).max(128),
  scope: principalScopeSchema,
  role: z.enum(["owner", "administrator", "manager", "member", "guest"]),
  reason: z.string().trim().min(1).max(2000)
}).strict();

export type WorkspaceRoleChange = z.infer<typeof workspaceRoleChangeSchema>;

export const scopeMembershipChangeSchema = z.object({
  actorId: z.string().trim().min(1).max(128),
  organizationId: z.string().trim().min(1).max(128),
  ventureId: z.string().trim().min(1).max(128).optional(),
  state: z.enum(["granted", "revoked"]),
  reason: z.string().trim().min(1).max(2000),
}).strict();

export type OrganizationRecord = z.infer<typeof organizationRecordSchema>;
export type VentureRecord = z.infer<typeof ventureRecordSchema>;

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

export const personalWorkspaceCreateSchema = z.object({
  name: z.string().trim().min(2).max(120)
}).strict();

export type PersonalWorkspaceCreate = z.infer<typeof personalWorkspaceCreateSchema>;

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
  role: z.enum(["administrator", "manager", "member", "guest"]),
  reason: z.string().trim().min(1).max(2000)
}).strict();

export type WorkspaceRoleChange = z.infer<typeof workspaceRoleChangeSchema>;

const workspaceInvitationEmailSchema = z.string().trim().email().max(254).transform(value => value.toLowerCase());

export const workspaceInvitationCreateSchema = z.object({
  email: workspaceInvitationEmailSchema,
  scope: principalScopeSchema,
  role: z.enum(["administrator", "manager", "member", "guest"]),
  expiresInHours: z.number().int().min(1).max(720).default(168)
}).strict();

export const workspaceInvitationListSchema = z.object({
  scope: principalScopeSchema
}).strict();

export const workspaceInvitationRevokeSchema = z.object({
  invitationId: z.string().uuid(),
  scope: principalScopeSchema,
  reason: z.string().trim().min(3).max(500)
}).strict();

export const workspaceAccessGetSchema = z.object({
  scope: principalScopeSchema
}).strict();

export const workspaceMemberListSchema = z.object({
  scope: principalScopeSchema
}).strict();

export const workspaceMemberRemoveSchema = z.object({
  actorId: z.string().trim().min(1).max(128),
  scope: principalScopeSchema,
  reason: z.string().trim().min(3).max(500)
}).strict();

export const workspaceOwnerTransferCreateSchema = z.object({
  targetActorId: z.string().trim().min(1).max(128),
  scope: principalScopeSchema,
  expiresInHours: z.number().int().min(1).max(168).default(72)
}).strict();

export const workspaceOwnerTransferListSchema = z.object({
  scope: principalScopeSchema
}).strict();

export const workspaceOwnerTransferAcceptSchema = z.object({
  transferId: z.string().uuid()
}).strict();

export const workspaceOwnerTransferCancelSchema = z.object({
  transferId: z.string().uuid(),
  scope: principalScopeSchema,
  reason: z.string().trim().min(3).max(500)
}).strict();

export const workspaceOwnerTransferRecordSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().min(1).max(128),
  fromActorId: z.string().min(1).max(128),
  fromDisplayName: z.string().min(1).max(120),
  toActorId: z.string().min(1).max(128),
  toDisplayName: z.string().min(1).max(120),
  expiresAt: z.string().datetime(),
  createdAt: z.string().datetime(),
  status: z.enum(["pending", "accepted", "cancelled", "expired"])
}).strict();

export type WorkspaceOwnerTransferCreate = z.infer<typeof workspaceOwnerTransferCreateSchema>;
export type WorkspaceOwnerTransferRecord = z.infer<typeof workspaceOwnerTransferRecordSchema>;

export const workspaceMemberRecordSchema = z.object({
  actorId: z.string().min(1).max(128),
  displayName: z.string().min(1).max(120),
  email: z.string().email().max(254),
  role: z.enum(["owner", "administrator", "manager", "member", "guest"]),
  joinedAt: z.string().datetime()
}).strict();

export type WorkspaceMemberRecord = z.infer<typeof workspaceMemberRecordSchema>;

export const workspaceInvitationAcceptSchema = z.object({
  token: z.string().trim().min(32).max(256)
}).strict();

export const workspaceInvitationRecordSchema = z.object({
  id: z.string().uuid(),
  email: workspaceInvitationEmailSchema,
  organizationId: z.string().min(1).max(128),
  role: z.enum(["administrator", "manager", "member", "guest"]),
  invitedBy: z.string().min(1).max(128),
  expiresAt: z.string().datetime(),
  createdAt: z.string().datetime(),
  status: z.enum(["pending", "accepted", "revoked", "expired"])
}).strict();

export type WorkspaceInvitationCreate = z.infer<typeof workspaceInvitationCreateSchema>;
export type WorkspaceInvitationRecord = z.infer<typeof workspaceInvitationRecordSchema>;

export const scopeMembershipChangeSchema = z.object({
  actorId: z.string().trim().min(1).max(128),
  organizationId: z.string().trim().min(1).max(128),
  ventureId: z.string().trim().min(1).max(128).optional(),
  state: z.enum(["granted", "revoked"]),
  reason: z.string().trim().min(1).max(2000),
}).strict();

export type OrganizationRecord = z.infer<typeof organizationRecordSchema>;
export type VentureRecord = z.infer<typeof ventureRecordSchema>;


export const accessibleWorkspaceSchema = z.object({
  id: z.string().trim().min(1).max(128),
  kind: z.enum(["personal", "organization"]),
  name: z.string().trim().min(1).max(120),
  status: z.enum(["active", "suspended", "archived"]),
  role: z.enum(["owner", "administrator", "manager", "member", "guest"]),
  createdBy: z.string().trim().min(1).max(128),
  createdAt: z.string().datetime(),
  organizationId: z.string().trim().min(1).max(128).nullable()
}).strict();

export const workspaceDiscoveryResponseSchema = z.object({
  workspaces: z.array(accessibleWorkspaceSchema)
}).strict();

export type AccessibleWorkspace = z.infer<typeof accessibleWorkspaceSchema>;
export type WorkspaceDiscoveryResponse = z.infer<typeof workspaceDiscoveryResponseSchema>;


export const projectCreateSchema = z.object({
  scope: principalScopeSchema,
  name: z.string().trim().min(2).max(120),
  slug: slugSchema,
  description: z.string().trim().max(2000).default("")
}).strict();

export const projectListSchema = z.object({
  scope: principalScopeSchema,
  includeArchived: z.boolean().default(false)
}).strict();

export const projectRecordSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().min(1).max(128),
  ventureId: z.string().min(1).max(128),
  name: z.string().min(2).max(120),
  slug: slugSchema,
  description: z.string().max(2000),
  status: z.enum(["active", "archived"]),
  createdBy: z.string().min(1).max(128),
  createdAt: z.string().datetime()
}).strict();

export type ProjectCreate = z.infer<typeof projectCreateSchema>;
export type ProjectRecord = z.infer<typeof projectRecordSchema>;

import { z } from "zod";
import { principalScopeSchema } from "./organization.js";
export const PROTOCOL_VERSION=1;
export const MAX_FRAME_BYTES=64*1024;
export const taskCreateSchema=z.object({title:z.string().trim().min(1).max(120),description:z.string().trim().max(2000).default(""),idempotencyKey:z.string().uuid(),scope:principalScopeSchema}).strict();
export const taskListSchema=z.object({limit:z.number().int().min(1).max(100).default(50),scope:principalScopeSchema}).strict();
export type Task={id:string;organizationId:string;ventureId:string;title:string;description:string;status:"queued";createdAt:string;updatedAt:string};
export const workspaceTaskCreateSchema=z.object({
  workspaceId:z.string().trim().min(1).max(128),
  title:z.string().trim().min(1).max(120),
  description:z.string().trim().max(2000).default(""),
  idempotencyKey:z.string().uuid()
}).strict();
export const workspaceTaskListSchema=z.object({
  workspaceId:z.string().trim().min(1).max(128),
  limit:z.number().int().min(1).max(100).default(50)
}).strict();
export const workspaceTaskUpdateSchema=z.object({
  workspaceId:z.string().trim().min(1).max(128),
  taskId:z.string().trim().min(1).max(128),
  title:z.string().trim().min(1).max(120),
  description:z.string().trim().max(2000).default("")
}).strict();
export const workspaceTaskStatusSchema=z.object({
  workspaceId:z.string().trim().min(1).max(128),
  taskId:z.string().trim().min(1).max(128),
  status:z.enum(["queued","completed","archived"])
}).strict();
export type WorkspaceTask={id:string;workspaceId:string;title:string;description:string;status:"queued"|"completed"|"archived";createdAt:string;updatedAt:string};
export type RuntimeRequest={version:number;requestId:string;operation:string;payload?:unknown};
export type RuntimeResponse<T=unknown>={version:number;requestId:string;ok:boolean;result?:T;error?:{code:string;message:string}};
export * from "./operations.js";
export * from "./agent-capabilities.js";
export * from "./procedures.js";
export * from "./policy.js";
export * from "./budgets.js";
export * from "./organization.js";

export * from "./identity.js";
export * from "./model-hub.js";
export * from "./nvidia-free-endpoints.js";
export * from "./conversations.js";

export * from "./knowledge.js";

export * from "./voice.js";
export * from "./agent-execution.js";

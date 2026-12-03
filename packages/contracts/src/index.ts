import { z } from "zod";
export const PROTOCOL_VERSION=1;
export const MAX_FRAME_BYTES=64*1024;
export const taskCreateSchema=z.object({title:z.string().trim().min(1).max(120),description:z.string().trim().max(2000).default(""),idempotencyKey:z.string().uuid()});
export const taskListSchema=z.object({limit:z.number().int().min(1).max(100).default(50)});
export type Task={id:string;organizationId:string;ventureId:string;title:string;description:string;status:"queued";createdAt:string;updatedAt:string};
export type RuntimeRequest={version:number;requestId:string;operation:string;payload?:unknown};
export type RuntimeResponse<T=unknown>={version:number;requestId:string;ok:boolean;result?:T;error?:{code:string;message:string}};

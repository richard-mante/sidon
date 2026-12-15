import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {randomUUID} from "node:crypto";
import Database from "better-sqlite3";
import {createConnection} from "node:net";
import {once} from "node:events";
import {afterEach,beforeEach,test} from "node:test";
import {MAX_FRAME_BYTES,type RuntimeResponse} from "@sidon/contracts";
import {getRuntimeToolAdapterRegistry,startRuntimeServer} from "./server.js";
let dir="",socketPath="",databasePath="",repositoryBrokerSocketPath="",capability="",repositoryBrokerCapability="",sessionToken="",server:Awaited<ReturnType<typeof startRuntimeServer>>|undefined;
async function start(){server=await startRuntimeServer({socketPath,databasePath,capability,repositoryBrokerSocketPath,repositoryBrokerCapability})}
async function requestWithSession(operation:string,payload?:unknown,secret=capability,token=sessionToken):Promise<RuntimeResponse>{const socket=createConnection(socketPath);await once(socket,"connect");socket.write(JSON.stringify({type:"hello",version:1,capability:secret,sessionToken:token||undefined})+"\n");let data="";const line=async()=>{while(!data.includes("\n")){const [chunk]=await once(socket,"data") as [Buffer];data+=chunk.toString()}const i=data.indexOf("\n"),value=data.slice(0,i);data=data.slice(i+1);return value};const hello=JSON.parse(await line()) as RuntimeResponse;if(!hello.ok){socket.destroy();return hello}socket.write(JSON.stringify({version:1,requestId:randomUUID(),operation,payload})+"\n");const response=JSON.parse(await line()) as RuntimeResponse;socket.destroy();return response}
async function requestWithoutSession(operation:string,payload?:unknown,secret=capability):Promise<RuntimeResponse>{return requestWithSession(operation,payload,secret,"")}
async function request(operation:string,payload?:unknown,secret=capability):Promise<RuntimeResponse>{return requestWithSession(operation,payload,secret,sessionToken)}
beforeEach(async()=>{dir=await mkdtemp(join(tmpdir(),"sidon-runtime-"));socketPath=join(dir,"runtime.sock");repositoryBrokerSocketPath=join(dir,"repository-broker.sock");databasePath=join(dir,"sidon.sqlite3");repositoryBrokerCapability="a".repeat(64);capability=randomUUID()+randomUUID();sessionToken="";await start();const bootstrap=await requestWithoutSession("auth.bootstrap",{displayName:"Local Founder",email:"founder@sidon.test",password:"Founder-Password-2026"});if(!bootstrap.ok)throw new Error(bootstrap.error?.message??"Founder test bootstrap failed");sessionToken=(bootstrap.result as {sessionToken:string}).sessionToken});
afterEach(async()=>{sessionToken="";if(server){await new Promise<void>(resolve=>server!.close(()=>resolve()));server=undefined}await rm(dir,{recursive:true,force:true})});
test("authenticates the native host and answers health checks",async()=>{const r=await request("health.get");assert.equal(r.ok,true);assert.equal((r.result as {status:string}).status,"ready")});
test("registers repository.read only in the internal runtime tool registry",()=>{const registry=getRuntimeToolAdapterRegistry(server!);assert.ok(registry);assert.deepEqual(registry!.list(),[{ref:"repository.read",version:"1.0.0",idempotency:"required"}])});
test("rejects an incorrect launch capability",async()=>{const r=await request("health.get",{},"incorrect-secret");assert.equal(r.ok,false);assert.equal(r.error?.code,"UNAUTHENTICATED")});
test("native-host repository authorization rejects missing invocation receipts",async()=>{const r=await requestWithoutSession("repository.read.authorize",{invocationId:randomUUID(),organizationId:"founder",ventureId:"sandbox",projectId:"project",rootId:"root",rootVersion:1,relativePath:"src/index.ts",maxBytes:1024});assert.equal(r.ok,false);assert.equal(r.error?.code,"REPOSITORY_INVOCATION_NOT_ACTIVE")});
test("native-host repository authorization rejects unknown payload fields",async()=>{const r=await requestWithoutSession("repository.read.authorize",{invocationId:randomUUID(),organizationId:"founder",ventureId:"sandbox",projectId:"project",rootId:"root",rootVersion:1,relativePath:"src/index.ts",maxBytes:1024,path:"/etc/passwd"});assert.equal(r.ok,false);assert.equal(r.error?.code,"VALIDATION_FAILED")});
test("creates tasks and makes retries idempotent",async()=>{const payload={title:"Build the runtime",description:"Phase 0",idempotencyKey:randomUUID(),scope:{organizationId:"founder",ventureId:"sandbox"}};const a=await request("tasks.create",payload),b=await request("tasks.create",payload);const first=a.result as {task:{id:string};replayed:boolean},second=b.result as {task:{id:string};replayed:boolean};assert.equal(a.ok,true);assert.equal(b.ok,true);assert.equal(first.task.id,second.task.id);assert.equal(first.replayed,false);assert.equal(second.replayed,true)});
test("rejects invalid task input",async()=>{const r=await request("tasks.create",{title:"",description:"",idempotencyKey:"invalid",scope:{organizationId:"founder",ventureId:"sandbox"}});assert.equal(r.ok,false);assert.equal(r.error?.code,"VALIDATION_FAILED")});
test("persists tasks across runtime server restarts",async()=>{const payload={title:"Survive a restart",description:"",idempotencyKey:randomUUID(),scope:{organizationId:"founder",ventureId:"sandbox"}};assert.equal((await request("tasks.create",payload)).ok,true);await new Promise<void>(resolve=>server!.close(()=>resolve()));server=undefined;await start();const result=await request("tasks.list",{limit:20,scope:{organizationId:"founder",ventureId:"sandbox"}});assert.ok((result.result as {tasks:Array<{title:string}>}).tasks.some(task=>task.title===payload.title))});

test("rejects idempotency-key reuse with different task data",async()=>{const key=randomUUID();const scope={organizationId:"founder",ventureId:"sandbox"};const first=await request("tasks.create",{title:"Original task",description:"",idempotencyKey:key,scope});const second=await request("tasks.create",{title:"Changed task",description:"",idempotencyKey:key,scope});assert.equal(first.ok,true);assert.equal(second.ok,false);assert.equal(second.error?.code,"IDEMPOTENCY_CONFLICT")});
test("task idempotency keys are isolated between workspaces",async()=>{
 const workspace=await request("workspaces.create",{
  name:"Idempotency Workspace",slug:"idempotency-workspace",
  initialVenture:{name:"Idempotency Venture",slug:"idempotency-venture"}
 });
 assert.equal(workspace.ok,true);
 const created=workspace.result as {organization:{id:string};venture:{id:string}};
 const idempotencyKey=randomUUID();
 const first=await request("tasks.create",{
  title:"Founder scoped task",description:"",idempotencyKey,
  scope:{organizationId:"founder",ventureId:"sandbox"}
 });
 const second=await request("tasks.create",{
  title:"Separate workspace task",description:"",idempotencyKey,
  scope:{organizationId:created.organization.id,ventureId:created.venture.id}
 });
 assert.equal(first.ok,true);
 assert.equal(second.ok,true);
 const firstTask=(first.result as {task:{id:string}}).task;
 const secondTask=(second.result as {task:{id:string}}).task;
 assert.notEqual(firstTask.id,secondTask.id);
});

test("applies task-list limits",async()=>{for(let i=0;i<3;i++)await request("tasks.create",{title:`Task ${i}`,description:"",idempotencyKey:randomUUID(),scope:{organizationId:"founder",ventureId:"sandbox"}});const result=await request("tasks.list",{limit:2,scope:{organizationId:"founder",ventureId:"sandbox"}});assert.equal((result.result as {tasks:unknown[]}).tasks.length,2)});
test("rejects unsupported protocol versions during authentication",async()=>{const socket=createConnection(socketPath);await once(socket,"connect");socket.write(JSON.stringify({type:"hello",version:999,capability})+"\n");let data="";while(!data.includes("\n")){const [chunk]=await once(socket,"data") as [Buffer];data+=chunk.toString()}const response=JSON.parse(data.slice(0,data.indexOf("\n"))) as RuntimeResponse;assert.equal(response.ok,false);assert.equal(response.error?.code,"UNAUTHENTICATED");socket.destroy()});

test("closes non-object handshake frames without terminating the runtime",async()=>{const socket=createConnection(socketPath);await once(socket,"connect");socket.write("null\n");await once(socket,"close");assert.equal((await request("health.get")).ok,true)});
test("closes non-object authenticated frames without terminating the runtime",async()=>{const socket=createConnection(socketPath);await once(socket,"connect");socket.write(JSON.stringify({type:"hello",version:1,capability})+"\n");await once(socket,"data");socket.write("null\n");await once(socket,"close");assert.equal((await request("health.get")).ok,true)});


test("rejects a previous launch capability after runtime restart",async()=>{
 const previousCapability=capability;
 await new Promise<void>(resolve=>server!.close(()=>resolve()));
 server=undefined;
 capability=randomUUID()+randomUUID();
 await start();
 const stale=await request("health.get",{},previousCapability);
 assert.equal(stale.ok,false);
 assert.equal(stale.error?.code,"UNAUTHENTICATED");
 assert.equal((await request("health.get")).ok,true);
});

test("closes connections that exceed the maximum protocol frame size",async()=>{
 const socket=createConnection(socketPath);
 await once(socket,"connect");
 const closed=once(socket,"close");
 socket.write("x".repeat(MAX_FRAME_BYTES+1));
 await closed;
 assert.equal((await request("health.get")).ok,true);
});

test("closes malformed JSON frames without terminating the runtime",async()=>{
 const socket=createConnection(socketPath);
 await once(socket,"connect");
 const closed=once(socket,"close");
 socket.write("{not-json\n");
 await closed;
 assert.equal((await request("health.get")).ok,true);
});


test("accepts multiple individually valid frames delivered in one socket chunk",async()=>{
 const socket=createConnection(socketPath);
 await once(socket,"connect");
 let buffer="";
 const readLine=async()=>{
  while(!buffer.includes("\n")){
   const [chunk]=await once(socket,"data") as [Buffer];
   buffer+=chunk.toString();
  }
  const index=buffer.indexOf("\n");
  const line=buffer.slice(0,index);
  buffer=buffer.slice(index+1);
  return line;
 };
 const helloFrame=JSON.stringify({type:"hello",version:1,capability});
 const requestFrame=JSON.stringify({version:1,requestId:randomUUID(),operation:"health.get",payload:{padding:"x".repeat(MAX_FRAME_BYTES-128)}});
 assert.ok(Buffer.byteLength(helloFrame,"utf8")<=MAX_FRAME_BYTES);
 assert.ok(Buffer.byteLength(requestFrame,"utf8")<=MAX_FRAME_BYTES);
 assert.ok(Buffer.byteLength(helloFrame,"utf8")+1+Buffer.byteLength(requestFrame,"utf8")>MAX_FRAME_BYTES);
 socket.write(helloFrame+"\n"+requestFrame+"\n");
 const handshake=JSON.parse(await readLine()) as RuntimeResponse;
 const health=JSON.parse(await readLine()) as RuntimeResponse;
 assert.equal(handshake.ok,true);
 assert.equal(health.ok,true);
 socket.destroy();
});

test("does not accept renderer-supplied organization or venture scope",async()=>{
 const r=await request("tasks.create",{title:"Attempted scope override",description:"",idempotencyKey:randomUUID(),organizationId:"another-org",ventureId:"another-venture"});
 assert.equal(r.ok,false);
 assert.equal(r.error?.code,"VALIDATION_FAILED");
});
test("does not accept renderer-supplied scope filters for task listing",async()=>{
 const r=await request("tasks.list",{limit:20,organizationId:"another-org",ventureId:"another-venture"});
 assert.equal(r.ok,false);
 assert.equal(r.error?.code,"VALIDATION_FAILED");
});

test("creates tasks only in an explicitly selected workspace scope",async()=>{
 const scope={organizationId:"founder",ventureId:"sandbox"};
 const r=await request("tasks.create",{title:"Explicit scope",description:"",idempotencyKey:randomUUID(),scope});
 assert.equal(r.ok,true);
 const task=(r.result as {task:{organizationId:string;ventureId:string}}).task;
 assert.equal(task.organizationId,scope.organizationId);
 assert.equal(task.ventureId,scope.ventureId);
});

test("creates organizations and ventures and enforces their selected task scope",async()=>{
 const orgResponse=await request("organizations.create",{name:"Portfolio Two",slug:"portfolio-two"});
 assert.equal(orgResponse.ok,true);
 const organization=(orgResponse.result as {organization:{id:string}}).organization;
 const ventureResponse=await request("ventures.create",{organizationId:organization.id,name:"Product Beta",slug:"product-beta"});
 assert.equal(ventureResponse.ok,true);
 const venture=(ventureResponse.result as {venture:{id:string}}).venture;
 const scope={organizationId:organization.id,ventureId:venture.id};
 const created=await request("tasks.create",{title:"Scoped task",description:"",idempotencyKey:randomUUID(),scope});
 assert.equal(created.ok,true);
 const task=(created.result as {task:{organizationId:string;ventureId:string}}).task;
 assert.equal(task.organizationId,scope.organizationId);
 assert.equal(task.ventureId,scope.ventureId);
 const listed=await request("tasks.list",{limit:20,scope});
 assert.equal((listed.result as {tasks:Array<unknown>}).tasks.length,1);
 const scopes=await request("scopes.list");
 assert.ok((scopes.result as {scopes:Array<{ventureId:string}>}).scopes.some(item=>item.ventureId===venture.id));
});
test("denies task reads and writes for a scope without membership",async()=>{
 const scope={organizationId:"not-owned",ventureId:"not-owned"};
 const write=await request("tasks.create",{title:"Forbidden",description:"",idempotencyKey:randomUUID(),scope});
 const read=await request("tasks.list",{limit:20,scope});
 assert.equal(write.ok,false);
 assert.equal(write.error?.code,"SCOPE_FORBIDDEN");
 assert.equal(read.ok,false);
 assert.equal(read.error?.code,"SCOPE_FORBIDDEN");
});
test("does not replay an idempotency key across different venture scopes",async()=>{
 const key=randomUUID();
 const first=await request("tasks.create",{title:"First scope",description:"",idempotencyKey:key,scope:{organizationId:"founder",ventureId:"sandbox"}});
 const orgResponse=await request("organizations.create",{name:"Portfolio Three",slug:"portfolio-three"});
 const organization=(orgResponse.result as {organization:{id:string}}).organization;
 const ventureResponse=await request("ventures.create",{organizationId:organization.id,name:"Product Gamma",slug:"product-gamma"});
 const venture=(ventureResponse.result as {venture:{id:string}}).venture;
 const second=await request("tasks.create",{title:"First scope",description:"",idempotencyKey:key,scope:{organizationId:organization.id,ventureId:venture.id}});
 assert.equal(first.ok,true);
 assert.equal(second.ok,false);
 assert.equal(second.error?.code,"IDEMPOTENCY_CONFLICT");
});

test("rejects caller-supplied membership event timestamps",async()=>{
 const r=await request("scope.membership.set",{actorId:"agent:test",organizationId:"founder",state:"granted",reason:"Test",occurredAt:"2000-01-01T00:00:00.000Z"});
 assert.equal(r.ok,false);
 assert.equal(r.error?.code,"VALIDATION_FAILED");
});

test("workspace owner transfer is a two-party runtime workflow",async()=>{
 const scope={organizationId:"founder",ventureId:"sandbox"};
 const password="Transfer-Recipient-Password-2026";
 const created=await request("identities.create",{
  displayName:"Transfer Recipient",
  email:"transfer-recipient@sidon.test",
  password,
  scope
 });
 assert.equal(created.ok,true);
 const identity=(created.result as {identity:{id:string}}).identity;
 const proposed=await request("workspace.owner-transfers.create",{
  targetActorId:identity.id,
  scope,
  expiresInHours:48
 });
 assert.equal(proposed.ok,true);
 const transfer=(proposed.result as {transfer:{id:string;status:string}}).transfer;
 assert.equal(transfer.status,"pending");
 const before=await request("workspace.access.get",{scope});
 assert.equal((before.result as {role:string}).role,"owner");

 const login=await requestWithoutSession("auth.login",{email:"transfer-recipient@sidon.test",password});
 assert.equal(login.ok,true);
 const recipientSession=(login.result as {sessionToken:string}).sessionToken;
 const listed=await requestWithSession("workspace.owner-transfers.list",{scope},capability,recipientSession);
 assert.equal(listed.ok,true);
 assert.ok((listed.result as {transfers:Array<{id:string}>}).transfers.some(item=>item.id===transfer.id));
 const accepted=await requestWithSession("workspace.owner-transfers.accept",{transferId:transfer.id},capability,recipientSession);
 assert.equal(accepted.ok,true);
 const recipientAccess=await requestWithSession("workspace.access.get",{scope},capability,recipientSession);
 assert.equal((recipientAccess.result as {role:string}).role,"owner");
 const previousOwnerAccess=await request("workspace.access.get",{scope});
 assert.equal((previousOwnerAccess.result as {role:string}).role,"administrator");
});

test("creates a workspace and its first venture atomically and returns readable scope labels",async()=>{
 const response=await request("workspaces.create",{name:"Portfolio Four",slug:"portfolio-four",initialVenture:{name:"Product Delta",slug:"product-delta"}});
 assert.equal(response.ok,true);
 const result=response.result as {organization:{id:string};venture:{id:string}};
 const scopeResponse=await request("scopes.list");
 const scopes=(scopeResponse.result as {scopes:Array<{organizationId:string;organizationName:string;ventureId:string;ventureName:string}>}).scopes;
 const scope=scopes.find(item=>item.ventureId===result.venture.id);
 assert.ok(scope);
 assert.equal(scope.organizationId,result.organization.id);
 assert.equal(scope.organizationName,"Portfolio Four");
 assert.equal(scope.ventureName,"Product Delta");
});

test("creates operations with host-derived actor identity and lists only the selected venture",async()=>{
 const created=await request("operations.create",{scope:{organizationId:"founder",ventureId:"sandbox"},objective:"Review the runtime architecture",category:"engineering",priority:"high",idempotencyKey:randomUUID()});
 assert.equal(created.ok,true);
 const operation=(created.result as {operation:{id:string;createdBy:string;status:string}}).operation;
 assert.equal(operation.createdBy,"founder:local");
 assert.equal(operation.status,"received");
 const listed=await request("operations.list",{scope:{organizationId:"founder",ventureId:"sandbox"},limit:20});
 assert.ok((listed.result as {operations:Array<{id:string}>}).operations.some(item=>item.id===operation.id));
 const denied=await request("operations.list",{scope:{organizationId:"unknown",ventureId:"unknown"},limit:20});
 assert.equal(denied.ok,false);
 assert.equal(denied.error?.code,"SCOPE_FORBIDDEN");
});
test("rejects caller-supplied operation actor and source claims",async()=>{
 const r=await request("operations.create",{scope:{organizationId:"founder",ventureId:"sandbox"},objective:"Attempt spoof",category:"engineering",requestedBy:"attacker",source:"system"});
 assert.equal(r.ok,false);
 assert.equal(r.error?.code,"VALIDATION_FAILED");
});
test("allows only safe manual operation transitions and records host actor history",async()=>{
 const created=await request("operations.create",{scope:{organizationId:"founder",ventureId:"sandbox"},objective:"Cancel me",category:"engineering"});
 const operation=(created.result as {operation:{id:string}}).operation;
 const cancelled=await request("operations.transition",{operationId:operation.id,expectedVersion:1,from:"received",to:"cancelled",reason:"Founder cancelled the request"});
 assert.equal(cancelled.ok,true);
 const updated=(cancelled.result as {operation:{status:string;version:number}}).operation;
 assert.equal(updated.status,"cancelled");
 assert.equal(updated.version,2);
 const history=await request("operations.history",{operationId:operation.id});
 const historyResult=history.result as {events:Array<{eventType:string;actorId:string}>;transitions:Array<{actorId:string;to:string}>};
 const transition=historyResult.transitions[0];
  assert.ok(transition);
 assert.ok(historyResult.events.some(event=>event.eventType==="operation.received"&&event.actorId==="founder:local"));
 assert.ok(historyResult.events.some(event=>event.eventType==="operation.transitioned"&&event.actorId==="founder:local"));
 assert.equal(transition.actorId,"founder:local");
 assert.equal(transition.to,"cancelled");
});
test("prevents direct classification and execution transitions from bypassing governed workflows",async()=>{
 const created=await request("operations.create",{scope:{organizationId:"founder",ventureId:"sandbox"},objective:"Do not bypass SOP",category:"engineering"});
 const operation=(created.result as {operation:{id:string}}).operation;
 const classified=await request("operations.transition",{operationId:operation.id,expectedVersion:1,from:"received",to:"classified",reason:"Attempt direct classification"});
 const running=await request("operations.transition",{operationId:operation.id,expectedVersion:1,from:"received",to:"running",reason:"Attempt direct execution"});
 assert.equal(classified.ok,false);
 assert.equal(classified.error?.code,"GOVERNED_TRANSITION_REQUIRED");
 assert.equal(running.ok,false);
 assert.equal(running.error?.code,"GOVERNED_TRANSITION_REQUIRED");
});
test("operation classification requires a published procedure and rejects caller timestamps",async()=>{
 const created=await request("operations.create",{scope:{organizationId:"founder",ventureId:"sandbox"},objective:"Classify with SOP",category:"engineering"});
 const operation=(created.result as {operation:{id:string}}).operation;
 const spoof=await request("operations.classify",{operationId:operation.id,expectedVersion:1,risk:"low",procedure:{procedureId:"missing",version:"1.0.0"},acceptanceCriteria:[{id:"check",description:"Check",verificationMethod:"automated",evidenceType:"test"}],actorId:"attacker",occurredAt:"2000-01-01T00:00:00.000Z",reason:"Classify"});
 assert.equal(spoof.ok,false);
 assert.equal(spoof.error?.code,"VALIDATION_FAILED");
 const missing=await request("operations.classify",{operationId:operation.id,expectedVersion:1,risk:"low",procedure:{procedureId:"missing",version:"1.0.0"},acceptanceCriteria:[{id:"check",description:"Check",verificationMethod:"automated",evidenceType:"test"}],reason:"Classify"});
 assert.equal(missing.ok,false);
 assert.equal(missing.error?.code,"PROCEDURE_VERSION_NOT_FOUND");
});

test("filters operations by registered project when a project scope is selected",async()=>{
 const oneProject=await request("projects.create",{scope:{organizationId:"founder",ventureId:"sandbox"},name:"Project One",slug:"project-one"});
 const twoProject=await request("projects.create",{scope:{organizationId:"founder",ventureId:"sandbox"},name:"Project Two",slug:"project-two"});
 assert.equal(oneProject.ok,true);
 assert.equal(twoProject.ok,true);
 const projectOne=(oneProject.result as {project:{id:string}}).project.id;
 const projectTwo=(twoProject.result as {project:{id:string}}).project.id;
 const one=await request("operations.create",{scope:{organizationId:"founder",ventureId:"sandbox",projectId:projectOne},objective:"Project one work",category:"engineering"});
 const two=await request("operations.create",{scope:{organizationId:"founder",ventureId:"sandbox",projectId:projectTwo},objective:"Project two work",category:"engineering"});
 const firstId=(one.result as {operation:{id:string}}).operation.id;
 const secondId=(two.result as {operation:{id:string}}).operation.id;
 const listed=await request("operations.list",{scope:{organizationId:"founder",ventureId:"sandbox",projectId:projectOne},limit:20});
 const ids=(listed.result as {operations:Array<{id:string}>}).operations.map(item=>item.id);
 assert.ok(ids.includes(firstId));
 assert.ok(!ids.includes(secondId));
});

test("rejects operations referencing missing or cross-venture projects",async()=>{
 const missing=await request("operations.create",{scope:{organizationId:"founder",ventureId:"sandbox",projectId:randomUUID()},objective:"Missing project work",category:"engineering"});
 assert.equal(missing.ok,false);
 assert.equal(missing.error?.code,"PROJECT_SCOPE_UNAVAILABLE");

 const workspace=await request("workspaces.create",{
  name:"Foreign Project Workspace",
  slug:"foreign-project-workspace",
  initialVenture:{name:"Foreign Project Venture",slug:"foreign-project-venture"}
 });
 assert.equal(workspace.ok,true);
 const created=workspace.result as {organization:{id:string};venture:{id:string}};
 const foreign=await request("projects.create",{
  scope:{organizationId:created.organization.id,ventureId:created.venture.id},
  name:"Foreign Project",
  slug:"foreign-project"
 });
 assert.equal(foreign.ok,true);
 const foreignProjectId=(foreign.result as {project:{id:string}}).project.id;
 const crossScope=await request("operations.create",{
  scope:{organizationId:"founder",ventureId:"sandbox",projectId:foreignProjectId},
  objective:"Cross-venture project work",
  category:"engineering"
 });
 assert.equal(crossScope.ok,false);
 assert.equal(crossScope.error?.code,"PROJECT_SCOPE_UNAVAILABLE");
});

test("isolates operations across independent workspaces and ventures",async()=>{
 const workspaceResponse=await request("workspaces.create",{name:"Operations Workspace",slug:"operations-workspace",initialVenture:{name:"Operations Product",slug:"operations-product"}});
 assert.equal(workspaceResponse.ok,true);
 const workspace=workspaceResponse.result as {organization:{id:string};venture:{id:string}};
 const created=await request("operations.create",{scope:{organizationId:workspace.organization.id,ventureId:workspace.venture.id},objective:"Private venture operation",category:"engineering"});
 assert.equal(created.ok,true);
 const operation=(created.result as {operation:{id:string}}).operation;
 const founderList=await request("operations.list",{scope:{organizationId:"founder",ventureId:"sandbox"},limit:50});
 const otherList=await request("operations.list",{scope:{organizationId:workspace.organization.id,ventureId:workspace.venture.id},limit:50});
 assert.ok(!(founderList.result as {operations:Array<{id:string}>}).operations.some(item=>item.id===operation.id));
 assert.ok((otherList.result as {operations:Array<{id:string}>}).operations.some(item=>item.id===operation.id));
});

test("rejects caller-supplied operation transition actor and timestamp",async()=>{
 const created=await request("operations.create",{scope:{organizationId:"founder",ventureId:"sandbox"},objective:"Protect transition actor",category:"engineering"});
 const operation=(created.result as {operation:{id:string}}).operation;
 const r=await request("operations.transition",{operationId:operation.id,expectedVersion:1,from:"received",to:"cancelled",actorId:"attacker",occurredAt:"2000-01-01T00:00:00.000Z",reason:"Spoof attempt"});
 assert.equal(r.ok,false);
 assert.equal(r.error?.code,"VALIDATION_FAILED");
});

const procedureDraftInput = {
  id: "engineering.general-work",
  version: "1.0.0",
  title: "General engineering work",
  domain: "engineering",
  ownerRole: "operations-manager",
  trigger: "An engineering operation has been accepted for assessment.",
  purpose: "Provide a repeatable, auditable method for completing engineering work safely.",
  scope: "Engineering work within the founder workspace.",
  exclusions: [],
  applicableRiskClasses: ["low", "moderate"],
  requiredInputContracts: ["operation.request.v1"],
  preconditions: ["Operation is classified and has an approved objective."],
  steps: [{
    id: "assess-and-execute",
    order: 1,
    title: "Assess and complete the work",
    instructions: "Describe the exact work, verify prerequisites, execute only authorized actions, and capture evidence.",
    responsibleRole: "engineering-specialist",
    requiredSkillRefs: [],
    toolRefs: [],
    permissionRefs: [],
    outputContracts: [],
    evidenceRequired: ["completion-evidence"]
  }],
  acceptanceCriteria: [{
    id: "outcome-verified",
    description: "The requested outcome meets the approved scope and is independently verified.",
    mandatory: true,
    verificationMethod: "human",
    evidenceType: "verification-report"
  }],
  exceptionRules: ["Stop and escalate when authorization is missing."],
  recoveryPlan: "Stop further actions, preserve logs, record the failure, and return the operation for reassessment.",
  evaluationSuiteRef: "evals.engineering.general-work.v1"
};

test("creates immutable procedure drafts with host-derived authorship and content digests",async()=>{
 const scope={organizationId:"founder",ventureId:"sandbox"};
 const created=await request("procedures.create",{scope,definition:procedureDraftInput});
 assert.equal(created.ok,true);
 const procedure=created.result as {definition:{id:string;createdBy:string;contentDigest:string};currentLifecycle:string};
 assert.equal(procedure.currentLifecycle,"draft");
 assert.equal(procedure.definition.createdBy,"founder:local");
 assert.match(procedure.definition.contentDigest,/^[a-f0-9]{64}$/);
 const listed=await request("procedures.list",{scope,limit:20});
 assert.ok((listed.result as {procedures:Array<{definition:{id:string}} >}).procedures.some(item=>item.definition.id===procedure.definition.id));
 const fetched=await request("procedures.get",{scope,procedureId:procedure.definition.id,version:"1.0.0"});
 assert.equal(fetched.ok,true);
 const history=await request("procedures.history",{scope,procedureId:procedure.definition.id,version:"1.0.0"});
 const events=(history.result as {lifecycleEvents:Array<{toStatus:string;actorId:string}>}).lifecycleEvents;
 assert.equal(events[0]?.toStatus,"draft");
 assert.equal(events[0]?.actorId,"founder:local");
});
test("procedure commands reject caller-supplied authorship, review identity and timestamps",async()=>{
 const scope={organizationId:"founder",ventureId:"sandbox"};
 const spoofedDefinition={...procedureDraftInput,lifecycle:"published",createdBy:"attacker",createdAt:"2000-01-01T00:00:00.000Z",contentDigest:"a".repeat(64)};
 const create=await request("procedures.create",{scope,definition:spoofedDefinition});
 assert.equal(create.ok,false);
 assert.equal(create.error?.code,"VALIDATION_FAILED");
 const created=await request("procedures.create",{scope,definition:{...procedureDraftInput,id:"engineering.review-guard"}});
 const procedure=created.result as {definition:{id:string}};
 const review=await request("procedures.review",{scope,procedureId:procedure.definition.id,version:"1.0.0",decision:"approved",checklistPassed:true,securityReviewPassed:true,reportRef:"artifact://self-review",findings:[],reviewerId:"attacker",reviewedAt:"2000-01-01T00:00:00.000Z"});
 assert.equal(review.ok,false);
 assert.equal(review.error?.code,"VALIDATION_FAILED");
});
test("authors cannot self-review or skip review before approval and publication",async()=>{
 const scope={organizationId:"founder",ventureId:"sandbox"};
 const created=await request("procedures.create",{scope,definition:{...procedureDraftInput,id:"engineering.separation-of-duties"}});
 const procedure=created.result as {definition:{id:string}};
 const review=await request("procedures.review",{scope,procedureId:procedure.definition.id,version:"1.0.0",decision:"approved",checklistPassed:true,securityReviewPassed:true,reportRef:"artifact://review",findings:[]});
 assert.equal(review.ok,false);
 assert.equal(review.error?.code,"INDEPENDENT_REVIEW_REQUIRED");
 const approve=await request("procedures.transition",{scope,procedureId:procedure.definition.id,version:"1.0.0",target:"approved",reason:"Attempt self-approval"});
 assert.equal(approve.ok,false);
 assert.equal(approve.error?.code,"SEPARATION_OF_DUTIES_REQUIRED");
 const publish=await request("procedures.transition",{scope,procedureId:procedure.definition.id,version:"1.0.0",target:"published",reason:"Attempt to publish draft"});
 assert.equal(publish.ok,false);
 assert.equal(publish.error?.code,"PUBLICATION_APPROVAL_REQUIRED");
});

test("procedure lifecycle commands reject caller-supplied actor and timestamp claims",async()=>{
 const scope={organizationId:"founder",ventureId:"sandbox"};
 const created=await request("procedures.create",{scope,definition:{...procedureDraftInput,id:"engineering.lifecycle-identity"}});
 const procedure=created.result as {definition:{id:string}};
 const transition=await request("procedures.transition",{scope,procedureId:procedure.definition.id,version:"1.0.0",target:"rejected",reason:"Spoof attempt",actorId:"attacker",occurredAt:"2000-01-01T00:00:00.000Z",guards:{humanApproval:true}});
 assert.equal(transition.ok,false);
 assert.equal(transition.error?.code,"VALIDATION_FAILED");
});


test("requires an authenticated account for founder operations after native-host handshake",async()=>{
 const status=await requestWithoutSession("auth.status");
 assert.equal(status.ok,true);
 assert.equal((status.result as {bootstrapRequired:boolean}).bootstrapRequired,false);
 const denied=await requestWithoutSession("tasks.list",{limit:10});
 assert.equal(denied.ok,false);
 assert.equal(denied.error?.code,"AUTHENTICATION_REQUIRED");
 const secondBootstrap=await requestWithoutSession("auth.bootstrap",{displayName:"Second Founder",email:"second@sidon.test",password:"Second-Founder-Password"});
 assert.equal(secondBootstrap.ok,false);
 assert.equal(secondBootstrap.error?.code,"BOOTSTRAP_ALREADY_COMPLETED");
});

test("provisions a human reviewer identity and binds subsequent requests to its session",async()=>{
 const created=await request("identities.create",{
  displayName:"Independent Reviewer",email:"reviewer@sidon.test",password:"Reviewer-Password-2026",
  scope:{organizationId:"founder",ventureId:"sandbox"}
 });
 assert.equal(created.ok,true);
 const identity=(created.result as {identity:{id:string;actorType:string}}).identity;
 assert.match(identity.id,/^human:/);
 assert.equal(identity.actorType,"human");
 await request("auth.logout");
 sessionToken="";
 const login=await requestWithoutSession("auth.login",{email:"REVIEWER@SIDON.TEST",password:"Reviewer-Password-2026"});
 assert.equal(login.ok,true);
 sessionToken=(login.result as {sessionToken:string}).sessionToken;
 const me=await request("auth.me");
 assert.equal((me.result as {identity:{id:string}}).identity.id,identity.id);
 const humanOperation=await request("operations.create",{scope:{organizationId:"founder",ventureId:"sandbox"},objective:"Human-initiated operation",category:"engineering"});
 assert.equal(humanOperation.ok,true);
 assert.equal((humanOperation.result as {operation:{createdBy:string}}).operation.createdBy,identity.id);
 const visibleScopes=await request("scopes.list");
 assert.deepEqual((visibleScopes.result as {scopes:Array<{organizationId:string;ventureId:string}>}).scopes.map(scope=>[scope.organizationId,scope.ventureId]),[["founder","sandbox"]]);
 const denied=await request("identities.list");
 assert.equal(denied.ok,false);
 assert.equal(denied.error?.code,"IDENTITY_ADMIN_UNAUTHORIZED");
 const personalWorkspace=await request("workspaces.create",{
  name:"Human Personal Workspace",
  slug:"human-personal-workspace",
  initialVenture:{name:"Personal Project",slug:"personal-project"}
 });
 assert.equal(personalWorkspace.ok,true);
 const createdWorkspace=personalWorkspace.result as {organization:{id:string};venture:{id:string}};
 const updatedScopes=await request("scopes.list");
 const humanScopes=(updatedScopes.result as {scopes:Array<{organizationId:string;ventureId:string}>}).scopes;
 assert.ok(humanScopes.some(scope=>scope.organizationId===createdWorkspace.organization.id&&scope.ventureId===createdWorkspace.venture.id));
 assert.ok(humanScopes.some(scope=>scope.organizationId==="founder"&&scope.ventureId==="sandbox"));
 const founderOnlyAdmin=await request("organizations.create",{name:"Human Admin Attempt",slug:"human-admin-attempt"});
 assert.equal(founderOnlyAdmin.ok,false);
 assert.equal(founderOnlyAdmin.error?.code,"ORGANIZATION_ADMIN_UNAUTHORIZED");
});

test("separate authenticated humans can review and approve a procedure without actor spoofing",async()=>{
 const scope={organizationId:"founder",ventureId:"sandbox"};
 const draft=await request("procedures.create",{scope,definition:{...procedureDraftInput,id:"engineering.multi-principal-review"}});
 assert.equal(draft.ok,true);
 const reviewer=await request("identities.create",{
  displayName:"SOP Reviewer",email:"sop-reviewer@sidon.test",password:"SOP-Reviewer-Password-2026",scope
 });
 const approver=await request("identities.create",{
  displayName:"SOP Approver",email:"sop-approver@sidon.test",password:"SOP-Approver-Password-2026",scope
 });
 assert.equal(reviewer.ok,true);
 assert.equal(approver.ok,true);

 await request("auth.logout");
 sessionToken="";
 const reviewerLogin=await requestWithoutSession("auth.login",{email:"sop-reviewer@sidon.test",password:"SOP-Reviewer-Password-2026"});
 assert.equal(reviewerLogin.ok,true);
 sessionToken=(reviewerLogin.result as {sessionToken:string}).sessionToken;
 const review=await request("procedures.review",{
  scope,procedureId:"engineering.multi-principal-review",version:"1.0.0",decision:"approved",
  checklistPassed:true,securityReviewPassed:true,reportRef:"artifact://independent-review",findings:[]
 });
 assert.equal(review.ok,true);
 const reviewed=await request("procedures.transition",{
  scope,procedureId:"engineering.multi-principal-review",version:"1.0.0",target:"reviewed",reason:"Independent review completed"
 });
 assert.equal(reviewed.ok,true);
 const selfApproval=await request("procedures.transition",{
  scope,procedureId:"engineering.multi-principal-review",version:"1.0.0",target:"approved",reason:"Reviewer cannot approve own review"
 });
 assert.equal(selfApproval.ok,false);
 assert.equal(selfApproval.error?.code,"SEPARATION_OF_DUTIES_REQUIRED");

 await request("auth.logout");
 sessionToken="";
 const approverLogin=await requestWithoutSession("auth.login",{email:"sop-approver@sidon.test",password:"SOP-Approver-Password-2026"});
 assert.equal(approverLogin.ok,true);
 sessionToken=(approverLogin.result as {sessionToken:string}).sessionToken;
 const approved=await request("procedures.transition",{
  scope,procedureId:"engineering.multi-principal-review",version:"1.0.0",target:"approved",reason:"Separate approver accepted review"
 });
 assert.equal(approved.ok,true);
 const publication=await request("procedures.transition",{
  scope,procedureId:"engineering.multi-principal-review",version:"1.0.0",target:"published",reason:"Publication without trusted approval"
 });
 assert.equal(publication.ok,false);
 assert.equal(publication.error?.code,"PUBLICATION_APPROVAL_REQUIRED");
});

test("logout revokes the session capability for subsequent IPC connections",async()=>{
 const staleToken=sessionToken;
 const logout=await request("auth.logout");
 assert.equal(logout.ok,true);
 sessionToken="";
 const stale=await requestWithSession("tasks.list",{limit:10},capability,staleToken);
 assert.equal(stale.ok,false);
 assert.equal(stale.error?.code,"SESSION_INVALID");
});


test("only workspace owners can assign roles and guests remain read-only",async()=>{
 const first=await request("identities.create",{
  displayName:"Role Manager Test",email:"role-manager@sidon.test",password:"Role-Manager-Password-2026",
  scope:{organizationId:"founder",ventureId:"sandbox"}
 });
 const second=await request("identities.create",{
  displayName:"Guest Test",email:"guest@sidon.test",password:"Guest-Password-2026",
  scope:{organizationId:"founder",ventureId:"sandbox"}
 });
 assert.equal(first.ok,true);
 assert.equal(second.ok,true);
 const firstId=(first.result as {identity:{id:string}}).identity.id;
 const secondId=(second.result as {identity:{id:string}}).identity.id;
 const memberLogin=await requestWithoutSession("auth.login",{email:"role-manager@sidon.test",password:"Role-Manager-Password-2026"});
 assert.equal(memberLogin.ok,true);
 const memberToken=(memberLogin.result as {sessionToken:string}).sessionToken;
 const forbidden=await requestWithSession("workspace.role.set",{
  actorId:secondId,scope:{organizationId:"founder",ventureId:"sandbox"},role:"administrator",reason:"Attempted escalation"
 },capability,memberToken);
 assert.equal(forbidden.ok,false);
 assert.equal(forbidden.error?.code,"WORKSPACE_PERMISSION_DENIED");

 const selfChange=await request("workspace.role.set",{
  actorId:"founder:local",scope:{organizationId:"founder",ventureId:"sandbox"},role:"member",reason:"Self downgrade"
 });
 assert.equal(selfChange.ok,false);
 assert.equal(selfChange.error?.code,"SELF_ROLE_CHANGE_FORBIDDEN");

 const assigned=await request("workspace.role.set",{
  actorId:secondId,scope:{organizationId:"founder",ventureId:"sandbox"},role:"guest",reason:"Read-only guest access"
 });
 assert.equal(assigned.ok,true);
 assert.equal((assigned.result as {role:string}).role,"guest");
 const ownerPromotion=await request("workspace.role.set",{
  actorId:secondId,scope:{organizationId:"founder",ventureId:"sandbox"},role:"owner",reason:"Owner transfer must use its dedicated workflow"
 });
 assert.equal(ownerPromotion.ok,false);
 assert.equal(ownerPromotion.error?.code,"VALIDATION_FAILED");

 const guestLogin=await requestWithoutSession("auth.login",{email:"guest@sidon.test",password:"Guest-Password-2026"});
 assert.equal(guestLogin.ok,true);
 const guestToken=(guestLogin.result as {sessionToken:string}).sessionToken;
 const guestScopes=await requestWithSession("scopes.list",{},capability,guestToken);
 assert.equal(guestScopes.ok,true);
 assert.ok((guestScopes.result as {scopes:Array<{organizationId:string}>}).scopes.some(scope=>scope.organizationId==="founder"));
 const access=await requestWithSession("workspace.access.get",{scope:{organizationId:"founder",ventureId:"sandbox"}},capability,guestToken);
 assert.equal(access.ok,true);
 assert.equal((access.result as {role:string}).role,"guest");
 assert.ok((access.result as {permissions:string[]}).permissions.includes("task.read"));
 assert.equal((access.result as {permissions:string[]}).permissions.includes("workspace.members.manage"),false);
 const read=await requestWithSession("tasks.list",{limit:10,scope:{organizationId:"founder",ventureId:"sandbox"}},capability,guestToken);
 assert.equal(read.ok,true);
 const write=await requestWithSession("tasks.create",{
  title:"Guest cannot write",description:"",idempotencyKey:randomUUID(),
  scope:{organizationId:"founder",ventureId:"sandbox"}
 },capability,guestToken);
 assert.equal(write.ok,false);
 assert.equal(write.error?.code,"WORKSPACE_PERMISSION_DENIED");
});

test("workspace member permissions allow ordinary work but deny agent administration",async()=>{
 const created=await request("identities.create",{
  displayName:"Workspace Member",email:"member@sidon.test",password:"Member-Password-2026",
  scope:{organizationId:"founder",ventureId:"sandbox"}
 });
 assert.equal(created.ok,true);
 const login=await requestWithoutSession("auth.login",{email:"member@sidon.test",password:"Member-Password-2026"});
 assert.equal(login.ok,true);
 const token=(login.result as {sessionToken:string}).sessionToken;
 const scope={organizationId:"founder",ventureId:"sandbox"};
 const task=await requestWithSession("tasks.create",{
  title:"Member task",description:"",idempotencyKey:randomUUID(),scope
 },capability,token);
 assert.equal(task.ok,true);
 const agent=await requestWithSession("agents.create",{
  scope,agentId:"agent:member:blocked",name:"Unauthorized Agent",role:"researcher",
  learningObjectives:["Do not create without permission"],budgetPolicyRef:"budget:default"
 },capability,token);
 assert.equal(agent.ok,false);
 assert.equal(agent.error?.code,"WORKSPACE_PERMISSION_DENIED");
});

test("workspace owners can create ventures while ordinary members cannot",async()=>{
 const identity=await request("identities.create",{
  displayName:"Future Workspace Owner",email:"venture-owner@sidon.test",password:"Venture-Owner-Password-2026",
  scope:{organizationId:"founder",ventureId:"sandbox"}
 });
 assert.equal(identity.ok,true);
 const login=await requestWithoutSession("auth.login",{email:"venture-owner@sidon.test",password:"Venture-Owner-Password-2026"});
 assert.equal(login.ok,true);
 const token=(login.result as {sessionToken:string}).sessionToken;
 const workspaceMembership=await request("scope.membership.set",{
  actorId:(identity.result as {identity:{id:string}}).identity.id,
  organizationId:"founder",state:"granted",reason:"Grant workspace-level membership for role test"
 });
 assert.equal(workspaceMembership.ok,true);
 const denied=await requestWithSession("ventures.create",{
  organizationId:"founder",name:"Unauthorized Venture",slug:"unauthorized-venture"
 },capability,token);
 assert.equal(denied.ok,false);
 assert.equal(denied.error?.code,"WORKSPACE_PERMISSION_DENIED");

 const workspace=await requestWithSession("workspaces.create",{
  name:"Human Owned Workspace",slug:"human-owned-workspace",
  initialVenture:{name:"Initial Project",slug:"initial-project"}
 },capability,token);
 assert.equal(workspace.ok,true);
 const created=workspace.result as {organization:{id:string}};
 const venture=await requestWithSession("ventures.create",{
  organizationId:created.organization.id,name:"Second Project",slug:"second-project"
 },capability,token);
 assert.equal(venture.ok,true);
});

test("personal workspace owner can configure agents in their own workspace",async()=>{
 const created=await request("workspaces.create",{
  name:"Owner Workspace",slug:"owner-workspace",
  initialVenture:{name:"Owner Project",slug:"owner-project"}
 });
 assert.equal(created.ok,true);
 const workspace=(created.result as {organization:{id:string};venture:{id:string}}).organization;
 const venture=(created.result as {venture:{id:string}}).venture;
 const agent=await request("agents.create",{
  scope:{organizationId:workspace.id,ventureId:venture.id},
  agentId:"agent:owner:research",name:"Workspace Researcher",role:"researcher",
  learningObjectives:["Research within the owner workspace"],budgetPolicyRef:"budget:default"
 });
 assert.equal(agent.ok,true);
});

test("creates and reads a persisted agent profile only within its authorized venture",async()=>{
 const created=await request("agents.create",{
  scope:{organizationId:"founder",ventureId:"sandbox"},
  agentId:"agent:research:market",
  name:"Market Research Analyst",
  role:"market-research-specialist",
  learningObjectives:["Produce evidence-backed market research"],
  budgetPolicyRef:"budget:default"
 });
 assert.equal(created.ok,true);
 const result=created.result as {agent:{profile:{agentId:string;name:string;profileVersion:number;createdBy:string;scope:{ventureIds:string[]}};currentLifecycle:string}};
 assert.equal(result.agent.profile.agentId,"agent:research:market");
 assert.equal(result.agent.profile.profileVersion,1);
 assert.equal(result.agent.profile.createdBy,"founder:local");
 assert.deepEqual(result.agent.profile.scope.ventureIds,["sandbox"]);
 assert.equal(result.agent.currentLifecycle,"proposed");

 const listed=await request("agents.list",{scope:{organizationId:"founder",ventureId:"sandbox"},limit:20});
 const agents=(listed.result as {agents:Array<{profile:{agentId:string};currentLifecycle:string}>}).agents;
 assert.ok(agents.some(agent=>agent.profile.agentId==="agent:research:market"&&agent.currentLifecycle==="proposed"));

 const fetched=await request("agents.get",{scope:{organizationId:"founder",ventureId:"sandbox"},agentId:"agent:research:market"});
 assert.equal(fetched.ok,true);
 assert.equal((fetched.result as {agent:{profile:{name:string}}}).agent.profile.name,"Market Research Analyst");
});

test("only a founder can issue repository permission grants to an agent", async () => {
 const projectResponse=await request("projects.create",{
  scope:{organizationId:"founder",ventureId:"sandbox"},
  name:"Grant Security Project",slug:"grant-security-project",description:"Permission grant issuer test"
 });
 assert.equal(projectResponse.ok,true);
 const projectId=(projectResponse.result as {project:{id:string}}).project.id;
 const identity=await request("identities.create",{
  displayName:"Workspace Administrator",
  email:"workspace-admin@sidon.test",
  password:"Workspace-Admin-Password-2026",
  scope:{organizationId:"founder",ventureId:"sandbox"}
 });
 assert.equal(identity.ok,true);
 const identityId=(identity.result as {identity:{id:string}}).identity.id;
 const role=await request("workspace.role.set",{
  actorId:identityId,
  scope:{organizationId:"founder",ventureId:"sandbox"},
  role:"administrator",
  reason:"Grant scoped agent administration for authorization test"
 });
 assert.equal(role.ok,true);
 const login=await requestWithoutSession("auth.login",{
  email:"workspace-admin@sidon.test",
  password:"Workspace-Admin-Password-2026"
 });
 assert.equal(login.ok,true);
 const token=(login.result as {sessionToken:string}).sessionToken;
 const founderCreated=await request("agents.create",{
  scope:{organizationId:"founder",ventureId:"sandbox",projectIds:[projectId]},
  agentId:"agent:founder:protected",name:"Founder Protected Agent",role:"researcher",
  toolRefs:["repository.inventory","repository.read"],enableRepositoryRead:true
 });
 assert.equal(founderCreated.ok,true);
 const founderProfile=(founderCreated.result as {agent:{profile:{permissionGrantRefs:string[]}}}).agent.profile;
 const attempted=await requestWithSession("agents.repository-grants.revoke",{
  scope:{organizationId:"founder",ventureId:"sandbox"},
  agentId:"agent:founder:protected",projectId,
  grantId:founderProfile.permissionGrantRefs[0],version:1,
  reason:"Administrator should not revoke founder grants."
 },capability,token);
 assert.equal(attempted.ok,false);
 assert.equal(attempted.error?.code,"ORGANIZATION_ADMIN_UNAUTHORIZED");
 const createAttempt=await requestWithSession("agents.create",{
  scope:{organizationId:"founder",ventureId:"sandbox",projectIds:[projectId]},
  agentId:"agent:admin:repository",
  name:"Administrator Repository Agent",
  role:"repository-researcher",
  toolRefs:["repository.inventory","repository.read"],
  enableRepositoryRead:true
 },capability,token);
 assert.equal(createAttempt.ok,false);
 assert.equal(createAttempt.error?.code,"GRANT_ISSUER_UNAUTHORIZED");
});

test("agent profiles accept only active project scopes within their venture", async () => {
 const scope={organizationId:"founder",ventureId:"sandbox"};
 const createdProject=await request("projects.create",{
  scope,name:"Research Workspace",slug:"research-workspace",description:"Project-scoped agent research"
 });
 assert.equal(createdProject.ok,true);
 const projectId=(createdProject.result as {project:{id:string}}).project.id;
 const createdAgent=await request("agents.create",{
  scope:{...scope,projectIds:[projectId]},
  agentId:"agent:project:research",
  name:"Project Researcher",
  role:"repository-researcher",
  toolRefs:["repository.inventory","repository.read"],
  enableRepositoryRead:true,
  learningObjectives:["Inspect only explicitly assigned project repositories"]
 });
 assert.equal(createdAgent.ok,true);
 const profile=(createdAgent.result as {agent:{profile:{scope:{projectIds:string[]};toolRefs:string[];permissionGrantRefs:string[]}}}).agent.profile;
 assert.deepEqual(profile.scope.projectIds,[projectId]);
 assert.deepEqual(profile.toolRefs,["repository.inventory","repository.read"]);
 assert.equal(profile.permissionGrantRefs.length,1);
 const inspectionDb=new Database(databasePath);
 try {
  const rows=inspectionDb.prepare("SELECT grant_json FROM permission_grants WHERE organization_id=? AND venture_id=?").all(scope.organizationId,scope.ventureId) as Array<{grant_json:string}>;
  const grants=rows.map(row=>JSON.parse(row.grant_json) as {id:string;scope:{projectId?:string};subjectId:string;toolRefs:string[];environments:string[];requiresApproval:boolean});
  const repositoryGrant=grants.find(grant=>grant.id===profile.permissionGrantRefs[0]);
  assert.ok(repositoryGrant);
  assert.equal(repositoryGrant?.scope.projectId,projectId);
  assert.equal(repositoryGrant?.subjectId,"agent:project:research");
  assert.deepEqual(repositoryGrant?.toolRefs,["repository.inventory","repository.read"]);
  assert.deepEqual(repositoryGrant?.environments,["local"]);
  assert.equal(repositoryGrant?.requiresApproval,false);
 } finally {
  inspectionDb.close();
 }

 const otherWorkspace=await request("workspaces.create",{
  name:"Foreign Project Scope",
  slug:"foreign-project-scope",
  initialVenture:{name:"Foreign Venture",slug:"foreign-venture"}
 });
 const other=(otherWorkspace.result as {organization:{id:string};venture:{id:string}});
 const foreignProject=await request("projects.create",{
  scope:{organizationId:other.organization.id,ventureId:other.venture.id},
  name:"Foreign Project",slug:"foreign-project",description:"Must not cross scopes"
 });
 assert.equal(foreignProject.ok,true);
 const foreignProjectId=(foreignProject.result as {project:{id:string}}).project.id;
 const missingProjectScope=await request("agents.create",{
  scope,agentId:"agent:project:missing-scope",name:"Missing Scope Agent",role:"repository-researcher",
  enableRepositoryRead:true
 });
 assert.equal(missingProjectScope.ok,false);
 assert.equal(missingProjectScope.error?.code,"PROJECT_SCOPE_REQUIRED");
 const rejected=await request("agents.create",{
  scope:{...scope,projectIds:[foreignProjectId]},
  agentId:"agent:project:foreign",
  name:"Foreign Scope Agent",
  role:"repository-researcher"
 });
 assert.equal(rejected.ok,false);
 assert.equal(rejected.error?.code,"PROJECT_SCOPE_NOT_ACTIVE");
});

test("prevents duplicate initial agent profiles and rejects cross-venture agent reads",async()=>{
 const payload={
  scope:{organizationId:"founder",ventureId:"sandbox"},
  agentId:"agent:engineering:backend",
  name:"Backend Engineer",
  role:"backend-engineer",
  budgetPolicyRef:"budget:default"
 };
 assert.equal((await request("agents.create",payload)).ok,true);
 const duplicate=await request("agents.create",payload);
 assert.equal(duplicate.ok,false);
 assert.equal(duplicate.error?.code,"AGENT_PROFILE_EXISTS");

 const workspace=await request("workspaces.create",{
  name:"Isolated Agent Workspace",
  slug:"isolated-agent-workspace",
  initialVenture:{name:"Isolated Product",slug:"isolated-product"}
 });
 const other=workspace.result as {organization:{id:string};venture:{id:string}};
 const denied=await request("agents.get",{
  scope:{organizationId:other.organization.id,ventureId:other.venture.id},
  agentId:"agent:engineering:backend"
 });
 assert.equal(denied.ok,false);
 assert.equal(denied.error?.code,"AGENT_NOT_FOUND");
});

test("rejects agent creation outside a scope the founder can access",async()=>{
 const response=await request("agents.create",{
  scope:{organizationId:"unknown-org",ventureId:"unknown-venture"},
  agentId:"agent:unauthorized",
  name:"Unauthorized Agent",
  role:"research-specialist",
  budgetPolicyRef:"budget:default"
 });
 assert.equal(response.ok,false);
 assert.equal(response.error?.code,"SCOPE_FORBIDDEN");
});

test("Ollama discovery is authenticated and rejects caller-supplied endpoints", async () => {
  const unauthenticated = await requestWithoutSession("models.ollama.list", {});
  assert.equal(unauthenticated.ok, false);
  assert.equal(unauthenticated.error?.code, "AUTHENTICATION_REQUIRED");

  const injectedEndpoint = await request("models.ollama.list", { baseUrl: "http://169.254.169.254" });
  assert.equal(injectedEndpoint.ok, false);
  assert.equal(injectedEndpoint.error?.code, "VALIDATION_FAILED");
});


test("creates scoped conversations and persists founder messages", async () => {
  const scope = { organizationId: "founder", ventureId: "sandbox" };
  const createPayload = { scope, target: { type: "central" }, title: "Founder conversation", idempotencyKey: randomUUID() };
  const created = await request("conversations.create", createPayload);
  assert.equal(created.ok, true);
  const conversation = (created.result as { conversation: { id: string; scope: typeof scope; target: { type: string }; messageCount: number } }).conversation;
  assert.deepEqual(conversation.scope, scope);
  assert.equal(conversation.target.type, "central");
  assert.equal(conversation.messageCount, 0);

  const messagePayload = { conversationId: conversation.id, content: "Help me plan the next SIDON milestone.", idempotencyKey: randomUUID() };
  const first = await request("conversations.messages.create", messagePayload);
  const replay = await request("conversations.messages.create", messagePayload);
  assert.equal(first.ok, true);
  assert.equal(replay.ok, true);
  assert.equal((first.result as { replayed: boolean }).replayed, false);
  assert.equal((replay.result as { replayed: boolean }).replayed, true);
  assert.equal((first.result as { message: { role: string; authorId: string } }).message.role, "user");
  assert.equal((first.result as { message: { role: string; authorId: string } }).message.authorId, "founder:local");

  const history = await request("conversations.messages.list", { conversationId: conversation.id, limit: 20 });
  assert.equal(history.ok, true);
  const messages = (history.result as { messages: Array<{ content: string; role: string }> }).messages;
  assert.equal(messages.length, 1);
  assert.equal(messages[0]?.content, messagePayload.content);
  assert.equal(messages[0]?.role, "user");

  const listed = await request("conversations.list", { scope, limit: 20 });
  const items = (listed.result as { conversations: Array<{ id: string; messageCount: number; lastMessagePreview?: string }> }).conversations;
  assert.equal(items.length, 1);
  assert.equal(items[0]?.id, conversation.id);
  assert.equal(items[0]?.messageCount, 1);
  assert.match(items[0]?.lastMessagePreview ?? "", /plan the next SIDON milestone/);
});

test("conversation creation and message retries reject idempotency-key reuse with different data", async () => {
  const scope = { organizationId: "founder", ventureId: "sandbox" };
  const conversationKey = randomUUID();
  const first = await request("conversations.create", { scope, target: { type: "venture" }, title: "First", idempotencyKey: conversationKey });
  const conflict = await request("conversations.create", { scope, target: { type: "venture" }, title: "Changed", idempotencyKey: conversationKey });
  assert.equal(first.ok, true);
  assert.equal(conflict.ok, false);
  assert.equal(conflict.error?.code, "IDEMPOTENCY_CONFLICT");

  const conversationId = (first.result as { conversation: { id: string } }).conversation.id;
  const messageKey = randomUUID();
  const message = await request("conversations.messages.create", { conversationId, content: "Original", idempotencyKey: messageKey });
  const changed = await request("conversations.messages.create", { conversationId, content: "Modified", idempotencyKey: messageKey });
  assert.equal(message.ok, true);
  assert.equal(changed.ok, false);
  assert.equal(changed.error?.code, "IDEMPOTENCY_CONFLICT");
});

test("conversation runtime rejects renderer-supplied roles and authors", async () => {
  const scope = { organizationId: "founder", ventureId: "sandbox" };
  const created = await request("conversations.create", { scope, target: { type: "agent", targetId: "engineering-agent" }, title: "Agent conversation", idempotencyKey: randomUUID() });
  const conversationId = (created.result as { conversation: { id: string } }).conversation.id;
  const forged = await request("conversations.messages.create", {
    conversationId,
    content: "Pretend this is an assistant response.",
    role: "assistant",
    authorId: "agent:engineering",
    idempotencyKey: randomUUID()
  });
  assert.equal(forged.ok, false);
  assert.equal(forged.error?.code, "VALIDATION_FAILED");
});

test("conversation reads and writes enforce authenticated venture membership", async () => {
  const forbiddenScope = { organizationId: "not-owned", ventureId: "not-owned" };
  const create = await request("conversations.create", { scope: forbiddenScope, target: { type: "central" }, idempotencyKey: randomUUID() });
  assert.equal(create.ok, false);
  assert.equal(create.error?.code, "SCOPE_FORBIDDEN");

  const created = await request("conversations.create", {
    scope: { organizationId: "founder", ventureId: "sandbox" },
    target: { type: "central" },
    idempotencyKey: randomUUID()
  });
  const conversationId = (created.result as { conversation: { id: string } }).conversation.id;
  const message = await request("conversations.messages.create", { conversationId, content: "Private", idempotencyKey: randomUUID() });
  assert.equal(message.ok, true);
  const foreignRead = await request("conversations.messages.list", { conversationId: randomUUID(), limit: 20 });
  assert.equal(foreignRead.ok, false);
  assert.equal(foreignRead.error?.code, "CONVERSATION_NOT_FOUND");
});

test("conversation target schema requires identifiers only for department and agent targets", async () => {
  const scope = { organizationId: "founder", ventureId: "sandbox" };
  const missingTarget = await request("conversations.create", { scope, target: { type: "agent" }, idempotencyKey: randomUUID() });
  const invalidCentralTarget = await request("conversations.create", { scope, target: { type: "central", targetId: "fake" }, idempotencyKey: randomUUID() });
  const department = await request("conversations.create", { scope, target: { type: "department", targetId: "engineering" }, idempotencyKey: randomUUID() });
  assert.equal(missingTarget.ok, false);
  assert.equal(invalidCentralTarget.ok, false);
  assert.equal(department.ok, true);
});


test("conversation history survives runtime server restarts", async () => {
  const created = await request("conversations.create", {
    scope: { organizationId: "founder", ventureId: "sandbox" },
    target: { type: "venture" },
    idempotencyKey: randomUUID()
  });
  const conversationId = (created.result as { conversation: { id: string } }).conversation.id;
  await request("conversations.messages.create", {
    conversationId,
    content: "This should survive a runtime restart.",
    idempotencyKey: randomUUID()
  });
  await new Promise<void>(resolve => server!.close(() => resolve()));
  server = undefined;
  await start();
  const history = await request("conversations.messages.list", { conversationId, limit: 10 });
  assert.equal(history.ok, true);
  assert.equal((history.result as { messages: Array<{ content: string }> }).messages[0]?.content, "This should survive a runtime restart.");
});


test("conversation reply requires a founder-authored message in the same conversation", async () => {
  const created = await request("conversations.create", {
    scope: { organizationId: "founder", ventureId: "sandbox" },
    target: { type: "central" },
    idempotencyKey: randomUUID()
  });
  const conversationId = (created.result as { conversation: { id: string } }).conversation.id;
  const reply = await request("conversations.reply", {
    providerType: "ollama",
    conversationId,
    userMessageId: randomUUID(),
    modelId: "ollama/qwen3:8b"
  });
  assert.equal(reply.ok, false);
  assert.equal(reply.error?.code, "CONVERSATION_MESSAGE_NOT_FOUND");
  const history = await request("conversations.messages.list", { conversationId, limit: 10 });
  assert.equal((history.result as { messages: unknown[] }).messages.length, 0);
});

test("conversation reply does not accept a renderer-selected hosted provider", async () => {
  const created = await request("conversations.create", {
    scope: { organizationId: "founder", ventureId: "sandbox" },
    target: { type: "central" },
    idempotencyKey: randomUUID()
  });
  const conversationId = (created.result as { conversation: { id: string } }).conversation.id;
  const message = await request("conversations.messages.create", {
    conversationId,
    content: "Keep this local.",
    idempotencyKey: randomUUID()
  });
  const userMessageId = (message.result as { message: { id: string } }).message.id;
  const reply = await request("conversations.reply", {
    providerType: "nvidia-nim",
    conversationId,
    userMessageId,
    modelId: "nvidia/nemotron-3.5-bolt-e4b"
  });
  assert.equal(reply.ok, false);
  assert.equal(reply.error?.code, "VALIDATION_FAILED");
});


test("conversation reply rejects an older founder message after a newer message is added", async () => {
  const created = await request("conversations.create", {
    scope: { organizationId: "founder", ventureId: "sandbox" },
    target: { type: "central" },
    idempotencyKey: randomUUID()
  });
  const conversationId = (created.result as { conversation: { id: string } }).conversation.id;
  const first = await request("conversations.messages.create", {
    conversationId,
    content: "First request.",
    idempotencyKey: randomUUID()
  });
  const firstMessageId = (first.result as { message: { id: string } }).message.id;
  await request("conversations.messages.create", {
    conversationId,
    content: "Second request.",
    idempotencyKey: randomUUID()
  });
  const reply = await request("conversations.reply", {
    providerType: "ollama",
    conversationId,
    userMessageId: firstMessageId,
    modelId: "ollama/not-installed"
  });
  assert.equal(reply.ok, false);
  assert.equal(reply.error?.code, "CONVERSATION_MESSAGE_NOT_LATEST");
});


test("NVIDIA retrieval operations require explicit cloud consent and verified specialist models", async () => {
  const missingConsent = await request("models.nvidia.embeddings", {
    modelId: "nvidia/nemotron-3.5-embed-1b",
    inputs: ["SIDON knowledge"],
    inputType: "passage",
    apiKey: `nvapi-${"a".repeat(48)}`,
    cloudConsent: false
  });
  assert.equal(missingConsent.ok, false);
  assert.equal(missingConsent.error?.code, "VALIDATION_FAILED");

  const unsupported = await request("models.nvidia.embeddings", {
    modelId: "nvidia/unverified-embed",
    inputs: ["SIDON knowledge"],
    inputType: "passage",
    apiKey: "invalid",
    cloudConsent: true
  });
  assert.equal(unsupported.ok, false);
  assert.equal(unsupported.error?.code, "NVIDIA_SPECIALIST_MODEL_NOT_SUPPORTED");

  const invalidKey = await request("models.nvidia.rerank", {
    modelId: "nvidia/nemotron-3.5-rerank-8b",
    query: "What is SIDON?",
    passages: ["A founder-first operating environment."],
    apiKey: "invalid",
    cloudConsent: true
  });
  assert.equal(invalidKey.ok, false);
  assert.equal(invalidKey.error?.code, "NVIDIA_SPECIALIST_CREDENTIAL_INVALID");
});


test("NVIDIA vision, document parsing and safety operations require cloud consent and verified models", async () => {
  const key = `nvapi-${"a".repeat(48)}`;
  const noConsent = await request("models.nvidia.vision.analyze", {
    modelId: "google/paligemma",
    prompt: "Describe this image.",
    imageDataUrl: "data:image/png;base64,iVBORw0KGgo=",
    apiKey: key,
    cloudConsent: false
  });
  assert.equal(noConsent.ok, false);
  assert.equal(noConsent.error?.code, "VALIDATION_FAILED");

  const unsupportedParser = await request("models.nvidia.document.parse", {
    modelId: "nvidia/unknown-parser",
    imageDataUrl: "data:image/png;base64,iVBORw0KGgo=",
    apiKey: key,
    cloudConsent: true
  });
  assert.equal(unsupportedParser.ok, false);
  assert.equal(unsupportedParser.error?.code, "NVIDIA_SPECIALIST_MODEL_NOT_SUPPORTED");

  const unsupportedVision = await request("models.nvidia.vision.analyze", {
    modelId: "nvidia/unknown-vision",
    prompt: "Describe this image.",
    imageDataUrl: "data:image/png;base64,iVBORw0KGgo=",
    apiKey: key,
    cloudConsent: true
  });
  assert.equal(unsupportedVision.ok, false);
  assert.equal(unsupportedVision.error?.code, "NVIDIA_SPECIALIST_MODEL_NOT_SUPPORTED");

  const invalidSafetyCredential = await request("models.nvidia.safety.classify", {
    modelId: "nvidia/nemotron-3-5-content-safety",
    input: "Review this message.",
    apiKey: "invalid",
    cloudConsent: true
  });
  assert.equal(invalidSafetyCredential.ok, false);
  assert.equal(invalidSafetyCredential.error?.code, "NVIDIA_SPECIALIST_CREDENTIAL_INVALID");
});


test("NVIDIA Kumo prediction runtime requires explicit consent and a verified model", async () => {
  const payload = {
    model: "kumo-tabular",
    task: { kind: "classification" },
    schema: { instance_table: { columns: {} }, related_tables: {}, relationships: [] },
    context: { instance_table: { format: "arrays", columns: ["id"], rows: [[1]] }, related_tables: {} },
    predict: { instance_table: { format: "arrays", columns: ["id"], rows: [[2]] }, related_tables: {} },
    output: { fields: ["prediction"] }
  };
  const noConsent = await request("models.nvidia.structured.predict", {
    modelId: "nvidia/kumo-tabular",
    payload,
    apiKey: `nvapi-${"a".repeat(48)}`,
    cloudConsent: false
  });
  assert.equal(noConsent.ok, false);
  assert.equal(noConsent.error?.code, "VALIDATION_FAILED");

  const unsupported = await request("models.nvidia.structured.predict", {
    modelId: "nvidia/unknown-structured",
    payload,
    apiKey: "invalid",
    cloudConsent: true
  });
  assert.equal(unsupported.ok, false);
  assert.equal(unsupported.error?.code, "NVIDIA_SPECIALIST_MODEL_NOT_SUPPORTED");
});


test("NVIDIA PII detection requires explicit cloud consent and a native credential", async () => {
  const missingConsent = await request("models.nvidia.pii.detect", {
    modelId: "fastino/gliner2-pii",
    text: "Email jane@example.com.",
    labels: ["email"],
    apiKey: "nvapi-abcdefghijklmnopqrstuvwxyz0123456789",
    cloudConsent: false
  });
  assert.equal(missingConsent.ok, false);
  assert.equal(missingConsent.error?.code, "VALIDATION_FAILED");

  const missingKey = await request("models.nvidia.pii.detect", {
    modelId: "fastino/gliner2-pii",
    text: "Email jane@example.com.",
    labels: ["email"],
    cloudConsent: true
  });
  assert.equal(missingKey.ok, false);
  assert.equal(missingKey.error?.code, "VALIDATION_FAILED");
});

test("NVIDIA PII detection rejects unknown models and duplicate labels before network access", async () => {
  const unknownModel = await request("models.nvidia.pii.detect", {
    modelId: "fastino/not-the-pii-model",
    text: "Email jane@example.com.",
    labels: ["email"],
    apiKey: "nvapi-abcdefghijklmnopqrstuvwxyz0123456789",
    cloudConsent: true
  });
  assert.equal(unknownModel.ok, false);
  assert.equal(unknownModel.error?.code, "VALIDATION_FAILED");

  const duplicateLabels = await request("models.nvidia.pii.detect", {
    modelId: "fastino/gliner2-pii",
    text: "Email jane@example.com.",
    labels: ["email", "email"],
    apiKey: "nvapi-abcdefghijklmnopqrstuvwxyz0123456789",
    cloudConsent: true
  });
  assert.equal(duplicateLabels.ok, false);
  assert.equal(duplicateLabels.error?.code, "VALIDATION_FAILED");
});


test("Ising Calibration analysis requires explicit cloud consent and native credentials", async () => {
  const missingConsent = await request("models.nvidia.scientific.analyze", {
    modelId: "nvidia/ising-calibration-1.5-31b",
    prompt: "Analyze this plot.",
    imageDataUrl: "data:image/png;base64,aGVsbG8=",
    apiKey: "nvapi-abcdefghijklmnopqrstuvwxyz0123456789",
    cloudConsent: false
  });
  assert.equal(missingConsent.ok, false);
  assert.equal(missingConsent.error?.code, "VALIDATION_FAILED");

  const missingKey = await request("models.nvidia.scientific.analyze", {
    modelId: "nvidia/ising-calibration-1.5-31b",
    prompt: "Analyze this plot.",
    imageDataUrl: "data:image/png;base64,aGVsbG8=",
    cloudConsent: true
  });
  assert.equal(missingKey.ok, false);
  assert.equal(missingKey.error?.code, "VALIDATION_FAILED");
});

test("NVIDIA BNR requires explicit cloud consent and a native credential", async () => {
  const missingConsent = await request("models.nvidia.bnr.enhance", {
    modelId: "background-noise-removal",
    dataRoot: "/tmp/sidon-data",
    inputPath: "/tmp/sidon-data/input.wav",
    outputPath: "/tmp/sidon-data/output.wav",
    apiKey: "nvapi-abcdefghijklmnopqrstuvwxyz0123456789",
    cloudConsent: false
  });
  assert.equal(missingConsent.ok, false);
  assert.equal(missingConsent.error?.code, "VALIDATION_FAILED");

  const missingKey = await request("models.nvidia.bnr.enhance", {
    modelId: "background-noise-removal",
    dataRoot: "/tmp/sidon-data",
    inputPath: "/tmp/sidon-data/input.wav",
    outputPath: "/tmp/sidon-data/output.wav",
    cloudConsent: true
  });
  assert.equal(missingKey.ok, false);
  assert.equal(missingKey.error?.code, "VALIDATION_FAILED");
});

test("Knowledge Universe ingests scoped Markdown documents with durable chunks and idempotent replay", async () => {
  const payload = {
    scope: { organizationId: "founder", ventureId: "sandbox" },
    source: {
      title: "SIDON design notes",
      type: "internal_artifact",
      origin: "internal",
      owner: "SIDON",
      license: "original",
      usageConstraints: "Private to this venture.",
      acquiredAt: "2026-12-07T00:00:00.000Z"
    },
    document: { title: "Knowledge ingestion", mediaType: "text/markdown" },
    content: "# Knowledge Universe\\n\\n" + "Every claim must retain provenance and evidence. ".repeat(90),
    idempotencyKey: randomUUID()
  };

  const first = await request("knowledge.documents.create", payload);
  assert.equal(first.ok, true);
  const created = first.result as {
    source: { id: string; documentCount: number };
    document: { id: string; contentDigest: string; chunkCount: number };
    chunks: Array<{ content: string; startOffset: number; endOffset: number }>;
    replayed: boolean;
  };
  assert.equal(created.replayed, false);
  assert.equal(created.source.documentCount, 1);
  assert.ok(created.document.contentDigest.length === 64);
  assert.ok(created.document.chunkCount > 1);
  assert.equal(created.chunks.length, created.document.chunkCount);

  const replay = await request("knowledge.documents.create", payload);
  assert.equal(replay.ok, true);
  assert.equal((replay.result as { replayed: boolean }).replayed, true);
  assert.equal((replay.result as { document: { id: string } }).document.id, created.document.id);

  const listed = await request("knowledge.sources.list", {
    scope: payload.scope,
    limit: 20
  });
  assert.equal(listed.ok, true);
  const sources = (listed.result as { sources: Array<{ id: string; documentCount: number }> }).sources;
  assert.equal(sources.length, 1);
  assert.equal(sources[0]?.id, created.source.id);

  const detail = await request("knowledge.documents.get", { documentId: created.document.id });
  assert.equal(detail.ok, true);
  assert.equal((detail.result as { document: { id: string } }).document.id, created.document.id);
});

test("Knowledge Universe rejects invalid metadata and idempotency conflicts", async () => {
  const payload = {
    scope: { organizationId: "founder", ventureId: "sandbox" },
    source: {
      title: "Unlicensed source",
      type: "article",
      origin: "external",
      license: "",
      usageConstraints: "Unknown; do not redistribute.",
      acquiredAt: "2026-12-07T00:00:00.000Z"
    },
    document: { title: "Source text", mediaType: "text/plain" },
    content: "A short source excerpt.",
    idempotencyKey: randomUUID()
  };
  const invalid = await request("knowledge.documents.create", payload);
  assert.equal(invalid.ok, false);
  assert.equal(invalid.error?.code, "VALIDATION_FAILED");

  const validPayload = {
    ...payload,
    source: { ...payload.source, license: "unknown" }
  };
  const first = await request("knowledge.documents.create", validPayload);
  assert.equal(first.ok, true);
  const changed = await request("knowledge.documents.create", {
    ...validPayload,
    content: "Changed content with the same idempotency key."
  });
  assert.equal(changed.ok, false);
  assert.equal(changed.error?.code, "IDEMPOTENCY_CONFLICT");
});

test("Knowledge Universe runtime enforces venture scope and authentication", async () => {
  const forbidden = await request("knowledge.sources.list", {
    scope: { organizationId: "other-organization", ventureId: "other-venture" },
    limit: 20
  });
  assert.equal(forbidden.ok, false);
  assert.equal(forbidden.error?.code, "SCOPE_FORBIDDEN");

  const unauthenticated = await requestWithoutSession("knowledge.sources.list", {
    scope: { organizationId: "founder", ventureId: "sandbox" },
    limit: 20
  });
  assert.equal(unauthenticated.ok, false);
  assert.equal(unauthenticated.error?.code, "AUTHENTICATION_REQUIRED");
});


test("lists agent assignments only inside an accessible venture scope",async()=>{
 const scopes=await request("scopes.list");
 assert.equal(scopes.ok,true);
 const scope=(scopes.result as {defaultScope:{organizationId:string;ventureId:string}}).defaultScope;
 const listed=await request("agents.assignments.list",{scope,limit:20});
 assert.equal(listed.ok,true);
 assert.deepEqual((listed.result as {assignments:unknown[]}).assignments,[]);
 const denied=await request("agents.assignments.list",{scope:{organizationId:"not-owned",ventureId:"not-owned"},limit:20});
 assert.equal(denied.ok,false);
 assert.equal(denied.error?.code,"SCOPE_FORBIDDEN");
});

test("keeps an authenticated session valid when the identity has no accessible ventures",async()=>{
 const db=new Database(databasePath);
 db.prepare("INSERT INTO scope_membership_events(id,actor_id,organization_id,venture_id,event_type,changed_by,reason,occurred_at) VALUES(?,?,?,?,?,?,?,?)")
  .run(randomUUID(),"founder:local","founder","sandbox","revoked","founder:local","Simulate a membership-less authenticated identity",new Date().toISOString());
 db.close();
 const health=await request("health.get");
 assert.equal(health.ok,true);
 const me=await request("auth.me");
 assert.equal(me.ok,true);
 const meResult=me.result as {identity:{id:string};defaultScope:unknown;sessionId:string};
 assert.equal(meResult.identity.id,"founder:local");
 assert.equal(meResult.defaultScope,null);
 const scopes=await request("scopes.list");
 assert.equal(scopes.ok,true);
 const scopeResult=scopes.result as {scopes:unknown[];defaultScope:unknown};
 assert.deepEqual(scopeResult.scopes,[]);
 assert.equal(scopeResult.defaultScope,null);
});

test("rejects task creation when explicit workspace scope is omitted",async()=>{
 const r=await request("tasks.create",{title:"No implicit workspace",description:"",idempotencyKey:randomUUID()});
 assert.equal(r.ok,false);
 assert.equal(r.error?.code,"VALIDATION_FAILED");
});
test("rejects task listing when explicit workspace scope is omitted",async()=>{
 const r=await request("tasks.list",{limit:10});
 assert.equal(r.ok,false);
 assert.equal(r.error?.code,"VALIDATION_FAILED");
});

test("rejects operation listing when explicit workspace scope is omitted",async()=>{
 const r=await request("operations.list",{limit:10});
 assert.equal(r.ok,false);
 assert.equal(r.error?.code,"VALIDATION_FAILED");
});

test("rejects conversation and Knowledge Universe requests when explicit workspace scope is omitted",async()=>{
 const requests:Array<[string,unknown]>=[
  ["operations.create",{objective:"No implicit scope",category:"engineering"}],
  ["agents.create",{agentId:"agent-no-scope",name:"No Scope",role:"assistant",skills:[],knowledgeCollectionRefs:[],procedureRefs:[],toolRefs:[],permissionGrantRefs:[],learningObjectives:[]}],
  ["agents.list",{limit:10}],
  ["conversations.create",{target:{type:"central"},title:"No implicit scope",idempotencyKey:randomUUID()}],
  ["conversations.list",{limit:10}],
  ["knowledge.sources.list",{limit:10}],
  ["knowledge.search",{query:"workspace isolation",limit:10}],
  ["knowledge.entities.list",{limit:10}],
  ["knowledge.claims.list",{limit:10}],
  ["knowledge.documents.list",{limit:10}],
  ["agents.assignments.list",{limit:10}],
  ["procedures.list",{limit:10}]
 ];
 for(const [operation,payload] of requests){
  const response=await request(operation,payload);
  assert.equal(response.ok,false,`${operation} must require an explicit workspace scope`);
  assert.equal(response.error?.code,"VALIDATION_FAILED",operation);
 }
});


test("workspace invitation is accepted only by the matching authenticated account",async()=>{
 const workspace=await request("workspaces.create",{
  name:"Invitee Home",slug:"invitee-home",
  initialVenture:{name:"Home Project",slug:"home-project"}
 });
 assert.equal(workspace.ok,true);
 const result=workspace.result as {organization:{id:string};venture:{id:string}};
 const identity=await request("identities.create",{
  displayName:"Invited Workspace Member",email:"invited-member@sidon.test",password:"Invited-Member-Password-2026",
  scope:{organizationId:result.organization.id,ventureId:result.venture.id}
 });
 assert.equal(identity.ok,true);
 const identityId=(identity.result as {identity:{id:string}}).identity.id;
 const invitation=await request("workspace.invitations.create",{
  email:"invited-member@sidon.test",scope:{organizationId:"founder",ventureId:"sandbox"},
  role:"member",expiresInHours:48
 });
 assert.equal(invitation.ok,true);
 const invitationResult=invitation.result as {invitation:{id:string;status:string};invitationToken:string};
 assert.equal(invitationResult.invitation.status,"pending");
 const login=await requestWithoutSession("auth.login",{
  email:"invited-member@sidon.test",password:"Invited-Member-Password-2026"
 });
 assert.equal(login.ok,true);
 const token=(login.result as {sessionToken:string}).sessionToken;
 const accepted=await requestWithSession("workspace.invitations.accept",{
  token:invitationResult.invitationToken
 },capability,token);
 assert.equal(accepted.ok,true);
 assert.equal((accepted.result as {invitation:{status:string}}).invitation.status,"accepted");
 const scopes=await requestWithSession("scopes.list",{},capability,token);
 assert.equal(scopes.ok,true);
 assert.ok((scopes.result as {scopes:Array<{organizationId:string}>}).scopes.some(scope=>scope.organizationId==="founder"));
 const denied=await requestWithSession("workspace.invitations.create",{
  email:"founder@sidon.test",scope:{organizationId:"founder",ventureId:"sandbox"},
  role:"member",expiresInHours:24
 },capability,token);
 assert.equal(denied.ok,false);
 assert.equal(denied.error?.code,"WORKSPACE_PERMISSION_DENIED");
 assert.ok(identityId.startsWith("human:"));
});

test("workspace invitation can be revoked by an authorized workspace administrator",async()=>{
 const workspace=await request("workspaces.create",{
  name:"Invitee Home Two",slug:"invitee-home-two",
  initialVenture:{name:"Home Project Two",slug:"home-project-two"}
 });
 assert.equal(workspace.ok,true);
 const result=workspace.result as {organization:{id:string};venture:{id:string}};
 const identity=await request("identities.create",{
  displayName:"Revoked Invitee",email:"revoked-invitee@sidon.test",password:"Revoked-Invitee-Password-2026",
  scope:{organizationId:result.organization.id,ventureId:result.venture.id}
 });
 assert.equal(identity.ok,true);
 const invitation=await request("workspace.invitations.create",{
  email:"revoked-invitee@sidon.test",scope:{organizationId:"founder",ventureId:"sandbox"},
  role:"guest",expiresInHours:24
 });
 assert.equal(invitation.ok,true);
 const created=(invitation.result as {invitation:{id:string};invitationToken:string});
 const revoked=await request("workspace.invitations.revoke",{
  invitationId:created.invitation.id,scope:{organizationId:"founder",ventureId:"sandbox"},reason:"Access is no longer needed"
 });
 assert.equal(revoked.ok,true);
 const login=await requestWithoutSession("auth.login",{
  email:"revoked-invitee@sidon.test",password:"Revoked-Invitee-Password-2026"
 });
 assert.equal(login.ok,true);
 const token=(login.result as {sessionToken:string}).sessionToken;
 const accepted=await requestWithSession("workspace.invitations.accept",{token:created.invitationToken},capability,token);
 assert.equal(accepted.ok,false);
 assert.equal(accepted.error?.code,"INVITATION_NOT_PENDING");
});


test("workspace owner can list and remove members while administrators cannot remove owners",async()=>{
 const home=await request("workspaces.create",{
  name:"Member Home",slug:"member-home",
  initialVenture:{name:"Home Venture",slug:"home-venture"}
 });
 assert.equal(home.ok,true);
 const homeScope=home.result as {organization:{id:string};venture:{id:string}};
 const member=await request("identities.create",{
  displayName:"Workspace Member",email:"member-access@sidon.test",password:"Member-Access-Password-2026",
  scope:{organizationId:homeScope.organization.id,ventureId:homeScope.venture.id}
 });
 assert.equal(member.ok,true);
 const memberId=(member.result as {identity:{id:string}}).identity.id;
 const invite=await request("workspace.invitations.create",{
  email:"member-access@sidon.test",scope:{organizationId:"founder",ventureId:"sandbox"},
  role:"member",expiresInHours:24
 });
 assert.equal(invite.ok,true);
 const inviteToken=(invite.result as {invitationToken:string}).invitationToken;
 const memberLogin=await requestWithoutSession("auth.login",{email:"member-access@sidon.test",password:"Member-Access-Password-2026"});
 assert.equal(memberLogin.ok,true);
 const memberSession=(memberLogin.result as {sessionToken:string}).sessionToken;
 assert.equal((await requestWithSession("workspace.invitations.accept",{token:inviteToken},capability,memberSession)).ok,true);

 const adminHome=await request("workspaces.create",{
  name:"Administrator Home",slug:"administrator-home",
  initialVenture:{name:"Administrator Venture",slug:"administrator-venture"}
 });
 assert.equal(adminHome.ok,true);
 const adminScope=adminHome.result as {organization:{id:string};venture:{id:string}};
 const adminIdentity=await request("identities.create",{
  displayName:"Workspace Administrator",email:"workspace-admin@sidon.test",password:"Workspace-Admin-Password-2026",
  scope:{organizationId:adminScope.organization.id,ventureId:adminScope.venture.id}
 });
 assert.equal(adminIdentity.ok,true);
 const adminInvite=await request("workspace.invitations.create",{
  email:"workspace-admin@sidon.test",scope:{organizationId:"founder",ventureId:"sandbox"},
  role:"administrator",expiresInHours:24
 });
 assert.equal(adminInvite.ok,true);
 const adminToken=(adminInvite.result as {invitationToken:string}).invitationToken;
 const adminLogin=await requestWithoutSession("auth.login",{email:"workspace-admin@sidon.test",password:"Workspace-Admin-Password-2026"});
 assert.equal(adminLogin.ok,true);
 const adminSession=(adminLogin.result as {sessionToken:string}).sessionToken;
 assert.equal((await requestWithSession("workspace.invitations.accept",{token:adminToken},capability,adminSession)).ok,true);

 const listed=await request("workspace.members.list",{scope:{organizationId:"founder",ventureId:"sandbox"}});
 assert.equal(listed.ok,true);
 assert.ok((listed.result as {members:Array<{actorId:string}>}).members.some(item=>item.actorId===memberId));

 const adminCannotRemoveOwner=await requestWithSession("workspace.members.remove",{
  actorId:"founder:local",scope:{organizationId:"founder",ventureId:"sandbox"},reason:"Attempted owner removal"
 },capability,adminSession);
 assert.equal(adminCannotRemoveOwner.ok,false);
 assert.equal(adminCannotRemoveOwner.error?.code,"WORKSPACE_PERMISSION_DENIED");

 const removed=await request("workspace.members.remove",{
  actorId:memberId,scope:{organizationId:"founder",ventureId:"sandbox"},reason:"Membership ended"
 });
 assert.equal(removed.ok,true);
 const scopes=await requestWithSession("scopes.list",{},capability,memberSession);
 assert.equal(scopes.ok,true);
 assert.equal((scopes.result as {scopes:Array<{organizationId:string}>}).scopes.some(item=>item.organizationId==="founder"),false);
});


test("revoking an identity session invalidates an already-open native-host connection",async()=>{
 const created=await request("identities.create",{
  displayName:"Revocation Target",
  email:"revocation-target@sidon.test",
  password:"Revocation-Target-Password-2026",
  scope:{organizationId:"founder",ventureId:"sandbox"}
 });
 assert.equal(created.ok,true);
 const identity=(created.result as {identity:{id:string}}).identity;
 const login=await requestWithoutSession("auth.login",{
  email:"revocation-target@sidon.test",
  password:"Revocation-Target-Password-2026"
 });
 assert.equal(login.ok,true);
 const token=(login.result as {sessionToken:string}).sessionToken;

 const socket=createConnection(socketPath);
 await once(socket,"connect");
 let buffer="";
 const readLine=async()=>{
  while(!buffer.includes("\n")){
   const [chunk]=await once(socket,"data") as [Buffer];
   buffer+=chunk.toString();
  }
  const index=buffer.indexOf("\n");
  const line=buffer.slice(0,index);
  buffer=buffer.slice(index+1);
  return line;
 };
 socket.write(JSON.stringify({type:"hello",version:1,capability,sessionToken:token})+"\n");
 const handshake=JSON.parse(await readLine()) as RuntimeResponse;
 assert.equal(handshake.ok,true);

 const suspended=await request("identities.set-status",{
  identityId:identity.id,status:"suspended",reason:"Session revocation regression test"
 });
 assert.equal(suspended.ok,true);

 const closed=once(socket,"close");
 socket.write(JSON.stringify({version:1,requestId:randomUUID(),operation:"health.get",payload:{}})+"\n");
 const response=JSON.parse(await readLine()) as RuntimeResponse;
 assert.equal(response.ok,false);
 assert.equal(response.error?.code,"SESSION_INVALID");
 await closed;
});


test("authenticated accounts can list and revoke only their own sessions",async()=>{
 const secondLogin=await requestWithoutSession("auth.login",{
  email:"founder@sidon.test",password:"Founder-Password-2026"
 });
 assert.equal(secondLogin.ok,true);
 const secondToken=(secondLogin.result as {sessionToken:string}).sessionToken;
 const listed=await request("auth.sessions.list");
 assert.equal(listed.ok,true);
 const sessions=(listed.result as {sessions:Array<{id:string;status:string;current:boolean}>}).sessions;
 assert.equal(sessions.length,2);
 assert.equal(sessions.filter(session=>session.status==="active").length,2);
 assert.ok(sessions.some(session=>session.current));

 const secondMe=await requestWithSession("auth.me",{},capability,secondToken);
 assert.equal(secondMe.ok,true);
 const secondSessionId=(secondMe.result as {sessionId:string}).sessionId;
 const revoked=await request("auth.sessions.revoke",{sessionId:secondSessionId});
 assert.equal(revoked.ok,true);
 assert.equal((revoked.result as {revoked:boolean}).revoked,true);
 const stale=await requestWithSession("health.get",{},capability,secondToken);
 assert.equal(stale.ok,false);
 assert.equal(stale.error?.code,"SESSION_INVALID");
 const after=await request("auth.sessions.list");
 assert.equal(after.ok,true);
 assert.equal((after.result as {sessions:Array<{id:string;status:string}>}).sessions.find(session=>session.id===secondSessionId)?.status,"revoked");

 const otherIdentity=await request("identities.create",{
  displayName:"Separate Account",email:"separate-account@sidon.test",
  password:"Separate-Account-Password-2026",
  scope:{organizationId:"founder",ventureId:"sandbox"}
 });
 assert.equal(otherIdentity.ok,true);
 const otherLogin=await requestWithoutSession("auth.login",{
  email:"separate-account@sidon.test",password:"Separate-Account-Password-2026"
 });
 assert.equal(otherLogin.ok,true);
 const otherToken=(otherLogin.result as {sessionToken:string}).sessionToken;
 const otherMe=await requestWithSession("auth.me",{},capability,otherToken);
 assert.equal(otherMe.ok,true);
 const otherSessionId=(otherMe.result as {sessionId:string}).sessionId;
 const crossAccount=await request("auth.sessions.revoke",{sessionId:otherSessionId});
 assert.equal(crossAccount.ok,false);
 assert.equal(crossAccount.error?.code,"SESSION_NOT_FOUND");
});

test("self-service password change revokes other sessions but retains the current session",async()=>{
 const secondLogin=await requestWithoutSession("auth.login",{
  email:"founder@sidon.test",password:"Founder-Password-2026"
 });
 assert.equal(secondLogin.ok,true);
 const secondToken=(secondLogin.result as {sessionToken:string}).sessionToken;

 const wrong=await request("auth.password.change",{
  currentPassword:"Incorrect-Founder-Password-2026",
  newPassword:"New-Founder-Password-2026"
 });
 assert.equal(wrong.ok,false);
 assert.equal(wrong.error?.code,"INVALID_CURRENT_PASSWORD");
 assert.equal((await requestWithSession("health.get",{},capability,secondToken)).ok,true);

 const changed=await request("auth.password.change",{
  currentPassword:"Founder-Password-2026",
  newPassword:"New-Founder-Password-2026"
 });
 assert.equal(changed.ok,true);
 assert.equal((changed.result as {currentSessionRetained:boolean;otherSessionsRevoked:boolean}).currentSessionRetained,true);
 assert.equal((changed.result as {otherSessionsRevoked:boolean}).otherSessionsRevoked,true);
 assert.equal((await request("auth.me")).ok,true);
 const oldSession=await requestWithSession("health.get",{},capability,secondToken);
 assert.equal(oldSession.ok,false);
 assert.equal(oldSession.error?.code,"SESSION_INVALID");
 const oldPassword=await requestWithoutSession("auth.login",{
  email:"founder@sidon.test",password:"Founder-Password-2026"
 });
 assert.equal(oldPassword.ok,false);
 const newPassword=await requestWithoutSession("auth.login",{
  email:"founder@sidon.test",password:"New-Founder-Password-2026"
 });
 assert.equal(newPassword.ok,true);
});


test("runtime startup marks unfinished tool invocations unknown instead of replaying them", async () => {
 const db = new Database(databasePath);
 db.pragma("foreign_keys = ON");
 const authorizationId = randomUUID();
 const receiptId = randomUUID();
 const idempotencyKey = randomUUID();
 try {
  db.prepare(`
   INSERT INTO tool_action_authorizations(
    id,idempotency_key,operation_id,organization_id,venture_id,actor_type,actor_id,
    tool_ref,adapter_version,action_type,payload_digest,policy_version,approval_id,request_json,
    outcome,decision_json,requested_at,evaluated_at
   ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(
   authorizationId,randomUUID(),"00000000-0000-4000-8000-000000000001","founder","sandbox",
   "agent","agent:research","repository.read","1.0.0","repository.read","a".repeat(64),"1.0.0",null,
   "{}", "allow", "{}", new Date().toISOString(), new Date().toISOString()
  );
  db.prepare(`
   INSERT INTO tool_invocation_receipts(
    id,authorization_id,idempotency_key,adapter_ref,adapter_version,payload_digest,state,
    receipt_json,error_code,started_at,completed_at
   ) VALUES(?,?,?,?,?,?,'started',NULL,NULL,?,NULL)
  `).run(receiptId,authorizationId,idempotencyKey,"repository.read","1.0.0","a".repeat(64),new Date().toISOString());
  db.prepare(`
   INSERT INTO tool_invocation_receipt_events(id,receipt_id,event_type,actor_id,payload_json,occurred_at)
   VALUES(?,?,'started','agent:research','{}',?)
  `).run(randomUUID(),receiptId,new Date().toISOString());
 } finally {
  db.close();
 }

 await new Promise<void>(resolve => server!.close(() => resolve()));
 server = undefined;
 await start();

 const reopened = new Database(databasePath);
 try {
  const receipt = reopened.prepare("SELECT state FROM tool_invocation_receipts WHERE id = ?")
   .get(receiptId) as { state: string };
  assert.equal(receipt.state, "unknown");
  const events = reopened.prepare("SELECT event_type FROM tool_invocation_receipt_events WHERE receipt_id = ? ORDER BY sequence")
   .all(receiptId) as Array<{ event_type: string }>;
  assert.deepEqual(events.map(event => event.event_type), ["started", "unknown"]);
 } finally {
  reopened.close();
 }
});


test("project commands create and discover projects within the selected venture", async () => {
 const scope = { organizationId: "founder", ventureId: "sandbox" };
 const created = await request("projects.create", {
  scope,
  name: "Runtime Project",
  slug: "runtime-project",
  description: "A project registered in the local SIDON runtime."
 });
 assert.equal(created.ok, true);
 const project = (created.result as { project: { id: string; organizationId: string; ventureId: string; status: string } }).project;
 assert.equal(project.organizationId, scope.organizationId);
 assert.equal(project.ventureId, scope.ventureId);
 assert.equal(project.status, "active");

 const listed = await request("projects.list", { scope });
 assert.equal(listed.ok, true);
 assert.ok((listed.result as { projects: Array<{ id: string }> }).projects.some(item => item.id === project.id));

 const duplicate = await request("projects.create", {
  scope, name: "Duplicate Project", slug: "runtime-project"
 });
 assert.equal(duplicate.ok, false);
 assert.equal(duplicate.error?.code, "PROJECT_SLUG_EXISTS");
});

test("founder can revoke only the matching agent's project-scoped repository grant", async () => {
 const scope={organizationId:"founder",ventureId:"sandbox"};
 const projectResponse=await request("projects.create",{
  scope,name:"Revocation Project",slug:"revocation-project",description:"Repository grant revocation"
 });
 assert.equal(projectResponse.ok,true);
 const projectId=(projectResponse.result as {project:{id:string}}).project.id;
 const created=await request("agents.create",{
  scope:{...scope,projectIds:[projectId]},
  agentId:"agent:revocation:test",name:"Revocation Researcher",role:"researcher",
  toolRefs:["repository.inventory","repository.read"],enableRepositoryRead:true
 });
 assert.equal(created.ok,true);
 const profile=(created.result as {agent:{profile:{permissionGrantRefs:string[]}}}).agent.profile;
 const grantId=profile.permissionGrantRefs[0];
 assert.ok(grantId);
 const before=await request("agents.repository-grants.list",{scope,agentId:"agent:revocation:test"});
 assert.equal(before.ok,true);
 const beforeGrants=(before.result as {grants:Array<{grantId:string;projectId:string;status:string}>}).grants;
 assert.ok(beforeGrants.some(grant=>grant.grantId===grantId&&grant.projectId===projectId&&grant.status==="active"));
 const revoked=await request("agents.repository-grants.revoke",{
  scope,agentId:"agent:revocation:test",projectId,grantId,version:1,
  reason:"Repository access is no longer required."
 });
 assert.equal(revoked.ok,true);
 assert.deepEqual(revoked.result,{revoked:true,grantId,version:1});
 const inspectionDb=new Database(databasePath);
 try {
  const events=inspectionDb.prepare(
   "SELECT event_type, actor_id, reason FROM permission_grant_events WHERE grant_id=? AND grant_version=1 ORDER BY sequence"
  ).all(grantId) as Array<{event_type:string;actor_id:string;reason:string}>;
  assert.deepEqual(events.map(event=>event.event_type),["issued","revoked"]);
  assert.equal(events[1]?.actor_id,"founder:local");
  assert.equal(events[1]?.reason,"Repository access is no longer required.");
 } finally {
  inspectionDb.close();
 }
 const after=await request("agents.repository-grants.list",{scope,agentId:"agent:revocation:test"});
 assert.equal(after.ok,true);
 const afterGrants=(after.result as {grants:Array<{grantId:string;status:string}>}).grants;
 assert.ok(afterGrants.some(grant=>grant.grantId===grantId&&grant.status==="revoked"));
 const repeated=await request("agents.repository-grants.revoke",{
  scope,agentId:"agent:revocation:test",projectId,grantId,version:1,
  reason:"Repeated revoke attempt."
 });
 assert.equal(repeated.ok,false);
 assert.equal(repeated.error?.code,"GRANT_NOT_ACTIVE");
});

import assert from "node:assert/strict";
import {mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {randomUUID} from "node:crypto";
import {createConnection} from "node:net";
import {once} from "node:events";
import {afterEach,beforeEach,test} from "node:test";
import {MAX_FRAME_BYTES,type RuntimeResponse} from "@sidon/contracts";
import {startRuntimeServer} from "./server.js";
let dir="",socketPath="",databasePath="",capability="",server:Awaited<ReturnType<typeof startRuntimeServer>>|undefined;
async function start(){server=await startRuntimeServer({socketPath,databasePath,capability})}
async function request(operation:string,payload?:unknown,secret=capability):Promise<RuntimeResponse>{const socket=createConnection(socketPath);await once(socket,"connect");socket.write(JSON.stringify({type:"hello",version:1,capability:secret})+"\n");let data="";const line=async()=>{while(!data.includes("\n")){const [chunk]=await once(socket,"data") as [Buffer];data+=chunk.toString()}const i=data.indexOf("\n"),value=data.slice(0,i);data=data.slice(i+1);return value};const hello=JSON.parse(await line()) as RuntimeResponse;if(!hello.ok){socket.destroy();return hello}socket.write(JSON.stringify({version:1,requestId:randomUUID(),operation,payload})+"\n");const response=JSON.parse(await line()) as RuntimeResponse;socket.destroy();return response}
beforeEach(async()=>{dir=await mkdtemp(join(tmpdir(),"sidon-runtime-"));socketPath=join(dir,"runtime.sock");databasePath=join(dir,"sidon.sqlite3");capability=randomUUID()+randomUUID();await start()});
afterEach(async()=>{if(server){await new Promise<void>(resolve=>server!.close(()=>resolve()));server=undefined}await rm(dir,{recursive:true,force:true})});
test("authenticates the native host and answers health checks",async()=>{const r=await request("health.get");assert.equal(r.ok,true);assert.equal((r.result as {status:string}).status,"ready")});
test("rejects an incorrect launch capability",async()=>{const r=await request("health.get",{},"incorrect-secret");assert.equal(r.ok,false);assert.equal(r.error?.code,"UNAUTHENTICATED")});
test("creates tasks and makes retries idempotent",async()=>{const payload={title:"Build the runtime",description:"Phase 0",idempotencyKey:randomUUID()};const a=await request("tasks.create",payload),b=await request("tasks.create",payload);const first=a.result as {task:{id:string};replayed:boolean},second=b.result as {task:{id:string};replayed:boolean};assert.equal(a.ok,true);assert.equal(b.ok,true);assert.equal(first.task.id,second.task.id);assert.equal(first.replayed,false);assert.equal(second.replayed,true)});
test("rejects invalid task input",async()=>{const r=await request("tasks.create",{title:"",description:"",idempotencyKey:"invalid"});assert.equal(r.ok,false);assert.equal(r.error?.code,"VALIDATION_FAILED")});
test("persists tasks across runtime server restarts",async()=>{const payload={title:"Survive a restart",description:"",idempotencyKey:randomUUID()};assert.equal((await request("tasks.create",payload)).ok,true);await new Promise<void>(resolve=>server!.close(()=>resolve()));server=undefined;await start();const result=await request("tasks.list",{limit:20});assert.ok((result.result as {tasks:Array<{title:string}>}).tasks.some(task=>task.title===payload.title))});

test("rejects idempotency-key reuse with different task data",async()=>{const key=randomUUID();const first=await request("tasks.create",{title:"Original task",description:"",idempotencyKey:key});const second=await request("tasks.create",{title:"Changed task",description:"",idempotencyKey:key});assert.equal(first.ok,true);assert.equal(second.ok,false);assert.equal(second.error?.code,"IDEMPOTENCY_CONFLICT")});
test("applies task-list limits",async()=>{for(let i=0;i<3;i++)await request("tasks.create",{title:`Task ${i}`,description:"",idempotencyKey:randomUUID()});const result=await request("tasks.list",{limit:2});assert.equal((result.result as {tasks:unknown[]}).tasks.length,2)});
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

test("assigns new tasks to the authenticated host principal's Phase 0 scope",async()=>{
 const r=await request("tasks.create",{title:"Trusted scope",description:"",idempotencyKey:randomUUID()});
 assert.equal(r.ok,true);
 const task=(r.result as {task:{organizationId:string;ventureId:string}}).task;
 assert.equal(task.organizationId,"founder");
 assert.equal(task.ventureId,"sandbox");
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
 const first=await request("tasks.create",{title:"First scope",description:"",idempotencyKey:key});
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

test("filters operations by project when a project scope is selected",async()=>{
 const one=await request("operations.create",{scope:{organizationId:"founder",ventureId:"sandbox",projectId:"project-one"},objective:"Project one work",category:"engineering"});
 const two=await request("operations.create",{scope:{organizationId:"founder",ventureId:"sandbox",projectId:"project-two"},objective:"Project two work",category:"engineering"});
 const firstId=(one.result as {operation:{id:string}}).operation.id;
 const secondId=(two.result as {operation:{id:string}}).operation.id;
 const listed=await request("operations.list",{scope:{organizationId:"founder",ventureId:"sandbox",projectId:"project-one"},limit:20});
 const ids=(listed.result as {operations:Array<{id:string}>}).operations.map(item=>item.id);
 assert.ok(ids.includes(firstId));
 assert.ok(!ids.includes(secondId));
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

function procedurePayload(id = "engineering.release") {
 return {
  id, version:"1.0.0", title:"Engineering release", domain:"engineering", ownerRole:"operations-manager",
  trigger:"A release candidate is ready", purpose:"Safely validate and release a software change",
  scope:"Founder organization software projects", exclusions:[], applicableRiskClasses:["moderate","high"],
  requiredInputContracts:["release.candidate.v1"], preconditions:["All required tests have results"],
  steps:[{id:"verify-release",order:1,title:"Verify release",instructions:"Review tests and release evidence",
   responsibleRole:"release-reviewer",requiredSkillRefs:[],toolRefs:["repository.read"],permissionRefs:["repository.read"],
   outputContracts:["release.verification.v1"],evidenceRequired:["test-report"]}],
  acceptanceCriteria:[{id:"tests-passed",description:"Mandatory tests passed",verificationMethod:"automated",evidenceType:"test_result"}],
  exceptionRules:["Stop on failed mandatory tests"],recoveryPlan:"Return to planning and preserve the failed release candidate",
  evaluationSuiteRef:"evals.release-procedure.v1"
 };
}

test("creates and retrieves immutable procedure versions through authenticated commands",async()=>{
 const created=await request("procedures.create",{scope:{organizationId:"founder",ventureId:"sandbox"},definition:procedurePayload()});
 assert.equal(created.ok,true);
 const procedure=(created.result as {definition:{createdBy:string;contentDigest:string};currentLifecycle:string});
 assert.equal(procedure.currentLifecycle,"draft");
 assert.equal(procedure.definition.createdBy,"founder:local");
 assert.match(procedure.definition.contentDigest,/^[a-f0-9]{64}$/);
 const listed=await request("procedures.list",{scope:{organizationId:"founder",ventureId:"sandbox"},limit:20});
 assert.equal(listed.ok,true);
 assert.ok((listed.result as {procedures:Array<{definition:{id:string}}>}).procedures.some(item=>item.definition.id==="engineering.release"));
 const fetched=await request("procedures.get",{scope:{organizationId:"founder",ventureId:"sandbox"},procedureId:"engineering.release",version:"1.0.0"});
 assert.equal(fetched.ok,true);
 const history=await request("procedures.history",{scope:{organizationId:"founder",ventureId:"sandbox"},procedureId:"engineering.release",version:"1.0.0"});
 assert.equal(history.ok,true);
 assert.equal((history.result as {lifecycleEvents:Array<unknown>}).lifecycleEvents.length,1);
});

test("procedure creation rejects caller-supplied lifecycle authorship and digest",async()=>{
 const r=await request("procedures.create",{scope:{organizationId:"founder",ventureId:"sandbox"},definition:{
  ...procedurePayload(),lifecycle:"published",createdBy:"attacker",createdAt:"2000-01-01T00:00:00.000Z",contentDigest:"a".repeat(64)
 }});
 assert.equal(r.ok,false);
 assert.equal(r.error?.code,"VALIDATION_FAILED");
});

test("procedure review identity is host-derived and authors cannot review their own SOP",async()=>{
 const created=await request("procedures.create",{scope:{organizationId:"founder",ventureId:"sandbox"},definition:procedurePayload()});
 assert.equal(created.ok,true);
 const spoof=await request("procedures.review",{scope:{organizationId:"founder",ventureId:"sandbox"},procedureId:"engineering.release",version:"1.0.0",decision:"approved",checklistPassed:true,securityReviewPassed:true,reportRef:"artifact://review",findings:[],reviewerId:"independent-reviewer",reviewedAt:"2000-01-01T00:00:00.000Z"});
 assert.equal(spoof.ok,false);
 assert.equal(spoof.error?.code,"VALIDATION_FAILED");
 const selfReview=await request("procedures.review",{scope:{organizationId:"founder",ventureId:"sandbox"},procedureId:"engineering.release",version:"1.0.0",decision:"approved",checklistPassed:true,securityReviewPassed:true,reportRef:"artifact://review",findings:[]});
 assert.equal(selfReview.ok,false);
 assert.equal(selfReview.error?.code,"INDEPENDENT_REVIEW_REQUIRED");
});

test("procedure lifecycle commands reject caller-supplied actor and approval claims",async()=>{
 await request("procedures.create",{scope:{organizationId:"founder",ventureId:"sandbox"},definition:procedurePayload()});
 const r=await request("procedures.transition",{scope:{organizationId:"founder",ventureId:"sandbox"},procedureId:"engineering.release",version:"1.0.0",target:"reviewed",reason:"Review",actorId:"attacker",occurredAt:"2000-01-01T00:00:00.000Z",guards:{checklistPassed:true}});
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
 const history=await request("procedures.history",{scope,procedureId:procedure.definition.id,version:"1.0.0"});
 const events=(history.result as {lifecycleEvents:Array<{toStatus:string;actorId:string}>}).lifecycleEvents;
 assert.equal(events[0]?.toStatus,"draft");
 assert.equal(events[0]?.actorId,"founder:local");
});
test("procedure commands reject caller-supplied authorship, review identity and timestamps",async()=>{
 const scope={organizationId:"founder",ventureId:"sandbox"};
 const spoofedDefinition={...procedureDraftInput,createdBy:"attacker",contentDigest:"a".repeat(64)};
 const create=await request("procedures.create",{scope,definition:spoofedDefinition});
 assert.equal(create.ok,false);
 assert.equal(create.error?.code,"VALIDATION_FAILED");
 const created=await request("procedures.create",{scope,definition:{...procedureDraftInput,id:"engineering.review-guard"}});
 const procedure=created.result as {definition:{id:string}};
 const review=await request("procedures.review",{scope,procedureId:procedure.definition.id,version:"1.0.0",decision:"approved",checklistPassed:true,securityReviewPassed:true,reportRef:"artifact://self-review",findings:[],reviewerId:"attacker",reviewedAt:"2000-01-01T00:00:00.000Z"});
 assert.equal(review.ok,false);
 assert.equal(review.error?.code,"VALIDATION_FAILED");
});
test("authors cannot self-review or self-approve procedure drafts, and drafts cannot be published",async()=>{
 const scope={organizationId:"founder",ventureId:"sandbox"};
 const created=await request("procedures.create",{scope,definition:{...procedureDraftInput,id:"engineering.separation-of-duties"}});
 const procedure=created.result as {definition:{id:string}};
 const review=await request("procedures.review",{scope,procedureId:procedure.definition.id,version:"1.0.0",decision:"approved",checklistPassed:true,securityReviewPassed:true,reportRef:"artifact://review",findings:[]});
 assert.equal(review.ok,false);
 assert.equal(review.error?.code,"INDEPENDENT_REVIEW_REQUIRED");
 const approve=await request("procedures.transition",{scope,procedureId:procedure.definition.id,version:"1.0.0",target:"approved",reason:"Attempt self-approval"});
 assert.equal(approve.ok,false);
 assert.equal(approve.error?.code,"INDEPENDENT_REVIEW_REQUIRED");
 const publish=await request("procedures.transition",{scope,procedureId:procedure.definition.id,version:"1.0.0",target:"published",reason:"Attempt to publish draft"});
 assert.equal(publish.ok,false);
 assert.equal(publish.error?.code,"TRANSITION_NOT_ALLOWED");
});

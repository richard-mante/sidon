import {closeSync,readSync} from "node:fs";
import {startRuntimeServer} from "./server.js";
function readCapability(fd:number){const chunks:Buffer[]=[],buffer=Buffer.alloc(256);try{while(true){const count=readSync(fd,buffer,0,buffer.length,null);if(count===0)break;chunks.push(Buffer.from(buffer.subarray(0,count)))}}finally{closeSync(fd)}return Buffer.concat(chunks).toString("utf8")}
const socketIndex=process.argv.indexOf("--socket"),databaseIndex=process.argv.indexOf("--database"),fd=Number(process.env.SIDON_CAPABILITY_FD);
if(socketIndex<0||databaseIndex<0||!Number.isInteger(fd)||fd<3)throw new Error("Runtime must be started by the SIDON native host.");
const socketPath=process.argv[socketIndex+1],databasePath=process.argv[databaseIndex+1];if(!socketPath||!databasePath)throw new Error("Runtime startup arguments are incomplete.");
const capability=readCapability(fd);if(capability.length<32)throw new Error("Runtime launch capability is invalid.");
const server=await startRuntimeServer({socketPath,databasePath,capability});
const shutdown=()=>server.close();process.once("SIGTERM",shutdown);process.once("SIGINT",shutdown);

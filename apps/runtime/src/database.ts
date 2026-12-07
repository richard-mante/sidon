import { chmodSync } from "node:fs";
import Database from "better-sqlite3";
import { initializeAgentRegistry } from "./agent-registry.js";
import { initializeControlStore } from "./control-store.js";
import { initializeIdentityStore } from "./identity-store.js";
import { initializeOperationStore } from "./operation-store.js";
import { initializeOrganizationStore } from "./organization-store.js";
import { initializePolicyStore } from "./policy-store.js";
import { initializeProcedureRegistry } from "./procedure-registry.js";
import { initializeTaskStore } from "./task-store.js";

export function openRuntimeDatabase(path: string): Database.Database {
  const db = new Database(path);
  chmodSync(path, 0o600);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  initializeOrganizationStore(db);
  initializeTaskStore(db);
  initializeOperationStore(db);
  initializeAgentRegistry(db);
  initializeProcedureRegistry(db);
  initializePolicyStore(db);
  initializeControlStore(db);
  initializeIdentityStore(db);
  return db;
}

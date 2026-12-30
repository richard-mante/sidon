import { chmodSync } from "node:fs";
import Database from "better-sqlite3";
import { initializeAgentEvaluationStore, initializeAgentRegistry } from "./agent-registry.js";
import { initializeProjectStore } from "./project-store.js";
import { initializeModelHubStore } from "./model-hub-store.js";
import { initializeAgentExecutionStore } from "./agent-execution-store.js";
import { initializeAgentRunStore, migrateAgentRunModelRouting } from "./agent-run-store.js";
import { initializeAgentRunWorkerStore } from "./agent-run-worker.js";
import { initializeAgentRunEvidenceStore, initializeToolInvocationBroker } from "./tool-invocation-broker.js";
import { initializeControlStore } from "./control-store.js";
import { initializeIdentityStore } from "./identity-store.js";
import { initializeOperationStore } from "./operation-store.js";
import { initializeOrganizationStore } from "./organization-store.js";
import { initializePolicyStore } from "./policy-store.js";
import { initializeProcedureRegistry } from "./procedure-registry.js";
import { initializeTaskStore, migrateTaskIdempotencyScope, migrateTasksToWorkspaceContext, migrateTasksToStatusLifecycle, initializeWorkspaceTaskEditHistory, migrateTasksToArchiveLifecycle } from "./task-store.js";
import { initializeConversationStore } from "./conversation-store.js";
import { migrateConversationsToWorkspaceContext } from "./workspace-conversation-store.js";
import { migrateKnowledgeToWorkspaceContext } from "./workspace-knowledge-store.js";
import { migrateKnowledgeGraphToWorkspaceContext } from "./workspace-knowledge-graph-store.js";
import { initializeKnowledgeStore } from "./knowledge-store.js";
import { initializeKnowledgeSearch } from "./knowledge-search.js";
import { initializeKnowledgeGraph } from "./knowledge-graph.js";
import { initializeWorkspaceAuthorization } from "./workspace-authorization.js";
import { initializeWorkspaceInvitations } from "./workspace-invitation-store.js";
import { initializeWorkspaceOwnerTransfers } from "./workspace-owner-transfer-store.js";
import { initializeWorkspaceRegistry } from "./workspace-registry-store.js";
import { initializePersonalWorkspaceRegistry, initializeWorkspaceMembershipRegistry } from "./workspace-membership-registry.js";

type Migration = (db: Database.Database) => void;

// Keep applied migrations immutable. Add a new numbered migration instead of
// changing the contents of an existing migration.
const migrations: Record<number, Migration> = {
  1(db) {
    initializeOrganizationStore(db);
    initializeTaskStore(db);
    initializeOperationStore(db);
    initializeAgentRegistry(db);
    initializeProcedureRegistry(db);
    initializePolicyStore(db);
    initializeControlStore(db);
    initializeIdentityStore(db);
  },
  2(db) {
    initializeConversationStore(db);
  },
  3(db) {
    initializeKnowledgeStore(db);
  },
  4(db) {
    initializeKnowledgeSearch(db);
  },
  5(db) {
    initializeKnowledgeGraph(db);
  },
  6(db) {
    initializeAgentExecutionStore(db);
  },
  7(db) {
    initializeWorkspaceAuthorization(db);
  },
  8(db) {
    initializeWorkspaceInvitations(db);
  },
  9(db) {
    migrateTaskIdempotencyScope(db);
  },
  10(db) {
    initializeWorkspaceOwnerTransfers(db);
  },
  11(db) {
    initializeWorkspaceRegistry(db);
  },
  12(db) {
    initializeWorkspaceRegistry(db);
    initializeWorkspaceMembershipRegistry(db);
  },
  13(db) {
    initializePersonalWorkspaceRegistry(db);
  },
  14(db) {
    migrateTasksToWorkspaceContext(db);
  },
  15(db) {
    migrateTasksToStatusLifecycle(db);
  },
  16(db) {
    initializeWorkspaceTaskEditHistory(db);
  },
  17(db) {
    migrateTasksToArchiveLifecycle(db);
  },
  18(db) {
    migrateConversationsToWorkspaceContext(db);
  },
  19(db) {
    migrateKnowledgeToWorkspaceContext(db);
    initializeKnowledgeSearch(db);
  },
  20(db) {
    migrateKnowledgeGraphToWorkspaceContext(db);
  },
  21(db) {
    initializeAgentRunStore(db);
  },
  22(db) {
    initializeAgentRunWorkerStore(db);
  },
  23(db) {
    initializeToolInvocationBroker(db);
  },
  24(db) {
    initializeProjectStore(db);
  },
  25(db) {
    initializeModelHubStore(db);
  },
  26(db) {
    migrateAgentRunModelRouting(db);
  },
  27(db) {
    initializeAgentRunEvidenceStore(db);
  },
  28(db) {
    initializeAgentEvaluationStore(db);
  }
};

const latestSchemaVersion = Math.max(0, ...Object.keys(migrations).map(Number));

function migrateRuntimeDatabase(db: Database.Database): void {
  const currentVersion = Number(db.pragma("user_version", { simple: true }));
  if (!Number.isInteger(currentVersion) || currentVersion < 0) {
    throw new Error("Runtime database schema version is invalid.");
  }
  if (currentVersion > latestSchemaVersion) {
    throw new Error(
      `Runtime database schema version ${currentVersion} is newer than this SIDON runtime supports (${latestSchemaVersion}).`
    );
  }

  for (let version = currentVersion + 1; version <= latestSchemaVersion; version += 1) {
    const migration = migrations[version];
    if (!migration) throw new Error(`Runtime database migration ${version} is unavailable.`);
    db.transaction(() => {
      migration(db);
      db.pragma(`user_version = ${version}`);
    })();
  }
}

export function openRuntimeDatabase(path: string): Database.Database {
  const db = new Database(path);
  try {
    chmodSync(path, 0o600);
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    migrateRuntimeDatabase(db);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}

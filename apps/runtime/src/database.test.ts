import assert from "node:assert/strict";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openRuntimeDatabase } from "./database.js";

test("runtime database bootstrap applies private SQLite defaults", () => {
  const directory = mkdtempSync(join(tmpdir(), "sidon-runtime-db-"));
  const databasePath = join(directory, "runtime.sqlite");
  const db = openRuntimeDatabase(databasePath);

  try {
    assert.equal(db.pragma("journal_mode", { simple: true }), "wal");
    assert.equal(db.pragma("foreign_keys", { simple: true }), 1);
    assert.equal(statSync(databasePath).mode & 0o777, 0o600);
  } finally {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  }
});

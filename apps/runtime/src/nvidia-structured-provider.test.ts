import assert from "node:assert/strict";
import test from "node:test";
import { runNvidiaStructuredPrediction } from "./nvidia-structured-provider.js";
import { NvidiaSpecialistProviderError } from "./nvidia-specialist-provider.js";

const apiKey = `nvapi-${"c".repeat(48)}`;
const table = (columns: string[], rows: unknown[][]) => ({ format: "arrays", columns, rows });

const tabularPayload = {
  model: "kumo-tabular",
  task: {
    kind: "classification",
    target: { column_name: "target_col", dtype: "string", classes: ["no", "yes"], positive_class: "yes" }
  },
  schema: {
    instance_table: {
      columns: {
        row_id: { dtype: "string", stype: "ID" },
        age: { dtype: "int64", stype: "numerical" },
        country: { dtype: "string", stype: "categorical" },
        target_col: { dtype: "string", stype: "categorical" }
      },
      primary_key: "row_id"
    },
    related_tables: {},
    relationships: []
  },
  context: {
    instance_table: table(["row_id", "age", "country", "target_col"], [
      ["ctx-0", 34, "US", "yes"],
      ["ctx-1", 52, "CA", "no"]
    ]),
    related_tables: {}
  },
  predict: {
    instance_table: table(["row_id", "age", "country"], [["q-0", 29, "US"]]),
    related_tables: {}
  },
  output: { fields: ["prediction", "probabilities"] }
};

const relationalPayload = {
  model: "kumo-relational",
  task: {
    kind: "binary_classification",
    target: { column_name: "TARGET", dtype: "bool", classes: ["false", "true"], positive_class: "true" },
    entity_table_names: ["users"],
    anchor_time_column: "__kumo_anchor_time"
  },
  schema: {
    instance_table: {
      columns: {
        instance_id: { dtype: "int64", stype: "ID", nullable: false },
        user_ref: { dtype: "int64", stype: "ID" },
        TARGET: { dtype: "bool", stype: "categorical" }
      },
      primary_key: ["instance_id"]
    },
    related_tables: {
      users: {
        columns: {
          instance_id: { dtype: "int64", stype: "ID", nullable: false },
          user_id: { dtype: "int64", stype: "ID" },
          plan: { dtype: "string", stype: "categorical" }
        },
        primary_key: ["instance_id", "user_id"]
      }
    },
    relationships: [
      { source_columns: ["user_ref"], target_table: "users", target_columns: ["user_id"] }
    ]
  },
  context: {
    instance_table: table(["instance_id", "user_ref", "TARGET"], [[0, 10, true], [1, 11, false]]),
    related_tables: {
      users: table(["instance_id", "user_id", "plan"], [[0, 10, "pro"], [1, 11, "free"]])
    }
  },
  predict: {
    instance_table: table(["instance_id", "user_ref"], [[2, 12]]),
    related_tables: {
      users: table(["instance_id", "user_id", "plan"], [[2, 12, "pro"]])
    }
  },
  output: { fields: ["prediction", "probabilities"] }
};

const response = (model: string) => ({
  id: "pred-001",
  model,
  predictions: [{ id: "q-0", row_index: 0, prediction: "yes", probabilities: { no: 0.2, yes: 0.8 } }],
  metadata: { task_kind: "classification" }
});
const mockResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "content-type": "application/json" }
});

test("Kumo Tabular sends a validated in-context classification payload", async () => {
  let url = "";
  let headers: Headers | undefined;
  let body: Record<string, unknown> | undefined;
  const fetcher: typeof fetch = async (input, init) => {
    url = String(input);
    headers = new Headers(init?.headers);
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return mockResponse(response("kumo-tabular"));
  };
  const result = await runNvidiaStructuredPrediction("nvidia/kumo-tabular", tabularPayload, apiKey, fetcher);
  assert.equal(url, "https://ai.api.nvidia.com/v1/structured-data/nvidia/kumo-tabular/predictions");
  assert.equal(headers?.get("authorization"), `Bearer ${apiKey}`);
  assert.equal(body?.model, "kumo-tabular");
  assert.equal(result.predictions.length, 1);
  assert.equal(result.predictions[0]?.prediction, "yes");
});

test("Kumo Relational preserves entity/fact tables and relationships", async () => {
  let body: Record<string, unknown> | undefined;
  const fetcher: typeof fetch = async (_input, init) => {
    body = JSON.parse(String(init?.body)) as Record<string, unknown>;
    return mockResponse({
      ...response("kumo-relational"),
      predictions: [{ id: "2", row_index: 0, prediction: true, probabilities: { false: 0.1, true: 0.9 } }]
    });
  };
  const result = await runNvidiaStructuredPrediction("nvidia/kumo-relational", relationalPayload, apiKey, fetcher);
  assert.equal(body?.model, "kumo-relational");
  const schema = body?.schema as { relationships: unknown[] };
  assert.equal(schema.relationships.length, 1);
  const context = body?.context as { related_tables: Record<string, unknown> };
  assert.ok(context.related_tables.users);
  assert.equal(result.predictions[0]?.prediction, true);
});

test("Kumo adapters reject unknown models, mismatched task envelopes and invalid table rows", async () => {
  let called = false;
  const fetcher: typeof fetch = async () => { called = true; return mockResponse({}); };
  await assert.rejects(
    () => runNvidiaStructuredPrediction("nvidia/unknown", tabularPayload, apiKey, fetcher),
    (error: unknown) => error instanceof NvidiaSpecialistProviderError && error.code === "NVIDIA_SPECIALIST_MODEL_NOT_SUPPORTED"
  );
  await assert.rejects(
    () => runNvidiaStructuredPrediction("nvidia/kumo-relational", tabularPayload, apiKey, fetcher),
    (error: unknown) => error instanceof NvidiaSpecialistProviderError && error.code === "NVIDIA_SPECIALIST_REQUEST_FAILED"
  );
  const malformed = structuredClone(tabularPayload);
  malformed.context.instance_table.rows[0]!.pop();
  await assert.rejects(
    () => runNvidiaStructuredPrediction("nvidia/kumo-tabular", malformed, apiKey, fetcher),
    (error: unknown) => error instanceof NvidiaSpecialistProviderError && error.code === "NVIDIA_SPECIALIST_REQUEST_FAILED"
  );
  assert.equal(called, false);
});

test("Kumo adapters reject incomplete or out-of-order prediction responses", async () => {
  const fetcher: typeof fetch = async () => mockResponse({
    id: "pred-001",
    model: "kumo-tabular",
    predictions: [],
    metadata: { task_kind: "classification" }
  });
  await assert.rejects(
    () => runNvidiaStructuredPrediction("nvidia/kumo-tabular", tabularPayload, apiKey, fetcher),
    (error: unknown) => error instanceof NvidiaSpecialistProviderError && error.code === "NVIDIA_SPECIALIST_INVALID_RESPONSE"
  );
});

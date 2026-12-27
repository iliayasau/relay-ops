import { test } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { openStore } from "../server/store.ts";
import { createApp } from "../server/app.ts";

test("malformed percent-encoded incident identifiers return a client error", async () => {
  const store = openStore(":memory:");
  const app = createApp(store);
  const before = store.snapshot();
  try {
    for (const id of ["%ZZ", "%", "%E0%A4%A"]) {
      const response = await request(app)
        .patch(`/api/incidents/${id}`)
        .send({})
        .expect(400);
      assert.equal(response.body.error, "Invalid incident identifier.");
    }
    assert.deepEqual(store.snapshot(), before);
  } finally {
    store.db.close();
  }
});

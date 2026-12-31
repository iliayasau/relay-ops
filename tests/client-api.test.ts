import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { api, ApiError } from "../src/api.ts";

test("client preserves HTTP error status and handles non-JSON gateway responses", async () => {
  const server = createServer((req, res) => {
    if (req.url === "/html") {
      res.writeHead(502, { "Content-Type": "text/html" });
      res.end("<html>Bad Gateway</html>");
    } else if (req.url === "/empty") {
      res.writeHead(503);
      res.end();
    } else if (req.url === "/json") {
      res.writeHead(409, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Refresh before saving." }));
    } else {
      res.writeHead(201, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ id: 42 }));
    }
  });
  server.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    for (const [path, status] of [
      ["/html", 502],
      ["/empty", 503],
    ] as const) {
      await assert.rejects(api(base + path), (error: unknown) => {
        assert.ok(error instanceof ApiError);
        assert.equal(error.status, status);
        assert.equal(error.message, "Request failed. Please try again.");
        return true;
      });
    }
    await assert.rejects(api(base + "/json"), (error: unknown) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 409);
      assert.equal(error.message, "Refresh before saving.");
      return true;
    });
    assert.deepEqual(await api(base + "/ok", { title: "Incident" }), {
      id: 42,
    });
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

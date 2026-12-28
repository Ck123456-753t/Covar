import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";

import { createApp } from "../src/app.js";

async function withServer(app, callback) {
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

  try {
    const address = server.address();
    await callback(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

test("liveness remains available without a database", async () => {
  await withServer(createApp({ getDatabaseStatus: () => "unavailable" }), async (url) => {
    const response = await fetch(`${url}/api/v1/health/live`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.status, "alive");
    assert.equal(response.headers.get("cache-control"), "no-store");
  });
});

test("readiness clearly reports database unavailability", async () => {
  await withServer(createApp({ getDatabaseStatus: () => "unavailable" }), async (url) => {
    const response = await fetch(`${url}/api/v1/health/ready`);
    const body = await response.json();

    assert.equal(response.status, 503);
    assert.equal(body.status, "not_ready");
    assert.equal(body.database, "unavailable");
  });
});

test("health reports connected status without exposing private data", async () => {
  await withServer(createApp({ getDatabaseStatus: () => "connected" }), async (url) => {
    const response = await fetch(`${url}/api/v1/health`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.status, "operational");
    assert.equal(body.database, "connected");
    assert.equal(body.encryption, "not_yet_implemented");
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(Object.hasOwn(body, "password"), false);
    assert.equal(Object.hasOwn(body, "message"), false);
  });
});

test("unknown resources use the standard JSON error", async () => {
  await withServer(createApp(), async (url) => {
    const response = await fetch(`${url}/not-a-resource`);
    const body = await response.json();

    assert.equal(response.status, 404);
    assert.deepEqual(body, { error: "RESOURCE_NOT_FOUND" });
  });
});
import test from "node:test";
import assert from "node:assert/strict";
import { createServer, request as httpRequest } from "node:http";

import { createApp } from "../src/app.js";

function createTestApp(options = {}) {
  return createApp({ enableRateLimit: false, ...options });
}

function testFetch(url, options = {}) {
  return new Promise((resolve, reject) => {
    const target = new URL(url);
    const request = httpRequest(target, {
      method: options.method || "GET",
      headers: { connection: "close", ...(options.headers || {}) }
    }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => {
        const body = Buffer.concat(chunks).toString();
        resolve({
          status: response.statusCode,
          headers: { get: (name) => response.headers[name.toLowerCase()] || null },
          async json() { return body ? JSON.parse(body) : null; },
          async text() { return body; }
        });
      });
    });
    request.on("error", reject);
    if (options.body) request.write(options.body);
    request.end();
  });
}

async function withServer(app, callback) {
  const server = createServer(app);
  const sockets = new Set();
  server.on("connection", (socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));

  try {
    const address = server.address();
    await callback(`http://127.0.0.1:${address.port}`);
  } finally {
    for (const socket of sockets) socket.destroy();
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

test("liveness remains available without a database", async () => {
  await withServer(createTestApp({ getDatabaseStatus: () => "unavailable" }), async (url) => {
    const response = await testFetch(`${url}/api/v1/health/live`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.status, "alive");
    assert.equal(response.headers.get("cache-control"), "no-store");
  });
});

test("readiness clearly reports database unavailability", async () => {
  await withServer(createTestApp({ getDatabaseStatus: () => "unavailable" }), async (url) => {
    const response = await testFetch(`${url}/api/v1/health/ready`);
    const body = await response.json();

    assert.equal(response.status, 503);
    assert.equal(body.status, "not_ready");
    assert.equal(body.database, "unavailable");
  });
});

test("health reports connected status without exposing private data", async () => {
  await withServer(createTestApp({ getDatabaseStatus: () => "connected" }), async (url) => {
    const response = await testFetch(`${url}/api/v1/health`);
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
  await withServer(createTestApp(), async (url) => {
    const response = await testFetch(`${url}/not-a-resource`);
    const body = await response.json();

    assert.equal(response.status, 404);
    assert.deepEqual(body, { error: "RESOURCE_NOT_FOUND" });
  });
});

test("deployed frontend origin passes credentialed CORS preflight", async () => {
  await withServer(createTestApp({ getDatabaseStatus: () => "unavailable" }), async (url) => {
    const response = await testFetch(`${url}/api/v1/auth/login`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://covar-mobile.vercel.app",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type,x-csrf-token"
      }
    });

    assert.equal(response.status, 204);
    assert.equal(response.headers.get("access-control-allow-origin"), "https://covar-mobile.vercel.app");
    assert.equal(response.headers.get("access-control-allow-credentials"), "true");
  });
});

test("unapproved frontend origin is rejected", async () => {
  await withServer(createTestApp({ getDatabaseStatus: () => "unavailable" }), async (url) => {
    const response = await testFetch(`${url}/api/v1/auth/login`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://example.com",
        "Access-Control-Request-Method": "POST"
      }
    });
    const body = await response.json();

    assert.equal(response.status, 403);
    assert.equal(body.error, "CORS_ORIGIN_NOT_ALLOWED");
  });
});
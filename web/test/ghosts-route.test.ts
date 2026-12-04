import assert from "node:assert/strict";
import test from "node:test";

import { isSameOriginRequest, POST } from "../src/app/api/ghosts/route";

const endpoint = "https://city.example/api/ghosts";

function actionRequest(headers: HeadersInit = {}, body = JSON.stringify({ id: "ghost-1", action: "approve" })) {
  return new Request(endpoint, { method: "POST", headers, body });
}

async function errorBody(response: Response): Promise<{ error: string }> {
  return response.json() as Promise<{ error: string }>;
}

test("same-origin validation accepts Origin or fallback Referer and rejects missing or cross-origin sources", () => {
  assert.equal(isSameOriginRequest(actionRequest({ origin: "https://city.example" })), true);
  assert.equal(isSameOriginRequest(actionRequest({ referer: "https://city.example/haunts" })), true);
  assert.equal(isSameOriginRequest(actionRequest()), false);
  assert.equal(isSameOriginRequest(actionRequest({ origin: "https://attacker.example" })), false);
  assert.equal(isSameOriginRequest(actionRequest({ referer: "https://attacker.example/haunts" })), false);
});

test("same-origin validation accepts the host the browser addressed when Next.js reports localhost", () => {
  const local = new Request("http://localhost:3000/api/ghosts", { method: "POST", headers: { origin: "http://127.0.0.1:3000", host: "127.0.0.1:3000" } });
  assert.equal(isSameOriginRequest(local), true);
  const proxied = new Request("http://localhost:8080/api/ghosts", { method: "POST", headers: { origin: "https://city.example", "x-forwarded-host": "city.example" } });
  assert.equal(isSameOriginRequest(proxied), true);
});

test("same-origin validation still rejects another site when the host names the city", () => {
  const attack = new Request("http://localhost:3000/api/ghosts", { method: "POST", headers: { origin: "https://attacker.example", host: "127.0.0.1:3000" } });
  assert.equal(isSameOriginRequest(attack), false);
  const forged = new Request("http://localhost:3000/api/ghosts", { method: "POST", headers: { origin: "https://attacker.example", "x-forwarded-host": "city.example" } });
  assert.equal(isSameOriginRequest(forged), false);
});

test("POST rejects cross-site or missing-origin ghost actions before parsing the body", async () => {
  const requestHeaders: Array<Record<string, string>> = [
    { "content-type": "application/json" },
    { origin: "https://attacker.example", "content-type": "application/json" },
  ];
  for (const headers of requestHeaders) {
    const response = await POST(actionRequest(headers, "not json"));
    assert.equal(response.status, 403);
    assert.deepEqual(await errorBody(response), { error: "Ghost actions require a same-origin request." });
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
});

test("POST requires application/json after verifying the request origin", async () => {
  const response = await POST(actionRequest({ origin: "https://city.example", "content-type": "text/plain" }));
  assert.equal(response.status, 415);
  assert.deepEqual(await errorBody(response), { error: "Ghost action requests require application/json." });
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("POST accepts JSON media-type parameters and preserves burial validation", async () => {
  const response = await POST(actionRequest(
    { origin: "https://city.example", "content-type": "application/json; charset=utf-8" },
    JSON.stringify({ id: "ghost-1", action: "bury", reason: " \n\t " }),
  ));
  assert.equal(response.status, 400);
  assert.deepEqual(await errorBody(response), { error: "A burial reason is required." });
  assert.equal(response.headers.get("cache-control"), "no-store");
});

import assert from "node:assert/strict";
import test from "node:test";

import { notifierInternals, notifyNewDecisionGhost } from "../src/notifier.js";

const notification = {
  ghostId: "ghost-notify-1",
  label: "decisions.md:4",
  reason: "The owner must review this dependency.",
  source: ".kiro/steering/decisions.md:4",
  surface: "cli" as const,
};

async function settled(): Promise<void> {
  await new Promise<void>((resolvePromise) => setImmediate(resolvePromise));
}

test("macOS notification passes title and body through osascript argv", async () => {
  let call: { file: string; args: readonly string[] } | undefined;
  notifyNewDecisionGhost(notification, {
    platform: "darwin",
    environment: { HAUNTED_OFFICE_NOTIFY: "macos", HAUNTED_OFFICE_CITY_URL: "https://city.example" },
    execFile: ((file, args, callback) => {
      call = { file, args: args as readonly string[] };
      callback(null, "", "");
      return undefined as never;
    }) as typeof import("node:child_process").execFile,
  });
  await settled();

  assert.equal(call?.file, "osascript");
  assert.deepEqual(call?.args.slice(0, 2), ["-e", notifierInternals.APPLESCRIPT]);
  assert.equal(call?.args[2], "Kiro needs your decision");
  assert.match(call?.args[3] ?? "", /decisions\.md:4[\s\S]*https:\/\/city\.example/u);
  assert.doesNotMatch(notifierInternals.APPLESCRIPT, /Kiro needs your decision|decisions\.md|owner must/u);
});

test("webhook formats send only narrow decision fields", async () => {
  for (const format of ["json", "slack", "discord", "ntfy"] as const) {
    const requests: Request[] = [];
    notifyNewDecisionGhost(notification, {
      environment: {
        HAUNTED_OFFICE_NOTIFY_WEBHOOK: "https://notify.example/hook?token=secret-token",
        HAUNTED_OFFICE_NOTIFY_FORMAT: format,
        HAUNTED_OFFICE_CITY_URL: "https://city.example",
      },
      fetchImpl: async (input, init) => {
        requests.push(new Request(input, init));
        return new Response("ok", { status: 200 });
      },
    });
    await settled();
    const request = requests[0];
    assert.ok(request, format);
    const body = await request.text();
    assert.doesNotMatch(body, /secret-token|raw tool input|file contents/i);
    assert.doesNotMatch(JSON.stringify([...request.headers]), /secret-token/i);
    if (format === "json") {
      assert.deepEqual(JSON.parse(body), {
        event: "decision_ghost_created",
        ghostId: "ghost-notify-1",
        label: "decisions.md:4",
        reason: "The owner must review this dependency.",
        source: ".kiro/steering/decisions.md:4",
        surface: "cli",
        cityUrl: "https://city.example",
      });
    } else if (format === "slack") {
      assert.match(JSON.parse(body).text, /Kiro needs your decision/);
    } else if (format === "discord") {
      assert.match(JSON.parse(body).content, /Kiro needs your decision/);
    } else {
      assert.equal(request.headers.get("title"), "Kiro needs your decision");
      assert.equal(request.headers.get("click"), "https://city.example");
      assert.match(body, /Kiro needs your decision/);
    }
  }
});

test("refuses remote HTTP webhook URLs without fetching or logging the URL", async () => {
  const logs: string[] = [];
  let calls = 0;
  notifyNewDecisionGhost(notification, {
    environment: { HAUNTED_OFFICE_NOTIFY_WEBHOOK: "http://notify.example/secret-token" },
    fetchImpl: async () => { calls += 1; return new Response("ok"); },
    log: (message) => logs.push(message),
  });
  await settled();
  assert.equal(calls, 0);
  assert.deepEqual(logs, []);
});

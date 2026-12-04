import assert from "node:assert/strict";
import test from "node:test";

import {
  closeHeaderOverlay,
  nextHeaderOverlay,
  notificationPermissionLabel,
} from "../src/lib/header-menu";

test("Settings and Needs your decision are mutually exclusive header overlays", () => {
  assert.equal(nextHeaderOverlay(null, "settings"), "settings");
  assert.equal(nextHeaderOverlay("settings", "inbox"), "inbox");
  assert.equal(nextHeaderOverlay("inbox", "settings"), "settings");
  assert.equal(nextHeaderOverlay("settings", "settings"), null);
  assert.equal(closeHeaderOverlay(), null);
});

test("notification permission labels use owner-facing browser states", () => {
  assert.equal(notificationPermissionLabel("granted"), "allowed");
  assert.equal(notificationPermissionLabel("denied"), "blocked");
  assert.equal(notificationPermissionLabel("default"), "not asked");
  assert.equal(notificationPermissionLabel(undefined), "not asked");
});

import assert from "node:assert/strict";
import test from "node:test";

import { linkedGhostId } from "../src/lib/ghost-link";

test("a city link opens a loaded ghost", () => {
  assert.equal(linkedGhostId("?ghost=g-1", ["g-0", "g-1"]), "g-1");
});

test("a city link to an unknown ghost or with no ghost opens nothing", () => {
  assert.equal(linkedGhostId("?ghost=missing", ["g-1"]), null);
  assert.equal(linkedGhostId("", ["g-1"]), null);
  assert.equal(linkedGhostId("?other=g-1", ["g-1"]), null);
});

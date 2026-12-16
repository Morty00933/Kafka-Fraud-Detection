const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");
const classify = vm.runInNewContext(
  readFileSync(join(__dirname,"../services/detector/monitor/stream.js"),"utf8") + ";classify"
);

test("Cold start has no decision, even with a manual shift", () => {
  assert.equal(classify({score:null,threshold:null},.1),"warmup");
});
test("Use the threshold at scoring time and strict inequality", () => {
  const equal = {score:-.65, threshold:-.65};
  assert.equal(classify(equal,0),"normal");
  assert.equal(classify(equal,.005),"alert");
  assert.equal(classify({...equal,threshold:-.6},0),"alert");
  assert.equal(classify({...equal,threshold:-.6},-.1),"normal");
  assert.equal(equal.threshold,-.65);
});

const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");
const {classify,monitorMetrics} = vm.runInNewContext(
  readFileSync(join(__dirname,"../services/detector/monitor/stream.js"),"utf8") + ";({classify,monitorMetrics})"
);

test("Exclude missing labels, unknown clocks and warmup. Empty denominators stay unknown",()=>{
  const rows = Array.from({length:20},(_,i)=>({threshold:-.6,score:i<5?-.7:-.5,injected:i===1||i===7,latency_ms:i+1}));
  const r=monitorMetrics([...rows,{score:-.7,threshold:-.6},{threshold:null,injected:true,latency_ms:500}],0);
  assert.equal(r.count,20);
  assert.equal(r.precision,.2);
  assert.equal(r.recall,.5);
  assert.equal(r.p95,19);
  assert.equal(monitorMetrics(rows,-.2).precision,null);
  assert.equal(monitorMetrics([],0).recall,null);
  assert.equal(monitorMetrics([],0).p95,null);
});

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

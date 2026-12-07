import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ORIGIN, probe, verify, verifyProof } from "./verify-khora-live.mjs";
const A="a".repeat(40), B="b".repeat(40);
const proof=sha=>Response.json({schema:"khora-live-main/v1",branch:"main",commitSha:sha});
const root=(status,body="",headers={})=>new Response(body,{status,headers});
const request=(...responses)=>async(url,options)=>{
  assert.equal(url.origin,ORIGIN);
  assert.equal(options.redirect,"manual");
  assert.equal(options.cache,"no-store");
  const response=responses.shift();
  assert.ok(response,"unexpected request");
  if(response instanceof Error) throw response;
  return response;
};
test("healthy exact live SHA",async()=>assert.equal(await probe(A,request(proof(A),root(200,"Khora"),proof(A))),"HEALTHY"));
test("normal protected-root redirect",async()=>assert.equal(await probe(A,request(proof(A),root(307,"",{location:"/api/auth/signin?callbackUrl=%2F"}),proof(A))),"HEALTHY"));
test("foreign redirect and unexpected status are not rollback evidence",async()=>{
  assert.equal(await probe(A,request(proof(A),root(307,"",{location:"https://other.invalid/api/auth/signin"}),proof(A))),"UNVERIFIED");
  for(const status of [401,403,429]) assert.equal(await probe(A,request(proof(A),root(status),proof(A))),"UNVERIFIED");
  assert.equal(await probe(A,request(proof(A),root(200,"other"),proof(A))),"UNVERIFIED");
});
test("wrong or changed provenance cannot be blamed",async()=>{
  assert.equal(await probe(A,request(proof(B))),"UNVERIFIED");
  assert.equal(await probe(A,request(root(404))),"UNVERIFIED");
  assert.equal(await probe(A,request(proof(A),root(503),proof(B))),"UNVERIFIED");
  assert.equal(await verifyProof("invalid",request()),false);
});
test("transport errors cannot trigger rollback",async()=>{
  assert.equal(await probe(A,request(proof(A),new Error("network"))),"UNVERIFIED");
  assert.equal(await probe(A,request(new Error("network"))),"UNVERIFIED");
});
test("three attributed failures required; recovery wins",async()=>{
  const bad=()=>[proof(A),root(503),proof(A)];
  assert.equal(await verify(A,request(...bad(),...bad(),...bad()),async()=>{}),"UNHEALTHY");
  assert.equal(await verify(A,request(...bad(),proof(A),root(200,"Khora"),proof(A)),async()=>{}),"HEALTHY");
  assert.equal(await verify(A,request(...bad(),proof(B),...bad()),async()=>{}),"UNVERIFIED");
});
test("workflow guard contracts: exact SHA, trusted automatic event, no force",()=>{
  const r=readFileSync(new URL("../workflows/auto-revert-on-smoke-fail.yml",import.meta.url),"utf8");
  assert.match(r,/head_repository\.full_name == github\.repository/);
  assert.match(r,/workflow_id == 311370794/);
  assert.match(r,/workflow_id == 311457671/);
  assert.match(r,/production_environment == true/);
  assert.match(r,/\[ "\$result" -eq 2 \]/);
  assert.match(r,/git revert --no-edit "\$EXPECTED_SHA"/);
  assert.match(r,/git push origin HEAD:refs\/heads\/main/);
  assert.doesNotMatch(r,/git push .*--force|LAST_SHA/);
  assert.match(r,/--proof-only/);
});

test("deployment verifies exact canonical provenance after remote build without bypassing protection",()=>{
  const d=readFileSync(new URL("../workflows/deploy-production.yml",import.meta.url),"utf8");
  assert.ok(d.indexOf("Wait for Vercel remote build")<d.indexOf("Verify exact main provenance"));
  assert.ok(d.indexOf("Verify exact main provenance")<d.indexOf("Post-deploy smoke check"));
  assert.match(d,/git ls-remote origin refs\/heads\/main/);
  assert.match(d,/for attempt in \{1\.\.30\}/);
  assert.match(d,/verify-khora-live\.mjs "\$GITHUB_SHA" --proof-only/);
  assert.doesNotMatch(d,/vercel curl|VERCEL_AUTOMATION_BYPASS_SECRET/);
});

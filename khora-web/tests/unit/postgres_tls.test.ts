import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "pg";
import { securePostgresOptions } from "../../lib/server/postgres-tls";

const base="postgresql://fixture:fixture@db.example.invalid:5432/fixture";
const prod={NODE_ENV:"production"};
const effective=(url:string,env:Record<string,string>=prod)=>{
 const c=new Client(securePostgresOptions(url,env));
 return (c as unknown as {connectionParameters:{ssl:false|{rejectUnauthorized?:boolean;servername?:string};host:string}}).connectionParameters;
};
test("TLS stays verified in effective pg settings with common Neon sslmode values",()=>{
 for(const suffix of ["","?sslmode=require","?sslmode=verify-ca","?sslmode=verify-full","?sslmode=require&channel_binding=require"]){
  const p=effective(base+suffix);assert.equal(p.host,"db.example.invalid");
  assert.ok(p.ssl);assert.equal(p.ssl.rejectUnauthorized,true);assert.equal(p.ssl.servername,"db.example.invalid");
 }
});
test("credentials and path containing localhost cannot switch remote TLS off",()=>{
 const p=effective("postgresql://fixture:localhost@db.example.invalid:5432/localhost");
 assert.ok(p.ssl);assert.equal(p.ssl.rejectUnauthorized,true);
});
test("loopback-like DNS name is still remote",()=>{
 const p=effective("postgresql://fixture:fixture@localhost.example.invalid/fixture");
 assert.ok(p.ssl);assert.equal(p.ssl.rejectUnauthorized,true);
});
test("unsafe SSL options and compatibility bypasses are blocked",()=>{
 for(const q of ["sslmode=disable","sslmode=allow","sslmode=prefer","sslmode=no-verify","ssl=false","sslrootcert=fixture","sslkey=fixture","sslcert=fixture","uselibpqcompat=true","sslmode=require&sslmode=disable","host=localhost","hostaddr=127.0.0.1","port=1","user=other","password=fixture","database=other","sslnegotiation=direct","channel_binding=unknown"])assert.throws(()=>effective(base+"?"+q),/postgres_/,q);
});
test("local fixture only is allowed without TLS",()=>{
 for(const host of ["localhost","127.0.0.1","[::1]"]){
  const u="postgresql://fixture:fixture@"+host+"/fixture";
  assert.equal(effective(u,{NODE_ENV:"test"}).ssl,false);
  assert.throws(()=>effective(u,prod));
  assert.equal(effective(u,{NODE_ENV:"production",CI:"true",PLAYWRIGHT_TEST_RUN:"1"}).ssl,false);
 }
});
test("CI fixture flags cannot turn off TLS for remote hosts",()=>{
 const p=effective(base,{NODE_ENV:"production",CI:"true",PLAYWRIGHT_TEST_RUN:"1"});
 assert.ok(p.ssl);assert.equal(p.ssl.rejectUnauthorized,true);
});
test("invalid or ambient remote identities fail closed",()=>{
 for(const u of ["not-a-url","https://fixture:fixture@db.example.invalid/fixture","postgres://db.example.invalid/fixture","postgres://fixture:fixture@db.example.invalid/","postgres://fixture:fixture@192.0.2.1/fixture",base+"#fragment"])assert.throws(()=>effective(u));
});
test("safe application metadata and escaped credentials survive normalization",()=>{
 const p=securePostgresOptions("postgresql://fixture:p%40ss@db.example.invalid/fixture?application_name=khora&sslmode=require&channel_binding=require",prod);
 const u=new URL(p.connectionString!);assert.equal(u.password,"p%40ss");assert.equal(u.searchParams.get("application_name"),"khora");assert.equal(u.searchParams.has("sslmode"),false);assert.equal(p.enableChannelBinding,true);
});
test("local TLS when explicitly requested stays verified",()=>{
 const p=effective("postgresql://fixture:fixture@localhost/fixture?sslmode=require",{NODE_ENV:"test"});
 assert.ok(p.ssl);assert.equal(p.ssl.rejectUnauthorized,true);
});

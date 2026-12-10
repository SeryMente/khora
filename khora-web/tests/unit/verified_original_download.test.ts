import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readVerifiedOriginal } from "../../lib/client/verified-original-download";

const sha=(x:Uint8Array)=>createHash("sha256").update(x).digest("hex");
function fixture(size:number,alter?:(b:Uint8Array)=>void,headers:Record<string,string>={}){
 const bytes=new Uint8Array(size).fill(91),hash=sha(bytes);const body=bytes.slice();alter?.(body);
 const stream=new ReadableStream<Uint8Array>({start(c){for(let off=0;off<body.length;off+=1024*1024)c.enqueue(body.subarray(off,off+1024*1024));c.close();}});
 const response=new Response(stream,{headers:{"content-type":"audio/wav","content-length":String(size),"x-audio-sha256":hash,...headers}});
 return {bytes,response,expected:{bytes:size,sha256:hash}};
}
test("24 MiB original reassembled byte-for-byte and hash verified",async()=>{
 const f=fixture(24*1024*1024);const out=await readVerifiedOriginal(f.response,f.expected);
 assert.equal(out.size,f.bytes.length);assert.equal(out.type,"audio/wav");assert.equal(sha(new Uint8Array(await out.arrayBuffer())),f.expected.sha256);
});
test("same-length corruption blocked",async()=>{const f=fixture(1024,b=>{b[99]^=1;});await assert.rejects(readVerifiedOriginal(f.response,f.expected),/huella de descarga/);});
test("mismatched server receipt blocked",async()=>{const f=fixture(1024,undefined,{"x-audio-sha256":"0".repeat(64)});await assert.rejects(readVerifiedOriginal(f.response,f.expected),/huella del servidor/);});
test("truncated response blocked even with matching header",async()=>{
 const f=fixture(1024);const r=new Response(f.bytes.slice(0,1023),{headers:{"content-type":"audio/wav","content-length":"1024"}});
 await assert.rejects(readVerifiedOriginal(r,f.expected),/incompleta/);
});
test("oversize response blocked during read",async()=>{
 const f=fixture(1024);const r=new Response(new Uint8Array(1025),{headers:{"content-type":"audio/wav"}});
 await assert.rejects(readVerifiedOriginal(r,f.expected),/excede/);
});
test("error or partial response cannot become original",async()=>{
 const f=fixture(64);for(const status of [206,423,502])await assert.rejects(readVerifiedOriginal(new Response(f.bytes,{status,headers:{"content-type":"audio/wav"}}),f.expected));
});
test("incorrect content type and length blocked",async()=>{
 const f=fixture(64);for(const headers of ([{"content-type":"application/json"},{"content-type":"audio/wav","content-length":"65"}] as Record<string,string>[]))await assert.rejects(readVerifiedOriginal(new Response(f.bytes,{headers}),f.expected));
});
test("legacy response without hash header still requires local immutable hash",async()=>{
 const f=fixture(64);const r=new Response(f.bytes,{headers:{"content-type":"audio/wav"}});
 assert.equal((await readVerifiedOriginal(r,f.expected)).size,64);
});

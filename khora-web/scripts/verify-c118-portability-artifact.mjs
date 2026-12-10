import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";
const digest=bytes=>createHash("sha256").update(bytes).digest("hex");
const slash=s=>s.split(path.sep).join("/");
const roots=[".netlify","khora-web/.netlify","khora-web/.next/static"];
const isPublic=f=>f.startsWith("khora-web/.next/static/")||/^(?:khora-web\/)?\.netlify\/(?:static|publish)\//.test(f);
export function inspectArtifact(root,markers){
 const entries=[],counts={publicFiles:0,restrictedFiles:0,serverFiles:0,edgeFiles:0,links:0,archivesNotExpanded:0},hits={};
 const visit=(f)=>{const rel=slash(path.relative(root,f)),s=fs.lstatSync(f);
  assert(rel&&!rel.startsWith("../")&&!path.isAbsolute(rel),"path outside artifact root");
  if(s.isSymbolicLink()){counts.links++;entries.push({path:rel,kind:"link-not-followed"});return;}
  if(s.isDirectory()){for(const n of fs.readdirSync(f).sort())visit(path.join(f,n));return;}
  assert(s.isFile(),"unsupported file type");const bytes=fs.readFileSync(f),pub=isPublic(rel);
  entries.push({path:rel,kind:"file",bytes:bytes.length,sha256:digest(bytes)});
  if(pub)counts.publicFiles++;else counts.restrictedFiles++;
  if(/___netlify-server-handler/.test(rel)&&/\.(?:js|mjs|cjs|zip)$/.test(rel)&&bytes.length)counts.serverFiles++;
  if(/___netlify-edge-handler/.test(rel)&&/\.(?:js|mjs|cjs|zip)$/.test(rel)&&bytes.length)counts.edgeFiles++;
  if(/\.(?:zip|gz|tgz|br|7z|tar|bz2|xz)$/i.test(rel))counts.archivesNotExpanded++;
  for(const marker of markers){assert(typeof marker.name==="string"&&typeof marker.value==="string"&&marker.value.length>=12,"invalid fixture marker");
   if(bytes.includes(Buffer.from(marker.value))){hits[marker.name]=(hits[marker.name]||0)+1;if(pub&&marker.denyPublic)throw Error("public artifact contains prohibited fixture marker: "+marker.name);}}
 };
 for(const name of roots){const f=path.join(root,name);if(fs.existsSync(f))visit(f);}
 assert(counts.publicFiles>0&&counts.serverFiles>0&&counts.edgeFiles>0,"required OpenNext output missing");
 entries.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
 return {counts,inventorySha256:digest(JSON.stringify(entries)),bytes:entries.reduce((n,x)=>n+(x.bytes||0),0),fixtureMarkerFileCounts:hits,entries,archiveInternalsInspected:false,symlinksFollowed:false,productionAdmissible:false};
}
function cli(){
 assert.equal(process.env.GITHUB_ACTIONS,"true");
 assert.equal(process.env.GITHUB_REF_NAME,"custodia/c98-portabilidad-ci-only");
 assert.match(process.env.GITHUB_SHA||"",/^[0-9a-f]{40}$/);
 assert.equal(process.env.NEXT_PUBLIC_API_URL,"/api");
 assert.equal(process.env.AUTH_SECRET,"synthetic-c107-offline-not-production-123456789");
 assert(!process.env.NETLIFY_AUTH_TOKEN&&!process.env.NETLIFY_SITE_ID&&!process.env.SITE_ID,"provider linkage not admitted");
 const restricted=["AUTH_SECRET","OIDC_CLIENT_SECRET","MCP_JWT_SECRET","MCP_OAUTH_CLIENT_SECRET","DATABASE_URL","KHORA_READONLY_DATABASE_URL"];
 const markers=restricted.map(name=>({name,value:process.env[name]||"",denyPublic:true}));
 markers.push({name:"PREVIOUS_LOOPBACK_API",value:"http://127.0.0.1:3999",denyPublic:true});
 const r=inspectArtifact(process.cwd(),markers);
 const receipt={status:"C118_OFFLINE_ARTIFACT_INVENTORIED_NOT_DEPLOYABLE",head:process.env.GITHUB_SHA,publicApiBase:"/api",tooling:{netlifyCli:"27.25.0",openNext:"5.16.11"},lockSha256:digest(fs.readFileSync("khora-web/package-lock.json")),...r,fixtureOnly:true,providerRuntime:false,deployed:false};
 const target=process.argv[2];assert(target&&path.isAbsolute(target),"absolute receipt destination required");
 fs.writeFileSync(target,JSON.stringify(receipt,null,2)+"\n",{flag:"wx"});
 const {entries,...summary}=receipt;console.log(JSON.stringify(summary));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href)cli();

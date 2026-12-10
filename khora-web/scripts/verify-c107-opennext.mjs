// CI-only: verify packaging, not an actual provider runtime, deployment or authentication.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
assert.equal(process.env.GITHUB_ACTIONS,"true");
assert.equal(process.env.GITHUB_REF_NAME,"custodia/c98-portabilidad-ci-only");
assert.equal(process.env.AUTH_SECRET,"synthetic-c107-offline-not-production-123456789");
assert(!process.env.NETLIFY_AUTH_TOKEN&&!process.env.NETLIFY_SITE_ID&&!process.env.SITE_ID);
const root=process.cwd(),web=path.join(root,"khora-web");
const roots=[path.join(root,".netlify"),path.join(web,".netlify")].filter(p=>fs.existsSync(p));
assert(roots.length>0,"No Netlify packaging output");
function walk(p,files=[]){for(const e of fs.readdirSync(p,{withFileTypes:true})){const f=path.join(p,e.name);if(e.isSymbolicLink())continue;if(e.isDirectory())walk(f,files);else if(e.isFile())files.push(f);}return files}
const files=[...new Set(roots.flatMap(p=>walk(p)))];
const normalized=f=>f.split(path.sep).join("/");
const artifacts=files.filter(f=>/___netlify-(server|edge)-handler/.test(normalized(f)));
const server=artifacts.filter(f=>/___netlify-server-handler/.test(normalized(f))&&/\.(?:js|mjs|cjs|zip)$/.test(f)&&fs.statSync(f).size>0);
const edge=artifacts.filter(f=>/___netlify-edge-handler/.test(normalized(f))&&/\.(?:js|mjs|cjs|zip)$/.test(f)&&fs.statSync(f).size>0);
assert(server.length>0,"OpenNext server handler missing");
assert(edge.length>0,"OpenNext edge handler missing");
const publicRoots=[path.join(web,".next/static"),...roots.flatMap(r=>[path.join(r,"static"),path.join(r,"publish")])].filter(p=>fs.existsSync(p));
assert(publicRoots.length>0,"No static asset output");
const publicFiles=[...new Set(publicRoots.flatMap(p=>walk(p)))].filter(f=>/\.(?:js|mjs|cjs|html|json|css|map|txt)$/.test(f));
assert(publicFiles.length>0);
for(const f of publicFiles){const s=fs.readFileSync(f);for(const value of [process.env.AUTH_SECRET,process.env.OIDC_CLIENT_SECRET,process.env.MCP_JWT_SECRET,process.env.MCP_OAUTH_CLIENT_SECRET].filter(Boolean)){assert(!s.includes(Buffer.from(value)),"Synthetic server credential leaked to public asset: "+path.relative(root,f));}}
const report={status:"C107_OPENNEXT_PACKAGING_PASS",head:process.env.GITHUB_SHA,serverFiles:server.length,edgeFiles:edge.length,staticFilesScanned:publicFiles.length,serverBytes:server.reduce((a,f)=>a+fs.statSync(f).size,0),edgeBytes:edge.reduce((a,f)=>a+fs.statSync(f).size,0),productLockSha:createHash("sha256").update(fs.readFileSync(path.join(web,"package-lock.json"))).digest("hex"),providerRuntime:false,deployed:false};
console.log(JSON.stringify(report));

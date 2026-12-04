import {readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
const [zipPath,outputPath]=process.argv.slice(2);
if(!zipPath||!outputPath)throw Error("Usage: node generate-toponyms.mjs <pinned-zip> <output.ts>");
const zipHash=createHash("sha256").update(readFileSync(zipPath)).digest("hex");
if(zipHash!=="48636acdf74d0cbe7de4bf762e841bed61523fa54f9818c832d7582d451582cf")throw Error("source hash mismatch");
const norm=s=>s.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().replace(/\s+/g," ").trim();
const names=new Set();
for(const line of execFileSync("tar",["-xOf",zipPath,"cities15000.txt"],{encoding:"utf8",maxBuffer:128*1024*1024}).split(/\r?\n/)){
 const fields=line.split("\t");
 if(fields.length<19||fields[6]!=="P")continue;
 const canonical=norm(fields[1]);
 const shortAliases=fields[3].split(",").filter(a=>{const n=norm(a);return n.length>=5&&canonical.split(" ").includes(n)&&n!==canonical;});
 for(const raw of [fields[1],fields[2],...shortAliases]){
  const s=norm(raw);
  if(s.length<3||s.length>80||! /^[\p{Script=Latin}][\p{Script=Latin} .'\-]*$/u.test(s))continue;
  names.add(s);
 }
}
const sorted=[...names].sort();
const rows=[];
for(let i=0;i<sorted.length;i+=12)rows.push("  "+sorted.slice(i,i+12).map(s=>JSON.stringify(s)).join(",")+",");
const src="/**\n * Derived from GeoNames cities15000, CC BY 4.0 (https://www.geonames.org/).\n * Source: https://download.geonames.org/export/dump/cities15000.zip\n * Source SHA-256: "+zipHash+"\n * Transformation: canonical/ASCII names plus attested short aliases contained in canonical names, Latin-script filter, accent/case folding, deduplication.\n * Names are candidate evidence only; no coordinates, geolocation, lookup or inference about users.\n * License: https://creativecommons.org/licenses/by/4.0/\n */\nconst names: readonly string[] = [\n"+rows.join("\n")+"\n];\nconst index = new Set(names);\nexport function isKnownToponym(normalized: string): boolean { return index.has(normalized); }\n";
writeFileSync(outputPath,src,"utf8");
console.log(JSON.stringify({names:sorted.length,bytes:Buffer.byteLength(src),sha256:createHash("sha256").update(src).digest("hex")}));
// Single read-only production probe. Exit 2: attributed failure; 3: uncertainty.
import { pathToFileURL } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
export const ORIGIN = "https://khora-web.vercel.app";
const validSha = v => typeof v === "string" && /^[0-9a-f]{40}$/.test(v);
const options = () => ({redirect:"manual",cache:"no-store",headers:{"Cache-Control":"no-cache","Pragma":"no-cache"},signal:AbortSignal.timeout(12000)});
export async function verifyProof(expected, request=fetch) {
  if(!validSha(expected)) return false;
  try {
    const url = new URL("/ep-main-live.json",ORIGIN);
    url.searchParams.set("sha",expected);
    const response = await request(url,options());
    if(response.status !== 200) return false;
    const record = await response.json();
    return record.schema === "khora-live-main/v1" && record.branch === "main" && record.commitSha === expected;
  } catch { return false; }
}
function expectedSignin(response) {
  if(![301,302,303,307,308].includes(response.status)) return false;
  const location = response.headers.get("location");
  if(!location) return false;
  const target = new URL(location,ORIGIN);
  return target.origin === ORIGIN && ["/api/auth/signin","/auth/signin"].includes(target.pathname);
}
export async function probe(expected, request=fetch) {
  try {
    if(!await verifyProof(expected,request)) return "UNVERIFIED";
    const response = await request(new URL("/",ORIGIN),options());
    let result = "UNVERIFIED";
    if(response.status === 200 && /VER-1|Khora/i.test(await response.text())) result = "HEALTHY";
    else if(expectedSignin(response)) result = "HEALTHY";
    else if((response.status >= 500 && response.status <= 599) || response.status === 404) result = "UNHEALTHY";
    // A different deployment may have been assigned during the root request.
    return await verifyProof(expected,request) ? result : "UNVERIFIED";
  } catch { return "UNVERIFIED"; }
}
export async function verify(expected, request=fetch, delay=sleep, attempts=3) {
  if(!validSha(expected)) return "UNVERIFIED";
  let allUnhealthy = true;
  for(let n=0;n<attempts;n++){
    const result=await probe(expected,request);
    if(result==="HEALTHY") return result;
    if(result!=="UNHEALTHY") allUnhealthy=false;
    if(n+1<attempts) await delay(3000);
  }
  return allUnhealthy ? "UNHEALTHY" : "UNVERIFIED";
}
if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const expected=process.argv[2];
  const result=process.argv[3]==="--proof-only"
    ? (await verifyProof(expected) ? "HEALTHY" : "UNVERIFIED")
    : await verify(expected);
  console.log("KHORA_LIVE_"+result);
  process.exitCode=result==="HEALTHY"?0:result==="UNHEALTHY"?2:3;
}

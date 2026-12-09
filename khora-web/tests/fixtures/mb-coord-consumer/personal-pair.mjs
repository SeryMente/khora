// MB-T-INT-01 C17: Personal pair preparation, never publication authority.
// Call at the consumer ingress before per-destination reservation. A future
// production adapter must enforce this boundary and recheck both grants.
import {prepareDelivery} from './consumer-core.mjs';
const targets=['ogp_microblog','facebook_page'];
const exactPair=values=>Array.isArray(values)&&values.length===2&&new Set(values).size===2&&targets.every(x=>values.includes(x));
export function preparePersonalPair(row,destinations,representation){
 if(row?.state==='disabled')return {status:'DISABLED'};
 if(!row||row.state!=='queued'||row.mode!=='cronica'||row.auto_publish!==true||row.publication_authorized!==true)return {status:'HOLD_ORIGIN'};
 if(!row.representations?.capture_evidence||row.representations?.microblog?.private_evidence!=='never_publish')return {status:'HOLD_LEGACY_OR_CONTRACT'};
 // Do not upgrade a historical/single-destination record by inference.
 if(!exactPair(row.destinations))return {status:'HOLD_PAIR_CONTRACT'};
 if(!Array.isArray(destinations)||!exactPair(destinations.map(x=>x?.target)))return {status:'HOLD_PAIR_DESTINATIONS'};
 const prepared=targets.map(target=>prepareDelivery(row,destinations.find(d=>d.target===target),representation));
 const failed=prepared.find(x=>x.status!=='PREPARED');
 if(failed)return {status:'HOLD_PAIR_PREPARATION',reason:failed.status};
 const jobs=prepared.map(x=>x.job),[a,b]=jobs;
 if(a.eventKey!==b.eventKey||a.key===b.key||a.representationHash!==b.representationHash||
    JSON.stringify(a.origin)!==JSON.stringify(b.origin)||JSON.stringify(a.publicPayload)!==JSON.stringify(b.publicPayload)||
    JSON.stringify(a.privateEvidence)!==JSON.stringify(b.privateEvidence))return {status:'HOLD_PAIR_MISMATCH'};
 return {status:'PREPARED_PAIR_REQUIRES_ADMISSION',jobs:Object.freeze(jobs)};
}

import { z } from "zod";
import { anclaLugar,distanciaLugar,CronicaSugerenciaSchema,type CronicaSugerencia,type PosicionDispositivo } from "./lugar";

const text=z.string().trim().min(1).max(300);
const result=z.object({
  formatted:text,street:text,housenumber:text,country:text,
  city:text.optional(),county:text.optional(),municipality:text.optional(),district:text.optional(),
  lat:z.number().finite().min(-90).max(90),lon:z.number().finite().min(-180).max(180),
  result_type:z.enum(["building","amenity"]),distance:z.number().finite().nonnegative().optional(),
  rank:z.object({confidence:z.number().min(0).max(1).optional()}).optional(),
});
/** A suggested address, never a confirmed physical location. Reject vague, remote and weak results. */
export function sugerenciaGeoapify(raw:unknown,p:PosicionDispositivo):CronicaSugerencia|null{
  const pos=anclaLugar(p);if(!pos)return null;
  const response=z.object({results:z.array(z.unknown()).max(2)}).safeParse(raw);
  if(!response.success||response.data.results.length!==1)return null;
  const r=result.safeParse(response.data.results[0]);if(!r.success)return null;
  const v=r.data;
  if(!(v.city||v.county||v.municipality||v.district)||v.rank?.confidence!==undefined&&v.rank.confidence<0.7)return null;
  const d=distanciaLugar(pos,{latitude:v.lat,longitude:v.lon,accuracyM:0});
  if(d>50||(v.distance!==undefined&&v.distance>50))return null;
  // Require a street number; never fill missing components from inference.
  if(!/\d/.test(v.housenumber))return null;
  return CronicaSugerenciaSchema.parse({value:v.formatted,source:"geoapify",positionAt:p.observedAt});
}
export async function consultarGeoapify(p:PosicionDispositivo,key:string,request:typeof fetch=fetch,signal?:AbortSignal):Promise<CronicaSugerencia|null>{
  if(!key.trim()||!anclaLugar(p)||signal?.aborted)return null;
  const url=new URL("https://api.geoapify.com/v1/geocode/reverse");
  url.search=new URLSearchParams({lat:p.latitude.toFixed(5),lon:p.longitude.toFixed(5),format:"json",lang:"es",limit:"1",type:"building",apiKey:key}).toString();
  try{
    const r=await request(url,{method:"GET",cache:"no-store",redirect:"error",signal:signal?AbortSignal.any([signal,AbortSignal.timeout(3500)]):AbortSignal.timeout(3500),headers:{Accept:"application/json"}});
    if(!r.ok)return null;
    return sugerenciaGeoapify(await r.json(),p);
  }catch{return null;} // Never log a URL containing private coordinates or an API key.
}

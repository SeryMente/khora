import { z } from "zod";

/** Capture position, not a verified street address or a location of past events. */
const timestamp=z.string().datetime({offset:true});
export const CronicaUbicacionSchema=z.discriminatedUnion("source",[
  z.object({source:z.literal("device"),observedAt:timestamp,latitude:z.number().finite().min(-90).max(90),longitude:z.number().finite().min(-180).max(180),accuracyM:z.number().finite().nonnegative(),altitudeM:z.number().finite().optional(),altitudeAccuracyM:z.number().finite().nonnegative().optional(),speedMps:z.number().finite().positive().optional(),headingDeg:z.number().finite().min(0).lt(360).optional()}).strict(),
  z.object({source:z.literal("ipv4"),observedAt:timestamp,city:z.string().trim().min(1).max(120),region:z.string().trim().max(20).nullable(),country:z.string().regex(/^[A-Z]{2}$/)}).strict(),
]);
export const CronicaDireccionSchema=z.object({value:z.string().trim().min(1).max(300),source:z.enum(["manual","catalogo"])}).strict();
export const CronicaSugerenciaSchema=z.object({value:z.string().trim().min(1).max(300),source:z.literal("geoapify"),positionAt:timestamp}).strict();
export const CronicaLugarSchema=z.object({name:z.string().trim().max(160),position:CronicaUbicacionSchema.nullable(),address:CronicaDireccionSchema.optional(),knownPlaceId:z.string().uuid().optional(),addressOmitted:z.boolean().optional(),suggestedAddress:CronicaSugerenciaSchema.optional(),rememberPlace:z.boolean().optional()}).strict().refine(l=>!l.suggestedAddress||(l.position?.source==="device"&&l.position.observedAt===l.suggestedAddress.positionAt),{message:"sugerencia_de_otra_posicion"});
const AnclaSchema=z.object({latitude:z.number().finite().min(-90).max(90),longitude:z.number().finite().min(-180).max(180),accuracyM:z.number().finite().nonnegative()}).strict();
export const LugarConocidoSchema=z.object({id:z.string().uuid(),name:z.string().trim().min(1).max(160),anchor:AnclaSchema.nullable(),address:z.string().trim().min(1).max(300).optional()}).strict();
export const CatalogoLugaresSchema=z.array(LugarConocidoSchema).max(500);
export type LugarConocido=z.infer<typeof LugarConocidoSchema>;
export type AnclaLugar=z.infer<typeof AnclaSchema>;
export function anclaLugar(position:CronicaUbicacion|null|undefined):AnclaLugar|null{
  return position?.source==="device"&&position.accuracyM<=40?{latitude:position.latitude,longitude:position.longitude,accuracyM:position.accuracyM}:null;
}
export function distanciaLugar(a:AnclaLugar,b:AnclaLugar):number{
  const rad=Math.PI/180,dlat=(b.latitude-a.latitude)*rad,dlon=(b.longitude-a.longitude)*rad;
  const h=Math.sin(dlat/2)**2+Math.cos(a.latitude*rad)*Math.cos(b.latitude*rad)*Math.sin(dlon/2)**2;
  return 6371000*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))));
}
export function normalizarNombreLugar(s:string):string{return s.normalize("NFKC").trim().toLocaleLowerCase("es-MX").replace(/\s+/g," ");}
export function reconocerLugar(position:CronicaUbicacion|null|undefined,places:LugarConocido[],manualName=""):LugarConocido|null{
  const current=anclaLugar(position);if(!current)return null;
  const nearby=places.filter(p=>p.anchor&&p.anchor.accuracyM<=40).map(p=>({p,d:distanciaLugar(current,p.anchor!)})).filter(x=>x.d<=60).sort((a,b)=>a.d-b.d);
  // A conservative suggestion, not a verified physical identity.
  if(nearby.length!==1||nearby[0].d>30)return null;
  const p=nearby[0].p;
  return manualName.trim()&&normalizarNombreLugar(manualName)!==normalizarNombreLugar(p.name)?null:p;
}
export function aplicarLugarConocido(current:CronicaLugar,p:LugarConocido):CronicaLugar{
  const address=current.address?.source==="manual"?current.address:p.address?{value:p.address,source:"catalogo" as const}:undefined;
  return {...current,name:p.name,knownPlaceId:p.id,address,addressOmitted:false,...(address?{suggestedAddress:undefined}:{})};
}
export function recordarCandidato(current:CronicaLugar,id:string):LugarConocido|null{
  if(current.rememberPlace===false)return null;
  const anchor=anclaLugar(current.position),address=current.address?.value;
  const name=current.name.trim()||address?.slice(0,160);
  if(!name||(!anchor&&!address))return null;
  const parsed=LugarConocidoSchema.safeParse({id,name,anchor,...(address?{address}:{})});
  return parsed.success?parsed.data:null;
}
export type CronicaUbicacion=z.infer<typeof CronicaUbicacionSchema>;
export type CronicaLugar=z.infer<typeof CronicaLugarSchema>;
export type CronicaSugerencia=z.infer<typeof CronicaSugerenciaSchema>;
export type PosicionDispositivo=Extract<CronicaUbicacion,{source:"device"}>;
export function formatearUbicacion(p:CronicaUbicacion):string{
  return p.source==="device"
    ? p.latitude.toFixed(5)+", "+p.longitude.toFixed(5)+" · precisión estimada "+Math.ceil(p.accuracyM)+" m"
    : [p.city,p.region,p.country].filter(Boolean).join(", ");
}
export function lugarConfirmado(value:unknown):CronicaLugar|null{
  const result=CronicaLugarSchema.safeParse(value);return result.success?result.data:null;
}
/** Conservative public IPv4 check: no lists, private/reserved/documentation/IPv6 addresses. */
export function esIPv4Publica(value:string|null):boolean{
  if(!value||!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(value))return false;
  const parts=value.split(".");const [a,b,c,d]=parts.map(Number);
  if([a,b,c,d].some((v,i)=>v>255||String(v)!==parts[i]))return false;
  return a>0&&a<224&&a!==10&&a!==127&&
    !(a===100&&b>=64&&b<=127)&&!(a===169&&b===254)&&!(a===172&&b>=16&&b<=31)&&
    !(a===192&&(b===168||b===0&&(c===0||c===2)||b===88&&c===99))&&
    !(a===198&&(b===18||b===19||b===51&&c===100))&&!(a===203&&b===0&&c===113);
}
/** Called only on Vercel's authenticated request path, not arbitrary client headers. */
export function ubicacionIPv4(headers:Headers,vercel:boolean,observedAt:string):CronicaUbicacion|null{
  if(!vercel||!esIPv4Publica(headers.get("x-vercel-forwarded-for")))return null;
  const city=headers.get("x-vercel-ip-city"),country=headers.get("x-vercel-ip-country");
  if(!city||!country)return null;
  try{
    const result=CronicaUbicacionSchema.safeParse({source:"ipv4",observedAt,city:decodeURIComponent(city),region:headers.get("x-vercel-ip-country-region"),country});
    return result.success?result.data:null;
  }catch{return null;}
}

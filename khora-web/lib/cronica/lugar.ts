import { z } from "zod";

/** Capture position, not a verified street address or a location of past events. */
const timestamp=z.string().datetime({offset:true});
export const CronicaUbicacionSchema=z.discriminatedUnion("source",[
  z.object({source:z.literal("device"),observedAt:timestamp,latitude:z.number().finite().min(-90).max(90),longitude:z.number().finite().min(-180).max(180),accuracyM:z.number().finite().nonnegative()}).strict(),
  z.object({source:z.literal("ipv4"),observedAt:timestamp,city:z.string().trim().min(1).max(120),region:z.string().trim().max(20).nullable(),country:z.string().regex(/^[A-Z]{2}$/)}).strict(),
]);
export const CronicaLugarSchema=z.object({name:z.string().trim().max(160),position:CronicaUbicacionSchema.nullable()}).strict();
export type CronicaUbicacion=z.infer<typeof CronicaUbicacionSchema>;
export type CronicaLugar=z.infer<typeof CronicaLugarSchema>;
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

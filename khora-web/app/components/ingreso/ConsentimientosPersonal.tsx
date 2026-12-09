"use client";
import { useState, useRef, useEffect } from "react";
import type { PersonalConsentIdentity } from "@/lib/server/consentimiento-publicacion";
type Item=PersonalConsentIdentity&{title:string;archivedAt:string|null};
type Cursor={at:string;id:string};
export function ConsentimientosPersonal({owner,archived=false}:{owner:string;archived?:boolean}){
  const [items,setItems]=useState<Item[]>([]),[cursor,setCursor]=useState<Cursor|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const generation=useRef(0),open=useRef(false),pending=useRef(false);
  const cargar=async(after:Cursor|null=null)=>{
    if(pending.current)return;pending.current=true;setBusy(true);setMessage("");
    const token=++generation.current;
    try{
      const query=after?"?"+new URLSearchParams(after):"";
      const r=await fetch("/api/dictado/publicacion"+query,{cache:"no-store"});
      if(!r.ok)throw Error("No se pudo verificar la lista de consentimientos.");
      const data=await r.json();
      if(!Array.isArray(data.items))throw Error("Respuesta de consentimiento no válida.");
      if(generation.current===token){setItems(data.items);setCursor(data.nextCursor??null);}
    }catch(e){if(generation.current===token)setMessage(String((e as Error).message||e));}
    finally{if(generation.current===token){pending.current=false;setBusy(false);}}
  };
  useEffect(()=>{if(open.current)void cargar();},[archived]);
  useEffect(()=>()=>{generation.current++;pending.current=false;},[owner]);
  const revocar=async(item:Item)=>{
    if(pending.current)return;pending.current=true;setBusy(true);setMessage("");
    const token=++generation.current;
    const {title,archivedAt,...identity}=item;
    try{
      const r=await fetch("/api/dictado/publicacion",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(identity)});
      const data=await r.json().catch(()=>null);
      if(!r.ok||data?.status!=="REVOKED"||!data?.revokedAt)throw Error("Revocación no confirmada. Consulta de nuevo antes de asumir que se aplicó.");
      if(generation.current===token){setItems(old=>old.filter(x=>x.intentId!==item.intentId));setMessage("Consentimiento retirado para ambos destinos. No elimina publicaciones ya iniciadas o realizadas.");}
    }catch(e){if(generation.current===token)setMessage(String((e as Error).message||e));}
    finally{if(generation.current===token){pending.current=false;setBusy(false);}}
  };
  return <details onToggle={e=>{open.current=e.currentTarget.open;if(open.current)void cargar();}}>
    <summary>Consentimientos de publicación Personal</summary>
    <p>Autorizar al archivar no acredita publicación. Puedes retirar ambos destinos de cada captura; no se altera el original.</p>
    <button type="button" disabled={busy} onClick={()=>void cargar()}>Actualizar consentimientos</button>
    {items.length>0?<ul>{items.map(item=><li key={item.intentId}><span>{item.title} · {item.archivedAt?new Date(item.archivedAt).toLocaleString():"Fecha no disponible"} · v{item.version} · {item.sourceSha256.slice(0,8)}</span>{" "}<button type="button" disabled={busy} onClick={()=>void revocar(item)}>Retirar consentimiento</button></li>)}</ul>:<p>{busy?"Consultando…":"No hay consentimientos nuevos en esta página."}</p>}
    {cursor&&<button type="button" disabled={busy} onClick={()=>void cargar(cursor)}>Siguientes</button>}
    {message&&<p role="status">{message}</p>}
  </details>;
}

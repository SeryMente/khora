// Verify the same original the local custody receipt describes, before making a download.
export async function readVerifiedOriginal(response:Response,expected:{bytes:number;sha256:string}):Promise<Blob>{
  if(!response.ok||response.status!==200)throw new Error("No se pudo recuperar el audio original.");
  const sha=expected.sha256.toLowerCase();
  if(!Number.isSafeInteger(expected.bytes)||expected.bytes<=0||expected.bytes>128*1024*1024||!/^[0-9a-f]{64}$/.test(sha))throw new Error("El recibo local del original no es verificable.");
  const type=response.headers.get("content-type")?.split(";")[0].trim().toLowerCase()||"";
  if(!type.startsWith("audio/")&&type!=="application/octet-stream")throw new Error("La respuesta no contiene el audio original.");
  const length=response.headers.get("content-length");
  if(length!==null&&(!/^\d+$/.test(length)||Number(length)!==expected.bytes))throw new Error("El tamaño de descarga no coincide con el original.");
  const serverSha=response.headers.get("x-audio-sha256");
  if(serverSha!==null&&serverSha.toLowerCase()!==sha)throw new Error("La huella del servidor no coincide con el recibo local.");
  const reader=response.body?.getReader();
  if(!reader)throw new Error("La descarga del original está vacía.");
  const bytes=new Uint8Array(expected.bytes);let offset=0;
  try{
    for(;;){
      const {done,value}=await reader.read();if(done)break;
      if(offset+value.byteLength>bytes.length)throw new Error("La descarga excede el tamaño verificado.");
      bytes.set(value,offset);offset+=value.byteLength;
    }
    if(offset!==bytes.length)throw new Error("La descarga del original está incompleta.");
    const actual=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes))).map(b=>b.toString(16).padStart(2,"0")).join("");
    if(actual!==sha)throw new Error("La huella de descarga no coincide con el audio original.");
    return new Blob([bytes],{type});
  }catch(error){await reader.cancel().catch(()=>undefined);throw error;}finally{reader.releaseLock();}
}

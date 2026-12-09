import { extractEvidence, hasPhaseDeclaration, countCoordinatedAffects } from "./evidencia";
import { formatearUbicacion, lugarConfirmado, type CronicaLugar } from "./lugar";

export type CronicaTrackId = "fecha_hora" | "lugar" | "momento" | "que_pasa";

/** Ordinal evidence sufficiency, not probability or forensic verification. */
export type CronicaSufficiency = 0 | 1 | 2 | 3;
export type CronicaTrack = {
  sufficiency?: CronicaSufficiency;
  id: CronicaTrackId;
  label: string;
  resolved: boolean;
  evidence: string | null;
  /** Capture metadata is never a reported event. */
  source?: "captura" | "relato" | "manual" | "catalogo" | "device" | "ipv4";
  provisional?: boolean;
  reportedEvidence?: string;
  reportedProvisional?: boolean;
};

/** Grade only already accepted evidence. Extra words, repeated assertions and
 * unconfirmed ASR cannot by themselves increase the degree. */
export function nivelSuficienciaCronica(track: CronicaTrack): CronicaSufficiency {
  if ((!track.resolved && !track.provisional) || !track.evidence) return 0;
  const v=track.evidence.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();
  if(track.id==="fecha_hora"){
    if(track.source==="captura")return 3;
    const year=/\b(?:19|20)\d{2}\b/.test(v);
    const minute=/\b\d{1,2}(?::|\s)\d{2}\b|\by (?:media|cuarto)\b/.test(v);
    return year&&minute?3:year||minute?2:1;
  }
  if(track.id==="lugar"){
    if(track.source==="manual"||track.source==="catalogo"||track.source==="device")return 2;
    if(track.source==="ipv4")return 1;
    const address=/\b(?:calle|avenida|carretera|numero|fila|piso|local|kilometro)\s+[\p{L}\p{N}]+/u.test(v);
    const apposition=/\b(?:es|se trata de)\s+(?:un|una|el|la)\s+[\p{L}]+/u.test(v);
    const locality=/\b(?:aqui|ahi|alla)\s+en\s+[\p{L}]+/u.test(v);
    return apposition&&locality||address?3:apposition||/\b(?:centro comunitario|centro vecinal|sala de espera|cuarto de descanso)\b/.test(v)?2:1;
  }
  const complement=/\b(?:porque|debido a|para|por|con|despues de|antes de|mientras|durante)\s+(?:[\p{L}\p{N}]+\s+){0,3}[\p{L}\p{N}]+/u.test(v);
  const duration=/\b(?:\d+|uno|una|dos|tres|cuatro|cinco|diez|veinte|treinta|media)\s+(?:minutos?|horas?|dias?|semanas?)\b/.test(v);
  if(track.id==="momento"){
    const phase=/\b(?:cerrando|terminando|finalizando|iniciando|comenzando|preparando|retomando|durante|antes de|despues de|a mitad de)\s+(?:[\p{L}]+\s+)?[\p{L}]+/u.test(v);
    const finitePhase=hasPhaseDeclaration(v);
    const secondAction=(v.match(/\b\p{L}{2,}(?:ando|iendo|yendo)\b/gu)||[]).filter((x,i,a)=>a.indexOf(x)===i).length>1;
    return ((phase||finitePhase)&&(complement||duration||secondAction||(finitePhase&&/\b\p{L}{2,}(?:ando|iendo|yendo)\b/u.test(v))))||(duration&&complement)?3:phase||finitePhase||complement||duration?2:1;
  }
  const affects=countCoordinatedAffects(v);
  if(affects>=3||(affects>=2&&/\b(?:al mismo tiempo|a la vez|simultaneamente)\b/.test(v)))return 3;
  if(affects>=2&&complement)return 3;
  const object=/\b(?:observe|note|vi|escuche|pense|pienso|trabaje|hice|termine|resolvi|verificando|comprobando|probando|me duele|me quedan?)\s+[\p{L}\p{N}]+/u.test(v);
  return (complement&&(duration||object||/\b(?:motivad[oa]|cansad[oa]|aliviad[oa]|preocupad[oa])\b/.test(v)))?3:affects>=2||complement||duration||object?2:1;
}

export type CronicaChecklist = {
  eventTime: string | null;
  tracks: CronicaTrack[];
  completeCount: number;
};

/** Accept only actual capture metadata supplied by the caller.
 * Never read the wall clock here, and never substitute it for eventTime. */
function validCaptureTime(value: string | null): string | null {
  if(typeof value!=="string")return null;
  const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if(!m)return null;
  const year=Number(m[1]),month=Number(m[2]),day=Number(m[3]);
  if(year<1||month<1||month>12||day<1||Number(m[4])>23||Number(m[5])>59||Number(m[6])>59)return null;
  const max=[31,year%4===0&&(year%100!==0||year%400===0)?29:28,31,30,31,30,31,31,30,31,30,31][month-1];
  if(day>max||!Number.isFinite(Date.parse(value)))return null;
  if(m[7]!=="Z"&&(Number(m[7].slice(1,3))>23||Number(m[7].slice(4))>59))return null;
  return value;
}

/** All transcript evidence is revision-scoped. System metadata remains
 * valid during ASR, edits, and retraction. Historical missing metadata is
 * never reconstructed from the current wall clock. */
export function analizarChecklistCronica(text: string, provisionalTail = "", revisionCoherent = true, capturedAt: string | null = null, lugar:CronicaLugar|null=null): CronicaChecklist {
  const captureTime=validCaptureTime(capturedAt);
  const full=extractEvidence(text);
  const tail=provisionalTail.trim(),visible=text.trimEnd(),boundary=visible.length-tail.length;
  const hasVisibleTail=Boolean(tail&&boundary>=0&&visible.endsWith(tail)&&(boundary===0||/\s/u.test(visible[boundary-1])));
  const stable=hasVisibleTail?extractEvidence(visible.slice(0,boundary).trimEnd()):full;
  const eligible=revisionCoherent&&(!tail||hasVisibleTail);
  const agree=(key:keyof typeof full)=>eligible&&full[key]!==null&&stable[key]===full[key]?full[key]:null;
  const eventTime=agree("eventTime"),place=agree("place"),moment=agree("moment"),what=agree("what");
  const explicit=lugarConfirmado(lugar),name=explicit?.name||null,position=explicit?.position;
  const placeEvidence=name||explicit?.address?.value||place||(position?formatearUbicacion(position):null);
  const placeSource:CronicaTrack["source"]=name?(explicit?.knownPlaceId?"catalogo":"manual"):explicit?.address?explicit.address.source:place?"relato":position?.source;
  const tracks:CronicaTrack[]=[
    {id:"fecha_hora",label:"Fecha y hora",resolved:Boolean(captureTime||eventTime),evidence:captureTime||eventTime,
      ...(captureTime?{source:"captura" as const,...(eventTime?{reportedEvidence:eventTime}:{})}:eventTime?{source:"relato" as const}:{})},
    {id:"lugar",label:"Lugar",resolved:Boolean(placeEvidence),evidence:placeEvidence,...(placeSource?{source:placeSource}:{}),...(place&&placeSource!=="relato"?{reportedEvidence:place}:{})},
    {id:"momento",label:"Momento",resolved:Boolean(moment),evidence:moment,...(moment?{source:"relato" as const}:{})},
    {id:"que_pasa",label:"Contenido del relato",resolved:Boolean(what),evidence:what,...(what?{source:"relato" as const}:{})},
  ];
  return {eventTime,tracks:tracks.map(t=>({...t,sufficiency:nivelSuficienciaCronica(t)})),completeCount:tracks.filter(t=>t.resolved).length};
}

export function previsualizarChecklistCronica(text:string,provisionalTail="",revisionCoherent=true,capturedAt:string|null=null,lugar:CronicaLugar|null=null):CronicaChecklist {
  const confirmed=analizarChecklistCronica(text,provisionalTail,revisionCoherent,capturedAt,lugar);
  const tail=provisionalTail.trim(),visible=text.trimEnd(),boundary=visible.length-tail.length;
  if(!revisionCoherent||!tail||boundary<0||!visible.endsWith(tail)||(boundary>0&&!/\s/u.test(visible[boundary-1])))return confirmed;
  const preview=analizarChecklistCronica(text,"",true,capturedAt,lugar);
  return {...confirmed,tracks:confirmed.tracks.map((track,index)=>{
    const candidate=preview.tracks[index];
    if(track.id==="fecha_hora"&&track.source==="captura"&&preview.eventTime&&!confirmed.eventTime)
      return {...track,reportedEvidence:preview.eventTime,reportedProvisional:true};
    if(!track.resolved&&candidate.resolved)
      return {...track,provisional:true,evidence:candidate.evidence,source:candidate.source,sufficiency:candidate.sufficiency};
    return track;
  })};
}

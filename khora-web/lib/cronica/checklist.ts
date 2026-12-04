import { extractEvidence } from "./evidencia";

export type CronicaTrackId = "fecha_hora" | "lugar" | "momento" | "que_pasa";

export type CronicaTrack = {
  id: CronicaTrackId;
  label: string;
  resolved: boolean;
  evidence: string | null;
  /** Capture metadata is never a reported event. */
  source?: "captura" | "relato";
  provisional?: boolean;
  reportedEvidence?: string;
  reportedProvisional?: boolean;
};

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
export function analizarChecklistCronica(text: string, provisionalTail = "", revisionCoherent = true, capturedAt: string | null = null): CronicaChecklist {
  const captureTime=validCaptureTime(capturedAt);
  const full=extractEvidence(text);
  const tail=provisionalTail.trim(),visible=text.trimEnd(),boundary=visible.length-tail.length;
  const hasVisibleTail=Boolean(tail&&boundary>=0&&visible.endsWith(tail)&&(boundary===0||/\s/u.test(visible[boundary-1])));
  const stable=hasVisibleTail?extractEvidence(visible.slice(0,boundary).trimEnd()):full;
  const eligible=revisionCoherent&&(!tail||hasVisibleTail);
  const agree=(key:keyof typeof full)=>eligible&&full[key]!==null&&stable[key]===full[key]?full[key]:null;
  const eventTime=agree("eventTime"),place=agree("place"),moment=agree("moment"),what=agree("what");
  const tracks:CronicaTrack[]=[
    {id:"fecha_hora",label:"Fecha y hora",resolved:Boolean(captureTime||eventTime),evidence:captureTime||eventTime,
      ...(captureTime?{source:"captura" as const,...(eventTime?{reportedEvidence:eventTime}:{})}:eventTime?{source:"relato" as const}:{})},
    {id:"lugar",label:"Lugar",resolved:Boolean(place),evidence:place,...(place?{source:"relato" as const}:{})},
    {id:"momento",label:"Momento",resolved:Boolean(moment),evidence:moment,...(moment?{source:"relato" as const}:{})},
    {id:"que_pasa",label:"Contenido del relato",resolved:Boolean(what),evidence:what,...(what?{source:"relato" as const}:{})},
  ];
  return {eventTime,tracks,completeCount:tracks.filter(t=>t.resolved).length};
}

export function previsualizarChecklistCronica(text:string,provisionalTail="",revisionCoherent=true,capturedAt:string|null=null):CronicaChecklist {
  const confirmed=analizarChecklistCronica(text,provisionalTail,revisionCoherent,capturedAt);
  const tail=provisionalTail.trim(),visible=text.trimEnd(),boundary=visible.length-tail.length;
  if(!revisionCoherent||!tail||boundary<0||!visible.endsWith(tail)||(boundary>0&&!/\s/u.test(visible[boundary-1])))return confirmed;
  const preview=analizarChecklistCronica(text,"",true,capturedAt);
  return {...confirmed,tracks:confirmed.tracks.map((track,index)=>{
    const candidate=preview.tracks[index];
    if(track.id==="fecha_hora"&&track.source==="captura"&&preview.eventTime&&!confirmed.eventTime)
      return {...track,reportedEvidence:preview.eventTime,reportedProvisional:true};
    if(!track.resolved&&candidate.resolved)
      return {...track,provisional:true,evidence:candidate.evidence,source:candidate.source};
    return track;
  })};
}

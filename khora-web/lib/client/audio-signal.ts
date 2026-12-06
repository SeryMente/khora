/** Local input diagnosis only: no samples, levels or device identifiers are persisted. */
export type AudioSignalStatus = "checking" | "signal" | "quiet" | "muted" | "ended" | "unavailable";
export type TrackCondition = "ready" | "muted" | "ended";
export type AudioSignalState = { status: AudioSignalStatus; lastAt: number | null; quietSince: number | null; signalSince: number | null };
export const QUIET_MS = 6000;
export const RECOVERY_MS = 250;
export const MAX_SAMPLE_GAP_MS = 1000;
// Approximately -46 dBFS; advisory, not a speech classifier or proof of hardware mute.
export const MIN_RMS = 0.005;
export const initialAudioSignal = (): AudioSignalState => ({status:"checking",lastAt:null,quietSince:null,signalSince:null});

export function audioTrackCondition(tracks: ReadonlyArray<{readyState:"live"|"ended";enabled:boolean;muted:boolean}>): TrackCondition {
  const live=tracks.filter(track=>track.readyState==="live");
  if(!live.length)return "ended";
  return live.some(track=>track.enabled&&!track.muted)?"ready":"muted";
}

/** Only contiguous foreground observations count. Invalid/unavailable measurements
 * never count as silence; recovery must be sustained to avoid flicker. */
export function advanceAudioSignal(previous:AudioSignalState,at:number,rms:number|null,condition:TrackCondition):AudioSignalState {
  if(condition!=="ready")return {...initialAudioSignal(),status:condition};
  if(!Number.isFinite(at)||rms===null||!Number.isFinite(rms)||rms<0)return {...initialAudioSignal(),status:"unavailable"};
  const contiguous=previous.lastAt!==null&&at>previous.lastAt&&at-previous.lastAt<=MAX_SAMPLE_GAP_MS;
  const state=contiguous?previous:initialAudioSignal();
  if(rms<MIN_RMS){
    const quietSince=state.quietSince??at;
    return {status:state.status==="quiet"||at-quietSince>=QUIET_MS?"quiet":"checking",lastAt:at,quietSince,signalSince:null};
  }
  const signalSince=state.signalSince??at;
  const recovering=state.status==="quiet"&&at-signalSince<RECOVERY_MS;
  return {status:recovering?"quiet":"signal",lastAt:at,quietSince:null,signalSince};
}

export function audioSignalMessage(status:AudioSignalStatus):string {
  switch(status){
    case "quiet":return "Señal muy baja. Revisa el micrófono.";
    case "muted":return "Micrófono silenciado o deshabilitado.";
    case "ended":return "El flujo del micrófono terminó.";
    case "unavailable":return "No se puede medir la señal del micrófono.";
    default:return "";
  }
}

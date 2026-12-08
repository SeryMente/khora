import { z } from "zod";

export const CronicaContextoTemporalSchema = z.object({
  timeZone: z.string().min(1).max(100).refine(value => {
    try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; }
    catch { return false; }
  }),
  utcOffsetMinutes: z.number().int().min(-840).max(840),
}).strict();
export type CronicaContextoTemporal = z.infer<typeof CronicaContextoTemporalSchema>;

/** Called only when observing a new capture clock, never on historical recovery. */
export function observarContextoTemporal(at: Date): CronicaContextoTemporal | null {
  try {
    const parsed = CronicaContextoTemporalSchema.safeParse({
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      utcOffsetMinutes: -at.getTimezoneOffset(),
    });
    return parsed.success ? parsed.data : null;
  } catch { return null; }
}

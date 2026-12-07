import { z } from "zod";
import { MODOS_INGRESO } from "../custodia/contrato";
import { CronicaLugarSchema } from "./lugar";

/** Metadata encrypted inside the existing CapturaSnapshot/checkpoint contract. */
export const CronicaSnapshotMetadataSchema = z.object({
  mode: z.enum(MODOS_INGRESO).optional(),
  autoPublish: z.boolean().optional(),
  publicationIntentId: z.string().uuid().optional(),
  eventTime: z.string().max(180).nullable().optional(),
  capturedAt: z.string().datetime({ offset: true }).optional(),
  cronicaLugar: CronicaLugarSchema.optional(),
});

export type CronicaSnapshotMetadata = z.infer<typeof CronicaSnapshotMetadataSchema>;

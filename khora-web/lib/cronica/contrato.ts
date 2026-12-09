import { z } from "zod";
import { PERSONAL_PUBLICATION_CONTRACT } from "./publicacion";
import { MODOS_INGRESO } from "../custodia/contrato";
import { CronicaLugarSchema } from "./lugar";
import { CronicaContextoTemporalSchema } from "./contexto-temporal";

/** Metadata encrypted inside the existing CapturaSnapshot/checkpoint contract. */
export const CronicaSnapshotMetadataSchema = z.object({
  mode: z.enum(MODOS_INGRESO).optional(),
  autoPublish: z.boolean().optional(),
  publicationContract: z.literal(PERSONAL_PUBLICATION_CONTRACT).optional(),
  publicationIntentId: z.string().uuid().optional(),
  eventTime: z.string().max(180).nullable().optional(),
  capturedAt: z.string().datetime({ offset: true }).optional(),
  cronicaLugar: CronicaLugarSchema.optional(),
  cronicaContextoTemporal: CronicaContextoTemporalSchema.optional(),
});

export type CronicaSnapshotMetadata = z.infer<typeof CronicaSnapshotMetadataSchema>;

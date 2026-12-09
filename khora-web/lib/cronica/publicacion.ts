/** Immutable producer contract; not a provider grant or a publication receipt. */
export const PERSONAL_PUBLICATION_CONTRACT = "personal_dual_v1" as const;
export type PersonalPublicationContract = typeof PERSONAL_PUBLICATION_CONTRACT;
export const PERSONAL_DESTINATIONS = ["ogp_microblog", "facebook_page"] as const;
export function isPersonalPublicationContract(value: unknown): value is PersonalPublicationContract {
  return value === PERSONAL_PUBLICATION_CONTRACT;
}
export function isExactPersonalPair(value: unknown): boolean {
  return Array.isArray(value) && value.length === 2 && PERSONAL_DESTINATIONS.every(target => value.includes(target));
}

/** Authorize exactly the credential boundary selected by the deployment. */
export type B2CredentialMode = 'master' | 'bucket-restricted';
type Allowed = {capabilities?: string[]; buckets?: Array<{id:string; name:string|null}> | null; namePrefix?: string | null};
export const REQUIRED_B2_CAPABILITIES = ['listBuckets','listFiles','readFiles','writeFiles','deleteFiles'] as const;

export function b2CredentialMode(value: string | undefined): B2CredentialMode {
  if (value === undefined || value === '' || value === 'master') return 'master';
  if (value === 'bucket-restricted') return value;
  throw new Error('storage_b2_auth_mode_invalid');
}

export function assertB2CredentialScope(input: {
  mode:B2CredentialMode; keyId:string; accountId:string; allowed:Allowed|undefined;
  bucketId:string; bucketName:string;
}): void {
  const {mode,keyId,accountId,allowed,bucketId,bucketName}=input;
  const caps=allowed?.capabilities;
  const required=Array.isArray(caps) && REQUIRED_B2_CAPABILITIES.every(cap=>caps.includes(cap));
  if (mode==='master') {
    if (!accountId || keyId!==accountId || !required || allowed?.namePrefix)
      throw new Error('storage_b2_master_key_required');
    return;
  }
  // Scoped production is opt-in. Reject all broader or ambiguous grants.
  const exactCaps=required && caps!.length===REQUIRED_B2_CAPABILITIES.length &&
    new Set(caps).size===REQUIRED_B2_CAPABILITIES.length;
  const buckets=allowed?.buckets;
  if (!accountId || !keyId || keyId===accountId || !bucketId || !bucketName ||
      !exactCaps || !Array.isArray(buckets) || buckets.length!==1 ||
      buckets[0].id!==bucketId || buckets[0].name!==bucketName ||
      Boolean(allowed?.namePrefix)) {
    throw new Error('storage_b2_scoped_key_boundary_mismatch');
  }
}
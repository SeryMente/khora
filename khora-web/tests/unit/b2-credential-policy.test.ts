import test from 'node:test';
import assert from 'node:assert/strict';
import { assertB2CredentialScope, b2CredentialMode, REQUIRED_B2_CAPABILITIES } from '../../lib/server/b2-credential-policy';

const caps=[...REQUIRED_B2_CAPABILITIES];
const exact={mode:'bucket-restricted' as const,keyId:'restricted-id',accountId:'account-id',bucketId:'bucket-123',bucketName:'khora-private',allowed:{capabilities:caps,buckets:[{id:'bucket-123',name:'khora-private'}],namePrefix:null}};
test('explicit scoped mode accepts only the provisioned bucket grant',()=>assert.doesNotThrow(()=>assertB2CredentialScope(exact)));
test('default mode stays master and accepts historical exact identity',()=>{assert.equal(b2CredentialMode(undefined),'master');assert.doesNotThrow(()=>assertB2CredentialScope({...exact,mode:'master',keyId:'account-id',allowed:{capabilities:caps,buckets:null,namePrefix:null}}));});
test('master mode still rejects a restricted key',()=>assert.throws(()=>assertB2CredentialScope({...exact,mode:'master'}),/master_key_required/));
test('unknown mode fails closed',()=>assert.throws(()=>b2CredentialMode('anything'),/auth_mode_invalid/));
for(const [name,allowed] of Object.entries({
  otherBucket:{...exact.allowed,buckets:[{id:'other',name:'khora-private'}]},
  otherName:{...exact.allowed,buckets:[{id:'bucket-123',name:'wrong'}]},
  multipleBuckets:{...exact.allowed,buckets:[...exact.allowed.buckets,{id:'other',name:'other'}]},
  broadAccount:{...exact.allowed,buckets:null},
  prefix:{...exact.allowed,namePrefix:'khora/a'},
  missingCapability:{...exact.allowed,capabilities:caps.filter(c=>c!=='readFiles')},
  extraCapability:{...exact.allowed,capabilities:[...caps,'writeKeys']},
  duplicateCapability:{...exact.allowed,capabilities:[...caps,'readFiles']},
})) test('scoped mode rejects '+name,()=>assert.throws(()=>assertB2CredentialScope({...exact,allowed}),/scoped_key_boundary_mismatch/));
test('scoped mode rejects master identity',()=>assert.throws(()=>assertB2CredentialScope({...exact,keyId:exact.accountId}),/scoped_key_boundary_mismatch/));
test('scoped mode rejects missing configured bucket',()=>assert.throws(()=>assertB2CredentialScope({...exact,bucketId:''}),/scoped_key_boundary_mismatch/));
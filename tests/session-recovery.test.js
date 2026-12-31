import test from 'node:test';
import assert from 'node:assert/strict';
import {authStorageKey,clearStoredAuth,missingSession,verifyEmptyMembership} from '../src/session-recovery.js';
import {signOutCurrentSession} from '../src/privacy.js';

test('only the configured Supabase session keys are cleared',()=>{
  const key=authStorageKey('https://project.supabase.co');
  assert.equal(key,'sb-project-auth-token');
  const removed=[];
  assert.equal(clearStoredAuth({removeItem:k=>removed.push(k)},key),true);
  assert.deepEqual(removed,[key,key+'-code-verifier',key+'-user']);
  assert.equal(clearStoredAuth(null,key),false);
});

test('a rejected session can be cleared on logout',async()=>{
  let cleared=false;
  const client={auth:{signOut:async()=>({error:{code:'session_not_found',status:404}})}};
  await signOutCurrentSession(client,null,'user',()=>{cleared=true;return true});
  assert.equal(cleared,true);
  assert.equal(missingSession({code:'session_not_found'}),true);
});

test('empty memberships require a refreshed session of the same user',async()=>{
  const verify=result=>verifyEmptyMembership({auth:{refreshSession:async()=>result}},'user');
  assert.equal(await verify({data:{session:{user:{id:'user'}}}}),'valid');
  assert.equal(await verify({data:{session:{user:{id:'other'}}}}),'expired');
  assert.equal(await verify({error:{code:'refresh_token_not_found'}}),'expired');
  assert.equal(await verify({error:{name:'AuthRetryableFetchError'}}),'unavailable');
});

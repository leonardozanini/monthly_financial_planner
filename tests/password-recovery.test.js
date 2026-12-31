import test from 'node:test';
import assert from 'node:assert/strict';
import {requestPasswordRecovery,saveRecoveredPassword} from '../src/password-recovery.js';

test('recovery uses the application origin and a fixed redirect',async()=>{
  let args;
  const client={auth:{resetPasswordForEmail:async(...a)=>{args=a;return {error:null}}}};
  await requestPasswordRecovery(client,'  person@example.test  ','https://example.test');
  assert.deepEqual(args,['person@example.test',{redirectTo:'https://example.test/?recovery=1'}]);
});
test('invalid or mismatched passwords never reach Supabase',async()=>{
  let calls=0;
  const client={auth:{updateUser:async()=>{calls++;return {error:null}}}};
  assert.ok(await saveRecoveredPassword(client,'weak','weak'));
  assert.ok(await saveRecoveredPassword(client,'Nuvem!Gato7','Nuvem!Gato8'));
  assert.equal(calls,0);
});
test('valid recovery updates the password and surfaces errors',async()=>{
  let payload;
  const client={auth:{updateUser:async p=>{payload=p;return {error:null}}}};
  assert.equal(await saveRecoveredPassword(client,'Nuvem!Gato7','Nuvem!Gato7'),null);
  assert.deepEqual(payload,{password:'Nuvem!Gato7'});
  client.auth.updateUser=async()=>({error:{message:'expired'}});
  assert.ok(await saveRecoveredPassword(client,'Nuvem!Gato7','Nuvem!Gato7'));
});

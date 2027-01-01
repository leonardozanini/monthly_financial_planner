import test from 'node:test';
import assert from 'node:assert/strict';
import {signOutCurrentSession,buildAccountExport} from '../src/privacy.js';

test('signout affects only this session and removes the local space preference',async()=>{
  let scope,removed;
  const client={auth:{signOut:async opts=>{scope=opts.scope;return {error:null}}}};
  await signOutCurrentSession(client,{removeItem:key=>{removed=key}},'user');
  assert.equal(scope,'local');
  assert.equal(removed,'selected-space:user');
});
test('a remaining session is reported as an error',async()=>{
  const error=new Error('offline');
  const client={auth:{signOut:async()=>({error}),getSession:async()=>({data:{session:{}}})}};
  await assert.rejects(signOutCurrentSession(client,null,'user'),error);
});
test('local logout can finish after a failed remote revocation',async()=>{
  const client={auth:{signOut:async()=>({error:new Error('offline')}),getSession:async()=>({data:{session:null}})}};
  await signOutCurrentSession(client,null,'user');
});

test('a session lookup error does not report successful logout',async()=>{
  const error=new Error('signout failed');
  const client={auth:{signOut:async()=>({error}),getSession:async()=>({data:null,error:new Error('lookup failed')})}};
  await assert.rejects(signOutCurrentSession(client,null,'user'),error);
});
test('account export whitelists account and membership fields',()=>{
  const exported=buildAccountExport({id:'me',email:'me@example.test',access_token:'secret',user_metadata:{private:true}},[
    {space_id:'s1',role:'viewer',spaces:{name:'Casa',expenses:['private']},created_at:'today',other_users:['other']}
  ]);
  assert.deepEqual(Object.keys(exported.conta),['id','email','criada_em','email_confirmado_em']);
  assert.deepEqual(exported.espacos,[{id:'s1',nome:'Casa',papel:'viewer',associado_em:'today'}]);
  assert.ok(!JSON.stringify(exported).includes('secret'));
  assert.throws(()=>buildAccountExport(null,[]));
});

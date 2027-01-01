import test from 'node:test';
import assert from 'node:assert/strict';
import {deletionRequest} from '../src/account-deletion.js';

test('calls only the named account deletion RPCs without a user id',async()=>{
  const calls=[];
  const client={rpc:async(...args)=>{calls.push(args);return {data:{status:'pending'},error:null}}};
  await deletionRequest(client,'status');
  await deletionRequest(client,'request');
  await deletionRequest(client,'cancel');
  assert.deepEqual(calls,[['account_deletion_request_status'],['request_account_deletion'],['cancel_account_deletion_request']]);
});

test('reports server errors and rejects unexpected responses or operations',async()=>{
  const error=new Error('unavailable');
  await assert.rejects(deletionRequest({rpc:async()=>({error})},'request'),error);
  await assert.rejects(deletionRequest({rpc:async()=>({data:{status:'deleted'}})},'status'));
  await assert.rejects(deletionRequest({},'delete'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {checkSpaceAccess,authTransition} from '../src/session-guard.js';

function client(result,filters=[]){
  return {from(table){
    assert.equal(table,'space_members');
    return {select(columns){
      assert.equal(columns,'role');
      return {eq(key,value){
        filters.push([key,value]);
        return {eq(key,value){
          filters.push([key,value]);
          return {maybeSingle:async()=>result};
        }};
      }};
    }};
  }};
}
test('access is checked for both user and space',async()=>{
  const filters=[];
  assert.equal(await checkSpaceAccess(client({data:{role:'editor'}},filters),'user','space','editor'),'allowed');
  assert.deepEqual(filters,[['user_id','user'],['space_id','space']]);
});
test('removed members and changed roles are detected',async()=>{
  assert.equal(await checkSpaceAccess(client({data:null}),'u','s','editor'),'revoked');
  assert.equal(await checkSpaceAccess(client({data:{role:'viewer'}}),'u','s','editor'),'changed');
});
test('database errors never grant access',async()=>{
  assert.equal(await checkSpaceAccess(client({error:{message:'offline'}}),'u','s','admin'),'unavailable');
});
test('signout and switching accounts clear the previous view',()=>{
  assert.equal(authTransition('SIGNED_OUT',null,'a'),'clear');
  assert.equal(authTransition('SIGNED_IN',{user:{id:'b'}},'a'),'clear');
  assert.equal(authTransition('SIGNED_IN',{user:{id:'a'}},null),'boot');
  assert.equal(authTransition('TOKEN_REFRESHED',{user:{id:'a'}},'a'),'none');
});


import test from 'node:test';
import assert from 'node:assert/strict';
import {invitationUrl,invitationId,withoutInvitation} from '../src/invitation-links.js';

const id='00000000-0000-0000-0000-000000000001';
test('links contain only the invitation identifier',()=>{
  const url=invitationUrl(id,'https://monthly-financial-planner.vercel.app');
  assert.equal(invitationId(new URL(url).search),id);
  assert.equal(new URL(url).searchParams.size,1);
  assert.equal(withoutInvitation(url),'https://monthly-financial-planner.vercel.app/');
});
test('invalid identifiers are rejected',()=>{
  assert.throws(()=>invitationUrl('invalid','https://example.test'));
  assert.equal(invitationId('?convite=invalid'),null);
});

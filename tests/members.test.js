import test from 'node:test';
import assert from 'node:assert/strict';
import { renderMembersPage } from '../src/members.js';

const esc=value=>String(value);
const members=[
  {user_id:'owner',email:'owner@example.test',role:'admin',is_creator:true},
  {user_id:'editor',email:'editor@example.test',role:'editor',is_creator:false}
];
test('admin sees real members and can manage another member',()=>{
  const html=renderMembersPage({role:'admin',user:{id:'owner'},members,memberInvites:[]},esc);
  assert.ok(html.includes('owner@example.test'));
  assert.ok(html.includes('editor@example.test'));
  assert.ok(html.includes('data-member-id="editor"'));
  assert.ok(!html.includes('data-member-id="owner"'));
  assert.ok(!html.includes('Ana Zanini'));
});
test('viewer cannot manage members or invitations',()=>{
  const html=renderMembersPage({role:'viewer',user:{id:'editor'},members,memberInvites:[]},esc);
  assert.ok(!html.includes('data-member-action="remove"'));
  assert.ok(!html.includes('data-action="invite"'));
});
test('admin can copy a pending invitation',()=>{
  const html=renderMembersPage({role:'admin',user:{id:'owner'},members,memberInvites:[{id:'invite',email:'guest@example.test',role:'viewer'}]},esc);
  assert.ok(html.includes('data-member-action="copy"'));
  assert.ok(html.includes('data-member-id="invite"'));
  assert.ok(html.includes('data-member-action="message"'));
  assert.ok(html.includes('class="invite-menu"'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {guidedDeletion,guidedDeletionContent} from '../src/guided-deletion.js';

const empty={pending:false,is_system_admin:false,spaces:[],offers:[],closures:[],notices:[]};
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

test('guided actions send explicit parameters and validate responses',async()=>{
  let call;
  const client={rpc:async(...args)=>{call=args;return {data:empty}}};
  assert.deepEqual(await guidedDeletion(client,'offer','space','member'),empty);
  assert.deepEqual(call,['guided_account_deletion',{p_action:'offer',p_space:'space',p_target:'member',p_confirmation:null}]);
  await assert.rejects(guidedDeletion({rpc:async()=>({data:{}})}));
  await assert.rejects(guidedDeletion({rpc:async()=>({error:new Error('denied')})}));
  assert.deepEqual(await guidedDeletion({rpc:async()=>({data:{count:2}})},'notice_count'),{count:2});
});

test('guided view escapes names and only shows administrative actions to admins',()=>{
  const data={...empty,pending:true,spaces:[{id:'s',name:'<script>',members:[{id:'m',email:'<img>'}]}],
    closures:[{space_id:'c',name:'Closed'}],offers:[{space_id:'s',name:'<b>'}]};
  const view=guidedDeletionContent(data,escape);
  assert.ok(view.includes('&lt;script&gt;')&&view.includes('&lt;img&gt;'));
  assert.ok(view.includes('data-guide-action="accept"'));
  assert.ok(!view.includes('data-guide-action="approve_close"'));
  assert.ok(guidedDeletionContent({...data,is_system_admin:true},escape).includes('data-guide-action="approve_close"'));
});

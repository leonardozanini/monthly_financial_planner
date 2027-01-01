import test from 'node:test';
import assert from 'node:assert/strict';
import {upcomingReminders,reminderNoticeKey} from '../src/reminders.js';

const now=new Date(2027,0,30,18);
const bill=(id,due_date,extra={})=>({id,description:id,due_date,amount:1000,status:'pending',reminder:true,recurrence:'once',...extra});

test('reminders use local calendar days across month boundaries and include only enabled unpaid bills',()=>{
  const rows=upcomingReminders([
    bill('today','2027-01-30'),bill('tomorrow','2027-01-31'),
    bill('two','2027-02-01',{status:'awaiting'}),bill('three','2027-02-02'),
    bill('later','2027-02-03'),bill('past','2027-01-29'),
    bill('paid','2027-01-31',{status:'paid'}),bill('off','2027-01-31',{reminder:false})
  ],now);
  assert.deepEqual(rows.map(r=>[r.id,r.daysUntil]),[['today',0],['tomorrow',1],['two',2],['three',3]]);
});

test('recurring occurrences respect individual payment status, overrides and revisions',()=>{
  const expense=bill('weekly','2027-01-24',{recurrence:'weekly'});
  const key='weekly:2027-01-31';
  assert.equal(upcomingReminders([expense],now)[0].daysUntil,1);
  assert.deepEqual(upcomingReminders([expense],now,{[key]:{status:'paid'}}),[]);
  const moved=upcomingReminders([expense],now,{[key]:{status:'pending',due_date_override:'2027-02-02'}});
  assert.equal(moved[0].daysUntil,3);
  assert.equal(moved[0].scheduledDate,'2027-01-31');
  assert.deepEqual(upcomingReminders([expense],now,{},{
    weekly:[{effective_date:'2027-01-31',updated_at:'2027-01-29',reminder:false}]
  }),[]);
});

test('calendar day differences do not depend on elapsed hours or selected month',()=>{
  const rows=upcomingReminders([bill('next','2028-03-01')],new Date(2028,1,28,23,59));
  assert.equal(rows[0].daysUntil,2);
  assert.notEqual(reminderNoticeKey('a','space',now),reminderNoticeKey('b','space',now));
  assert.notEqual(reminderNoticeKey('a','space',now),reminderNoticeKey('a','other',now));
});

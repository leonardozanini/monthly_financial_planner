import test from 'node:test';
import assert from 'node:assert/strict';
import { expandIncomeForMonth, incomeOccurrence, frequencyFields } from '../src/income-recurrence.js';
import { dashboardIncome } from '../src/planning.js';

const source={id:'salary',source:'Salário',expected_date:'2026-12-04',expected_amount:40000,
  received_amount:38000,received_date:'2026-12-04',status:'received',
  recurrence:'weekly',recurrence_interval:4,allocation_type:'month',destination_month:'2027-01-01'};

test('four-week cycle crosses years without duplicating received income',()=>{
  assert.deepEqual(frequencyFields('four_weekly'),{recurrence:'weekly',recurrence_interval:4});
  const january=expandIncomeForMonth([source],{},'2027-01');
  const cash=dashboardIncome(january,'2027-01','cash');
  const plan=dashboardIncome(january,'2027-01','plan');
  assert.deepEqual(cash.map(r=>r.expected_date),['2027-01-01','2027-01-29']);
  assert.deepEqual(plan.map(r=>r.expected_date),['2026-12-04']);
  assert.equal(cash[0].status,'expected');
  assert.equal(cash[0].received_amount,0);
});

test('weekly payments can be confirmed and edited independently',()=>{
  const weekly={...source,expected_date:'2027-01-06',received_date:'2027-01-06',recurrence_interval:1,allocation_type:'unassigned',destination_month:null};
  const overrides={'salary::2027-01-13':{expected_date:'2027-01-13',expected_amount:40000,received_amount:42000,
    received_date:'2027-01-13',status:'received',allocation_type:'unassigned',destination_month:null}};
  const rows=dashboardIncome(expandIncomeForMonth([weekly],overrides,'2027-01'),'2027-01','cash');
  assert.equal(rows.length,4);
  assert.equal(new Set(rows.map(r=>r.id)).size,4);
  assert.equal(rows.filter(r=>r.status==='received').length,2);
  assert.equal(rows.find(r=>r.scheduledDate==='2027-01-13').received_amount,42000);
  assert.equal(rows.find(r=>r.scheduledDate==='2027-01-20').received_amount,0);
});

test('monthly dates clamp to the last day and return to the anchor day',()=>{
  const monthly={...source,expected_date:'2027-01-31',recurrence:'monthly',recurrence_interval:1,
    allocation_type:'unassigned',destination_month:null};
  const feb=expandIncomeForMonth([monthly],{},'2027-02').find(r=>r.scheduledDate.startsWith('2027-02'));
  const mar=expandIncomeForMonth([monthly],{},'2027-03').find(r=>r.scheduledDate.startsWith('2027-03'));
  assert.equal(feb.expected_date,'2027-02-28');
  assert.equal(mar.expected_date,'2027-03-31');
  assert.equal(incomeOccurrence(monthly,'2027-02-28').status,'expected');
});

test('ended series stop generating and saved occurrences remain visible',()=>{
  const ended={...source,recurrence_end_date:'2027-01-01'};
  const rows=expandIncomeForMonth([ended],{},'2027-02');
  assert.equal(rows.some(r=>r.scheduledDate==='2027-01-29'),false);
  const overrides={'salary::2027-01-01':{expected_date:'2027-01-01',status:'received',received_date:'2027-02-01',
    expected_amount:40000,received_amount:41000,allocation_type:'reserve',destination_month:null}};
  const feb=dashboardIncome(expandIncomeForMonth([ended],overrides,'2027-02'),'2027-02','cash');
  assert.equal(feb.length,1);
  assert.equal(feb[0].received_amount,41000);
});

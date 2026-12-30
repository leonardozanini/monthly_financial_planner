import test from 'node:test';
import assert from 'node:assert/strict';
import { allocationMonth, dashboardIncome, cashExpenses, nextMonth, sortIncomeByDate } from '../src/planning.js';
import { expandExpenses } from '../src/expense-recurrence.js';

test('income is ordered by date without changing stored entries',()=>{
  const rows=[{id:'late',expected_date:'2027-01-29'},{id:'early',expected_date:'2027-01-01'},{id:'middle',expected_date:'2027-01-15'}];
  assert.deepEqual(sortIncomeByDate(rows).map(r=>r.id),['early','middle','late']);
  assert.equal(rows[0].id,'late');
});

test('one receipt appears in cash month and its destination month',()=>{
  const rows=[{id:'one',status:'received',expected_date:'2027-01-01',received_date:'2026-12-31',allocation_type:'month',destination_month:'2027-02-01'}];
  assert.equal(dashboardIncome(rows,'2026-12','cash').length,1);
  assert.equal(dashboardIncome(rows,'2027-01','cash').length,0);
  assert.equal(dashboardIncome(rows,'2027-02','plan').length,1);
  assert.equal(dashboardIncome(rows,'2026-12','plan').length,0);
});
test('reserve excluded and legacy entries remain visible',()=>{
  const rows=[
    {status:'received',expected_date:'2027-01-01',allocation_type:'reserve'},
    {status:'received',expected_date:'2027-01-05'}
  ];
  assert.equal(allocationMonth(rows[0]),null);
  assert.equal(dashboardIncome(rows,'2027-01','plan').length,1);
  assert.equal(dashboardIncome(rows,'2027-01','cash').length,2);
  assert.equal(nextMonth('2026-12'),'2027-01');
});
test('cash uses paid dates and individual recurring occurrences',()=>{
  const expenses=[{id:'e',due_date:'2027-01-04',recurrence:'weekly',status:'pending',amount:100}];
  const occurrences={'e:2027-01-11':{expense_id:'e',occurrence_date:'2027-01-11',status:'paid',paid_date:'2026-12-31'}};
  const december=expandExpenses(expenses,new Date(2026,11,1),new Date(2027,0,1),occurrences);
  const january=expandExpenses(expenses,new Date(2027,0,1),new Date(2027,1,1),occurrences);
  assert.equal(cashExpenses(expenses,occurrences,{},december,'2026-12').length,1);
  assert.equal(cashExpenses(expenses,occurrences,{},january,'2027-01').length,0);
});

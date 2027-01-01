import test from 'node:test';
import assert from 'node:assert/strict';
import {dashboardBalances,dashboardIncome} from '../src/planning.js';
import {expandIncomeForMonth} from '../src/income-recurrence.js';
import {createIncomeActions} from '../src/income-actions.js';

function simulation(sources) {
  const state={demo:true,role:'admin',income:sources,incomeOverrides:{}};
  let modal=null;
  const rows=()=>expandIncomeForMonth(state.income,state.incomeOverrides,'2027-01');
  const actions=createIncomeActions({getState:()=>state,supabase:null,
    findIncomeRow:id=>rows().find(row=>row.id===id)||state.income.find(row=>row.id===id),
    incomeModal:(row,status)=>{modal={row,status}},saveDemo:()=>{},render:()=>{},toast:()=>{}});
  const balances=()=>dashboardBalances(dashboardIncome(rows(),'2027-01','plan'),35000);
  return {state,rows,actions,balances,getModal:()=>modal};
}
const source={id:'one',source:'Salário',recurrence:'once',expected_date:'2027-01-01',
  expected_amount:100000,received_amount:85000,received_date:'2027-01-01',status:'expected',
  allocation_type:'month',destination_month:'2027-01-01'};

test('confirmation replaces forecast with actual and reversal restores forecast once',async()=>{
  const sim=simulation([{...source}]);
  assert.deepEqual(sim.balances(),{received:0,pending:100000,plannedBalance:-35000,projectedBalance:65000});
  await sim.actions.setIncomeStatus('one','received');
  assert.deepEqual(sim.balances(),{received:85000,pending:0,plannedBalance:50000,projectedBalance:50000});
  await sim.actions.setIncomeStatus('one','received');
  assert.equal(sim.balances().projectedBalance,50000);
  await sim.actions.setIncomeStatus('one','expected');
  assert.deepEqual(sim.balances(),{received:0,pending:100000,plannedBalance:-35000,projectedBalance:65000});
});
test('same-value receipt leaves projection unchanged',async()=>{
  const sim=simulation([{...source,received_amount:100000}]);
  const before=sim.balances().projectedBalance;
  await sim.actions.setIncomeStatus('one','received');
  assert.equal(sim.balances().projectedBalance,before);
  assert.equal(sim.balances().pending,0);
});
test('missing actual receipt opens confirmation form without changing totals',async()=>{
  const sim=simulation([{...source,received_amount:0,received_date:null}]);
  const before=sim.balances();
  await sim.actions.setIncomeStatus('one','received');
  assert.equal(sim.getModal().status,'received');assert.deepEqual(sim.balances(),before);
});
test('weekly confirmations affect only the selected occurrence',async()=>{
  const sim=simulation([{...source,recurrence:'weekly',expected_date:'2026-12-25',destination_month:'2026-12-01'}]);
  const id='one::2027-01-01';
  sim.state.incomeOverrides[id]={received_amount:100000,received_date:'2027-01-01'};
  const before=sim.balances();
  await sim.actions.setIncomeStatus(id,'received');
  const after=sim.balances();
  assert.equal(after.projectedBalance,before.projectedBalance);
  assert.equal(after.received-before.received,100000);
  assert.equal(before.pending-after.pending,100000);
  assert.equal(sim.rows().filter(row=>row.id===id).length,1);
});
test('reserve receipts stay outside monthly planning before and after confirmation',async()=>{
  const sim=simulation([{...source,allocation_type:'reserve',destination_month:null}]);
  const before=sim.balances();await sim.actions.setIncomeStatus('one','received');
  assert.deepEqual(sim.balances(),before);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {dashboardBalances,dashboardIncome} from '../src/planning.js';
import {renderPlanningDashboard} from '../src/planning-ui.js';

const income=[
  {source:'Salário',status:'received',expected_amount:400000,received_amount:380000,allocation_type:'month',destination_month:'2027-01-01',received_date:'2026-12-31'},
  {source:'Extra',status:'expected',expected_amount:50000,received_amount:0,allocation_type:'month',destination_month:'2027-01-01',expected_date:'2027-01-10'},
  {source:'Reserva',status:'expected',expected_amount:20000,allocation_type:'reserve',expected_date:'2027-01-12'}
];
test('projection adds only unreceived income allocated to the selected month',()=>{
  const rows=dashboardIncome(income,'2027-01','plan');
  assert.deepEqual(dashboardBalances(rows,350000),{received:380000,pending:50000,plannedBalance:30000,projectedBalance:80000});
});
function render(state){
  const total=(rows,key='amount')=>rows.reduce((sum,row)=>sum+(Number(row[key])||0),0);
  return renderPlanningDashboard({state:{month:'2027-01',expenses:[],occurrenceStatuses:{},expenseRevisions:{},...state},incomeRows:income,
    money:n=>String(n),esc:String,selectMonth:()=>'',calendarRows:()=>[{amount:350000,category:'Moradia',due_date:'2027-01-01'}],
    monthName:()=> 'janeiro',currentDate:()=>new Date(2027,0,1),total});
}
test('planned balance defaults off and projection is clearly labeled when enabled',()=>{
  const off=render({}), on=render({includeExpectedIncome:true});
  assert.match(off,/aria-checked="false"/);assert.match(off,/Saldo planejado/);assert.match(off,/30000/);
  assert.match(on,/aria-checked="true"/);assert.match(on,/Saldo projetado/);assert.match(on,/80000/);
});
test('cash view remains unchanged and has no projection switch',()=>{
  const cash=render({dashboardView:'cash',includeExpectedIncome:true});
  assert.match(cash,/Saldo do fluxo/);assert.doesNotMatch(cash,/data-balance-projection/);
});

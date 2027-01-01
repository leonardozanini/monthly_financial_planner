import test from 'node:test';
import assert from 'node:assert/strict';
import {investmentProgress} from '../src/planning.js';
import {renderPlanningDashboard} from '../src/planning-ui.js';

const rows=[
  {category:'Investimentos',amount:15000,status:'pending',description:'Reserva'},
  {category:'Investimentos',amount:15000,status:'pending',description:'Bolsa'},
  {category:'Investimentos',amount:10000,status:'awaiting',description:'Cripto'},
  {category:'Moradia',amount:90000,status:'paid',description:'Aluguel'}
];
test('investment progress follows paid status without counting other expenses',()=>{
  assert.deepEqual(investmentProgress(rows),{paid:0,provisioned:40000,percent:0});
  const updated=rows.map((r,i)=>i===0?{...r,status:'paid'}:r);
  assert.deepEqual(investmentProgress(updated),{paid:15000,provisioned:40000,percent:37.5});
  const complete=rows.map(r=>({...r,status:'paid'}));
  assert.deepEqual(investmentProgress(complete),{paid:40000,provisioned:40000,percent:100});
  assert.deepEqual(investmentProgress(rows),{paid:0,provisioned:40000,percent:0});
});
test('empty and zero-value investment goals are safe',()=>{
  assert.deepEqual(investmentProgress([]),{paid:0,provisioned:0,percent:0});
  assert.equal(investmentProgress([{category:'Investimentos',amount:0,status:'paid'}]).percent,0);
});
test('monthly dashboard renders accessible investment progress',()=>{
  const calendar=rows.map((r,i)=>({...r,id:String(i),due_date:'2027-01-09',status:i===0?'paid':r.status}));
  const total=(list,key='amount')=>list.reduce((sum,r)=>sum+(Number(r[key])||0),0);
  const result=renderPlanningDashboard({state:{month:'2027-01',expenses:[],occurrenceStatuses:{},expenseRevisions:{}},
    money:n=>String(n),esc:String,selectMonth:()=>'',calendarRows:()=>calendar,monthName:()=> 'janeiro',
    currentDate:()=>new Date(2027,0,1),total,incomeRows:[]});
  assert.match(result,/15000 \/ 40000/);assert.match(result,/value="37.5"/);
  assert.match(result,/aria-label="Progresso dos investimentos"/);
});

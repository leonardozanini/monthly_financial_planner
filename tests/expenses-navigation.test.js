import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expenseStatusLabels } from '../src/expense-recurrence.js';
import {html,markup,t,uiLocale} from '../src/i18n.js';

const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8');
const billStart=main.indexOf('function billRow(');
const pageStart=main.indexOf('function expensesPage(',billStart);
const pageEnd=main.indexOf('function incomePage(',pageStart);
assert.ok(billStart>=0&&pageStart>billStart&&pageEnd>pageStart);
assert.match(main,/import\s*\{[^}]*\bexpenseStatusLabels\b[^}]*\}\s*from\s*['"]\.\/expense-recurrence\.js['"]/);

function renderExpenses(view,rows) {
  const context={
    state:{expenseView:view,role:'admin'},expenseStatusLabels,html,markup,t,uiLocale,
    esc:String,money:n=>'€ '+n,total:items=>items.reduce((sum,row)=>sum+row.amount,0),
    monthRows:()=>rows,calendarRows:()=>rows,weekWindows:()=>[{n:1,start:new Date(2027,0,1),end:new Date(2027,0,7)}],
    weekNo:()=>1,weekRangeLabel:()=> '01–07 jan',chartBars:()=>'',selectMonth:()=> '',
    monthName:()=> 'janeiro de 2027',currentDate:()=>new Date(2027,0,1)
  };
  const source=main.slice(billStart,pageStart)+main.slice(pageStart,pageEnd)+'\nexpensesPage()';
  return runInNewContext(source,context);
}

for(const view of ['financial','calendar']){
  test('expense page opens with existing bills in '+view+' view',()=>{
    const rows=['pending','awaiting','paid'].map((status,i)=>({
      id:'bill-'+i,description:'Conta '+i,category:'Moradia',due_date:'2027-01-0'+(i+1),
      amount:1000,status,recurrence:'monthly',recurring:true,essential:true
    }));
    const html=renderExpenses(view,rows);
    for(const label of Object.values(expenseStatusLabels))assert.ok(html.includes(label));
    assert.ok(html.includes(view==='financial'?'Contas por semana':'Contas do mês'));
  });
  test('expense page opens without bills in '+view+' view',()=>{
    assert.ok(renderExpenses(view,[]).includes('Nenhuma despesa'));
  });
}

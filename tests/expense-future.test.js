import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveExpenseOccurrence } from '../src/expense-recurrence.js';

const expense={id:'e',due_date:'2026-12-09',recurrence:'monthly',description:'Reserva',amount:10000,category:'Investimentos',essential:true,reminder:false,status:'pending'};
const date='2027-01-09';
const revision={effective_date:date,updated_at:'2027-01-01T22:21:15.165Z',description:'Reserva de Emergência',amount:15000};
const occurrence={status:'pending',description:'Reserva',amount:10000,updated_at:'2027-01-01T22:20:56.977Z'};
const resolve=(record,change=revision)=>resolveExpenseOccurrence(expense,date,{['e:'+date]:record},{e:[change]});

test('a later series edit supersedes an older unpaid occurrence',()=>{
  assert.equal(resolve(occurrence).amount,15000);
  assert.equal(resolve(occurrence).description,'Reserva de Emergência');
});
test('a later individual edit remains visible',()=>{
  assert.equal(resolve({...occurrence,amount:12000,updated_at:'2027-01-01T23:00:00Z'}).amount,12000);
});
test('paid occurrences retain their recorded values',()=>{
  assert.equal(resolve({...occurrence,status:'paid'}).amount,10000);
});
test('timestamps are compared across time zone offsets',()=>{
  assert.equal(resolve({...occurrence,updated_at:'2027-01-02T00:20:56+02:00'}).amount,15000);
});
test('legacy overrides without timestamps remain intact',()=>{
  assert.equal(resolve({...occurrence,updated_at:null}).amount,10000);
});

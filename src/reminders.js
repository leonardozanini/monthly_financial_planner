import {expandExpenses} from './expense-recurrence.js';
import {localDate} from './planning.js';

// Compare local calendar dates as UTC day numbers, including across DST changes.
function dayNumber(date){
  return Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())/86400000;
}
function parseLocalDate(value){
  const [year,month,day]=value.split('-').map(Number);
  return new Date(year,month-1,day,12);
}
export function upcomingReminders(expenses,now=new Date(),occurrences={},revisions={}){
  const start=new Date(now.getFullYear(),now.getMonth(),now.getDate());
  const end=new Date(now.getFullYear(),now.getMonth(),now.getDate()+4);
  return expandExpenses(expenses,start,end,occurrences,revisions)
    .filter(row=>row.reminder&&(row.status==='pending'||row.status==='awaiting'))
    .map(row=>({...row,daysUntil:dayNumber(parseLocalDate(row.due_date))-dayNumber(start)}))
    .filter(row=>row.daysUntil>=0&&row.daysUntil<=3)
    .sort((a,b)=>a.due_date.localeCompare(b.due_date)||String(a.description).localeCompare(String(b.description)));
}
export function reminderNoticeKey(userId,spaceId,now=new Date()){
  return 'meu-espaco-reminders:'+String(userId||'demo')+':'+String(spaceId||'demo')+':'+localDate(now);
}

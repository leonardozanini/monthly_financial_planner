import { resolveExpenseOccurrence } from './expense-recurrence.js';
export const investmentCategory = 'Investimentos';
export function isInvestment(row) {
  return row.category === investmentCategory;
}
export function investmentProgress(rows) {
  const investments=rows.filter(isInvestment);
  const provisioned=investments.reduce((sum,row)=>sum+(Number(row.amount)||0),0);
  const paid=investments.filter(row=>row.status==='paid').reduce((sum,row)=>sum+(Number(row.amount)||0),0);
  return {paid,provisioned,percent:provisioned>0?Math.min(100,Math.max(0,paid/provisioned*100)):0};
}
// Dates are calendar dates, kept as ISO strings to avoid timezone shifts.
export function localDate(date = new Date()) {
  return date.getFullYear() + '-' + String(date.getMonth()+1).padStart(2,'0') + '-' + String(date.getDate()).padStart(2,'0');
}
export function nextMonth(month) {
  const [year, m] = month.split('-').map(Number);
  return localDate(new Date(year, m, 1)).slice(0,7);
}
export function receiptDate(row) {
  return row.received_date || row.expected_date;
}
export function allocationMonth(row) {
  if (row.allocation_type === 'reserve') return null;
  if (row.allocation_type === 'month' && row.destination_month) return row.destination_month.slice(0,7);
  // Existing entries without a destination remain visible until assigned.
  return (row.status === 'received' ? receiptDate(row) : row.expected_date || '')?.slice(0,7);
}
export function dashboardIncome(rows, month, view) {
  return rows.filter(row => view === 'cash'
    ? (row.status === 'received' ? receiptDate(row) : row.expected_date)?.startsWith(month)
    : allocationMonth(row) === month);
}
export function dashboardBalances(rows, expensesTotal) {
  const received=rows.filter(row=>row.status==='received').reduce((sum,row)=>sum+(Number(row.received_amount)||0),0);
  const pending=rows.filter(row=>row.status!=='received').reduce((sum,row)=>sum+(Number(row.expected_amount)||0),0);
  return {received,pending,plannedBalance:received-expensesTotal,projectedBalance:received+pending-expensesTotal};
}
export function sortIncomeByDate(rows, dateOf = row => row.expected_date) {
  return [...rows].sort((a,b) => {
    const first=dateOf(a)||'9999-12-31', second=dateOf(b)||'9999-12-31';
    return first.localeCompare(second);
  });
}
export function cashExpenses(rows, occurrences, revisions, calendarRows, month) {
  const candidates = new Map(calendarRows.map(row => [row.id, row]));
  const byId = new Map(rows.map(row => [row.id, row]));
  for (const row of rows) {
    if (row.status !== 'paid' || !row.paid_date?.startsWith(month)) continue;
    if (['weekly','monthly','annual'].includes(row.recurrence)) {
      const occurrence = resolveExpenseOccurrence(row, row.due_date, occurrences, revisions);
      candidates.set(occurrence.id, occurrence);
    } else candidates.set(row.id, row);
  }
  for (const record of Object.values(occurrences)) {
    if (record?.status !== 'paid' || !record.paid_date?.startsWith(month)) continue;
    const source = byId.get(record.expense_id);
    if (!source) continue;
    const row = resolveExpenseOccurrence(source, record.occurrence_date, occurrences, revisions);
    candidates.set(row.id, row);
  }
  return [...candidates.values()].filter(row => row.status === 'paid' && (row.paid_date || row.due_date)?.startsWith(month));
}

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}

function parseDate(value) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month-1, day, 12);
}

function dayNumber(date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
}

function monthNumber(date) {
  return date.getFullYear()*12 + date.getMonth();
}

function scheduledDates(expense, start, end) {
  const anchor = parseDate(expense.due_date);
  const dates = [];
  if (expense.recurrence === 'weekly') {
    let index = Math.max(0, Math.ceil((dayNumber(start)-dayNumber(anchor))/7));
    for (;;) {
      const date = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate()+index*7, 12);
      if (date >= end) break;
      dates.push(dateKey(date));
      index++;
    }
  } else {
    const step = expense.recurrence === 'annual' ? 12 : 1;
    let index = Math.max(0, Math.floor((monthNumber(start)-monthNumber(anchor))/step));
    for (;;) {
      const month = monthNumber(anchor)+index*step;
      const year = Math.floor(month/12), monthIndex = month%12;
      const lastDay = new Date(year, monthIndex+1, 0).getDate();
      const date = new Date(year, monthIndex, Math.min(anchor.getDate(), lastDay), 12);
      if (date >= end) break;
      if (date >= start) dates.push(dateKey(date));
      index++;
    }
  }
  return dates;
}

const editableFields = ['description','amount','category','essential','reminder'];
const timestamp = value => value ? Date.parse(value) : NaN;

export function resolveExpenseOccurrence(expense, scheduledDate, occurrences = {}, revisions = {}) {
  const saved = occurrences[expense.id+':'+scheduledDate];
  const record = typeof saved === 'string' ? {status:saved} : saved;
  const changes = (revisions[expense.id] || []).filter(change=>change.effective_date<=scheduledDate)
    .sort((a,b)=>(timestamp(a.updated_at)||0)-(timestamp(b.updated_at)||0) || a.effective_date.localeCompare(b.effective_date));
  const revision = changes.at(-1), row = {...expense};
  // A later series edit supersedes an older unpaid occurrence override.
  const useRecord = !revision || record?.status === 'paid' || !Number.isFinite(timestamp(record?.updated_at)) ||
    !Number.isFinite(timestamp(revision.updated_at)) || timestamp(record.updated_at) >= timestamp(revision.updated_at);
  for (const field of editableFields) {
    if (revision?.[field] != null) row[field] = revision[field];
    if (useRecord && record?.[field] != null) row[field] = record[field];
  }
  return {...row, id:`${expense.id}::${scheduledDate}`,
    due_date:record?.due_date_override || scheduledDate,
    paid_date:record?.paid_date || (scheduledDate===expense.due_date ? expense.paid_date : null),
    status:record?.status || (scheduledDate===expense.due_date ? expense.status : 'pending'),
    recurring:true, recurrenceOccurrence:scheduledDate!==expense.due_date,
    recurrenceParentId:expense.id, scheduledDate};
}

export function expandExpenses(expenses, start, end, occurrences = {}, revisions = {}) {
  const rows = [], startKey = dateKey(start), endKey = dateKey(end);
  for (const expense of expenses) {
    if (!expense.due_date) continue;
    if (!['weekly','monthly','annual'].includes(expense.recurrence)) {
      if (expense.due_date >= startKey && expense.due_date < endKey) rows.push(expense);
      continue;
    }
    const prefix = expense.id+':';
    const dates = new Set(scheduledDates(expense, start, end));
    // Include an occurrence moved into this period from another date.
    for (const [key, record] of Object.entries(occurrences)) {
      if (key.startsWith(prefix) && record?.due_date_override >= startKey && record?.due_date_override < endKey) {
        dates.add(key.slice(prefix.length));
      }
    }
    for (const scheduledDate of dates) {
      const saved = occurrences[prefix+scheduledDate];
      const record = typeof saved === 'string' ? {status:saved} : saved;
      if (expense.recurrence_end_date && scheduledDate > expense.recurrence_end_date && !record) continue;
      const row = resolveExpenseOccurrence(expense, scheduledDate, occurrences, revisions);
      if (row.due_date >= startKey && row.due_date < endKey) rows.push(row);
    }
  }
  return rows;
}
export const expenseStatusLabels = Object.freeze({
  pending: 'Pendente',
  awaiting: 'Aguardando débito',
  paid: 'Pago'
});


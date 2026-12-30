function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function expandWeeklyExpenses(expenses, start, end, statuses = {}) {
  const rows = [];

  for (const expense of expenses) {
    if (!expense.due_date) continue;

    const anchor = new Date(`${expense.due_date}T12:00:00`);
    if (expense.recurrence !== 'weekly') {
      if (anchor >= start && anchor < end) rows.push(expense);
      continue;
    }

    if (anchor >= end) continue;
    const daysBeforeRange = Math.floor((start - anchor) / 86400000);
    const weeksBeforeRange = Math.max(0, Math.ceil(daysBeforeRange / 7));
    let due = addDays(anchor, weeksBeforeRange * 7);

    while (due < end) {
      const due_date = dateKey(due);
      const isOriginal = due_date === expense.due_date;
      rows.push(isOriginal
        ? expense
        : {
            ...expense,
            id: `${expense.id}::${due_date}`,
            due_date,
            status: statuses[`${expense.id}:${due_date}`] || 'pending',
            recurrenceOccurrence: true,
            recurrenceParentId: expense.id,
          });
      due = addDays(due, 7);
    }
  }

  return rows;
}


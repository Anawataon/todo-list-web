const nameOrder = new Intl.Collator('th', { sensitivity: 'base' });

export function nextSort(current, column) {
  if (current?.column !== column) return { column, direction: 'ascending' };
  if (current.direction === 'ascending') return { column, direction: 'descending' };
  return null;
}

export function visibleTasks(newestFirst, completedOnly, sort, dueFilter = 'all') {
  let tasks = completedOnly ? newestFirst.filter((task) => task.completed) : newestFirst;
  if (dueFilter !== 'all') {
    tasks = tasks.filter((task) => (task.dueDate !== null) === (dueFilter === 'dated'));
  }
  if (sort === null) return tasks;

  const direction = sort.direction === 'ascending' ? 1 : -1;
  if (sort.column === 'title') {
    return tasks.toSorted((left, right) => direction * nameOrder.compare(left.title, right.title));
  }

  return tasks.toSorted((left, right) => {
    if (left.dueDate === null) return right.dueDate === null ? 0 : 1;
    if (right.dueDate === null) return -1;
    return direction * left.dueDate.localeCompare(right.dueDate);
  });
}

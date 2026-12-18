export function scheduleEditFeedbackDismissal(action, dismiss) {
  if (action !== 'edit') return;

  const timer = setTimeout(dismiss, 3000);
  return () => clearTimeout(timer);
}

const INVALID_DUE_DATE = 'ระบุวันครบกำหนดเป็นวันที่ที่ถูกต้อง';

export function normalizeTaskDueDate(value: unknown): string | null {
  if (value === null) return null;

  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) {
    throw new TypeError(INVALID_DUE_DATE);
  }

  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || !date.toISOString().startsWith(`${value}T`)) {
    throw new TypeError(INVALID_DUE_DATE);
  }
  return value;
}

const INVALID_TITLE = 'กรอกชื่องาน 1–200 ตัวอักษร';

export function normalizeTaskTitle(input: unknown): string {
  if (typeof input !== 'string') {
    throw new TypeError(INVALID_TITLE);
  }

  const title = input.trim();
  if (!title || [...title].length > 200 || title.includes('\0')) {
    throw new TypeError(INVALID_TITLE);
  }

  return title;
}

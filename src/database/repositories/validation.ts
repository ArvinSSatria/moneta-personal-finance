export function requireText(value: string, field: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw new Error(`${field} is required.`);
  return trimmed;
}

export function requireRupiah(value: number, field: string, positive = false): number {
  if (!Number.isSafeInteger(value) || (positive && value <= 0)) {
    throw new Error(`${field} must be ${positive ? 'a positive' : 'a safe'} integer amount in Rupiah.`);
  }
  return value;
}

export function requireId(value: number, field = 'ID'): number {
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error(`${field} must be a positive integer.`);
  return value;
}

export function requireDate(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(`${value}T00:00:00Z`))) {
    throw new Error('Date must use YYYY-MM-DD.');
  }
  const date = new Date(`${value}T00:00:00Z`);
  if (date.toISOString().slice(0, 10) !== value) throw new Error('Date is invalid.');
  return value;
}

export function requireMonth(value: string): string {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) throw new Error('Month must use YYYY-MM.');
  return value;
}

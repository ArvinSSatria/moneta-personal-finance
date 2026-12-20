const rupiahFormatter = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });

export function formatRupiah(amount: number): string {
  return `Rp${rupiahFormatter.format(amount)}`;
}

export function formatPrivateRupiah(amount: number, visible: boolean, prefix = ''): string {
  return visible ? `${prefix}${formatRupiah(amount)}` : 'Rp*****';
}

export function normalizeRupiahInput(value: string, allowNegative = false): string {
  const digits = value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  return allowNegative && value.includes('-') ? `-${digits}` : digits;
}

export function formatRupiahInput(value: string): string {
  const negative = value.startsWith('-');
  const digits = value.replace(/\D/g, '');
  if (!digits) return negative ? 'Rp-' : '';
  return `Rp${negative ? '-' : ''}${digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

export function parseRupiahInput(value: string): number | null {
  if (!/^-?\d+$/.test(value)) return null;
  const amount = Number(value);
  return Number.isSafeInteger(amount) ? amount : null;
}

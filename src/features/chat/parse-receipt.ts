import { format, isValid, parse, parseISO } from 'date-fns';

export type ReceiptDetails = { amount: number | null; merchant: string | null; date: string | null };

const totalLabel = /\b(grand\s*total|total\s*(?:bayar|belanja|pembayaran|amount|due)?|jumlah\s*bayar|amount\s*due)\b/i;
const excludedLabel = /\b(sub\s*total|kembalian|change|tax|pajak|tunai|cash|qty|item)\b/i;

function amountsIn(line: string): number[] {
  const matches = line.matchAll(/(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\d{3,})/gi);
  return [...matches].map((match) => {
    const raw = match[1].replace(/([.,]\d{2})$/, (decimals, _part, offset: number) =>
      offset > 0 ? '' : decimals);
    return Number(raw.replace(/[.,]/g, ''));
  }).filter((amount) => Number.isSafeInteger(amount) && amount > 0);
}

function receiptDate(lines: string[]): string | null {
  for (const line of lines) {
    const iso = line.match(/\b\d{4}-\d{1,2}-\d{1,2}\b/);
    if (iso) {
      const parsed = parseISO(iso[0]);
      if (isValid(parsed)) return format(parsed, 'yyyy-MM-dd');
    }
    const match = line.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/);
    if (!match) continue;
    const dayFirst = parse(match[0], match[0].includes('/') ? 'dd/MM/yyyy' : 'dd-MM-yyyy', new Date());
    if (isValid(dayFirst)) return format(dayFirst, 'yyyy-MM-dd');
  }
  return null;
}

export function parseReceipt(lines: string[]): ReceiptDetails {
  const clean = lines.flatMap((line) => line.split(/\r?\n/)).map((line) => line.trim()).filter(Boolean);
  const merchant = clean.find((line) => /[\p{L}]/u.test(line) && !totalLabel.test(line) && !/^(?:tel|phone|alamat|address|date|tanggal|no\.?\s*struk)/i.test(line))?.slice(0, 80) ?? null;
  const totals = clean.flatMap((line, index) => {
    if (!totalLabel.test(line) || excludedLabel.test(line)) return [];
    const amounts = amountsIn(line);
    const nextAmounts = amounts.length ? amounts : amountsIn(clean[index + 1] ?? '');
    return nextAmounts.length ? [{ amount: nextAmounts.at(-1)!, priority: /grand\s*total|total\s*bayar|jumlah\s*bayar/i.test(line) ? 2 : 1, index }] : [];
  }).sort((a, b) => b.priority - a.priority || b.index - a.index);
  return { amount: totals[0]?.amount ?? null, merchant, date: receiptDate(clean) };
}

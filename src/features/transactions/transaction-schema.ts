import { isValid, parseISO } from 'date-fns';
import { z } from 'zod';

import { parseRupiahInput } from '@/src/utils/money';

export const transactionSchema = z.object({
  type: z.enum(['income', 'expense']),
  amountText: z.string().refine((value) => {
    const amount = parseRupiahInput(value);
    return amount !== null && amount > 0;
  }, 'Enter a positive whole number in Rupiah.'),
  categoryId: z.number().int().positive('Choose a category.'),
  walletId: z.number().int().positive('Choose a wallet.'),
  description: z.string().trim().max(160, 'Description must be 160 characters or less.'),
  date: z.string().refine((value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && isValid(parseISO(value)), 'Choose a valid date.'),
});

export type TransactionFormValues = z.infer<typeof transactionSchema>;

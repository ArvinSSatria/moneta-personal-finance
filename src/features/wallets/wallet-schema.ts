import { z } from 'zod';

import { parseRupiahInput } from '@/src/utils/money';

export const walletSchema = z.object({
  name: z.string().trim().min(1, 'Enter a wallet name.').max(40, 'Use 40 characters or less.'),
  initialBalanceText: z.string().refine((value) => {
    const amount = parseRupiahInput(value);
    return amount !== null && amount >= 0;
  }, 'Opening balance cannot be negative.'),
  type: z.enum(['cash', 'bank', 'ewallet']),
});

export type WalletFormValues = z.infer<typeof walletSchema>;

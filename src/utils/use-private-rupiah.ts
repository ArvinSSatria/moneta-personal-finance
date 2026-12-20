import { useBalanceVisibility } from '@/src/features/dashboard/balance-visibility';
import { formatPrivateRupiah } from '@/src/utils/money';

export function usePrivateRupiah() {
  const visible = useBalanceVisibility((state) => state.visible);
  return (amount: number, prefix = '') => formatPrivateRupiah(amount, visible, prefix);
}

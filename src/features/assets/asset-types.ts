import { CarFront, ChartNoAxesCombined, House, Package, type LucideIcon } from 'lucide-react-native';

import type { AssetType } from '@/src/types/finance';

export const assetTypes: { type: AssetType; label: string; Icon: LucideIcon }[] = [
  { type: 'property', label: 'Property', Icon: House },
  { type: 'vehicle', label: 'Vehicle', Icon: CarFront },
  { type: 'investment', label: 'Investment', Icon: ChartNoAxesCombined },
  { type: 'other', label: 'Other asset', Icon: Package },
];

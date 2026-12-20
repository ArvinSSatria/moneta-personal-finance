import { z } from 'zod';

export const categoryColors = [
  { name: 'Blue', value: '#5385A5' },
  { name: 'Green', value: '#16845B' },
  { name: 'Orange', value: '#D5865B' },
  { name: 'Purple', value: '#8871B4' },
  { name: 'Red', value: '#C76E76' },
] as const;

export const categoryIcons = [
  'Tag', 'Utensils', 'CarFront', 'ShoppingBag', 'HeartPulse', 'Gift',
  'BriefcaseBusiness', 'Store', 'TrendingUp', 'CircleDollarSign',
  'Receipt', 'Clapperboard', 'GraduationCap', 'Sparkles', 'Ellipsis',
  'Home', 'Coffee', 'Plane', 'Gamepad2', 'Baby', 'PawPrint',
  'Fuel', 'Shirt', 'BookOpen', 'Wallet',
] as const;

export const categorySchema = z.object({
  name: z.string().trim().min(1, 'Enter a category name.').max(40, 'Use 40 characters or less.'),
  type: z.enum(['income', 'expense']),
  icon: z.enum(categoryIcons),
  color: z.enum(categoryColors.map((item) => item.value) as [string, ...string[]]),
});

export type CategoryFormValues = z.infer<typeof categorySchema>;

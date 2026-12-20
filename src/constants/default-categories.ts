import type { TransactionType } from '@/src/types/finance';

type DefaultCategory = {
  name: string;
  type: TransactionType;
  icon: string;
  color: string;
};

export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  { name: 'Salary', type: 'income', icon: 'BriefcaseBusiness', color: '#16845B' },
  { name: 'Business', type: 'income', icon: 'Store', color: '#277D81' },
  { name: 'Investment', type: 'income', icon: 'TrendingUp', color: '#5676A8' },
  { name: 'Gift', type: 'income', icon: 'Gift', color: '#9774A7' },
  { name: 'Other Income', type: 'income', icon: 'CircleDollarSign', color: '#5B8A71' },
  { name: 'Food & Beverage', type: 'expense', icon: 'Utensils', color: '#D5865B' },
  { name: 'Transportation', type: 'expense', icon: 'CarFront', color: '#5385A5' },
  { name: 'Shopping', type: 'expense', icon: 'ShoppingBag', color: '#A46FA1' },
  { name: 'Bills & Utilities', type: 'expense', icon: 'Receipt', color: '#B58B4D' },
  { name: 'Entertainment', type: 'expense', icon: 'Clapperboard', color: '#8871B4' },
  { name: 'Health', type: 'expense', icon: 'HeartPulse', color: '#C76E76' },
  { name: 'Education', type: 'expense', icon: 'GraduationCap', color: '#5B8A9A' },
  { name: 'Personal Care', type: 'expense', icon: 'Sparkles', color: '#B57891' },
  { name: 'Other Expense', type: 'expense', icon: 'Ellipsis', color: '#7C8796' },
] as const;

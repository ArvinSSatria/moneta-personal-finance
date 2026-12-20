import {
  Baby, BookOpen, BriefcaseBusiness, CarFront, CircleDollarSign, Clapperboard,
  Coffee, Ellipsis, Fuel, Gamepad2, Gift, GraduationCap, HeartPulse, Home,
  PawPrint, Plane, Receipt, Shirt, ShoppingBag, Sparkles, Store, Tag,
  TrendingUp, Utensils, Wallet, type LucideIcon,
} from 'lucide-react-native';

const icons: Record<string, LucideIcon> = {
  Baby, BookOpen, BriefcaseBusiness, CarFront, CircleDollarSign, Clapperboard,
  Coffee, Ellipsis, Fuel, Gamepad2, Gift, GraduationCap, HeartPulse, Home,
  PawPrint, Plane, Receipt, Shirt, ShoppingBag, Sparkles, Store, Tag,
  TrendingUp, Utensils, Wallet,
};

export function CategoryIcon({ name, color, size = 20 }: { name: string | null | undefined; color: string; size?: number }) {
  const Icon = (name && icons[name]) || Tag;
  return <Icon color={color} size={size} strokeWidth={1.9} />;
}

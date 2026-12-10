import {
  Award,
  Banknote,
  Briefcase,
  Car,
  Coffee,
  Film,
  Gamepad2,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  MoreHorizontal,
  Plane,
  Receipt,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Utensils,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

const ICON_MAP: Record<string, LucideIcon> = {
  utensils: Utensils,
  coffee: Coffee,
  car: Car,
  'shopping-bag': ShoppingBag,
  film: Film,
  receipt: Receipt,
  home: Home,
  'heart-pulse': HeartPulse,
  'graduation-cap': GraduationCap,
  plane: Plane,
  sparkles: Sparkles,
  'more-horizontal': MoreHorizontal,
  banknote: Banknote,
  award: Award,
  briefcase: Briefcase,
  'trending-up': TrendingUp,
  gift: Gift,
  wallet: Wallet,
  gamepad: Gamepad2,
};

export const AVAILABLE_ICONS = Object.keys(ICON_MAP);

export function CategoryIcon({
  name,
  className = 'h-4 w-4',
}: {
  name: string;
  className?: string;
}) {
  const Icon = ICON_MAP[name] || MoreHorizontal;
  return <Icon className={className} />;
}

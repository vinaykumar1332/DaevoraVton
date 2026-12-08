import { ArrowDownRight, ArrowUpRight, MessageSquare, RotateCcw, Sparkles } from 'lucide-react';

export const STATUS_ORDER = { pending: 0, active: 1, suspended: 2 };
export const STATUS_LABEL = { active: 'Active', pending: 'Pending', suspended: 'Suspended' };
/** Status -> theme tone: active green, pending orange, suspended red. */
export const STATUS_TONE = { active: 'ok', pending: 'warn', suspended: 'danger' };
export const FILTERS = ['all', 'pending', 'active', 'suspended'];

export const PRESETS = [10, 50, 100, 500];
export const LOW_BALANCE = 10;
export const MAX_CREDIT_CHANGE = 100000;

export const TX_META = {
  allocation: { icon: ArrowUpRight, label: 'Allocation', tone: 'ok' },
  generation: { icon: Sparkles, label: 'Generation' },
  refund: { icon: RotateCcw, label: 'Refund', tone: 'warn' },
  adjustment: { icon: ArrowDownRight, label: 'Adjustment', tone: 'danger' },
  usage: { icon: MessageSquare, label: 'AI usage' },
};

export const EMPTY_CLIENT = { name: '', email: '', username: '', password: '', credits: '50' };

export const initials = (c) =>
  (c.name || c.username || '?')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

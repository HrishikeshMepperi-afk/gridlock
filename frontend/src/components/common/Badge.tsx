import React from 'react';
import { clsx } from 'clsx';

export type BadgeTone = 'neutral' | 'accent' | 'bus' | 'success' | 'warning' | 'danger';

interface BadgeProps {
  tone?: BadgeTone;
  dot?: boolean;
  className?: string;
  children: React.ReactNode;
}

const toneClasses: Record<BadgeTone, string> = {
  neutral: 'bg-bg-elevated text-text-secondary border-border-subtle',
  accent: 'bg-white/12 text-text-primary border-border-strong',
  bus: 'bg-white/12 text-text-primary border-border-strong',
  success: 'bg-bg-elevated text-text-primary border-border-subtle',
  warning: 'bg-bg-elevated text-text-secondary border-border-subtle',
  danger: 'bg-bg-elevated text-text-primary border-border-strong',
};

const dotColors: Record<BadgeTone, string> = {
  neutral: 'bg-text-secondary',
  accent: 'bg-accent',
  bus: 'bg-accent',
  success: 'bg-flow-free',
  warning: 'bg-flow-moderate',
  danger: 'bg-flow-congested',
};

export const Badge: React.FC<BadgeProps> = ({
  tone = 'neutral',
  dot = false,
  className,
  children,
}) => {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium leading-4 rounded-control border whitespace-nowrap',
        toneClasses[tone],
        className
      )}
    >
      {dot && <span className={clsx('w-1.5 h-1.5 rounded-full shrink-0', dotColors[tone])} />}
      {children}
    </span>
  );
};

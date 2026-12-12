import React from 'react';
import { clsx } from 'clsx';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent-outline';
export type ButtonSize = 'xs' | 'sm' | 'md';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  fullWidth?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-accent-contrast hover:bg-accent-hover active:bg-accent-active font-medium border border-accent',
  secondary:
    'bg-bg-surface/90 text-text-primary hover:bg-bg-elevated border border-border-subtle hover:border-border-strong font-medium',
  ghost:
    'bg-transparent text-text-secondary hover:text-text-primary hover:bg-bg-glass-hover border border-transparent font-medium',
  danger:
    'bg-bg-elevated text-text-primary hover:bg-white/15 border border-border-strong font-medium',
  'accent-outline':
    'bg-white/10 text-text-primary hover:bg-white/18 border border-border-strong font-medium',
};

const sizeClasses: Record<ButtonSize, string> = {
  xs: 'h-7 px-2.5 text-xs gap-1.5 rounded-control',
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-control',
  md: 'h-9 px-4 text-sm gap-2 rounded-control',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  size = 'sm',
  leftIcon,
  rightIcon,
  fullWidth = false,
  className,
  children,
  disabled,
  ...rest
}) => {
  return (
    <button
      type={rest.type ?? 'button'}
      disabled={disabled}
      className={clsx(
        'inline-flex items-center justify-center whitespace-nowrap transition-colors duration-150 select-none cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-accent',
        variantClasses[variant],
        sizeClasses[size],
        fullWidth && 'w-full',
        disabled && 'opacity-45 pointer-events-none',
        className
      )}
      {...rest}
    >
      {leftIcon && <span className="shrink-0 inline-flex items-center">{leftIcon}</span>}
      {children}
      {rightIcon && <span className="shrink-0 inline-flex items-center">{rightIcon}</span>}
    </button>
  );
};

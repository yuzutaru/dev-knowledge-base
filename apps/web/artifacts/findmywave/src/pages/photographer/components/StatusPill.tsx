import React from 'react';
import { cn } from '@/lib/utils';

type Tone = 'neutral' | 'info' | 'success' | 'warn' | 'danger';

interface StatusPillProps {
  tone?: Tone;
  children: React.ReactNode;
}

export function StatusPill({ tone = 'neutral', children }: StatusPillProps) {
  const toneClasses = {
    neutral: 'bg-profile-pill-neutral-bg text-profile-pill-neutral-fg',
    info: 'bg-profile-pill-info-bg text-profile-pill-info-fg',
    success: 'bg-profile-pill-success-bg text-profile-pill-success-fg',
    warn: 'bg-profile-pill-warn-bg text-profile-pill-warn-fg',
    danger: 'bg-profile-pill-danger-bg text-profile-pill-danger-fg',
  }[tone];

  const dotColorClass = {
    neutral: 'bg-profile-pill-neutral-fg',
    info: 'bg-profile-pill-info-fg',
    success: 'bg-profile-pill-success-fg',
    warn: 'bg-profile-pill-warn-fg',
    danger: 'bg-profile-pill-danger-fg',
  }[tone];

  return (
    <span className={cn(
      "inline-flex items-center gap-[6px] px-[10px] py-[4px] rounded-full shrink-0 whitespace-nowrap",
      "text-[12px] font-bold tracking-[0.1px] font-sans",
      toneClasses
    )}>
      <span className={cn("w-[6px] h-[6px] rounded-full", dotColorClass)} />
      {children}
    </span>
  );
}

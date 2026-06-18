import React from 'react';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

interface SettingsRowProps {
  tile: React.ReactNode;
  title: string;
  sub?: string;
  value?: string;
  danger?: boolean;
  last?: boolean;
}

export function SettingsRow({ tile, title, sub, value, danger = false, last = false }: SettingsRowProps) {
  return (
    <div className={cn(
      "flex items-center gap-[14px] py-[14px]",
      !last && "border-b border-profile-divider"
    )}>
      {tile}
      <div className="flex-1 min-w-0">
        <div className={cn(
          "text-[16px] font-bold tracking-[-0.2px] font-sans",
          danger ? "text-profile-pill-danger-fg" : "text-foreground"
        )}>
          {title}
        </div>
        {sub && (
          <div className="text-[13px] text-profile-ink-muted mt-[2px] font-sans">
            {sub}
          </div>
        )}
      </div>
      {value && (
        <div className="text-[14px] text-profile-ink-muted font-semibold font-sans">
          {value}
        </div>
      )}
      <div className="ml-1">
        <ChevronRight className={cn(
          "w-4 h-4",
          danger ? "text-profile-pill-danger-fg" : "text-profile-ink-faint"
        )} strokeWidth={2.2} />
      </div>
    </div>
  );
}

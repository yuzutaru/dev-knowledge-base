import React from 'react';
import { cn } from '@/lib/utils';

interface ProfileCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  pad?: number;
}

export function ProfileCard({ children, pad = 18, className, ...props }: ProfileCardProps) {
  return (
    <div 
      className={cn(
        "bg-card text-card-foreground rounded-[22px] w-full border border-border/40",
        "shadow-[0_1px_2px_rgba(14,34,54,0.04),0_8px_24px_-16px_rgba(14,34,54,0.18)]",
        className
      )}
      style={{ padding: `${pad}px` }}
      {...props}
    >
      {children}
    </div>
  );
}

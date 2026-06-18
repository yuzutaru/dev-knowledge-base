import React from 'react';
import { cn } from '@/lib/utils';

interface IconTileProps {
  icon: React.ReactNode;
  tint?: string;
  size?: number;
}

export function IconTile({ icon, tint = '#E5EEFD', size = 48 }: IconTileProps) {
  return (
    <div 
      className={cn(
        "flex items-center justify-center shrink-0",
        size === 48 ? "rounded-[14px]" : "rounded-[12px]"
      )}
      style={{ 
        width: size, 
        height: size, 
        backgroundColor: tint 
      }}
    >
      {icon}
    </div>
  );
}

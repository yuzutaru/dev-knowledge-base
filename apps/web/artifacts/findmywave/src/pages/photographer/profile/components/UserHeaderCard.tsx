import React from 'react';
import { ProfileCard } from './ProfileCard';
import { StatusPill } from '../../components/StatusPill';
import { Pencil } from 'lucide-react';

interface UserHeaderCardProps {
  user: {
    username: string;
    email: string;
    role: string;
    location: string;
  };
  onEdit: () => void;
}

export function UserHeaderCard({ user, onEdit }: UserHeaderCardProps) {
  const initials = user.username.charAt(0).toUpperCase();

  return (
    <ProfileCard pad={20}>
      <div className="flex items-center gap-4">
        <div className="w-[72px] h-[72px] rounded-full flex items-center justify-center text-white text-[28px] font-extrabold tracking-[-0.5px] shadow-[0_6px_16px_-8px_rgba(30,120,214,0.6)] bg-gradient-to-br from-[#1E78D6] to-[#0E2236]">
          {initials}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[22px] font-black tracking-[-0.5px] leading-tight font-display">
            {user.username}
          </div>
          <div className="text-profile-ink-muted text-[14px] mt-[2px] font-sans">
            {user.email}
          </div>
          {/* <div className="mt-2 flex gap-[6px] flex-wrap">
            <StatusPill tone="info">{user.role}</StatusPill>
            <StatusPill tone="neutral">{user.location}</StatusPill>
          </div> */}
        </div>
      </div>
      {/* <button
        onClick={onEdit}
        className="mt-[18px] w-full h-[46px] rounded-[14px] border border-[#E6E8EC] bg-white flex items-center justify-center gap-2 text-[15px] font-bold text-foreground cursor-pointer font-sans"
      >
        <Pencil className="w-[15px] h-[15px]" strokeWidth={2.5} /> Edit details
      </button> */}
    </ProfileCard>
  );
}

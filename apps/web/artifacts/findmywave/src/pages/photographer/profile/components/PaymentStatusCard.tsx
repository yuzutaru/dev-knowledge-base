import React from 'react';
import { useTranslation } from 'react-i18next';
import { ProfileCard } from './ProfileCard';
import { IconTile } from '../../components/IconTile';
import { StatusPill } from '../../components/StatusPill';
import { Wallet } from 'lucide-react';
import type { PayoutState, KycState } from '../hooks/useProfileSettings';

interface PaymentStatusCardProps {
  payoutState: PayoutState;
  kycState: KycState;
  pendingBalance: string;
  lifetimePayout: string;
  onAddMethod: () => void;
  onManageMethod: () => void;
}

export function PaymentStatusCard({
  payoutState,
  kycState,
  pendingBalance,
  lifetimePayout,
  onAddMethod,
  onManageMethod,
}: PaymentStatusCardProps) {
  const { t } = useTranslation();
  const map = {
    none: { tone: 'neutral' as const, label: t('profile.not_connected') },
    pending: { tone: 'warn' as const, label: t('profile.kyc_required') },
    active: { tone: 'success' as const, label: t('profile.active') },
  }[payoutState];

  return (
    <ProfileCard pad={18}>
      <div className="flex items-start gap-[14px]">
        <IconTile 
          icon={<Wallet className="text-[#1E78D6] w-6 h-6" strokeWidth={1.8} />} 
          tint="#E5EEFD" 
        />
        <div className="flex-1 min-w-0">
          <div className="flex justify-between items-center gap-2 flex-nowrap">
            <div className="text-[17px] font-extrabold tracking-[-0.3px] font-display">{t('profile.payment_status')}</div>
            <StatusPill tone={map.tone}>{map.label}</StatusPill>
          </div>
          <div className="text-[13px] text-profile-ink-muted mt-1 font-sans">
            {t('profile.receive_payouts_desc')}
          </div>
        </div>
      </div>

      <div className="mt-[14px] grid grid-cols-2 gap-[10px]">
        <div className="bg-profile-card-soft rounded-[14px] p-3">
          <div className="text-[11px] font-extrabold tracking-[0.6px] text-profile-ink-muted uppercase font-display">{t('profile.pending')}</div>
          <div className="text-[20px] font-black mt-[2px] font-display">{pendingBalance}</div>
        </div>
        <div className="bg-profile-card-soft rounded-[14px] p-3">
          <div className="text-[11px] font-extrabold tracking-[0.6px] text-profile-ink-muted uppercase font-display">{t('profile.lifetime')}</div>
          <div className="text-[20px] font-black mt-[2px] font-display">{lifetimePayout}</div>
        </div>
      </div>

      {kycState !== 'verified' && payoutState === 'none' ? (
        <button 
          disabled
          className="mt-[14px] w-full h-[46px] rounded-[14px] border border-profile-divider bg-profile-card-soft/60 text-profile-ink-faint text-[14px] font-bold flex items-center justify-center cursor-not-allowed font-sans"
        >
          {t('profile.connect_payout_kyc')}
        </button>
      ) : payoutState === 'active' ? (
        <button 
          onClick={onManageMethod}
          className="mt-[14px] w-full h-[46px] rounded-[14px] border border-border bg-card text-foreground text-[15px] font-bold flex items-center justify-center cursor-pointer font-sans transition-all duration-200 hover:bg-muted/50 active:scale-[0.98]"
        >
          {t('profile.manage_payout_method')}
        </button>
      ) : (
        <button 
          onClick={onAddMethod}
          className="mt-[14px] w-full h-[46px] rounded-[14px] border-none bg-primary text-primary-foreground text-[15px] font-bold flex items-center justify-center cursor-pointer font-sans transition-all duration-200 hover:opacity-90 active:scale-[0.98]"
        >
          {t('profile.add_payout_method')}
        </button>
      )}
    </ProfileCard>
  );
}

import React from 'react';
import { useTranslation } from 'react-i18next';
import { ProfileCard } from './ProfileCard';
import { IconTile } from '../../components/IconTile';
import { StatusPill } from '../../components/StatusPill';
import { ShieldCheck, Check, Lock } from 'lucide-react';
import type { KycState } from '../hooks/useProfileSettings';

interface KycCardProps {
  kycState: KycState;
  onStartKyc: () => void;
}

export function KycCard({ kycState, onStartKyc }: KycCardProps) {
  const { t } = useTranslation();
  const map = {
    not_started: { tone: 'warn' as const, label: t('profile.not_started'), cta: t('profile.start_verification') },
    in_review: { tone: 'info' as const, label: t('profile.in_review'), cta: t('profile.view_progress') },
    verified: { tone: 'success' as const, label: t('profile.verified'), cta: t('profile.manage') },
  }[kycState];

  const steps = [
    { n: 1, t: t('profile.personal_info') },
    { n: 2, t: t('profile.id_document') },
    { n: 3, t: t('profile.selfie_bank') },
  ];

  return (
    <ProfileCard pad={18}>
      <div className="flex items-start gap-[14px]">
        <IconTile 
          icon={<ShieldCheck className="text-[#9A6300] w-6 h-6" strokeWidth={1.8} />} 
          tint="#FFF1D9" 
        />
        <div className="flex-1 min-w-0">
          <div className="flex justify-between items-center gap-2 flex-nowrap">
            <div className="text-[17px] font-extrabold tracking-[-0.3px] font-display">{t('profile.identity_verification')}</div>
            <StatusPill tone={map.tone}>{map.label}</StatusPill>
          </div>
          <div className="text-[13px] text-profile-ink-muted mt-1 leading-[1.45] font-sans">
            {t('profile.verify_id_desc')}
          </div>
        </div>
      </div>

      <div className="flex gap-2 mt-[14px]">
        {steps.map((s, i) => {
          let status: 'completed' | 'active' | 'pending' = 'pending';
          
          if (kycState === 'verified') {
            status = 'completed';
          } else if (kycState === 'in_review') {
            if (s.n === 1) status = 'completed';
            else if (s.n === 2) status = 'active';
            else status = 'pending';
          } else {
            // 'not_started'
            if (s.n === 1) status = 'active';
            else status = 'pending';
          }

          let cardClass = '';
          let stepTextClass = '';
          let titleTextClass = '';
          let icon = null;

          if (status === 'completed') {
            cardClass = 'bg-profile-pill-success-bg/70 text-profile-pill-success-fg border border-profile-pill-success-fg/10';
            stepTextClass = 'text-profile-pill-success-fg/80';
            titleTextClass = 'text-profile-pill-success-fg font-extrabold';
            icon = <Check className="w-3.5 h-3.5 stroke-[3] shrink-0" />;
          } else if (status === 'active') {
            cardClass = 'bg-primary text-primary-foreground shadow-md shadow-primary/10';
            stepTextClass = 'text-primary-foreground/70';
            titleTextClass = 'text-primary-foreground font-extrabold';
          } else {
            // pending
            cardClass = 'bg-profile-card-soft text-profile-ink-faint border border-profile-divider';
            stepTextClass = 'text-profile-ink-faint/80';
            titleTextClass = 'text-profile-ink-muted font-semibold';
            icon = <Lock className="w-3 h-3 stroke-[2.5] opacity-60 shrink-0" />;
          }

          return (
            <div key={s.n} className={`flex-1 p-[10px] rounded-[12px] flex flex-col items-center justify-center transition-all duration-300 ${cardClass}`}>
              <div className="flex items-center gap-1">
                {icon}
                <span className={`text-[10px] font-extrabold tracking-[0.6px] font-display uppercase ${stepTextClass}`}>
                  {t('profile.step')} {s.n}
                </span>
              </div>
              <div className={`text-[12.5px] mt-[2px] font-sans text-center leading-tight ${titleTextClass}`}>
                {s.t}
              </div>
            </div>
          );
        })}
      </div>

      {kycState !== 'verified' && (
        <button 
          onClick={onStartKyc}
          className="mt-[14px] w-full h-[50px] rounded-[14px] border-none bg-primary text-primary-foreground text-[16px] font-extrabold tracking-[-0.2px] shadow-[0_6px_18px_-8px_rgba(14,34,54,0.5)] cursor-pointer font-display transition-all duration-200 hover:opacity-90 active:scale-[0.98]"
        >
          {map.cta}
        </button>
      )}
    </ProfileCard>
  );
}

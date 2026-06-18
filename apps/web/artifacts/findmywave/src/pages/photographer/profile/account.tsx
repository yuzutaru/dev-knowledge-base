import React from 'react';
import { useLocation } from 'wouter';
import { useTranslation } from 'react-i18next';
import { ChevronLeft } from 'lucide-react';
import { useProfileSettings } from './hooks/useProfileSettings';
import { UserHeaderCard } from './components/UserHeaderCard';
import { PaymentStatusCard } from './components/PaymentStatusCard';
import { KycCard } from './components/KycCard';
import { PreferencesList } from './components/PreferencesList';
import { AccountDangerList } from './components/AccountDangerList';
import { ArrowLeft } from 'lucide-react';
import { navigate } from 'wouter/use-browser-location';

export function ProfileSettings() {
  const { t } = useTranslation();
  const [, setLocation] = useLocation();
  const {
    user,
    kycState,
    payoutState,
    pendingBalance,
    lifetimePayout,
    language,
    actions
  } = useProfileSettings();

  return (
    <div className="min-h-screen bg-background">
      <div className="w-full max-w-[480px] mx-auto pb-10">
        <div className="px-[18px] pt-5">
          <button
            onClick={() => navigate("/photographer")}
            className="flex items-center text-muted-foreground hover:text-foreground mb-6 font-sans"
          >
            <ArrowLeft className="w-4 h-4 mr-2" /> {t('photographer.back')}
          </button>
          <div className="text-[26px] font-bold tracking-[-1.0px] text-foreground pb-1 font-display">
            {t('profile.title')}
          </div>
          <div className="text-[15px] text-profile-ink-muted pb-[22px] font-sans">
            {t('profile.manage_account')}
          </div>

          <div className="flex flex-col gap-[16px]">
            <UserHeaderCard user={user} onEdit={actions.editDetails} />

            <PaymentStatusCard
              payoutState={payoutState}
              kycState={kycState}
              pendingBalance={pendingBalance}
              lifetimePayout={lifetimePayout}
              onAddMethod={actions.addPayoutMethod}
              onManageMethod={actions.managePayoutMethod}
            />

            <KycCard
              kycState={kycState}
              onStartKyc={actions.startKyc}
            />

            {/* <PreferencesList
              language={language}
              onEdit={actions.editDetails}
            /> */}

            <AccountDangerList
              username={user.username}
              onLogOut={actions.logOut}
              onDeactivate={actions.deactivateAccount}
              onDelete={actions.deleteAccount}
            />

            <div className="text-center text-[12px] font-semibold text-profile-ink-faint pt-2 pb-6 font-sans">
              FindMyWave · v1.4.0
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

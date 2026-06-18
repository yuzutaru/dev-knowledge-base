import { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/lib/auth-context';
import { GetProfileUseCase } from '@/domain/usecases/get-profile.usecase';
import { ProfileRepoImpl } from '@/data/profile-repository';
import { ProfileApiImpl } from '@/data/profile-api';
import { stripeOnboard, stripeOnboardStatus } from '@workspace/api-client-react';

export type KycState = 'not_started' | 'in_review' | 'verified';
export type PayoutState = 'none' | 'pending' | 'active';

export function useProfileSettings() {
  const { user, logout: logOut } = useAuth();

  const [kycState, setKycState] = useState<KycState>('not_started');
  const [payoutState, setPayoutState] = useState<PayoutState>('none');
  const [pendingBalance] = useState('$0.00');
  const [lifetimePayout] = useState('$0.00');
  const [language] = useState('English (US)');

  const [profileData, setProfileData] = useState({
    username: user?.user_metadata?.username || user?.user_metadata?.user_name || '',
    email: user?.email || '',
    phone: user?.phone || user?.user_metadata?.phone || '',
  });

  const getProfileUseCase = useMemo(() => {
    const api = new ProfileApiImpl();
    const repo = new ProfileRepoImpl(api);
    return new GetProfileUseCase(repo);
  }, []);

  useEffect(() => {
    if (user?.id) {
      getProfileUseCase.execute(user.id)
        .then((data) => {
          setProfileData({
            username: data.user_name || '',
            email: data.email || '',
            phone: user.phone || user.user_metadata?.phone || '',
          });
          const ps = data.payout_state;
          if (ps === 'none' || ps === 'pending' || ps === 'active') {
            setPayoutState(ps as PayoutState);
          }

          // Compute KycState
          if (!data.payout_provider) {
            setKycState('not_started');
          } else if (data.charges_enabled && data.payouts_enabled) {
            setKycState('verified');
          } else {
            setKycState('in_review');

            // If they have a stripe account but onboarding is not completed yet, check the status
            if (data.payout_provider === 'stripe' && data.stripe_account_id) {
              stripeOnboardStatus()
                .then((statusData) => {
                  if (statusData.charges_enabled && statusData.payouts_enabled) {
                    setKycState('verified');
                    setPayoutState('active');
                  }
                })
                .catch((err) => {
                  console.error('Failed to sync Stripe onboarding status:', err);
                });
            }
          }
        })
        .catch((err) => {
          console.error('Failed to fetch profile:', err);
        });
    }
  }, [user, getProfileUseCase]);

  const role = ''; // We assume photographer context here
  const location = '';

  const startKyc = async () => {
    // debugger statement to pause at the start of the function
    //debugger;
    try {
      setKycState('in_review');

      // Determine Stripe country code from phone number
      let country = 'US';
      const phone = profileData.phone || user?.phone || user?.user_metadata?.phone || '';
      if (phone) {
        if (phone.startsWith('+62')) country = 'ID';
        else if (phone.startsWith('+61')) country = 'AU';
        else if (phone.startsWith('+65')) country = 'SG';
        else if (phone.startsWith('+44')) country = 'GB';
        else if (phone.startsWith('+81')) country = 'JP';
      }

      // debugger statement to pause right before the onboarding request
      //debugger;

      const response = await stripeOnboard({
        body: JSON.stringify({ country })
      });

      if (response.onboarding_url) {
        window.location.href = response.onboarding_url;
      } else {
        throw new Error("No onboarding URL returned");
      }
    } catch (err) {
      // debugger statement to pause on error
      //debugger;
      console.error('Failed to start Stripe onboarding:', err);
      setKycState('not_started');
      alert(`Stripe onboarding failed: ${(err as Error).message}`);
    }
  };

  const addPayoutMethod = async () => {
    await startKyc();
  };

  const managePayoutMethod = async () => {
    await startKyc();
  };

  const editDetails = () => {
    // TODO: backend
  };

  const deactivateAccount = async () => {
    // TODO: backend
    await logOut();
  };

  const deleteAccount = async () => {
    // TODO: backend
    await logOut();
  };

  return {
    user: {
      username: profileData.username,
      email: profileData.email,
      role,
      location,
    },
    kycState,
    payoutState,
    pendingBalance,
    lifetimePayout,
    language,
    actions: {
      startKyc,
      addPayoutMethod,
      managePayoutMethod,
      editDetails,
      deactivateAccount,
      deleteAccount,
      logOut,
    },
  };
}

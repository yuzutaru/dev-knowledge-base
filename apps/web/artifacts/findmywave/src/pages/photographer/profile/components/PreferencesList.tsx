import React from 'react';
import { useTranslation } from 'react-i18next';
import { ProfileCard } from './ProfileCard';
import { SettingsRow } from '../../components/SettingsRow';
import { IconTile } from '../../components/IconTile';
import { Pencil, Globe, Bell, Lock } from 'lucide-react';

interface PreferencesListProps {
  language: string;
  onEdit: () => void;
}

export function PreferencesList({ language, onEdit }: PreferencesListProps) {
  const { t } = useTranslation();
  return (
    <div>
      <div className="text-[12px] font-extrabold tracking-[0.8px] text-profile-ink-muted px-1 py-2 font-display">
        {t('profile.preferences')}
      </div>
      <ProfileCard pad={4}>
        <div className="px-4">
          <div onClick={onEdit} className="cursor-pointer">
            <SettingsRow 
              tile={<IconTile icon={<Pencil className="text-[#1E78D6] w-5 h-5" strokeWidth={2} />} tint="#E5EEFD" size={40} />}
              title={t('profile.edit_details')}
              sub={t('profile.edit_details_desc')}
            />
          </div>
          <div className="cursor-pointer">
            <SettingsRow 
              tile={<IconTile icon={<Globe className="text-[#1F7A4D] w-5 h-5" strokeWidth={2} />} tint="#E5F5EE" size={40} />}
              title={t('profile.language')}
              value={language}
            />
          </div>
          <div className="cursor-pointer">
            <SettingsRow 
              tile={<IconTile icon={<Bell className="text-[#D5704C] w-5 h-5" strokeWidth={2} />} tint="#FFEBE3" size={40} />}
              title={t('profile.notifications')}
              sub={t('profile.notifications_desc')}
            />
          </div>
          <div className="cursor-pointer">
            <SettingsRow 
              tile={<IconTile icon={<Lock className="text-[#5B47C0] w-5 h-5" strokeWidth={2} />} tint="#EEEBFB" size={40} />}
              title={t('profile.privacy_security')}
              sub={t('profile.privacy_security_desc')}
              last
            />
          </div>
        </div>
      </ProfileCard>
    </div>
  );
}

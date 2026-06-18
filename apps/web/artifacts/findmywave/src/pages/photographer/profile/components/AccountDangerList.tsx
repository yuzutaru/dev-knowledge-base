import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ProfileCard } from './ProfileCard';
import { SettingsRow } from '../../components/SettingsRow';
import { IconTile } from '../../components/IconTile';
import { LogOut, PauseCircle, Trash2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';

interface AccountDangerListProps {
  username: string;
  onLogOut: () => void;
  onDeactivate: () => void;
  onDelete: () => void;
}

export function AccountDangerList({ username, onLogOut, onDeactivate, onDelete }: AccountDangerListProps) {
  const { t } = useTranslation();
  const [showLogout, setShowLogout] = useState(false);
  const [showDeactivate, setShowDeactivate] = useState(false);
  const [showDeletePrompt, setShowDeletePrompt] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteInput, setDeleteInput] = useState('');

  return (
    <>
      <div>
        <div className="text-[12px] font-extrabold tracking-[0.8px] text-profile-ink-muted px-1 py-2 font-display">
          {t('profile.account')}
        </div>
        <ProfileCard pad={4}>
          <div className="px-4">
            <div onClick={() => setShowLogout(true)} className="cursor-pointer">
              <SettingsRow
                tile={<IconTile icon={<LogOut className="text-foreground w-5 h-5" strokeWidth={2} />} tint="var(--color-profile-pill-neutral-bg)" size={40} />}
                title={t('profile.log_out')}
                sub={t('profile.sign_out_device')}
              />
            </div>
            {/* <div onClick={() => setShowDeactivate(true)} className="cursor-pointer">
              <SettingsRow 
                tile={<IconTile icon={<PauseCircle className="text-profile-pill-danger-fg w-5 h-5" strokeWidth={2} />} tint="var(--color-profile-pill-danger-bg)" size={40} />}
                title="Deactivate account"
                sub="Hide your profile · reversible"
                danger
              />
            </div>
            <div onClick={() => setShowDeletePrompt(true)} className="cursor-pointer">
              <SettingsRow 
                tile={<IconTile icon={<Trash2 className="text-profile-pill-danger-fg w-5 h-5" strokeWidth={2} />} tint="var(--color-profile-pill-danger-bg)" size={40} />}
                title="Delete account"
                sub="Permanently remove all data"
                danger
                last
              />
            </div> */}
          </div>
        </ProfileCard>
      </div>

      {/* Log Out Dialog */}
      <AlertDialog open={showLogout} onOpenChange={setShowLogout}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('profile.log_out')}</AlertDialogTitle>
            <AlertDialogDescription>{t('profile.log_out_confirm')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('profile.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={onLogOut} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {t('profile.log_out')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Deactivate Dialog */}
      <AlertDialog open={showDeactivate} onOpenChange={setShowDeactivate}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('profile.deactivate_account')}</AlertDialogTitle>
            <AlertDialogDescription>{t('profile.deactivate_desc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('profile.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={onDeactivate} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {t('profile.deactivate')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Prompt Dialog */}
      <AlertDialog open={showDeletePrompt} onOpenChange={setShowDeletePrompt}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('profile.delete_account_permanently')}</AlertDialogTitle>
            <AlertDialogDescription>{t('profile.delete_desc')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('profile.cancel')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              setShowDeletePrompt(false);
              setDeleteInput('');
              setShowDeleteConfirm(true);
            }} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {t('profile.continue')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Confirm Sheet Dialog */}
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('profile.type_username_confirm')}</AlertDialogTitle>
            <div className="pt-4">
              <Input
                value={deleteInput}
                onChange={(e) => setDeleteInput(e.target.value)}
                placeholder={t('profile.username')}
                className="w-full"
              />
            </div>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('profile.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={onDelete}
              disabled={deleteInput !== username}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {t('profile.delete')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

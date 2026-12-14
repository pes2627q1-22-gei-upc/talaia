import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { openLegal } from '@/core/config/legal';
import { isSupportedLanguage, saveLanguage, SUPPORTED_LANGUAGES, type Language } from '@/core/i18n';
import { useAlertsQuery } from '@/features/alerts/alertsRepository';
import { useAuthViewModel } from '@/features/auth/useAuthViewModel';
import { useNightMode } from '@/features/nightMode/NightModeProvider';
import { useOnboardingActions } from '@/features/onboarding/onboardingRepository';
import { usePlansQuery } from '@/features/plans/plansRepository';
import { useFavoritesQuery } from '@/features/point/favoritesRepository';
import { useViewpointsQuery } from '@/features/viewpoints/viewpointsRepository';

import { deleteAccount, useProfileQuery, useUpdateProfileName } from './profileRepository';

/** Avatar de reserva quan Supabase no en té cap: inicials del nom o del correu. */
export function profileInitials(name: string | null | undefined, email: string | null | undefined) {
  const source = name?.trim() || email?.split('@')[0] || '';
  const parts = source.split(/\s+/).filter(Boolean);
  return (parts.length > 1 ? `${parts[0]![0]}${parts.at(-1)![0]}` : source.slice(0, 2))
    .toLocaleUpperCase()
    .trim();
}

/**
 * «El que has desat» (pantalla 18): una fila per llista, amb el comptador de la consulta que ja fa
 * aquella llista. Si encara no ha acabat o ha fallat, la fila no en porta.
 */
export function useSavedRows(enabled: boolean) {
  const { t } = useTranslation();
  const router = useRouter();
  const plans = usePlansQuery('futurs', enabled);
  const alerts = useAlertsQuery(enabled);
  const favorites = useFavoritesQuery(enabled);
  const viewpoints = useViewpointsQuery(enabled);
  if (!enabled) return null;
  return [
    {
      key: 'plans' as const,
      title: t('profile.plans'),
      detail: plans.isSuccess
        ? t('profile.rows.plansDetail', { count: plans.data.length })
        : undefined,
      onPress: () => router.push('/plans'),
    },
    {
      key: 'alerts' as const,
      title: t('profile.alerts'),
      detail: alerts.isSuccess
        ? t('profile.rows.alertsDetail', {
            count: alerts.data.filter((alert) => alert.activa).length,
          })
        : undefined,
      onPress: () => router.push('/alertes'),
    },
    {
      key: 'observation' as const,
      title: t('profile.observations'),
      onPress: () => router.push('/observacions'),
    },
    {
      key: 'savedPoints' as const,
      title: t('profile.savedPoints'),
      detail: favorites.isSuccess ? String(favorites.data.length) : undefined,
      onPress: () => router.push('/favorits'),
    },
    {
      key: 'viewpoints' as const,
      title: t('viewpoints.title'),
      detail: viewpoints.isSuccess ? String(viewpoints.data.length) : undefined,
      onPress: () => router.push('/miradors'),
    },
  ];
}

/** Perfil de l'API, edició del nom i accessos de la pestanya. */
export function useProfileViewModel() {
  const auth = useAuthViewModel();
  const nightMode = useNightMode();
  const router = useRouter();
  const onboarding = useOnboardingActions();
  const { t, i18n } = useTranslation();
  const current: Language = isSupportedLanguage(i18n.language) ? i18n.language : 'ca';
  const profile = useProfileQuery(auth.user?.id);
  const updateName = useUpdateProfileName(auth.user?.id);
  const [draftOverride, setDraftOverride] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameEditOpen, setNameEditOpen] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);
  const [logoutConfirmationOpen, setLogoutConfirmationOpen] = useState(false);
  const [deleteConfirmationOpen, setDeleteConfirmationOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [accountDeleted, setAccountDeleted] = useState(false);
  const deletionPending = useRef(false);
  const name = profile.data?.nom?.trim() || null;
  const email = profile.data?.email ?? auth.user?.email ?? null;
  const draftName = draftOverride ?? name ?? '';

  const cancelNameEdit = () => {
    if (updateName.isPending) return;
    setNameEditOpen(false);
    setDraftOverride(null);
    setNameError(null);
  };
  const saveName = async () => {
    const trimmed = draftName.trim();
    if (trimmed.length < 1 || trimmed.length > 100) {
      setNameError(t('profile.nameInvalid'));
      return;
    }
    if (trimmed === (name ?? '')) {
      cancelNameEdit();
      return;
    }
    setNameError(null);
    try {
      await updateName.mutateAsync(trimmed);
      setNameEditOpen(false);
      setDraftOverride(null);
    } catch {
      setNameError(t('profile.nameSaveError'));
    }
  };
  const confirmDeleteAccount = async () => {
    if (deletionPending.current) return;
    deletionPending.current = true;
    setDeletingAccount(true);
    setDeleteError(null);
    try {
      if (!accountDeleted) {
        try {
          await deleteAccount();
        } catch {
          setDeleteError(t('profile.deleteError'));
          return;
        }
        setAccountDeleted(true);
      }
      if (await auth.signOut()) {
        setDeleteConfirmationOpen(false);
        router.replace('/benvinguda');
      } else {
        setDeleteError(t('auth.logoutError'));
      }
    } catch {
      setDeleteError(t('auth.logoutError'));
    } finally {
      deletionPending.current = false;
      setDeletingAccount(false);
    }
  };

  return {
    auth,
    title: t('profile.title'),
    subtitle: t('profile.subtitle'),
    savedTitle: t('profile.groups.saved'),
    accountTitle: t('profile.groups.account'),
    accountLabel: t('profile.rows.account'),
    /** Perfil → Tutorial torna a ensenyar les quatre pestanyes (04B) i la pista del Mapa (HU49). */
    tutorial: { title: t('profile.rows.tutorial'), onPress: () => void onboarding.replay() },
    /** La política de privacitat (que enllaça les condicions), també sense sessió (App Store 5.1.1). */
    legal: { title: t('profile.rows.legal'), onPress: () => openLegal('privacy') },
    back: { to: t('tabs.profile'), fallback: '/perfil' as const },
    /** «Dades del compte», amb el nom quan el perfil ja és aquí. */
    account: auth.isAuthenticated
      ? {
          title: t('profile.rows.account'),
          detail: profile.isSuccess ? (name ?? undefined) : undefined,
          onPress: () => router.push('/el-meu-perfil'),
        }
      : null,
    name: profile.isError ? '' : (name ?? t('profile.addName')),
    email,
    avatarUrl: profile.data?.avatarUrl ?? null,
    initials: profileInitials(name, email),
    profileLoading: profile.isPending && auth.isAuthenticated,
    profileError: profile.isError ? t('profile.loadError') : null,
    retryProfile: () => void profile.refetch(),
    nameEditOpen,
    openNameEdit: () => setNameEditOpen(true),
    draftName,
    setDraftName: (value: string) => {
      setDraftOverride(value);
      setNameError(null);
    },
    nameChanged: draftName.trim() !== (name ?? ''),
    nameError,
    savingName: updateName.isPending,
    cancelNameEdit,
    saveName: () => void saveName(),
    editNameLabel: t('profile.editName'),
    nameLabel: t('profile.name'),
    saveLabel: t('profile.save'),
    cancelLabel: t('profile.cancel'),
    unsavedTitle: t('profile.unsavedTitle'),
    unsavedMessage: t('profile.unsavedMessage'),
    keepEditingLabel: t('profile.keepEditing'),
    discardChangesLabel: t('profile.discardChanges'),
    languageLabel: t('profile.language'),
    languageCloseLabel: t('profile.closeLanguage'),
    languageValue: t(`profile.languages.${current}`),
    languageOpen,
    toggleLanguage: () => setLanguageOpen((open) => !open),
    /** Interruptor del mode nit (HU45): la tria mana fins a les 06:00 següents. */
    nightMode: {
      label: t('profile.nightModeLabel'),
      value: nightMode.on,
      onValueChange: nightMode.setOn,
    },
    closeLanguage: () => setLanguageOpen(false),
    currentLanguage: current,
    languages: SUPPORTED_LANGUAGES.map((code) => ({
      code,
      label: t(`profile.languages.${code}`),
      selected: code === current,
    })),
    selectLanguage: (code: Language) => {
      setLanguageOpen(false);
      return saveLanguage(code);
    },
    logoutConfirmationOpen,
    logoutConfirmationTitle: t('profile.logoutConfirmationTitle'),
    logoutConfirmationMessage: t('profile.logoutConfirmationMessage'),
    requestLogout: () => setLogoutConfirmationOpen(true),
    cancelLogout: () => setLogoutConfirmationOpen(false),
    confirmLogout: () => {
      setLogoutConfirmationOpen(false);
      void auth.signOut();
    },
    deleteAccountLabel: accountDeleted ? auth.logoutLabel : t('profile.deleteAccount'),
    deletingAccountLabel: t(accountDeleted ? 'auth.signingOut' : 'profile.deletingAccount'),
    deleteConfirmationTitle: t(
      accountDeleted ? 'profile.deletedTitle' : 'profile.deleteConfirmationTitle',
    ),
    deleteConfirmationMessage: t(
      accountDeleted ? 'profile.deletedMessage' : 'profile.deleteConfirmationMessage',
    ),
    deleteConfirmationOpen,
    deletingAccount,
    deleteError,
    requestDeleteAccount: () => {
      setDeleteError(null);
      setDeleteConfirmationOpen(true);
    },
    cancelDeleteAccount: () => {
      if (!deletionPending.current) setDeleteConfirmationOpen(false);
    },
    confirmDeleteAccount: () => void confirmDeleteAccount(),
    showApiStatus: __DEV__,
  };
}

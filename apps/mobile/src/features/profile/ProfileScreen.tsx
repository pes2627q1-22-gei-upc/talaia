import type { PropsWithChildren } from 'react';
import { ScrollView, View } from 'react-native';

import { makeStyles } from '@/core/theme/theme';
import { spacing } from '@/core/theme/tokens';
import { ApiStatusCard } from '@/features/apiStatus/ApiStatusCard';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { ConfirmationSheet } from '@/shared/ui/ConfirmationSheet';
import { ListCard, ListRow } from '@/shared/ui/ListRow';
import { Screen } from '@/shared/ui/Screen';

import { LanguageSheet } from './LanguageSheet';
import { useProfileViewModel, useSavedRows } from './useProfileViewModel';
import { viewpointIcon } from '@/features/viewpoints/ViewpointsScreen';

const SAVED_ICONS = {
  plans: require('@/assets/images/plans/calendari.svg'),
  observation: require('@/assets/images/observations/notebook-add.svg'),
  alerts: require('@/assets/images/profile/alerts.svg'),
  savedPoints: require('@/assets/images/point/heart-outline.svg'),
  viewpoints: viewpointIcon,
};
const accountIcon = require('@/assets/images/profile/account.svg');
const languageIcon = require('@/assets/images/profile/language.svg');
const nightIcon = require('@/assets/images/point/moon.svg');
const tutorialIcon = require('@/assets/images/profile/tutorial.svg');
const privacyIcon = require('@/assets/images/profile/privacy.svg');
const logoutIcon = require('@/assets/images/profile/logout.svg');

function Group({ title, children }: PropsWithChildren<{ title: string }>) {
  const styles = useStyles();
  return (
    <View style={styles.group}>
      <AppText variant="heading" accessibilityRole="header">
        {title}
      </AppText>
      <ListCard>{children}</ListCard>
    </View>
  );
}

/** Perfil (pantalla 18): el que has desat i, a sota, el compte i les preferències. */
export function ProfileScreen() {
  const vm = useProfileViewModel();
  const saved = useSavedRows(vm.auth.isAuthenticated);
  const styles = useStyles();
  const busy = vm.auth.signingOut || vm.auth.loading;
  return (
    <Screen title={vm.title} subtitle={vm.subtitle} edges={['top', 'left', 'right']} flushBottom>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        {saved ? (
          <Group title={vm.savedTitle}>
            {saved.map(({ key, ...row }) => (
              <ListRow key={key} icon={SAVED_ICONS[key]} {...row} />
            ))}
          </Group>
        ) : null}
        <Group title={vm.accountTitle}>
          {vm.account ? <ListRow icon={accountIcon} {...vm.account} /> : null}
          <ListRow
            icon={languageIcon}
            title={vm.languageLabel}
            detail={vm.languageValue}
            onPress={vm.toggleLanguage}
          />
          <ListRow icon={nightIcon} title={vm.nightMode.label} toggle={vm.nightMode} />
          <ListRow icon={tutorialIcon} {...vm.tutorial} />
          <ListRow icon={privacyIcon} {...vm.legal} />
          {vm.auth.isAuthenticated ? (
            <ListRow
              icon={logoutIcon}
              title={vm.auth.logoutLabel}
              onPress={vm.requestLogout}
              disabled={busy}
              danger
            />
          ) : null}
        </Group>
        {vm.showApiStatus ? <ApiStatusCard /> : null}
        {vm.auth.errorMessage ? (
          <View style={styles.feedback}>
            <AppText accessibilityRole="alert">{vm.auth.errorMessage}</AppText>
            {vm.auth.error === 'restore' ? (
              <Button label={vm.auth.retryLabel} onPress={() => void vm.auth.restore()} />
            ) : null}
          </View>
        ) : null}
      </ScrollView>
      <LanguageSheet
        languageOpen={vm.languageOpen}
        languageLabel={vm.languageLabel}
        languageCloseLabel={vm.languageCloseLabel}
        closeLanguage={vm.closeLanguage}
        languages={vm.languages}
        selectLanguage={vm.selectLanguage}
      />
      <ConfirmationSheet
        visible={vm.logoutConfirmationOpen}
        title={vm.logoutConfirmationTitle}
        message={vm.logoutConfirmationMessage}
        cancelLabel={vm.cancelLabel}
        confirmLabel={vm.auth.logoutLabel}
        disabled={busy}
        onCancel={vm.cancelLogout}
        onConfirm={vm.confirmLogout}
      />
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  content: { gap: spacing.lg, paddingBottom: spacing.xl },
  group: { gap: spacing.ms },
  feedback: { gap: spacing.sm },
}));

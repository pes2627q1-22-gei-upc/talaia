import { Image } from 'expo-image';
import { ScrollView, View } from 'react-native';

import { makeStyles, useNightTint } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { ApiStatusCard } from '@/features/apiStatus/ApiStatusCard';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { ConfirmationSheet } from '@/shared/ui/ConfirmationSheet';
import { PressableScale } from '@/shared/ui/PressableScale';
import { Screen } from '@/shared/ui/Screen';
import { Skeleton } from '@/shared/ui/Skeleton';
import { Toggle } from '@/shared/ui/Toggle';

import { LanguageSheet } from './LanguageSheet';
import { ProfileAvatar } from './ProfileAvatar';
import { useProfileViewModel } from './useProfileViewModel';

const plansIcon = require('@/assets/images/profile/plans.svg');
const alertsIcon = require('@/assets/images/profile/alerts.svg');
const profileIcon = require('@/assets/images/profile/edit.svg');
const savedIcon = require('@/assets/images/profile/saved.svg');
const languageIcon = require('@/assets/images/profile/language.svg');
const chevronIcon = require('@/assets/images/calendar/chevron-down.svg');
const logoutIcon = require('@/assets/images/profile/logout.svg');
const nightIcon = require('@/assets/images/point/moon.svg');

type MenuRowProps = {
  icon: number;
  label: string;
  hint: string;
  onPress?: () => void;
  badge?: string;
  value?: string;
  /** Una fila amb interruptor (mode nit) en lloc de navegar. */
  toggle?: { value: boolean; onValueChange: (value: boolean) => void };
};

function MenuRow({ icon, label, hint, onPress, badge, value, toggle }: MenuRowProps) {
  const styles = useStyles();
  const tint = useNightTint();
  const content = (
    <>
      <View style={styles.iconTile}>
        <Image source={icon} tintColor={tint} style={styles.menuIcon} accessible={false} />
      </View>
      <View style={styles.menuCopy}>
        <AppText variant="label" numberOfLines={2}>
          {label}
        </AppText>
        {!badge ? (
          <AppText variant="caption" color="boira" numberOfLines={2}>
            {hint}
          </AppText>
        ) : null}
      </View>
      {toggle ? (
        <Toggle
          value={toggle.value}
          onValueChange={toggle.onValueChange}
          accessibilityLabel={label}
        />
      ) : badge ? (
        <View style={styles.badge}>
          <AppText variant="caption" color="boira">
            {badge}
          </AppText>
        </View>
      ) : onPress ? (
        <Image source={chevronIcon} tintColor={tint} style={styles.chevron} accessible={false} />
      ) : null}
    </>
  );
  return onPress ? (
    <PressableScale
      onPress={onPress}
      accessibilityLabel={value ? `${label}, ${value}` : label}
      accessibilityHint={value ? undefined : hint}
      style={styles.menuRow}
    >
      {content}
    </PressableScale>
  ) : (
    <View accessible accessibilityLabel={`${label}, ${badge ?? hint}`} style={styles.menuRow}>
      {content}
    </View>
  );
}

export function ProfileScreen() {
  const vm = useProfileViewModel();
  const styles = useStyles();
  const logoutTint = useNightTint('perill');
  return (
    <Screen title={vm.title}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        {vm.auth.isAuthenticated ? (
          <>
            <View style={styles.identity}>
              <ProfileAvatar avatarUrl={vm.avatarUrl} initials={vm.initials} />
              <View style={styles.identityCopy}>
                {vm.profileError ? null : vm.profileLoading ? (
                  <Skeleton width="65%" height={sizes.icon} />
                ) : (
                  <AppText variant="heading" numberOfLines={2}>
                    {vm.name}
                  </AppText>
                )}
                {vm.email ? (
                  <AppText variant="caption" color="boira" numberOfLines={1}>
                    {vm.email}
                  </AppText>
                ) : null}
              </View>
            </View>
            {vm.profileError ? (
              <View style={styles.feedback}>
                <AppText accessibilityRole="alert" color="tap">
                  {vm.profileError}
                </AppText>
                <Button label={vm.auth.retryLabel} variant="text" onPress={vm.retryProfile} />
              </View>
            ) : null}
            <View style={styles.menu}>
              <MenuRow
                icon={profileIcon}
                label={vm.myProfileLabel}
                hint={vm.myProfileHint}
                onPress={vm.openMyProfile}
              />
              {vm.plans ? <MenuRow icon={plansIcon} {...vm.plans} /> : null}
              {vm.alerts ? <MenuRow icon={alertsIcon} {...vm.alerts} /> : null}
              {/* TODO(TG-203): moure l’entrada a l’historial d’observacions. */}
              <MenuRow icon={plansIcon} {...vm.addObservation} />
              <MenuRow
                icon={savedIcon}
                label={vm.savedPointsLabel}
                hint={vm.savedPointsHint}
                onPress={vm.openSavedPoints}
              />
              <MenuRow
                icon={languageIcon}
                label={vm.languageLabel}
                hint={vm.languageValue}
                value={vm.languageValue}
                onPress={vm.toggleLanguage}
              />
              <MenuRow
                icon={nightIcon}
                label={vm.nightMode.label}
                hint={vm.nightMode.hint}
                toggle={vm.nightMode}
              />
            </View>
            <PressableScale
              accessibilityLabel={vm.auth.logoutLabel}
              accessibilityState={{ disabled: vm.auth.signingOut || vm.auth.loading }}
              disabled={vm.auth.signingOut || vm.auth.loading}
              onPress={vm.requestLogout}
              style={[
                styles.logoutButton,
                (vm.auth.signingOut || vm.auth.loading) && styles.disabled,
              ]}
            >
              <Image
                source={logoutIcon}
                tintColor={logoutTint}
                style={styles.logoutIcon}
                accessible={false}
              />
              <AppText variant="label" color="perill">
                {vm.auth.logoutLabel}
              </AppText>
            </PressableScale>
          </>
        ) : (
          <View style={styles.menu}>
            <MenuRow
              icon={languageIcon}
              label={vm.languageLabel}
              hint={vm.languageValue}
              value={vm.languageValue}
              onPress={vm.toggleLanguage}
            />
            <MenuRow
              icon={nightIcon}
              label={vm.nightMode.label}
              hint={vm.nightMode.hint}
              toggle={vm.nightMode}
            />
          </View>
        )}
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
        disabled={vm.auth.signingOut || vm.auth.loading}
        onCancel={vm.cancelLogout}
        onConfirm={vm.confirmLogout}
      />
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  content: { gap: spacing.ms, paddingBottom: spacing.xl },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.ms,
    minHeight: sizes.button + spacing.md,
  },
  identityCopy: { flex: 1, minWidth: 0, gap: spacing.xxs },
  feedback: { gap: spacing.sm },
  menu: { gap: 0 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.ms,
    minHeight: sizes.button + spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.linia,
  },
  iconTile: {
    width: sizes.touch,
    height: sizes.touch,
    borderRadius: radii.sm,
    backgroundColor: colors.vel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuIcon: { width: sizes.icon, height: sizes.icon },
  menuCopy: { flex: 1, minWidth: 0, gap: spacing.xxs },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.sm,
    backgroundColor: colors.vel,
  },
  chevron: { width: sizes.iconSmall, height: sizes.iconSmall, transform: [{ rotate: '-90deg' }] },
  logoutButton: {
    minHeight: sizes.touch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  logoutIcon: { width: sizes.icon, height: sizes.icon },
  disabled: { opacity: 0.4 },
}));

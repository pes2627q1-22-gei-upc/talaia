import { Image } from 'expo-image';
import { ScrollView, View } from 'react-native';
import { Trans } from 'react-i18next';

import { makeStyles, useNightTint, useTheme } from '@/core/theme/theme';
import { linkHitSlop, radii, sizes, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { Card } from '@/shared/ui/Card';
import { Chip } from '@/shared/ui/Chip';
import { IndexIndicator } from '@/shared/ui/IndexIndicator';
import { Screen } from '@/shared/ui/Screen';
import { PressableScale } from '@/shared/ui/PressableScale';
import { TextField } from '@/shared/ui/TextField';
import { Skeleton } from '@/shared/ui/Skeleton';
import { StateMessage } from '@/shared/ui/StateMessage';

import { constellationIllustrations as constellationIcons } from './constellationIllustrations';
import { illustrationLicense } from './illustrationLicense';
import { useConstellationsViewModel } from './useConstellationsViewModel';

const searchIcon = require('@/assets/images/explora/cerca.svg');
const infoIcon = require('@/assets/images/point/info.svg');
const icon = require('@/assets/images/explora/constellacions.svg');

export function ConstellationsScreen() {
  const vm = useConstellationsViewModel();
  const styles = useStyles();
  const tint = useNightTint();
  const { colors } = useTheme();
  return (
    <Screen
      title={vm.title}
      headerAction={
        <PressableScale
          accessibilityLabel={vm.searchOpen ? vm.closeSearchLabel : vm.searchLabel}
          onPress={vm.toggleSearch}
          style={styles.searchButton}
        >
          <Image
            source={searchIcon}
            tintColor={colors.lluna}
            style={styles.searchIcon}
            accessible={false}
          />
        </PressableScale>
      }
      subtitle={
        vm.placeName ? (
          <Trans
            i18nKey="constellations.from"
            values={{ place: vm.placeName }}
            components={{ bold: <AppText variant="label" color="boira" /> }}
          />
        ) : (
          <AppText variant="label" color="boira">
            {vm.tonight}
          </AppText>
        )
      }
      edges={['top']}
      back={{ label: vm.backLabel, to: vm.backDestination, onPress: vm.back }}
    >
      {vm.searchOpen && (
        <TextField
          label={vm.searchLabel}
          hideLabel
          placeholder={vm.searchLabel}
          value={vm.search}
          onChangeText={vm.setSearch}
          autoFocus
          autoCorrect={false}
          returnKeyType="search"
        />
      )}
      {vm.status === 'loading' ? (
        <View style={styles.list} testID="constellations-loading">
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} height={sizes.goalCard} />
          ))}
        </View>
      ) : vm.status === 'location' || vm.status === 'error' ? (
        <StateMessage
          title={vm.message}
          message={vm.hint}
          action={vm.retry ? { label: vm.retryLabel, onPress: vm.retry } : undefined}
          fill
        />
      ) : (
        <>
          <View style={styles.filters}>
            <Chip
              label={vm.visibleNowLabel}
              selected={vm.visibleNow}
              onPress={vm.toggleVisibleNow}
            />
          </View>
          <ScrollView contentContainerStyle={styles.list}>
            {!vm.searchOpen && vm.sky && (
              <Card style={styles.sky}>
                <View style={styles.copy}>
                  <AppText variant="label">{vm.sky.label}</AppText>
                  {vm.sky.status === 'error' && (
                    <Chip label={vm.skyRetry} selected={false} onPress={vm.sky.retry} />
                  )}
                </View>
                {vm.sky.status === 'ready' && (
                  <IndexIndicator index={vm.sky.index} size="sm" withScale />
                )}
                {vm.sky.status === 'loading' && <Skeleton height={sizes.touch} />}
              </Card>
            )}
            {vm.items.length === 0 ? (
              <StateMessage title={vm.empty} message={vm.emptyHint} />
            ) : (
              <>
                {vm.items.map((item) => (
                  <Card key={item.codi} onPress={item.open} style={styles.row}>
                    <View style={styles.iconBox}>
                      <Image
                        source={constellationIcons[item.codi] ?? icon}
                        tintColor={tint}
                        style={
                          constellationIcons[item.codi] ? styles.constellationIcon : styles.icon
                        }
                        accessible={false}
                      />
                    </View>
                    <View style={styles.copy}>
                      <AppText variant="label">{item.name}</AppText>
                      <AppText variant="small" color="boira">
                        {item.interval}
                      </AppText>
                      <AppText variant="small" color="boira">
                        {item.maximum}
                      </AppText>
                    </View>
                  </Card>
                ))}
              </>
            )}
            {vm.items.length > 0 && (
              <IllustrationCredits
                source={vm.illustrationSource}
                licenseLabel={vm.licenseLabel}
                licenseOpen={vm.licenseOpen}
                onToggleLicense={vm.toggleLicense}
              />
            )}
          </ScrollView>
        </>
      )}
    </Screen>
  );
}

/** Font i llicència de les il·lustracions: només quan la llista en mostra alguna. */
function IllustrationCredits({
  source,
  licenseLabel,
  licenseOpen,
  onToggleLicense,
}: {
  source: string;
  licenseLabel: string;
  licenseOpen: boolean;
  onToggleLicense: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <>
      <View style={styles.attribution}>
        <Image
          source={infoIcon}
          tintColor={colors.boira}
          style={styles.infoIcon}
          accessible={false}
        />
        <AppText variant="small" color="boira" style={styles.copy}>
          {source}
        </AppText>
      </View>
      <PressableScale
        onPress={onToggleLicense}
        hitSlop={linkHitSlop}
        accessibilityRole="button"
        accessibilityState={{ expanded: licenseOpen }}
      >
        <AppText variant="link" color="far">
          {licenseLabel}
        </AppText>
      </PressableScale>
      {licenseOpen && (
        <AppText variant="small" color="boira">
          {illustrationLicense}
        </AppText>
      )}
    </>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  searchButton: {
    width: sizes.touch,
    height: sizes.touch,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.vora,
    backgroundColor: colors.sheet,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchIcon: { width: sizes.icon, height: sizes.icon },
  attribution: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  infoIcon: { width: sizes.iconSmall, height: sizes.iconSmall },
  sky: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderColor: colors.far },
  filters: { flexDirection: 'row' },
  list: { gap: spacing.sm, paddingBottom: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  iconBox: {
    width: sizes.pointMarker,
    height: sizes.pointMarker,
    borderRadius: radii.field,
    borderWidth: 1,
    borderColor: colors.linia,
    backgroundColor: colors.nit,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: { width: sizes.goalIcon, height: sizes.goalIcon },
  constellationIcon: { width: sizes.pointMarker, height: sizes.pointMarker },
  copy: { flex: 1, gap: spacing.xxs },
}));

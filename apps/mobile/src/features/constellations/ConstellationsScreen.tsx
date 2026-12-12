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

import { illustrationLicense } from './illustrationLicense';
import { useConstellationsViewModel } from './useConstellationsViewModel';

const searchIcon = require('@/assets/images/explora/cerca.svg');
const infoIcon = require('@/assets/images/point/info.svg');
const icon = require('@/assets/images/explora/constellacions.svg');
const constellationIcons: Record<string, number> = {
  And: require('@/assets/images/constellacions/And.svg'),
  Ant: require('@/assets/images/constellacions/Ant.svg'),
  Aps: require('@/assets/images/constellacions/Aps.svg'),
  Aql: require('@/assets/images/constellacions/Aql.svg'),
  Aqr: require('@/assets/images/constellacions/Aqr.svg'),
  Ara: require('@/assets/images/constellacions/Ara.svg'),
  Ari: require('@/assets/images/constellacions/Ari.svg'),
  Aur: require('@/assets/images/constellacions/Aur.svg'),
  Boo: require('@/assets/images/constellacions/Boo.svg'),
  CMa: require('@/assets/images/constellacions/CMa.svg'),
  CMi: require('@/assets/images/constellacions/CMi.svg'),
  CVn: require('@/assets/images/constellacions/CVn.svg'),
  Cae: require('@/assets/images/constellacions/Cae.svg'),
  Cam: require('@/assets/images/constellacions/Cam.svg'),
  Cap: require('@/assets/images/constellacions/Cap.svg'),
  Car: require('@/assets/images/constellacions/Car.svg'),
  Cas: require('@/assets/images/constellacions/Cas.svg'),
  Cen: require('@/assets/images/constellacions/Cen.svg'),
  Cep: require('@/assets/images/constellacions/Cep.svg'),
  Cet: require('@/assets/images/constellacions/Cet.svg'),
  Cha: require('@/assets/images/constellacions/Cha.svg'),
  Cir: require('@/assets/images/constellacions/Cir.svg'),
  Cnc: require('@/assets/images/constellacions/Cnc.svg'),
  Col: require('@/assets/images/constellacions/Col.svg'),
  Com: require('@/assets/images/constellacions/Com.svg'),
  CrA: require('@/assets/images/constellacions/CrA.svg'),
  CrB: require('@/assets/images/constellacions/CrB.svg'),
  Crt: require('@/assets/images/constellacions/Crt.svg'),
  Cru: require('@/assets/images/constellacions/Cru.svg'),
  Crv: require('@/assets/images/constellacions/Crv.svg'),
  Cyg: require('@/assets/images/constellacions/Cyg.svg'),
  Del: require('@/assets/images/constellacions/Del.svg'),
  Dor: require('@/assets/images/constellacions/Dor.svg'),
  Dra: require('@/assets/images/constellacions/Dra.svg'),
  Equ: require('@/assets/images/constellacions/Equ.svg'),
  Eri: require('@/assets/images/constellacions/Eri.svg'),
  For: require('@/assets/images/constellacions/For.svg'),
  Gem: require('@/assets/images/constellacions/Gem.svg'),
  Gru: require('@/assets/images/constellacions/Gru.svg'),
  Her: require('@/assets/images/constellacions/Her.svg'),
  Hor: require('@/assets/images/constellacions/Hor.svg'),
  Hya: require('@/assets/images/constellacions/Hya.svg'),
  Hyi: require('@/assets/images/constellacions/Hyi.svg'),
  Ind: require('@/assets/images/constellacions/Ind.svg'),
  LMi: require('@/assets/images/constellacions/LMi.svg'),
  Lac: require('@/assets/images/constellacions/Lac.svg'),
  Leo: require('@/assets/images/constellacions/Leo.svg'),
  Lep: require('@/assets/images/constellacions/Lep.svg'),
  Lib: require('@/assets/images/constellacions/Lib.svg'),
  Lup: require('@/assets/images/constellacions/Lup.svg'),
  Lyn: require('@/assets/images/constellacions/Lyn.svg'),
  Lyr: require('@/assets/images/constellacions/Lyr.svg'),
  Men: require('@/assets/images/constellacions/Men.svg'),
  Mic: require('@/assets/images/constellacions/Mic.svg'),
  Mon: require('@/assets/images/constellacions/Mon.svg'),
  Mus: require('@/assets/images/constellacions/Mus.svg'),
  Nor: require('@/assets/images/constellacions/Nor.svg'),
  Oct: require('@/assets/images/constellacions/Oct.svg'),
  Oph: require('@/assets/images/constellacions/Oph.svg'),
  Ori: require('@/assets/images/constellacions/Ori.svg'),
  Pav: require('@/assets/images/constellacions/Pav.svg'),
  Peg: require('@/assets/images/constellacions/Peg.svg'),
  Per: require('@/assets/images/constellacions/Per.svg'),
  Phe: require('@/assets/images/constellacions/Phe.svg'),
  Pic: require('@/assets/images/constellacions/Pic.svg'),
  PsA: require('@/assets/images/constellacions/PsA.svg'),
  Psc: require('@/assets/images/constellacions/Psc.svg'),
  Pup: require('@/assets/images/constellacions/Pup.svg'),
  Pyx: require('@/assets/images/constellacions/Pyx.svg'),
  Ret: require('@/assets/images/constellacions/Ret.svg'),
  Scl: require('@/assets/images/constellacions/Scl.svg'),
  Sco: require('@/assets/images/constellacions/Sco.svg'),
  Sct: require('@/assets/images/constellacions/Sct.svg'),
  Ser: require('@/assets/images/constellacions/Ser.svg'),
  Sex: require('@/assets/images/constellacions/Sex.svg'),
  Sge: require('@/assets/images/constellacions/Sge.svg'),
  Sgr: require('@/assets/images/constellacions/Sgr.svg'),
  Tau: require('@/assets/images/constellacions/Tau.svg'),
  Tel: require('@/assets/images/constellacions/Tel.svg'),
  TrA: require('@/assets/images/constellacions/TrA.svg'),
  Tri: require('@/assets/images/constellacions/Tri.svg'),
  Tuc: require('@/assets/images/constellacions/Tuc.svg'),
  UMa: require('@/assets/images/constellacions/UMa.svg'),
  UMi: require('@/assets/images/constellacions/UMi.svg'),
  Vel: require('@/assets/images/constellacions/Vel.svg'),
  Vir: require('@/assets/images/constellacions/Vir.svg'),
  Vol: require('@/assets/images/constellacions/Vol.svg'),
  Vul: require('@/assets/images/constellacions/Vul.svg'),
};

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
            <View style={styles.attribution}>
              <Image
                source={infoIcon}
                tintColor={colors.boira}
                style={styles.infoIcon}
                accessible={false}
              />
              <AppText variant="small" color="boira" style={styles.copy}>
                {vm.illustrationSource}
              </AppText>
            </View>
            <PressableScale
              onPress={vm.toggleLicense}
              hitSlop={linkHitSlop}
              accessibilityRole="button"
              accessibilityState={{ expanded: vm.licenseOpen }}
            >
              <AppText variant="link" color="far">
                {vm.licenseLabel}
              </AppText>
            </PressableScale>
            {vm.licenseOpen && (
              <AppText variant="small" color="boira">
                {illustrationLicense}
              </AppText>
            )}
          </ScrollView>
        </>
      )}
    </Screen>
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

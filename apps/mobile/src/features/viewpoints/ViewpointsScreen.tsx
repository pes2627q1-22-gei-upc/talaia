import { Image } from 'expo-image';
import { router } from 'expo-router';
import { FlatList, View } from 'react-native';
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { StackTabBar } from '@/core/navigation/StackTabBar';
import { makeStyles, useTheme } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { ConfirmationSheet } from '@/shared/ui/ConfirmationSheet';
import { PressableScale } from '@/shared/ui/PressableScale';
import { Screen } from '@/shared/ui/Screen';
import { Skeleton } from '@/shared/ui/Skeleton';
import { StateMessage } from '@/shared/ui/StateMessage';
import { svgIcon } from '@/shared/ui/svgIcon';
import { useViewpointsViewModel } from './useViewpointsViewModel';

export const viewpointIcon = svgIcon(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6-5.3-6-11a6 6 0 0 1 11.6-2"/><circle cx="12" cy="10" r="2"/><path d="M18 11v7m-3.5-3.5h7"/></svg>',
);
const chevronIcon = require('@/assets/images/calendar/chevron-down.svg');
const editIcon = require('@/assets/images/profile/edit.svg');
const trashIcon = require('@/assets/images/alerts/paperera.svg');

export function ViewpointsScreen() {
  const vm = useViewpointsViewModel();
  const { t } = vm;
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Screen
      title={t('viewpoints.title')}
      subtitle={vm.query.isSuccess ? t('viewpoints.count', { count: vm.points.length }) : undefined}
      back={{ to: t('tabs.profile'), fallback: '/perfil' }}
      footer={<StackTabBar fallback="perfil" />}
    >
      {vm.query.isPending ? (
        <Skeleton height={sizes.calendarEvent} />
      ) : vm.query.isError ? (
        <StateMessage
          title={t('viewpoints.loadError')}
          action={{ label: t('profile.retry'), onPress: () => void vm.query.refetch() }}
          fill
        />
      ) : vm.points.length === 0 ? (
        <>
          <StateMessage
            title={t('viewpoints.empty')}
            message={t('viewpoints.emptyMessage')}
            icon={viewpointIcon}
            fill
          />
          <Button label={t('viewpoints.openMap')} onPress={() => router.navigate('/mapa')} />
        </>
      ) : (
        <View style={styles.listContainer}>
          <AppText variant="caption" color="boira">
            {t('viewpoints.help')}
          </AppText>
          <FlatList
            data={vm.points}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => (
              <ReanimatedSwipeable
                friction={2}
                rightThreshold={sizes.touch}
                overshootRight={false}
                renderRightActions={(_p, _t, swipeable) => (
                  <View style={styles.swipeActions}>
                    <PressableScale
                      accessibilityRole="button"
                      accessibilityLabel={t('viewpoints.editNamed', { name: item.nom })}
                      style={[styles.swipeAction, styles.editAction]}
                      onPress={() => {
                        swipeable.close();
                        vm.edit(item.id);
                      }}
                    >
                      <Image
                        source={editIcon}
                        tintColor={colors.nit}
                        style={styles.icon}
                        accessible={false}
                      />
                    </PressableScale>
                    <PressableScale
                      accessibilityRole="button"
                      accessibilityLabel={t('viewpoints.deleteNamed', { name: item.nom })}
                      style={[styles.swipeAction, styles.deleteAction]}
                      onPress={() => {
                        vm.remove.reset();
                        vm.setSelected(item);
                        swipeable.close();
                      }}
                    >
                      <Image
                        source={trashIcon}
                        tintColor={colors.nit}
                        style={styles.icon}
                        accessible={false}
                      />
                    </PressableScale>
                  </View>
                )}
              >
                <PressableScale
                  style={styles.row}
                  accessibilityLabel={t('viewpoints.mapNamed', { name: item.nom })}
                  accessibilityHint={t('viewpoints.swipeHint')}
                  accessibilityActions={[
                    { name: 'edit', label: t('viewpoints.editNamed', { name: item.nom }) },
                    { name: 'delete', label: t('viewpoints.deleteNamed', { name: item.nom }) },
                  ]}
                  onAccessibilityAction={(event) => {
                    if (event.nativeEvent.actionName === 'edit') vm.edit(item.id);
                    if (event.nativeEvent.actionName === 'delete') {
                      vm.remove.reset();
                      vm.setSelected(item);
                    }
                  }}
                  onPress={() => vm.openMap(item)}
                >
                  <Image
                    source={viewpointIcon}
                    tintColor={colors.far}
                    style={styles.icon}
                    accessible={false}
                  />
                  <AppText variant="label" style={styles.name}>
                    {item.nom}
                  </AppText>
                  <Image
                    source={chevronIcon}
                    tintColor={colors.boira}
                    style={styles.chevron}
                    accessible={false}
                  />
                </PressableScale>
              </ReanimatedSwipeable>
            )}
          />
        </View>
      )}
      <ConfirmationSheet
        visible={vm.selected !== null}
        title={t('viewpoints.deleteTitle')}
        message={t('viewpoints.deleteMessage', { name: vm.selected?.nom ?? '' })}
        cancelLabel={t('profile.cancel')}
        confirmLabel={t('viewpoints.delete')}
        disabled={vm.remove.isPending}
        cancelDisabled={vm.remove.isPending}
        error={vm.remove.isError ? t('viewpoints.deleteError') : null}
        onCancel={() => vm.setSelected(null)}
        onConfirm={() => {
          if (vm.selected) vm.remove.mutate(vm.selected.id);
        }}
      />
    </Screen>
  );
}
const useStyles = makeStyles(({ colors }) => ({
  listContainer: { flex: 1, gap: spacing.ms },
  list: { gap: spacing.ms, paddingTop: spacing.xs, paddingBottom: spacing.xl },
  row: {
    minHeight: sizes.calendarEvent,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.linia,
    borderRadius: radii.md,
    backgroundColor: colors.card,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  name: { flex: 1, minWidth: 0 },
  chevron: { width: sizes.iconSmall, height: sizes.iconSmall, transform: [{ rotate: '-90deg' }] },
  icon: { width: sizes.icon, height: sizes.icon },
  swipeActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.md,
  },
  swipeAction: {
    width: sizes.button,
    height: sizes.button,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
  },
  editAction: { backgroundColor: colors.far },
  deleteAction: { backgroundColor: colors.perill },
}));

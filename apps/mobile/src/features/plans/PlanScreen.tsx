import { ScrollView, View } from 'react-native';

import type { OriginKey } from '@/core/navigation/origin';
import { StackTabBar } from '@/core/navigation/StackTabBar';
import { makeStyles } from '@/core/theme/theme';
import { radii, spacing } from '@/core/theme/tokens';
import { SheetLink } from '@/features/explore/SheetLink';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { ListCard, ListRow } from '@/shared/ui/ListRow';
import { Screen } from '@/shared/ui/Screen';
import { Sheet } from '@/shared/ui/Sheet';
import { Skeleton } from '@/shared/ui/Skeleton';
import { StateMessage } from '@/shared/ui/StateMessage';

import { usePlanViewModel } from './usePlanViewModel';

const pointIcon = require('@/assets/images/explora/ubicacio.svg');
const peopleIcon = require('@/assets/images/plans/people.svg');
const chatIcon = require('@/assets/images/plans/chat.svg');
const shareIcon = require('@/assets/images/plans/share.svg');
const skyIcon = require('@/assets/images/event/estel.svg');

const SKELETON_BLOCKS = [56, 120, 168];

type Vm = ReturnType<typeof usePlanViewModel>;

function CodeSheet({ sheet }: { sheet: Vm['codeSheet'] }) {
  const styles = useStyles();
  return (
    <Sheet
      visible={sheet.visible}
      onClose={sheet.onClose}
      title={sheet.title}
      closeLabel={sheet.closeLabel}
      swipeToClose
    >
      {sheet.failed ? (
        <StateMessage title={sheet.errorTitle} action={sheet.retry} />
      ) : sheet.code ? (
        <View style={styles.sheetBody}>
          <AppText
            variant="indexMd"
            color="far"
            selectable
            accessibilityLabel={sheet.codeA11y}
            style={styles.code}
          >
            {sheet.code}
          </AppText>
          <AppText variant="small" color="boira">
            {sheet.message}
          </AppText>
          {sheet.share ? <Button label={sheet.share.label} onPress={sheet.share.onPress} /> : null}
        </View>
      ) : (
        <Skeleton height={56} radius="md" />
      )}
    </Sheet>
  );
}

function PeopleSheet({ sheet }: { sheet: Vm['peopleSheet'] }) {
  const styles = useStyles();
  return (
    <Sheet
      visible={sheet.visible}
      onClose={sheet.onClose}
      title={sheet.title}
      closeLabel={sheet.closeLabel}
      swipeToClose
    >
      {sheet.state === 'loading' ? (
        <Skeleton height={56} radius="md" />
      ) : sheet.state === 'error' ? (
        <StateMessage title={sheet.errorTitle} action={sheet.retry} />
      ) : (
        <View style={styles.sheetBody}>
          {sheet.people.map((person) => (
            <View key={person.id} style={styles.person} accessible>
              <AppText variant="label">{person.name}</AppText>
              {person.role ? (
                <AppText variant="small" color="boira">
                  {person.role}
                </AppText>
              ) : null}
            </View>
          ))}
        </View>
      )}
    </Sheet>
  );
}

/** La fitxa del pla (`/pla/[id]`, pantalla 14, TG-303). */
export function PlanScreen({ planId, origin }: { planId: string; origin?: OriginKey }) {
  const styles = useStyles();
  const vm = usePlanViewModel(planId, origin);
  return (
    <Screen
      stackedHeader
      title={vm.title}
      back={vm.back}
      headerAction={vm.edit ? <SheetLink label={vm.edit.label} onPress={vm.edit.onPress} /> : null}
      footer={<StackTabBar fallback="perfil" />}
    >
      {vm.state === 'loading' ? (
        <View style={styles.blocks} testID="plan-loading">
          {SKELETON_BLOCKS.map((height, index) => (
            <Skeleton key={index} height={height} radius="lg" />
          ))}
        </View>
      ) : vm.state === 'missing' ? (
        <StateMessage fill title={vm.missing.title} message={vm.missing.message} />
      ) : vm.state === 'error' ? (
        <StateMessage fill title={vm.error.title} action={vm.error.action} />
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.blocks} showsVerticalScrollIndicator={false}>
            <View style={styles.heading}>
              <AppText variant="title" accessibilityRole="header">
                {vm.heading}
              </AppText>
              <AppText variant="small" color="boira">
                {vm.night}
              </AppText>
            </View>
            <View style={styles.countdown}>
              <AppText variant="heading" color="far">
                {vm.countdown}
              </AppText>
              <AppText variant="small">{vm.departure}</AppText>
            </View>
            <ListCard>
              {vm.pointRow ? <ListRow icon={pointIcon} {...vm.pointRow} /> : null}
              {vm.skyRow ? <ListRow icon={skyIcon} {...vm.skyRow} /> : null}
              <ListRow icon={chatIcon} {...vm.chatRow} />
              <ListRow icon={peopleIcon} {...vm.peopleRow} />
              {vm.codeRow ? <ListRow icon={shareIcon} {...vm.codeRow} /> : null}
            </ListCard>
          </ScrollView>
          {vm.directions ? (
            <Button label={vm.directions.label} onPress={vm.directions.onPress} haptic />
          ) : null}
          <CodeSheet sheet={vm.codeSheet} />
          <PeopleSheet sheet={vm.peopleSheet} />
        </>
      )}
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  blocks: { gap: spacing.lg, paddingBottom: spacing.xl },
  heading: { gap: spacing.xxs },
  countdown: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.crep,
  },
  sheetBody: { gap: spacing.md },
  code: { textAlign: 'center' },
  person: { gap: spacing.xxs },
}));

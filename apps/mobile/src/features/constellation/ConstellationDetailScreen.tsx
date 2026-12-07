import { ScrollView, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';

import { makeStyles } from '@/core/theme/theme';
import { motion, radii, sizes, spacing, typography } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { PressableScale } from '@/shared/ui/PressableScale';
import { Screen } from '@/shared/ui/Screen';
import { Skeleton } from '@/shared/ui/Skeleton';
import { StateMessage } from '@/shared/ui/StateMessage';

import {
  type TonightSection,
  useConstellationDetailViewModel,
} from './useConstellationDetailViewModel';

const appear = FadeIn.duration(motion.base).reduceMotion(ReduceMotion.System);

/** Una dada d'aquesta nit: títol i valor. */
function Fact({ title, text }: { title: string; text: string }) {
  const styles = useStyles();
  return (
    <View style={styles.fact}>
      <AppText variant="label">{title}</AppText>
      <AppText variant="small" color="boira">
        {text}
      </AppText>
    </View>
  );
}

function Tonight({
  section,
  titles,
}: {
  section: TonightSection;
  titles: { highest: string; direction: string; window: string };
}) {
  const styles = useStyles();
  if (section.status === 'loading') {
    return (
      <View style={styles.facts} testID="constellation-tonight-loading">
        <Skeleton height={typography.small.lineHeight * 2} />
        <Skeleton height={typography.small.lineHeight * 2} width="80%" />
      </View>
    );
  }
  if (section.status === 'error') {
    return (
      <View style={styles.facts} accessibilityLiveRegion="polite">
        <AppText color="boira">{section.message}</AppText>
        <Button label={section.retryLabel} variant="secondary" onPress={section.retry} />
      </View>
    );
  }
  return (
    <View style={styles.facts}>
      <AppText variant="small" color="boira">
        {section.from}
      </AppText>
      {section.status === 'hidden' ? (
        <AppText color="boira">{section.message}</AppText>
      ) : (
        <>
          <Fact title={titles.highest} text={section.highest} />
          <Fact title={titles.direction} text={section.direction} />
          <Fact title={titles.window} text={section.window} />
        </>
      )}
    </View>
  );
}

/** Fitxa d'una constel·lació (HU33, mockup 16). «Apunta al cel» (TG-247) i «On veure-la» (TG-213) no hi són encara. */
export function ConstellationDetailScreen({ code }: { code: string }) {
  const styles = useStyles();
  const vm = useConstellationDetailViewModel(code);
  return (
    <Screen title={vm.title} back={vm.back}>
      {vm.status === 'loading' ? (
        <View style={styles.body} testID="constellation-loading">
          <Skeleton height={typography.heading.lineHeight} width="40%" />
          <Skeleton height={typography.small.lineHeight * 2} />
          <Skeleton height={typography.small.lineHeight * 2} width="80%" />
          <Skeleton height={typography.heading.lineHeight} width="40%" />
          <Skeleton height={typography.body.lineHeight * 4} />
        </View>
      ) : vm.status !== 'ok' ? (
        <StateMessage
          title={vm.errorTitle}
          message={vm.errorMessage}
          action={vm.status === 'error' ? { label: vm.retryLabel, onPress: vm.retry } : undefined}
          fill
        />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <Animated.View entering={appear} style={styles.body}>
            <View style={styles.section}>
              <AppText variant="heading" accessibilityRole="header">
                {vm.tonightTitle}
              </AppText>
              <Tonight
                section={vm.tonight}
                titles={{
                  highest: vm.highestTitle,
                  direction: vm.directionTitle,
                  window: vm.windowTitle,
                }}
              />
            </View>
            <View style={styles.section}>
              <AppText variant="heading" accessibilityRole="header">
                {vm.mythTitle}
              </AppText>
              <AppText color="boira">{vm.myth}</AppText>
            </View>
            {vm.source ? (
              <View style={styles.source}>
                <AppText variant="small" color="boira">
                  {vm.source.text}
                </AppText>
                <View style={styles.links}>
                  {[vm.source.openSource, vm.source.openLicence].map((link) => (
                    <PressableScale
                      key={link.label}
                      onPress={link.onPress}
                      accessibilityRole="link"
                      accessibilityLabel={link.label}
                      style={styles.link}
                    >
                      <AppText variant="label" color="ras">
                        {link.label}
                      </AppText>
                    </PressableScale>
                  ))}
                </View>
              </View>
            ) : null}
          </Animated.View>
        </ScrollView>
      )}
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  content: { paddingBottom: spacing.lg },
  body: { gap: spacing.lg },
  section: { gap: spacing.sm },
  facts: { gap: spacing.ms },
  fact: { gap: spacing.xxs },
  source: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.card,
  },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.md },
  link: { minHeight: sizes.touch, justifyContent: 'center' },
}));

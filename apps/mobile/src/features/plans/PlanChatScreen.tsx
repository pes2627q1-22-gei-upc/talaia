import { FlatList, KeyboardAvoidingView, Platform, View } from 'react-native';

import { makeStyles } from '@/core/theme/theme';
import { radii, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { Screen } from '@/shared/ui/Screen';
import { Skeleton } from '@/shared/ui/Skeleton';
import { StateMessage } from '@/shared/ui/StateMessage';
import { TextField } from '@/shared/ui/TextField';

import { type ChatRow, usePlanChatViewModel } from './usePlanChatViewModel';

const SKELETON_BLOCKS = [48, 64, 48];

type Vm = ReturnType<typeof usePlanChatViewModel>;

/** «Carrega els anteriors» i, si no s'han pogut carregar, l'error i «Torna-ho a provar». */
function Older({ older }: { older: NonNullable<Vm['older']> }) {
  const styles = useStyles();
  return (
    <View style={styles.older}>
      {older.error ? (
        <AppText variant="small" color="tap" accessibilityRole="alert" style={styles.center}>
          {older.error}
        </AppText>
      ) : null}
      <Button label={older.label} onPress={older.onPress} variant="text" disabled={older.loading} />
    </View>
  );
}

function Message({ row }: { row: ChatRow }) {
  const styles = useStyles();
  return (
    <View
      style={[styles.message, row.mine ? styles.mine : styles.other]}
      accessible
      accessibilityLabel={row.accessibilityLabel}
    >
      {row.author ? (
        <AppText variant="tag" color="boira">
          {row.author}
        </AppText>
      ) : null}
      <View style={[styles.bubble, row.mine ? styles.mineBubble : styles.otherBubble]}>
        <AppText variant="body" selectable>
          {row.text}
        </AppText>
      </View>
      <AppText variant="caption" color="boira">
        {row.time}
      </AppText>
    </View>
  );
}

/**
 * El xat d'un pla (`/pla/[id]/xat`, HU50, TG-304). Com les altres pantalles amb un camp
 * (`EmailLoginScreen`, `MyProfileScreen`), el `KeyboardAvoidingView` embolcalla tota la `Screen`:
 * comença a dalt de la pantalla i el compte del teclat no ha de restar l'alçada de la capçalera.
 */
export function PlanChatScreen({ planId }: { planId: string }) {
  const styles = useStyles();
  const vm = usePlanChatViewModel(planId);
  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      testID="chat-keyboard"
    >
      <Screen stackedHeader title={vm.title} back={vm.back}>
        {vm.state === 'loading' ? (
          <View style={styles.list} testID="chat-loading">
            {SKELETON_BLOCKS.map((height, index) => (
              <Skeleton key={index} height={height} radius="lg" />
            ))}
          </View>
        ) : vm.state === 'missing' ? (
          <StateMessage fill title={vm.missing.title} message={vm.missing.message} />
        ) : vm.state === 'error' ? (
          <StateMessage fill title={vm.error.title} action={vm.error.action} />
        ) : (
          <View style={styles.body}>
            {vm.rows.length === 0 ? (
              <View style={styles.emptyBox}>
                <AppText variant="small" color="boira" style={styles.empty}>
                  {vm.empty}
                </AppText>
              </View>
            ) : (
              <FlatList
                // Invertida: els nous a baix i, a dalt de tot, els anteriors.
                inverted
                data={[...vm.rows].reverse()}
                keyExtractor={(row) => row.id}
                renderItem={({ item }) => <Message row={item} />}
                contentContainerStyle={styles.list}
                ListFooterComponent={vm.older ? <Older older={vm.older} /> : undefined}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              />
            )}
            <View style={styles.composer}>
              <View style={styles.input}>
                <TextField
                  label={vm.composer.label}
                  hideLabel
                  placeholder={vm.composer.placeholder}
                  value={vm.composer.value}
                  onChangeText={vm.composer.onChange}
                  maxLength={vm.composer.maxLength}
                  multiline
                  error={vm.composer.error}
                />
              </View>
              <Button
                label={vm.composer.sendLabel}
                onPress={vm.composer.onSend}
                disabled={!vm.composer.canSend}
              />
            </View>
          </View>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  root: { flex: 1 },
  body: { flex: 1 },
  list: { gap: spacing.ms, paddingVertical: spacing.md, flexGrow: 1 },
  emptyBox: { flex: 1, justifyContent: 'center' },
  empty: { textAlign: 'center' },
  older: { gap: spacing.xs, alignItems: 'center' },
  center: { textAlign: 'center' },
  message: { gap: spacing.xxs, maxWidth: '82%' },
  mine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  other: { alignSelf: 'flex-start', alignItems: 'flex-start' },
  bubble: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.lg },
  mineBubble: { backgroundColor: colors.crep },
  otherBubble: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.linia },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
    paddingTop: spacing.sm,
  },
  input: { flex: 1 },
}));

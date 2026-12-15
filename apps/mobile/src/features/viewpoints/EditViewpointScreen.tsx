import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { MAX_NOM_MIRADOR } from '@talaia/shared';
import type { MiradorPersonal } from '@talaia/shared';
import { StackTabBar } from '@/core/navigation/StackTabBar';
import { makeStyles } from '@/core/theme/theme';
import { radii, sizes, spacing } from '@/core/theme/tokens';
import { useAuthViewModel } from '@/features/auth/useAuthViewModel';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { Screen } from '@/shared/ui/Screen';
import { Skeleton } from '@/shared/ui/Skeleton';
import { StateMessage } from '@/shared/ui/StateMessage';
import { TextField } from '@/shared/ui/TextField';
import { useViewpointsQuery } from './viewpointsRepository';
import { useEditViewpointViewModel } from './useEditViewpointViewModel';

export function EditViewpointScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuthViewModel();
  const query = useViewpointsQuery(user !== null);
  const { t } = useTranslation();
  const point = query.data?.find((item) => item.id === id);
  return (
    <Screen
      title={t('viewpoints.editTitle')}
      back={{ to: t('viewpoints.title'), fallback: '/miradors' }}
      footer={<StackTabBar fallback="perfil" />}
    >
      {query.isPending ? (
        <Skeleton height={sizes.button} />
      ) : query.isError ? (
        <StateMessage
          title={t('viewpoints.loadError')}
          action={{ label: t('profile.retry'), onPress: () => void query.refetch() }}
        />
      ) : point ? (
        <EditForm key={point.id} point={point} />
      ) : (
        <StateMessage title={t('viewpoints.notFound')} />
      )}
    </Screen>
  );
}
function EditForm({ point }: { point: MiradorPersonal }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { name, setName, save, coordinates, createdAt, updatedAt } =
    useEditViewpointViewModel(point);
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.form}>
      <TextField
        label={t('viewpoints.name')}
        value={name}
        onChangeText={setName}
        maxLength={MAX_NOM_MIRADOR}
        autoCapitalize="sentences"
      />
      {save.isError ? (
        <AppText accessibilityRole="alert" color="tap">
          {t('viewpoints.saveError')}
        </AppText>
      ) : null}
      <AppText variant="heading" accessibilityRole="header">
        {t('viewpoints.detailsTitle')}
      </AppText>
      <AppText variant="caption" color="boira">
        {t('viewpoints.detailsHint')}
      </AppText>
      <View style={styles.info}>
        <View style={styles.detail}>
          <AppText variant="small" color="boira">
            {t('viewpoints.coordinates')}
          </AppText>
          <AppText variant="body">{coordinates}</AppText>
        </View>
        <View style={styles.detail}>
          <AppText variant="small" color="boira">
            {t('viewpoints.createdAt')}
          </AppText>
          <AppText variant="body">{createdAt}</AppText>
        </View>
        <View style={styles.detail}>
          <AppText variant="small" color="boira">
            {t('viewpoints.updatedAt')}
          </AppText>
          <AppText variant="body">{updatedAt}</AppText>
        </View>
      </View>
      <Button
        label={t('profile.save')}
        disabled={!name.trim() || name.trim() === point.nom || save.isPending}
        onPress={() => save.mutate()}
      />
    </ScrollView>
  );
}
const useStyles = makeStyles(({ colors }) => ({
  form: { gap: spacing.md },
  info: {
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.linia,
    borderRadius: radii.md,
    backgroundColor: colors.card,
  },
  detail: { gap: spacing.xxs },
}));

import { Image } from 'expo-image';
import { useRef } from 'react';
import {
  FlatList,
  Modal,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { makeStyles } from '@/core/theme/theme';
import { motion, radii, sizes, spacing } from '@/core/theme/tokens';
import { AppText } from '@/shared/ui/AppText';
import { Button } from '@/shared/ui/Button';
import { PressableScale } from '@/shared/ui/PressableScale';
import { Skeleton } from '@/shared/ui/Skeleton';

import { usePointGalleryViewModel, type GalleryPhoto } from './usePointGalleryViewModel';

const SKELETONS = [0, 1, 2];

/**
 * Galeria horitzontal de les fotos aprovades (TG-219, docs/redisseny/05-fitxa-i-pla.md). Tocar una
 * miniatura l'obre a pantalla completa, on es llisca entre les fotos o es passa amb els botons.
 */
export function PointGallery({ pointId }: { pointId: string }) {
  const vm = usePointGalleryViewModel(pointId);
  const styles = useStyles();

  if (vm.status === 'loading') {
    return (
      <View
        style={styles.row}
        accessible
        accessibilityLabel={vm.labels.loading}
        accessibilityState={{ busy: true }}
      >
        {SKELETONS.map((key) => (
          <Skeleton key={key} width={sizes.pointPhoto} height={sizes.pointPhoto} radius="field" />
        ))}
      </View>
    );
  }

  if (vm.status === 'error') {
    return (
      <View style={styles.message}>
        <AppText variant="small" color="boira" accessibilityRole="alert">
          {vm.labels.error}
        </AppText>
        <Button variant="text" label={vm.labels.retry} onPress={vm.retry} />
      </View>
    );
  }

  if (vm.status === 'empty') {
    return (
      <AppText variant="small" color="boira">
        {vm.labels.empty}
      </AppText>
    );
  }

  return (
    <>
      <FlatList
        horizontal
        data={vm.photos}
        keyExtractor={(photo) => photo.id}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        renderItem={({ item, index }) => (
          <PressableScale
            accessibilityRole="imagebutton"
            accessibilityLabel={item.label}
            accessibilityHint={vm.labels.openHint}
            onPress={() => vm.open(index)}
          >
            <Image
              source={{ uri: item.uri, cacheKey: item.cacheKey }}
              recyclingKey={item.id}
              contentFit="cover"
              transition={motion.fast}
              onError={vm.onImageError}
              accessible={false}
              style={styles.thumbnail}
            />
          </PressableScale>
        )}
      />
      <Modal
        visible={vm.viewerIndex !== null}
        onRequestClose={vm.close}
        animationType="fade"
        supportedOrientations={['portrait', 'landscape']}
      >
        {vm.viewerIndex !== null ? (
          <Viewer
            photos={vm.photos}
            index={vm.viewerIndex}
            onIndexChange={vm.show}
            onClose={vm.close}
            onImageError={vm.onImageError}
            labels={vm.labels}
          />
        ) : null}
      </Modal>
    </>
  );
}

type ViewerProps = {
  photos: GalleryPhoto[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  onImageError: () => void;
  labels: ReturnType<typeof usePointGalleryViewModel>['labels'];
};

function Viewer({ photos, index, onIndexChange, onClose, onImageError, labels }: ViewerProps) {
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const list = useRef<FlatList<GalleryPhoto>>(null);

  const goTo = (at: number) => {
    list.current?.scrollToIndex({ index: at, animated: true });
    onIndexChange(at);
  };

  const onScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    onIndexChange(Math.round(event.nativeEvent.contentOffset.x / width));
  };

  return (
    <SafeAreaView style={styles.viewer}>
      <View style={styles.viewerHeader}>
        <AppText variant="label" accessibilityLiveRegion="polite">
          {labels.position}
        </AppText>
        <Button variant="secondary" label={labels.close} onPress={onClose} />
      </View>
      <FlatList
        ref={list}
        horizontal
        pagingEnabled
        data={photos}
        keyExtractor={(photo) => photo.id}
        initialScrollIndex={index}
        getItemLayout={(_, at) => ({ length: width, offset: width * at, index: at })}
        onMomentumScrollEnd={onScrollEnd}
        showsHorizontalScrollIndicator={false}
        renderItem={({ item }) => (
          <Image
            source={{ uri: item.uri, cacheKey: item.cacheKey }}
            recyclingKey={item.id}
            contentFit="contain"
            transition={motion.fast}
            onError={onImageError}
            accessible
            accessibilityLabel={item.label}
            style={[styles.full, { width }]}
          />
        )}
      />
      {/* Res només amb un gest (docs/redisseny/README.md, regla 9). */}
      <View style={styles.viewerFooter}>
        <Button
          variant="secondary"
          label={labels.previous}
          disabled={index === 0}
          onPress={() => goTo(index - 1)}
        />
        <Button
          variant="secondary"
          label={labels.next}
          disabled={index === photos.length - 1}
          onPress={() => goTo(index + 1)}
        />
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: { flexDirection: 'row', gap: spacing.sm },
  message: { gap: spacing.sm, alignItems: 'flex-start' },
  thumbnail: {
    width: sizes.pointPhoto,
    height: sizes.pointPhoto,
    borderRadius: radii.field,
    backgroundColor: colors.crep,
  },
  viewer: { flex: 1, backgroundColor: colors.nit },
  viewerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.md,
  },
  full: { flex: 1 },
  viewerFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: spacing.md,
  },
}));

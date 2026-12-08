import { Image } from 'expo-image';
import { useRef, type ReactElement } from 'react';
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
 * `addTile` («Afegeix una foto») surt sempre al final de la fila, també sense fotos.
 */
export function PointGallery({ pointId, addTile }: { pointId: string; addTile: ReactElement }) {
  const vm = usePointGalleryViewModel(pointId);
  const styles = useStyles();

  return (
    <View style={styles.gallery}>
      {vm.status === 'ready' ? (
        <FlatList
          horizontal
          data={vm.photos}
          keyExtractor={(photo) => photo.id}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.row}
          // «Afegeix una foto» és l'últim quadrat de la fila.
          ListFooterComponent={addTile}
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
                onError={() => vm.onImageError(item.id)}
                accessible={false}
                style={styles.thumbnail}
              />
            </PressableScale>
          )}
        />
      ) : (
        <View style={styles.row}>
          {vm.status === 'loading' ? (
            <View
              style={styles.row}
              accessible
              accessibilityLabel={vm.labels.loading}
              accessibilityState={{ busy: true }}
            >
              {SKELETONS.map((key) => (
                <Skeleton
                  key={key}
                  width={sizes.pointPhoto}
                  height={sizes.pointPhoto}
                  radius="field"
                />
              ))}
            </View>
          ) : null}
          {addTile}
        </View>
      )}
      {vm.status === 'empty' ? (
        <AppText variant="small" color="boira">
          {vm.labels.empty}
        </AppText>
      ) : null}
      {vm.status === 'error' ? (
        <View style={styles.message}>
          <AppText variant="small" color="boira" accessibilityRole="alert">
            {vm.labels.error}
          </AppText>
          <Button variant="text" label={vm.labels.retry} onPress={vm.retry} />
        </View>
      ) : null}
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
    </View>
  );
}

type ViewerProps = {
  photos: GalleryPhoto[];
  index: number;
  onIndexChange: (index: number) => void;
  onClose: () => void;
  onImageError: (photoId: string) => void;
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
            onError={() => onImageError(item.id)}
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
  gallery: { gap: spacing.sm },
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

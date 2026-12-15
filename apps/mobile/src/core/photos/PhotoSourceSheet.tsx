import { useRef } from 'react';

import { Button } from '@/shared/ui/Button';
import { ListCard, ListRow } from '@/shared/ui/ListRow';
import { Sheet } from '@/shared/ui/Sheet';

const cameraIcon = require('@/assets/images/photos/camera.svg');
const galleryIcon = require('@/assets/images/photos/gallery.svg');

type Props = {
  visible: boolean;
  labels: { title: string; camera: string; gallery: string; cancel: string };
  onClose: () => void;
  /** Arriba quan el full ja s'ha tancat, perquè la càmera o la galeria s'hi puguin obrir a sobre. */
  onPick: (camera: boolean) => void;
};

/** «Càmera» o «Galeria» en un full del design system, igual a Android i a iOS. */
export function PhotoSourceSheet({ visible, labels, onClose, onPick }: Props) {
  const choice = useRef<boolean | null>(null);
  const choose = (camera: boolean) => {
    choice.current = camera;
    onClose();
  };
  return (
    <Sheet
      visible={visible}
      title={labels.title}
      closeLabel={labels.cancel}
      onClose={onClose}
      onClosed={() => {
        const camera = choice.current;
        choice.current = null;
        if (camera !== null) onPick(camera);
      }}
    >
      <ListCard>
        <ListRow icon={cameraIcon} title={labels.camera} onPress={() => choose(true)} />
        <ListRow icon={galleryIcon} title={labels.gallery} onPress={() => choose(false)} />
      </ListCard>
      <Button variant="secondary" label={labels.cancel} onPress={onClose} />
    </Sheet>
  );
}

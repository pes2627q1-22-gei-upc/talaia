import type { SaveViewpointSheetModel } from '@/features/viewpoints/useSaveViewpointViewModel';

/**
 * El full de «Desa com a mirador» tancat, per als tests del mapa que no el proven (el seu ViewModel
 * té els seus tests). `open` és un `jest.fn()` per comprovar que s'obre.
 */
export function fakeSaveViewpoint(open: jest.Mock = jest.fn()) {
  const sheet: SaveViewpointSheetModel = {
    visible: false,
    title: 'Desa com a mirador',
    description: '',
    closeLabel: 'Tanca',
    onClose: jest.fn(),
    name: {
      label: 'Nom del mirador',
      placeholder: '',
      value: '',
      maxLength: 60,
      counter: '0/60',
      onChange: jest.fn(),
      error: null,
    },
    error: null,
    submit: { label: 'Desa', disabled: true, onPress: jest.fn() },
  };
  return { open, sheet };
}

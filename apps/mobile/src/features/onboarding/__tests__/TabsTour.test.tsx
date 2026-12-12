import { render, screen } from '@testing-library/react-native';
import * as ReactNative from 'react-native';

import i18n from '@/core/i18n';

import { TabsTour } from '../TabsTour';

type View = { props: Record<string, unknown> };

beforeEach(async () => {
  jest.restoreAllMocks();
  await i18n.changeLanguage('ca');
});

it('en sortir, VoiceOver i TalkBack van a la targeta', async () => {
  // A Jest no hi ha vistes natives: cada vista que rep `findNodeHandle` hi té un número.
  const views: View[] = [];
  jest
    .spyOn(jest.requireActual<typeof ReactNative>('react-native'), 'findNodeHandle')
    .mockImplementation((view) => (view ? views.push(view as View) : undefined));
  const focus = jest.spyOn(ReactNative.AccessibilityInfo, 'setAccessibilityFocus');

  await render(<TabsTour bottom={80} onStart={jest.fn()} />);

  expect(screen.getByRole('header', { name: 'Talaia té quatre llocs' })).toBeOnTheScreen();
  expect(focus).toHaveBeenCalledTimes(1);
  const focused = views[focus.mock.calls[0]![0] - 1];
  expect(focused?.props).toMatchObject({
    accessible: true,
    accessibilityRole: 'header',
    children: expect.objectContaining({
      props: expect.objectContaining({ children: 'Talaia té quatre llocs' }),
    }),
  });
});

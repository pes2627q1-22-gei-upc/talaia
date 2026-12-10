import * as Location from 'expo-location';
import { DeviceMotion } from 'expo-sensors';

import {
  MOTION_INTERVAL_MS,
  watchCompassHeading,
  watchDeviceMotion,
} from '../orientationRepository';

jest.mock('expo-location', () => ({ watchHeadingAsync: jest.fn() }));
jest.mock('expo-sensors', () => ({
  DeviceMotion: {
    isAvailableAsync: jest.fn(),
    setUpdateInterval: jest.fn(),
    addListener: jest.fn(),
  },
}));

const motion = jest.mocked(DeviceMotion);

beforeEach(() => jest.clearAllMocks());

describe('watchDeviceMotion', () => {
  it('sense sensors no se subscriu', async () => {
    motion.isAvailableAsync.mockResolvedValue(false);
    expect(await watchDeviceMotion(jest.fn())).toBeNull();
    expect(motion.addListener).not.toHaveBeenCalled();
  });

  it('passa la rotació i salta els esdeveniments que encara no en porten', async () => {
    const subscription = { remove: jest.fn() };
    motion.isAvailableAsync.mockResolvedValue(true);
    motion.addListener.mockReturnValue(subscription);
    const receive = jest.fn();
    expect(await watchDeviceMotion(receive)).toBe(subscription);
    expect(motion.setUpdateInterval).toHaveBeenCalledWith(MOTION_INTERVAL_MS);
    const listener = motion.addListener.mock.calls[0]![0] as (event: unknown) => void;
    listener({ rotation: undefined });
    expect(receive).not.toHaveBeenCalled();
    listener({ rotation: { alpha: 0.1, beta: 0.2, gamma: 0.3, timestamp: 9 } });
    expect(receive).toHaveBeenCalledWith({ alpha: 0.1, beta: 0.2, gamma: 0.3 });
  });
});

it('watchCompassHeading passa el nord real, el magnètic i la precisió', async () => {
  const subscription = { remove: jest.fn() };
  jest.mocked(Location.watchHeadingAsync).mockResolvedValue(subscription);
  const receive = jest.fn();
  const onError = jest.fn();
  expect(await watchCompassHeading(receive, onError)).toBe(subscription);
  const [callback, errorHandler] = jest.mocked(Location.watchHeadingAsync).mock.calls[0]!;
  callback({ trueHeading: -1, magHeading: 43, accuracy: 2 });
  expect(receive).toHaveBeenCalledWith({ trueHeading: -1, magHeading: 43, accuracy: 2 });
  errorHandler?.('sensor');
  expect(onError).toHaveBeenCalled();
});

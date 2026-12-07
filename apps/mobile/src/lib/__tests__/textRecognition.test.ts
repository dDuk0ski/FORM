// The native module is not in the Jest environment, exactly like Expo Go or an older build.
import { isTextRecognitionAvailable, recognizeText } from '../textRecognition';

describe('textRecognition without the native module', () => {
  it('reports it is unavailable', () => {
    expect(isTextRecognitionAvailable()).toBe(false);
  });

  it('resolves to null instead of throwing', async () => {
    await expect(recognizeText('file:///label.jpg')).resolves.toBeNull();
  });
});

describe('textRecognition with the native module', () => {
  afterEach(() => jest.resetModules());

  function load(recognize: jest.Mock) {
    jest.resetModules();
    jest.doMock('../../../modules/form-assistant', () => ({
      __esModule: true,
      default: { recognizeText: recognize },
    }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('../textRecognition') as typeof import('../textRecognition');
  }

  it('returns the trimmed text', async () => {
    const lib = load(jest.fn().mockResolvedValue('  Protein 3g\n'));
    expect(lib.isTextRecognitionAvailable()).toBe(true);
    await expect(lib.recognizeText('file:///a.jpg')).resolves.toBe('Protein 3g');
  });

  it('is null for a photo with no text, and when Vision fails', async () => {
    expect(
      await load(jest.fn().mockResolvedValue('   ')).recognizeText('file:///a.jpg'),
    ).toBeNull();
    expect(
      await load(jest.fn().mockRejectedValue(new Error('ERR_OCR_FAILED'))).recognizeText('x'),
    ).toBeNull();
  });
});

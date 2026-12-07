import FormAssistant from '../../modules/form-assistant';

// On-device text recognition (Apple Vision) through the local Expo module
// modules/form-assistant. Vision runs on every supported iPhone; it does not need Apple
// Intelligence. The module is only in dev builds made after it was added: in Expo Go, Jest,
// or an older build it is missing, and these functions say so instead of throwing.

/** True when this build has the native module, so a label photo can be read. */
export function isTextRecognitionAvailable(): boolean {
  return FormAssistant !== null && typeof FormAssistant?.recognizeText === 'function';
}

/**
 * The text in a local image (a file:// URI from the camera), one visual row per line. Null
 * when the module is missing, recognition fails, or the photo has no text.
 */
export async function recognizeText(imageUri: string): Promise<string | null> {
  if (!isTextRecognitionAvailable() || !FormAssistant) return null;
  try {
    const text = (await FormAssistant.recognizeText(imageUri)).trim();
    return text || null;
  } catch {
    return null;
  }
}

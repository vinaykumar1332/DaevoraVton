import { describe, expect, it } from 'vitest';
import { cleanSuggestions, isPhotoChore } from '@/agents/suggestions.js';

describe('quick-reply suggestions', () => {
  it.each(['Upload a model photo', 'Send a model photo', 'Take a photo', 'Add my garment photo', 'Attach the shoes', 'Share a selfie'])(
    'drops a chip the assistant cannot act on: %s',
    (text) => {
      expect(isPhotoChore(text)).toBe(true);
      expect(cleanSuggestions([text])).toEqual([]);
    }
  );

  it.each(['Add sunglasses to the image', 'Generate 4 angles', 'Try it on a model', 'Upscale this image', 'Ask for styling tips'])(
    'keeps a real request: %s',
    (text) => {
      expect(isPhotoChore(text)).toBe(false);
      expect(cleanSuggestions([text])).toEqual([text]);
    }
  );

  it('dedupes, trims, drops non-strings and keeps at most 3', () => {
    expect(cleanSuggestions(['Try a model', 'try a model ', 7, '', 'Make it red\n', 'Studio shot', 'Side view'])).toEqual(['Try a model', 'Make it red', 'Studio shot']);
    expect(cleanSuggestions(null)).toEqual([]);
  });
});

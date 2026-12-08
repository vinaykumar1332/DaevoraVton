import { agentJobInput, chatTurnInput, isImageSrc, withSafety } from '../../../backend/validate.js';

const png = 'data:image/png;base64,iVBORw0KGgo=';

describe('isImageSrc', () => {
  it.each([
    [png, true],
    ['https://cdn.fashn.ai/abc/out.png', true],
    ['http://example.com/a.png', false],
    ['javascript:alert(1)', false],
    ['file:///etc/passwd', false],
    ['data:text/html;base64,PHNjcmlwdD4=', false],
    ['blob:https://x/1', false],
    [{ src: png }, false],
  ])('%s -> %s', (v, ok) => expect(isImageSrc(v)).toBe(ok));
});

describe('chatTurnInput', () => {
  it('keeps only known fields and bounds the text', () => {
    const { value } = chatTurnInput({ userText: 'x'.repeat(5000), photos: [{ id: 'a', src: png }], newCount: 9, openaiKey: 'steal', userId: 'admin', signal: {} });
    expect(Object.keys(value).sort()).toEqual(['forcePrevious', 'hasPrevious', 'history', 'lastPrompt', 'newCount', 'photoMeta', 'photos', 'userText']);
    expect(value.userText).toHaveLength(2000);
    expect(value.newCount).toBe(0);
  });

  it('refuses a photo that is not an image', () => {
    expect(chatTurnInput({ photos: [{ id: 'a', src: 'http://169.254.169.254/' }] }).error).toMatch(/not a valid image/);
    expect(chatTurnInput(null).error).toBeTruthy();
  });
});

describe('agentJobInput', () => {
  it('always adds the safety rule and allows only known modes', () => {
    const { value } = agentJobInput({ prompt: 'put the dress on her', images: [png], resolution: '8k', generation_mode: 'turbo', aspect_ratio: 'evil' });
    expect(value.prompt).toContain('Adults only');
    expect(value).toMatchObject({ resolution: '1k', generation_mode: 'balanced' });
    expect(value.aspect_ratio).toBeUndefined();
  });

  it('does not add the safety rule twice', () => {
    expect(withSafety('x Adults only, fully clothed.')).toBe('x Adults only, fully clothed.');
  });

  it('refuses bad images or a missing prompt', () => {
    expect(agentJobInput({ prompt: 'x', images: ['ftp://a'] }).error).toBeTruthy();
    expect(agentJobInput({ prompt: ' ', images: [png] }).error).toBeTruthy();
  });
});

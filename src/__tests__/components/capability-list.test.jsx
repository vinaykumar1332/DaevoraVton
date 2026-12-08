import { render, screen, fireEvent } from '@testing-library/react';
import CapabilityList from '@/features/chat/CapabilityList.jsx';
import { CAPABILITIES } from '@/lib/capabilities.js';
import { SYSTEM, normalizeAction } from '../../../backend/agents/chat.js';
import { parseTurnReply } from '@/agents/schema.js';

describe('CapabilityList', () => {
  it('shows every feature and puts its example in the composer', () => {
    const onPick = vi.fn();
    render(<CapabilityList onPick={onPick} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(CAPABILITIES.length);
    fireEvent.click(screen.getByRole('button', { name: /Try Catalogue listing/ }));
    expect(onPick).toHaveBeenCalledWith(CAPABILITIES.find((c) => c.id === 'listing').example);
  });

  it('hides Try buttons while busy', () => {
    render(<CapabilityList />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('help action', () => {
  it('is a valid turn action and is kept by normalizeAction', () => {
    const turn = { reply: 'Here is what I can do.', action: 'help', prompt: '', use_photos: [], use_previous: false, resolution: null, target_photo: null, photo_notes: [], output_view: 'front', styling: {} };
    expect(parseTurnReply(JSON.stringify(turn)).ok).toBe(true);
    expect(normalizeAction(turn, { photoCount: 0, newCount: 0, firstNew: 1, prompt: '' }).action).toBe('help');
  });

  it('the prompt tells the model not to list features itself', () => {
    expect(SYSTEM).toContain('action "help"');
    expect(SYSTEM).toContain('never list the features yourself');
  });
});

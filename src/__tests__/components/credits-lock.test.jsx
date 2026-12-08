import { render, screen, fireEvent } from '@testing-library/react';
import OutOfCredits from '@/components/common/OutOfCredits.jsx';
import RequestCard from '@/features/admin/components/RequestCard.jsx';
import { cannotAfford, isOutOfCredits } from '@/lib/credits.js';
import { outOfCredits } from '../../../backend/guard.js';

describe('credit checks', () => {
  it('blocks only a known zero balance', () => {
    expect(isOutOfCredits({ total: 0 })).toBe(true);
    expect(isOutOfCredits({ total: 3 })).toBe(false);
    expect(isOutOfCredits({ total: 0, unlimited: true })).toBe(false);
    expect(isOutOfCredits(null)).toBe(false); // still loading: never lock
    expect(cannotAfford({ total: 2 }, 3)).toBe(true);
    expect(cannotAfford({ total: 3 }, 3)).toBe(false);
  });

  it('server: admins and setups without a wallet are never out', () => {
    expect(outOfCredits({ role: 'client', credits: 0 })).toBe(true);
    expect(outOfCredits({ role: 'client', credits: 5 })).toBe(false);
    expect(outOfCredits({ role: 'admin', credits: 0 })).toBe(false);
    expect(outOfCredits({ role: 'client' })).toBe(false);
  });
});

describe('OutOfCredits notice', () => {
  it('offers a request when none is open', () => {
    const onRequest = vi.fn();
    render(<OutOfCredits onRequest={onRequest} />);
    expect(screen.getByText('You have no credits')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Request credits/ }));
    expect(onRequest).toHaveBeenCalled();
  });

  it('shows the waiting state for an open request', () => {
    render(<OutOfCredits onRequest={() => {}} pendingRequest={{ requested_amount: 50 }} />);
    expect(screen.getByText('Waiting for credits')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('RequestCard', () => {
  const r = { id: 'r1', user_id: 'u1', username: 'bala', clientName: 'Bala', email: 'b@x.com', requested_amount: 50, note: 'for a shoot', status: 'pending', created_at: new Date().toISOString() };

  it('approves the requested amount and shows the balance after', () => {
    const onResolve = vi.fn();
    render(<RequestCard request={r} client={{ credits: 0, status: 'active' }} onResolve={onResolve} />);
    expect(screen.getByText('→ 50 after')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Approve \+50/ }));
    expect(onResolve).toHaveBeenCalledWith(r, 'approved', undefined);
  });

  it('approves a changed amount', () => {
    const onResolve = vi.fn();
    render(<RequestCard request={r} client={{ credits: 0, status: 'active' }} onResolve={onResolve} />);
    fireEvent.click(screen.getByRole('button', { name: 'Change the amount' }));
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '75' } });
    fireEvent.click(screen.getByRole('button', { name: /Approve \+75/ }));
    expect(onResolve).toHaveBeenCalledWith(r, 'approved', 75);
  });

  it('declines', () => {
    const onResolve = vi.fn();
    render(<RequestCard request={r} onResolve={onResolve} />);
    fireEvent.click(screen.getByRole('button', { name: /Decline request/ }));
    expect(onResolve).toHaveBeenCalledWith(r, 'rejected');
  });
});

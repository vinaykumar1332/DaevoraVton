import { render, screen, fireEvent, within } from '@testing-library/react';
import ActivityFeed from '@/features/admin/components/ActivityFeed.jsx';

const now = Date.now();
const tx = [
  { id: '1', username: 'pudi', type: 'usage', amount: -1, balance_after: 8, description: 'AI chat (4,655 tokens)', created_at: new Date(now).toISOString() },
  { id: '2', username: 'laki', type: 'allocation', amount: 1, balance_after: 1, description: 'Approved credit request (+1)', created_at: new Date(now - 1000).toISOString() },
  { id: '3', username: 'pudi', type: 'generation', amount: -3, balance_after: 9, description: 'AI Studio (quality, 2k)', job_id: 'job-xyz', created_at: new Date(now - 3 * 86400000).toISOString() },
];

const rows = () => screen.queryAllByRole('listitem');

describe('ActivityFeed', () => {
  it('groups entries by day and totals what is shown', () => {
    render(<ActivityFeed transactions={tx} />);
    expect(rows()).toHaveLength(3);
    expect(screen.getByText('Today')).toBeInTheDocument();
    const sum = screen.getByText(/entries/).parentElement;
    expect(within(sum).getByText('+1')).toBeInTheDocument();
    expect(within(sum).getByText('−4')).toBeInTheDocument();
  });

  it('filters by type tag', () => {
    render(<ActivityFeed transactions={tx} />);
    fireEvent.click(within(screen.getByRole('tablist', { name: 'Filter by type' })).getByText('Allocation'));
    expect(rows()).toHaveLength(1);
    expect(screen.getByText('1 of 3 entries')).toBeInTheDocument();
  });

  it('searches users, descriptions and job ids, and clears', () => {
    render(<ActivityFeed transactions={tx} />);
    const box = screen.getByRole('searchbox', { name: 'Search activity' });
    fireEvent.change(box, { target: { value: 'job-xyz' } });
    expect(rows()).toHaveLength(1);
    fireEvent.change(box, { target: { value: '@pudi chat' } });
    expect(rows()).toHaveLength(1);
    fireEvent.change(box, { target: { value: 'nothing-here' } });
    expect(screen.getByText('Nothing matches')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Clear filters'));
    expect(rows()).toHaveLength(3);
  });

  it('clicking a username shows only that client', () => {
    render(<ActivityFeed transactions={tx} />);
    fireEvent.click(screen.getByText('@laki'));
    expect(rows()).toHaveLength(1);
  });
});

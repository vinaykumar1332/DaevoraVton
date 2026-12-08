import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Check, Coins, Cpu, Inbox, Loader2, RefreshCw, RotateCcw, Search, ShieldCheck, TriangleAlert, UserPlus, UserX, Users, Wallet, X } from 'lucide-react';
import { Alert, Button, Empty, Modal, RelativeTime, Segmented } from '@/components/kit';
import { formatCompact, formatNumber } from '@/lib/format.js';
import { notify } from '@/lib/notify.js';
import { adminApi } from './api.js';
import { FILTERS, STATUS_LABEL, STATUS_ORDER } from './constants.js';
import StatTile from './components/StatTile.jsx';
import ClientCard from './components/ClientCard.jsx';
import ActivityFeed from './components/ActivityFeed.jsx';
import RequestCard from './components/RequestCard.jsx';
import CreateClientModal from './components/CreateClientModal.jsx';
import './admin.css';

export default function AdminDashboard({ onCreditsChanged, onPendingChange }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [tab, setTab] = useState('clients');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [requestFilter, setRequestFilter] = useState('pending');
  const [showCreate, setShowCreate] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Parent callbacks in refs, so the handlers below stay stable and memoised cards don't re-render.
  const parent = useRef({ onCreditsChanged, onPendingChange });
  parent.current = { onCreditsChanged, onPendingChange };

  // Keep the last dialog's text visible while it animates out.
  const lastConfirm = useRef(null);
  if (confirm) lastConfirm.current = confirm;
  const shownConfirm = confirm || lastConfirm.current;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminApi.overview();
      setData(res);
      parent.current.onPendingChange?.((res?.stats?.pendingClients ?? 0) + (res?.stats?.pendingRequests ?? 0));
    } catch (e) {
      setError(e.message || 'Could not load admin data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  /** Runs one admin mutation with busy state, toast and reload. Resolves true on success. */
  const mutate = useCallback(
    async (userId, call, success) => {
      setBusyId(userId);
      try {
        await call();
        notify({ severity: 'success', ...success });
        await load();
        return true;
      } catch (e) {
        notify({ severity: 'error', summary: 'Update failed', detail: e.message });
        return false;
      } finally {
        setBusyId(null);
      }
    },
    [load]
  );

  const setStatus = useCallback(
    (c, status) =>
      mutate(c.id, () => adminApi.setStatus(c.id, status), {
        summary: status === 'active' ? 'Client approved' : 'Client suspended',
        detail: `@${c.username} is now ${status}.`,
      }),
    [mutate]
  );

  const allocate = useCallback(
    async (userId, amount, description = '') => {
      const ok = await mutate(userId, () => adminApi.allocate(userId, amount, description), {
        summary: amount > 0 ? 'Credits added' : 'Credits deducted',
        detail: `${amount > 0 ? `+${amount}` : amount} credits applied.`,
      });
      if (ok) parent.current.onCreditsChanged?.();
      return ok;
    },
    [mutate]
  );

  const resolveRequest = useCallback(
    async (r, decision, amount) => {
      const grant = amount ?? r.requested_amount;
      const ok = await mutate(r.id, () => adminApi.resolveRequest(r.id, decision, amount), {
        summary: decision === 'approved' ? 'Request approved' : 'Request declined',
        detail: decision === 'approved' ? `Added +${formatNumber(grant)} credits to @${r.username}.` : `Declined the request from @${r.username}.`,
      });
      if (ok && decision === 'approved') parent.current.onCreditsChanged?.();
      return ok;
    },
    [mutate]
  );
  const reviewRequests = useCallback(() => {
    setTab('requests');
    setRequestFilter('pending');
  }, []);

  const approve = useCallback((c) => setStatus(c, 'active'), [setStatus]);
  const askSuspend = useCallback(
    (c) =>
      setConfirm({
        icon: <UserX />,
        title: c.status === 'pending' ? `Decline @${c.username}?` : `Suspend @${c.username}?`,
        body: 'They are signed out on their next request and cannot run generations until reactivated. Their balance is kept.',
        label: c.status === 'pending' ? 'Decline' : 'Suspend',
        run: () => setStatus(c, 'suspended'),
      }),
    [setStatus]
  );
  const askReclaim = useCallback(
    (c) =>
      setConfirm({
        icon: <RotateCcw />,
        title: `Reclaim ${formatNumber(c.credits)} credits?`,
        body: `All remaining credits from @${c.username} return to the recharge pool. This is recorded in the ledger.`,
        label: 'Reclaim credits',
        run: () => allocate(c.id, -c.credits, 'Reclaimed from suspended account'),
      }),
    [allocate]
  );

  async function runConfirm() {
    setConfirmBusy(true);
    const ok = await confirm.run();
    setConfirmBusy(false);
    if (ok) setConfirm(null);
  }

  // Derived data. Search is deferred so typing stays responsive with many clients.
  const deferredSearch = useDeferredValue(search);
  const allClients = useMemo(() => data?.clients ?? [], [data]);
  const counts = useMemo(() => {
    const out = { all: allClients.length, pending: 0, active: 0, suspended: 0 };
    for (const c of allClients) out[c.status] = (out[c.status] || 0) + 1;
    return out;
  }, [allClients]);
  const clients = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return allClients
      .filter((c) => (statusFilter === 'all' || c.status === statusFilter) && (!q || [c.username, c.name, c.email].some((v) => v?.toLowerCase().includes(q))))
      .sort((a, b) => (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9));
  }, [allClients, deferredSearch, statusFilter]);

  const requests = useMemo(() => data?.creditRequests ?? [], [data]);
  const clientById = useMemo(() => Object.fromEntries(allClients.map((c) => [c.id, c])), [allClients]);
  const pendingByUser = useMemo(() => Object.fromEntries(requests.filter((r) => r.status === 'pending').map((r) => [r.user_id, r])), [requests]);
  const requestCounts = useMemo(() => ({ pending: requests.filter((r) => r.status === 'pending').length, history: requests.filter((r) => r.status !== 'pending').length }), [requests]);
  const shownRequests = useMemo(() => requests.filter((r) => (requestFilter === 'pending' ? r.status === 'pending' : r.status !== 'pending')), [requests, requestFilter]);
  const emptyActive = useMemo(() => allClients.filter((c) => c.status === 'active' && (c.credits ?? 0) <= 0).length, [allClients]);

  const transactions = data?.transactions ?? [];
  const stats = data?.stats ?? {};
  const pool = data?.upstreamPool;
  const poolKnown = pool?.total != null;
  const initialLoad = loading && !data;
  const openCreate = () => setShowCreate(true);

  return (
    <div className="adm">
      <header className="adm-hero ui-glass ui-rise">
        <div className="adm-hero-id">
          <span className="adm-hero-mark" aria-hidden="true">
            <ShieldCheck />
          </span>
          <div>
            <h1>Admin Console</h1>
            <p>
              Approve clients, distribute credits and track usage
              {data?.generatedAt && (
                <span className="adm-muted">
                  {' '}
                  · updated <RelativeTime value={data.generatedAt} />
                </span>
              )}
            </p>
          </div>
        </div>
        <div className="adm-hero-actions">
          <Button icon onClick={load} disabled={loading} aria-label="Refresh" title="Refresh">
            <RefreshCw className={loading ? 'ui-spin' : undefined} />
          </Button>
          <Button variant="solid" onClick={openCreate}>
            <UserPlus /> New client
          </Button>
        </div>
      </header>

      {error && (
        <Alert icon={<TriangleAlert />} action={<Button size="sm" onClick={load}>Retry</Button>}>
          {error}
        </Alert>
      )}

      <section className="adm-stats" aria-label="Overview" aria-busy={initialLoad}>
        {initialLoad ? (
          [0, 1, 2, 3].map((i) => <div key={i} className="adm-stat ui-glass ui-skel" />)
        ) : (
          <>
            <StatTile
              index={0}
              icon={<Wallet />}
              label="FASHN API credits"
              value={poolKnown ? pool.total : 'Not linked'}
              foot={
                poolKnown
                  ? `Sub: ${formatNumber(pool.subscription ?? 0)} · On-demand: ${formatNumber(pool.onDemand ?? 0)} (Admin unlimited)`
                  : 'Set FASHN_API_KEY to view live API balance'
              }
            />
            <StatTile
              index={1}
              icon={<Coins />}
              label="Client balances"
              value={stats.allocatedCredits ?? 0}
              foot={`${formatNumber(stats.totalCreditsUsed ?? 0)} used · ${formatNumber(stats.totalGenerations ?? 0)} runs`}
            />
            <StatTile
              index={2}
              icon={<Cpu />}
              label="AI tokens"
              value={stats.totalTokensUsed ?? 0}
              format={formatCompact}
              foot={`Across ${stats.activeClients ?? 0} active client${stats.activeClients === 1 ? '' : 's'}`}
            />
            <StatTile
              index={3}
              icon={<Users />}
              label="Clients"
              value={stats.totalClients ?? 0}
              foot={
                stats.pendingClients ? (
                  <button
                    type="button"
                    className="adm-link"
                    data-tone="warn"
                    onClick={() => {
                      setTab('clients');
                      setStatusFilter('pending');
                    }}
                  >
                    <i className="ui-dot ui-dot--pulse" aria-hidden="true" /> {stats.pendingClients} awaiting approval
                  </button>
                ) : (
                  emptyActive ? (
                    <span className="adm-muted" data-tone="danger">
                      {emptyActive} active with 0 credits (locked)
                    </span>
                  ) : (
                    `${stats.activeClients ?? 0} active · ${stats.suspendedClients ?? 0} suspended`
                  )
                )
              }
            />
          </>
        )}
      </section>

      <section className="adm-panel ui-glass ui-rise" style={{ '--d': '180ms' }}>
        <div className="adm-toolbar">
          <Segmented
            label="Admin sections"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'clients', label: 'Clients', icon: <Users />, count: counts.all },
              { value: 'requests', label: 'Requests', icon: <Inbox />, count: stats.pendingRequests ?? 0 },
              { value: 'activity', label: 'Activity', icon: <Activity />, count: transactions.length },
            ]}
          />
          {tab === 'clients' && (
            <label className="adm-search">
              <Search aria-hidden="true" />
              <input
                className="ui-input"
                type="search"
                enterKeyHint="search"
                placeholder="Search name, username or email…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search clients"
              />
              {search && (
                <Button variant="ghost" size="sm" icon onClick={() => setSearch('')} aria-label="Clear search">
                  <X />
                </Button>
              )}
            </label>
          )}
        </div>

        {tab === 'clients' ? (
          <div className="adm-view ui-fade" key="clients">
            <div className="adm-filters">
              <Segmented
                label="Filter by status"
                value={statusFilter}
                onChange={setStatusFilter}
                options={FILTERS.map((f) => ({ value: f, label: f === 'all' ? 'All' : STATUS_LABEL[f], count: counts[f] ?? 0 }))}
              />
            </div>

            {initialLoad ? (
              <div className="adm-grid">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="adm-card adm-card--skel ui-glass ui-skel" />
                ))}
              </div>
            ) : clients.length === 0 ? (
              <Empty
                icon={<Users />}
                title={allClients.length ? 'No clients match' : 'No clients yet'}
                action={
                  !allClients.length && (
                    <Button variant="solid" onClick={openCreate}>
                      <UserPlus /> New client
                    </Button>
                  )
                }
              >
                {allClients.length ? 'Try a different search or status filter.' : 'Create a client or wait for someone to sign up.'}
              </Empty>
            ) : (
              <div className="adm-grid">
                {clients.map((c, i) => (
                  <ClientCard
                    key={c.id}
                    client={c}
                    index={i}
                    busy={busyId === c.id}
                    onApprove={approve}
                    onAllocate={allocate}
                    onSuspend={askSuspend}
                    onReclaim={askReclaim}
                    pendingRequest={pendingByUser[c.id]}
                    onReviewRequest={reviewRequests}
                  />
                ))}
              </div>
            )}
          </div>
        ) : tab === 'requests' ? (
          <div className="adm-view ui-fade" key="requests">
            <div className="adm-filters">
              <Segmented
                label="Filter requests"
                value={requestFilter}
                onChange={setRequestFilter}
                options={[
                  { value: 'pending', label: 'Pending', count: requestCounts.pending },
                  { value: 'history', label: 'History', count: requestCounts.history },
                ]}
              />
            </div>
            {shownRequests.length === 0 ? (
              <Empty icon={<Inbox />} title={requestFilter === 'pending' ? 'No pending requests' : 'No past requests'}>
                {requestFilter === 'pending'
                  ? 'When a client asks for credits, the request shows up here for you to approve or decline.'
                  : 'Approved and declined requests are listed here.'}
              </Empty>
            ) : (
              <div className="adm-grid">
                {shownRequests.map((r, i) => (
                  <RequestCard key={r.id} request={r} client={clientById[r.user_id]} index={i} busy={busyId === r.id} onResolve={resolveRequest} />
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="adm-view ui-fade" key="activity">
            <ActivityFeed transactions={transactions} />
          </div>
        )}
      </section>

      <CreateClientModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onCreated={() => {
          load();
          parent.current.onCreditsChanged?.();
        }}
      />

      <Modal open={Boolean(confirm)} onClose={() => setConfirm(null)} busy={confirmBusy} icon={shownConfirm?.icon} title={shownConfirm?.title} description={shownConfirm?.body} width="28rem">
        <div className="ui-actions">
          <Button onClick={() => setConfirm(null)} disabled={confirmBusy} autoFocus>
            Cancel
          </Button>
          <Button variant="danger" onClick={runConfirm} disabled={confirmBusy}>
            {confirmBusy && <Loader2 className="ui-spin" />} {shownConfirm?.label}
          </Button>
        </div>
      </Modal>
    </div>
  );
}

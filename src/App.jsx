import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useRoute } from '@/lib/router.js';
// Chat state sits above the routes, so a running chat job continues while other pages are open.
import { ChatProvider } from '@/features/chat/ChatProvider.jsx';
import { Image as ImageIcon, LogOut, Menu, PanelLeft, PlusCircle, Repeat, Settings, ShieldCheck, Shirt, Sparkles, X } from 'lucide-react';
import { useMediaQuery } from '@/hooks/useMediaQuery.js';
import { useStoredState } from '@/hooks/useStoredState.js';
import { Toaster } from '@/components/ui/sonner.jsx';
import { notify } from '@/lib/notify.js';
import { useAuth } from '@/auth/context/AuthContext.jsx';
import { useCredits } from '@/hooks/useCredits.js';
import { friendlyError } from '@/lib/messages.js';
import { formatNumber } from '@/lib/format.js';
import { ADMIN_API } from '@/api/endpoints.js';
import PageLoader from '@/components/common/PageLoader.jsx';
import { BRAND, BrandMark } from '@/components/brand/BrandMark.jsx';
import { Avatar } from '@/components/kit';
import CreditBadge from '@/components/common/CreditBadge.jsx';
import ErrorBoundary from '@/components/common/ErrorBoundary.jsx';
import CreditRequestModal from '@/components/common/CreditRequestModal.jsx';

const ChatStudio = lazy(() => import('@/features/chat/ChatStudio.jsx'));
const WorkflowStudio = lazy(() => import('@/features/studio/WorkflowStudio.jsx'));
const AdminDashboard = lazy(() => import('@/features/admin/AdminDashboard.jsx'));
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage.jsx'));

const PAGE_TITLES = {
  'ai-studio': 'AI Studio',
  vton: 'Virtual Try-On',
  background: 'Background Change',
  swap: 'Model & Look Swap',
  admin: 'Admin Panel',
  settings: 'Settings',
};

const STUDIO_MODULES = ['vton', 'background', 'swap'];

/* App = the shell (sidebar, credits, drawer) around AI Studio, FASHN modules, Admin Dashboard and Settings. */
export default function App() {
  const { user, logout } = useAuth();
  const isAdmin = user?.role === 'admin';
  const livePages = isAdmin ? ['ai-studio', ...STUDIO_MODULES, 'admin', 'settings'] : ['ai-studio', ...STUDIO_MODULES, 'settings'];
  const navGroups = [
    {
      g: 'AI',
      items: [
        { id: 'ai-studio', label: 'AI Studio', hint: 'Chat with the styling assistant', icon: <Sparkles aria-hidden="true" /> },
        { id: 'vton', label: 'Virtual Try-On', hint: 'Fit any garment onto a model', icon: <Shirt aria-hidden="true" /> },
        { id: 'background', label: 'Background Change', hint: 'Replace or remove photo backdrop', icon: <ImageIcon aria-hidden="true" /> },
        { id: 'swap', label: 'Model & Look Swap', hint: 'Transfer outfits or swap models', icon: <Repeat aria-hidden="true" /> },
      ],
    },
    ...(isAdmin
      ? [{ g: 'Admin', items: [{ id: 'admin', label: 'Admin Panel', hint: 'Manage clients, requests & credits', icon: <ShieldCheck aria-hidden="true" /> }] }]
      : []),
    { g: 'General', items: [{ id: 'settings', label: 'Settings', hint: 'Theme, motion and account', icon: <Settings aria-hidden="true" /> }] },
  ];
  const { active, navigate } = useRoute(livePages);
  const [requestOpen, setRequestOpen] = useState(false);

  const notifyError = useCallback((err) => {
    const f = friendlyError(err);
    notify({ severity: 'error', summary: f.title, detail: f.detail, life: 7000 });
  }, []);

  // Sidebar: on desktop it collapses to an icon rail (remembered); on phones it is a slide-in drawer.
  const isMobile = useMediaQuery('(max-width: 900px)');
  const [collapsed, setCollapsed] = useStoredState('fr.sidebarCollapsed', false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const railCollapsed = collapsed && !isMobile;
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setDrawerOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [drawerOpen]);
  const toggleNav = useCallback(() => (isMobile ? setDrawerOpen((o) => !o) : setCollapsed((c) => !c)), [isMobile, setCollapsed]);
  const go = (id) => {
    navigate(id);
    setDrawerOpen(false);
  };
  useEffect(() => {
    if (!isMobile) setDrawerOpen(false);
  }, [isMobile]);
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleNav();
      } else if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleNav]);

  const { credits, loading: creditsLoading, refresh: refreshCredits } = useCredits(notifyError);

  // Pending-approval badge on the Admin Panel button: a cheap count query, refreshed every 2 minutes.
  const [pendingCount, setPendingCount] = useState(0);
  useEffect(() => {
    if (!isAdmin) return undefined;
    let alive = true;
    const poll = () =>
      fetch(`${ADMIN_API}?action=summary`, { credentials: 'same-origin' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => alive && d && setPendingCount((d.pendingClients ?? 0) + (d.pendingRequests ?? 0)))
        .catch(() => {});
    poll();
    const id = setInterval(poll, 120000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [isAdmin]);

  useEffect(() => {
    document.title = `${PAGE_TITLES[active] ?? 'AI Studio'} · ${BRAND.name}`;
  }, [active]);

  return (
    <ChatProvider onJobSettled={refreshCredits}>
    <div className="shell">
      <Toaster position="top-right" richColors closeButton />

      {/* Mobile header — hamburger only, no topbar on desktop */}
      {isMobile && (
        <header className="topbar-mobile">
          <button type="button" className="nav-toggle" onClick={toggleNav} aria-controls="app-nav" aria-expanded={drawerOpen} aria-label={drawerOpen ? 'Close menu' : 'Open menu'}>
            <Menu />
          </button>
          <span className="brand-mark" aria-hidden="true">
            <BrandMark />
          </span>
          <span className="topbar-mobile-title">{BRAND.name}</span>
          <CreditBadge className="credit-chip" credits={credits} loading={creditsLoading} onClick={refreshCredits} />
        </header>
      )}

      <div className={`body ${railCollapsed ? 'sb-collapsed' : ''}`}>
        <nav id="app-nav" className="sidebar" aria-label="Main navigation" data-collapsed={railCollapsed} data-open={isMobile && drawerOpen}>
          {isMobile && (
            <div className="sb-drawer-head">
              <span className="brand-mark" aria-hidden="true">
                <BrandMark />
              </span>
              <strong>{BRAND.name}</strong>
              <button type="button" className="sb-close" onClick={() => setDrawerOpen(false)} aria-label="Close menu">
                <X aria-hidden="true" />
              </button>
            </div>
          )}

          {!isMobile && (
            <div className="sb-head">
              <span className="brand-mark" aria-hidden="true">
                <BrandMark />
              </span>
              <div className="sb-brand-text">
                <strong>{BRAND.name}</strong>
              </div>
              <button
                type="button"
                className="sb-toggle"
                onClick={toggleNav}
                aria-controls="app-nav"
                aria-expanded={!collapsed}
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                data-tip={collapsed ? 'Expand (Ctrl+B)' : 'Collapse (Ctrl+B)'}
              >
                <PanelLeft aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Navigation groups */}
          {navGroups.map(({ g, items }) => (
            <div className="nav-group" key={g}>
              <div className="nav-title"><span>{g}</span></div>
              {items.map((it) => {
                const live = livePages.includes(it.id);
                return (
                <button
                  key={it.id}
                  type="button"
                  className={`nav-item ${it.id === 'admin' ? 'nav-item--admin' : ''} ${active === it.id ? 'on' : ''} ${live ? '' : 'soon'}`}
                  aria-current={active === it.id ? 'page' : undefined}
                  aria-disabled={live ? undefined : true}
                  disabled={!live}
                  data-tip={live ? (it.id === 'admin' && pendingCount ? `${it.label} · ${pendingCount} pending` : it.label) : `${it.label} · Coming soon`}
                  title={railCollapsed || !live ? undefined : it.hint}
                  onClick={() => live && go(it.id)}
                >
                  {it.icon}
                  <span className="nav-label">{it.label}</span>
                  {!live && <span className="nav-soon-tag">Soon</span>}
                  {it.id === 'admin' && pendingCount > 0 && (
                    <span className="nav-badge" aria-label={`${pendingCount} pending approvals`}>
                      {pendingCount > 99 ? '99+' : pendingCount}
                    </span>
                  )}
                </button>
                );
              })}
            </div>
          ))}

          {/* Spacer pushes footer to bottom */}
          <div className="sb-spacer" />

          {/* Credits + user at the bottom of the sidebar */}
          <div className="sb-footer">
            <div className="sb-account">
              <Avatar className="sb-avatar" name={user?.name || user?.username} />
              <div className="sb-account-text">
                <strong>{user?.name}</strong>
                <CreditBadge
                  className="sb-credits"
                  credits={credits}
                  loading={creditsLoading}
                  onClick={refreshCredits}
                  title={credits?.unlimited
                      ? `Unlimited admin access${credits?.upstreamPool?.total != null ? ` · FASHN API pool: ${formatNumber(credits.upstreamPool.total)}` : ''}`
                      : credits?.subscription != null
                        ? `Subscription ${credits.subscription} · On-demand ${credits.onDemand ?? '-'}. Click to refresh.`
                        : 'Click to refresh'}
                />
                {!isAdmin && !credits?.unlimited && (
                  <button
                    type="button"
                    className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                    onClick={() => setRequestOpen(true)}
                  >
                    <PlusCircle className="size-3" aria-hidden="true" />
                    <span>
                      {credits?.pendingRequest
                        ? `Requested +${credits.pendingRequest.requested_amount}`
                        : 'Request credits'}
                    </span>
                  </button>
                )}
              </div>
              <button type="button" className="sb-signout" onClick={logout} aria-label="Sign out" data-tip="Sign out">
                <LogOut aria-hidden="true" />
              </button>
            </div>
          </div>
        </nav>
        {isMobile && drawerOpen && <div className="nav-backdrop" onClick={() => setDrawerOpen(false)} aria-hidden="true" />}

        <main className="content">
          <ErrorBoundary resetKey={active}>
          <Suspense fallback={<PageLoader />}>
            <div className="page-enter" key={active}>
              {active === 'admin' && isAdmin ? (
                <AdminDashboard onCreditsChanged={refreshCredits} onPendingChange={setPendingCount} />
              ) : active === 'settings' ? (
                <SettingsPage credits={credits} />
              ) : STUDIO_MODULES.includes(active) ? (
                <WorkflowStudio
                  workflowId={active}
                  credits={credits}
                  onJobSettled={refreshCredits}
                  onRequestCredits={() => setRequestOpen(true)}
                />
              ) : (
                <ChatStudio onNavigate={go} credits={credits} onRequestCredits={() => setRequestOpen(true)} />
              )}
            </div>
          </Suspense>
          </ErrorBoundary>
        </main>
      </div>
      <CreditRequestModal
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
        onSubmitted={refreshCredits}
        pendingRequest={credits?.pendingRequest}
      />
    </div>
    </ChatProvider>
  );
}

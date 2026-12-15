import { useEffect, useMemo, useState } from 'react';
import { INITIAL_STORE_STATE } from './data/sfiSeedData';
import { buildGenerativeTheme, detectManhattanEra } from './lib/generativeCulture';
import { ManhattanCulturalPlate } from './components/ManhattanCulturalPlate';
import { JournalSection } from './components/JournalSection';
import { JuanJourneySection } from './components/JuanJourneySection';
import { ManhattanInvestigationsDashboard } from './components/ManhattanInvestigationsDashboard';
import { EvidenceGraphSection } from './components/EvidenceGraphSection';
import { AuthorConsole } from './components/AuthorConsole';
import type {
  ArticleDispatch,
  JournalStoreState,
  JourneyLogEntry,
  LayoutPatternMood,
  NodeInquiry,
  OrganizationInvestigation,
  TemporalEra,
  TypographyStyleMood,
} from './types';

const ERA_OPTIONS: Array<{ id: TemporalEra; label: string }> = [
  { id: 'dawn', label: 'Dawn Limestone' },
  { id: 'day', label: 'Daylight Broadsheet' },
  { id: 'dusk', label: 'Golden Ochre' },
  { id: 'night', label: 'Nocturnal Salon' },
];

export default function App() {
  const [publicStore, setStore] = useState<JournalStoreState>(INITIAL_STORE_STATE);
  const [privateStore, setPrivateStore] = useState<JournalStoreState>(INITIAL_STORE_STATE);
  const [viewMode, setViewMode] = useState<'reader' | 'console'>('reader');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [adminAuthenticated, setAdminAuthenticated] = useState(false);
  const store = viewMode === 'console' && adminAuthenticated ? privateStore : publicStore;
  const [adminPassword, setAdminPassword] = useState('');
  const [adminAuthError, setAdminAuthError] = useState('');
  const [adminAuthLoading, setAdminAuthLoading] = useState(false);
  const [era, setEra] = useState<TemporalEra>(() => detectManhattanEra());
  const [autoEra, setAutoEra] = useState(true);
  const [typographyOverride, setTypographyOverride] =
    useState<TypographyStyleMood | null>(null);
  const [layoutOverride, setLayoutOverride] = useState<LayoutPatternMood | null>(null);

  const generativeTheme = useMemo(
    () =>
      buildGenerativeTheme(
        era,
        store.journeyLogs.length,
        typographyOverride,
        layoutOverride
      ),
    [era, store.journeyLogs.length, typographyOverride, layoutOverride]
  );

  useEffect(() => {
    document.documentElement.setAttribute('data-era', era);
  }, [era]);

  useEffect(() => {
    if (!autoEra) return;
    const interval = setInterval(() => {
      setEra(detectManhattanEra());
    }, 60_000);
    return () => clearInterval(interval);
  }, [autoEra]);

  useEffect(() => {
    if (viewMode !== 'console') return;
    let cancelled = false;
    fetch('/api/admin/session')
      .then((res) => (res.ok ? res.json() : { authenticated: false }))
      .then(async (data: { authenticated?: boolean }) => {
        if (data.authenticated === true) {
          const response = await fetch('/api/state', {cache:'no-store'});
          if (!response.ok) throw Error('Unable to load private state');
          const next = await response.json() as JournalStoreState;
          if (!cancelled) { setPrivateStore(next); setAdminAuthenticated(true); }
        } else if (!cancelled) { setPrivateStore(INITIAL_STORE_STATE); setAdminAuthenticated(false); }
      })
      .catch(() => { if (!cancelled) setAdminAuthenticated(false); });
    return () => { cancelled = true; };
  }, [viewMode]);

  const handleAdminLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setAdminAuthLoading(true);
    setAdminAuthError('');
    try {
      const response = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: adminPassword }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to sign in.');
      setAdminPassword('');
      const stateResponse = await fetch('/api/state', {cache:'no-store'});
      if (!stateResponse.ok) throw Error('Unable to load private state');
      setPrivateStore(await stateResponse.json() as JournalStoreState);
      setAdminAuthenticated(true);
    } catch (error) {
      setAdminAuthError(error instanceof Error ? error.message : 'Unable to sign in.');
    } finally {
      setAdminAuthLoading(false);
    }
  };

  const handleAdminLogout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    setAdminAuthenticated(false);
    setPrivateStore(INITIAL_STORE_STATE);
    setViewMode('reader');
    const response = await fetch('/api/state?view=public', {cache:'no-store'});
    if (response.ok) setStore(await response.json() as JournalStoreState);
  };

  useEffect(() => {
    let cancelled = false;
    fetch('/api/state?view=public', {cache:'no-store'})
      .then((res) => (res.ok ? res.json() : null))
      .then((data: JournalStoreState | null) => {
        if (!cancelled && data && Array.isArray(data.articles)) {
          setStore(data);
        }
      })
      .catch(() => {
        // Seed state remains active if offline
      });
    return () => {
      cancelled = true;
    };
  }, [viewMode]);

  const handlePublishArticle = (article: ArticleDispatch) => {
    setStore((prev) => ({
      ...prev,
      articles: [article, ...prev.articles],
    }));
  };

  const handleAddJourneyLog = (entry: JourneyLogEntry) => {
    setStore((prev) => ({
      ...prev,
      journeyLogs: [entry, ...prev.journeyLogs],
    }));
  };

  const handleAddInvestigation = (inv: OrganizationInvestigation) => {
    setStore((prev) => ({
      ...prev,
      investigations: [inv, ...prev.investigations],
    }));
  };

  const handleAddNodeInquiry = (nodeId: string, inquiry: NodeInquiry) => {
    setStore((prev) => ({
      ...prev,
      inquiries: {
        ...prev.inquiries,
        [nodeId]: [inquiry, ...(prev.inquiries[nodeId] || [])],
      },
    }));
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-ink)]">
      {/* 3-Zone Top Bar About this journal */}
      <header className="sticky top-0 z-40 bg-[var(--bg-canvas)]/95 backdrop-blur-sm border-b border-[var(--border-hairline)]">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-2 xl:gap-8">
          <a
            href="#plate-section"
            onClick={() => setViewMode('reader')}
            className="font-display min-w-0 truncate text-lg sm:text-2xl font-semibold tracking-tight text-[var(--text-ink)]"
          >
            WELL, HERE WE ARE.
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden xl:flex items-center gap-6 text-sm font-medium text-[var(--text-secondary)]"
          >
            <a
              href="#life-section"
              onClick={() => setViewMode('reader')}
              className="hover:text-[var(--text-ink)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              The Life
            </a>
            <a
              href="#investigations-section"
              onClick={() => setViewMode('reader')}
              className="hover:text-[var(--text-ink)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              The Work
            </a>
            <a
              href="#experiments-section"
              onClick={() => setViewMode('reader')}
              className="hover:text-[var(--text-ink)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              The Experiments
            </a>
            <a
              href="#journal-section"
              onClick={() => setViewMode('reader')}
              className="hover:text-[var(--text-ink)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              The Thoughts
            </a>
            <a
              href="#evidence-graph-section"
              onClick={() => setViewMode('reader')}
              className="hover:text-[var(--text-ink)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              The Wall
            </a>
            <a
              href="#contract-section"
              onClick={() => setViewMode('reader')}
              className="hover:text-[var(--text-ink)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              About this journal
            </a>
          </nav>

          <button
            type="button"
            hidden={viewMode !== 'reader'}
            className="xl:hidden shrink-0 px-2 sm:px-3 py-2 border border-[var(--border-hairline)] text-xs"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-journal-navigation"
            onClick={() => setMobileMenuOpen((open) => !open)}
          >
            {mobileMenuOpen ? 'Close Menu' : 'Menu'}
          </button>
          <button
            type="button"
            onClick={() => {
              setViewMode((m) => (m === 'reader' ? 'console' : 'reader'));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-90"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-primary-ink)',
            }}
          >
            {viewMode === 'reader' ? 'Author Console' : 'Public Reader View'}
          </button>
        </div>
      </header>

      {mobileMenuOpen && viewMode === 'reader' && (
        <nav id="mobile-journal-navigation" aria-label="Mobile navigation" className="xl:hidden border-b border-[var(--border-hairline)] bg-white px-5 py-4 grid grid-cols-2 gap-3 text-sm">
          {[
            ['The Life', '#life-section'],
            ['The Work', '#investigations-section'],
            ['The Experiments', '#experiments-section'],
            ['The Thoughts', '#journal-section'],
            ['The Wall', '#evidence-graph-section'],
            ['About this journal', '#contract-section'],
          ].map(([label, href]) => (
            <a key={href} href={href} onClick={() => setMobileMenuOpen(false)} className="py-2 text-[var(--text-secondary)] hover:text-[var(--text-ink)]">
              {label}
            </a>
          ))}
        </nav>
      )}

      {viewMode === 'console' && (
        <>
          {/* Living Cultural Atmosphere Bar (shifts palette, typography mood & layout pattern) */}
        <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="text-[var(--text-secondary)]">
              {'Juan’s Studio Console · Write dispatches, upload photos/videos/talks, and edit graph nodes'}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                className="flex flex-wrap items-center gap-1"
                role="group"
                aria-label="Cultural light phase"
              >
                {ERA_OPTIONS.map((opt) => {
                  const active = era === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setAutoEra(false);
                        setEra(opt.id);
                      }}
                      className={`px-2.5 py-1 rounded text-[11px] transition cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-[var(--bg-elevated)] text-[var(--text-ink)] border border-[var(--accent-primary)] font-medium'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <select
                aria-label="Layout cadence"
                value={generativeTheme.layoutPattern}
                onChange={(e) => setLayoutOverride(e.target.value as LayoutPatternMood)}
                className="px-2 py-1 rounded bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[11px] text-[var(--text-ink)]"
              >
                <option value="asymmetric">Cadence: Monograph</option>
                <option value="broadsheet">Cadence: Broadsheet</option>
                <option value="gallery">Cadence: Gallery</option>
              </select>

              <select
                aria-label="Typography mood"
                value={generativeTheme.typographyMood}
                onChange={(e) => setTypographyOverride(e.target.value as TypographyStyleMood)}
                className="px-2 py-1 rounded bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[11px] text-[var(--text-ink)]"
              >
                <option value="monograph">Type: Upright Serif</option>
                <option value="gazette">Type: Gazette</option>
                <option value="salon">Type: Italic Salon</option>
                <option value="notebook">Type: Notebook</option>
              </select>

              <button
                type="button"
                onClick={() => {
                  setAutoEra(true);
                  setTypographyOverride(null);
                  setLayoutOverride(null);
                  setEra(detectManhattanEra());
                }}
                className={`px-2 py-1 rounded font-mono text-[10px] transition cursor-pointer whitespace-nowrap ${
                  autoEra && !typographyOverride && !layoutOverride
                    ? 'text-[var(--accent-verified)] underline underline-offset-4'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                }`}
              >
                Auto NYC Rhythm
              </button>
            </div>
          </div>
        </div>
        </>
      )}

      {viewMode === 'console' ? (
        adminAuthenticated ? (
          <AuthorConsole
            store={privateStore}
            onExitConsole={handleAdminLogout}
            onRefreshState={setPrivateStore}
          />
        ) : (
          <main className="max-w-md mx-auto px-6 py-24">
            <form onSubmit={handleAdminLogin} className="border border-[var(--border-hairline)] bg-white p-8 space-y-5">
              <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">Private access</div>
              <h1 className="font-display text-3xl text-[var(--text-ink)]">Author Console</h1>
              <p className="text-sm text-[var(--text-secondary)]">This workspace is private. Sign in with the author password configured for this deployment.</p>
              <input type="password" autoComplete="current-password" required value={adminPassword} onChange={(event) => setAdminPassword(event.target.value)} placeholder="Author password" className="w-full border border-[var(--border-hairline)] px-3 py-3 text-sm" />
              {adminAuthError && <p role="alert" className="text-sm text-[var(--accent-friction)]">{adminAuthError}</p>}
              <button type="submit" disabled={adminAuthLoading || !adminPassword} className="w-full px-4 py-3 text-sm disabled:opacity-50" style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-ink)' }}>{adminAuthLoading ? 'Checking access…' : 'Enter private workspace'}</button>
            </form>
          </main>
        )
      ) : (
        <main className="max-w-[1360px] mx-auto px-4 sm:px-8">
          <ManhattanCulturalPlate
            theme={generativeTheme}
            journeyCount={store.journeyLogs.length}
            investigationCount={store.investigations.length}
          />

          <JuanJourneySection
            logs={store.journeyLogs}
            mediaArtifacts={store.mediaArtifacts}
            onAddLog={handleAddJourneyLog}
          />

          <ManhattanInvestigationsDashboard
            investigations={store.investigations}
            onAddInvestigation={handleAddInvestigation}
          />

          <section id="experiments-section" className="py-12 sm:py-16 border-b border-[var(--border-hairline)]">
            <div className="max-w-3xl space-y-3">
              <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
                03. The Experiments
              </div>
              <h2 className="font-display text-3xl sm:text-4xl text-[var(--text-ink)] font-medium">
                Ideas are not results. Experiments make the difference.
              </h2>
              <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
                This space is reserved for experiments with a stated question, method, source material,
                observations, limitations and a recorded return. Nothing appears here until an experiment
                has actually been conducted and deliberately released.
              </p>
              {store.graphNodes.filter((node) => node.family === 'Experiment' && node.access === 'PUBLIC').length === 0 ? (
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  No public experiment records yet.
                </p>
              ) : (
                <div className="pt-4 border-t border-[var(--border-hairline)] space-y-5">
                  {store.graphNodes.filter((node) => node.family === 'Experiment' && node.access === 'PUBLIC').map((node) => (
                    <article key={node.id} className="max-w-3xl space-y-2">
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                        {node.project} · {node.epistemic} · {node.validation}
                      </div>
                      <h3 className="font-display text-2xl text-[var(--text-ink)]">{node.label}</h3>
                      <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{node.summary}</p>
                      <p className="text-xs text-[var(--text-muted)]">Limitation: {node.limitation}</p>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>

          <JournalSection
            articles={store.articles}
            onPublishArticle={handlePublishArticle}
          />

          <EvidenceGraphSection
            nodes={store.graphNodes}
            edges={store.graphEdges}
            mediaArtifacts={store.mediaArtifacts}
            inquiries={store.inquiries}
            onAddInquiry={handleAddNodeInquiry}
          />

          <section
            id="contract-section"
            className="py-12 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8"
          >
            <div className="lg:col-span-4 space-y-2">
              <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
                06. Open, With Context
              </div>
              <h2 className="font-display text-3xl sm:text-4xl text-[var(--text-ink)] font-medium">
                The paperwork before we continue
              </h2>
            </div>

            <div className="lg:col-span-8 space-y-4 text-base text-[var(--text-secondary)] leading-relaxed max-w-2xl">
              <p>
                The archive and the public page are not the same thing. Project records preserve
                originals, field recordings, photographs, and revision trails. The public
                broadsheet shows what is intentionally released—with enough context to distinguish
                what is observed from what remains an open hypothesis.
              </p>
              <p>
                Changing a headline does not erase the earlier draft. Private life stays private.
                AI helps Juan structure his path to Manhattan and examine institutional friction,
                while human judgment stays accountable for every claim.
              </p>
              <div className="pt-2 font-mono text-xs text-[var(--text-muted)]">
                APTYMOK (Juan Antonio Marín Liera) · WELL, HERE WE ARE. · Editorial Journal
              </div>
            </div>
          </section>
        </main>
      )}

      <footer className="border-t border-[var(--border-hairline)] py-8 px-4 sm:px-8">
        <div className="max-w-[1360px] mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-[var(--text-muted)]">
          <span>WELL, HERE WE ARE. · Independent Research &amp; Chronicle</span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => {
                setViewMode((m) => (m === 'reader' ? 'console' : 'reader'));
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-[var(--text-ink)] cursor-pointer"
            >
              {viewMode === 'reader' ? 'Open Author Console' : 'Back to Public Site'}
            </button>
            <a href="/feed.xml" target="_blank" rel="noreferrer" className="hover:text-[var(--text-ink)]">
              RSS Feed
            </a>
            <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="hover:text-[var(--text-ink)]">
              Sitemap
            </a>
            <a href="/robots.txt" target="_blank" rel="noreferrer" className="hover:text-[var(--text-ink)]">
              Robots
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

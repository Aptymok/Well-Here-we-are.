import { useEffect, useMemo, useState } from 'react';
import { PUBLIC_SECTIONS } from './lib/editorial';
import { INITIAL_STORE_STATE } from './data/sfiSeedData';
import { buildGenerativeTheme } from './lib/generativeCulture';
import { ManhattanRhythm, useManhattanRhythm } from './components/ManhattanRhythm';
import { PublicChronicle } from './components/PublicChronicle';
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

export default function App() {
  const [publicStore, setStore] = useState<JournalStoreState>(INITIAL_STORE_STATE);
  const [publicAvailability,setPublicAvailability]=useState<'loading'|'available'|'unavailable'>('loading');
  const [privateStore, setPrivateStore] = useState<JournalStoreState>(INITIAL_STORE_STATE);
  const [viewMode, setViewMode] = useState<'reader' | 'console'>('reader');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [adminAuthenticated, setAdminAuthenticated] = useState(false);
  const store = viewMode === 'console' && adminAuthenticated ? privateStore : publicStore;
  const orderedArticles=useMemo(()=>[...store.articles].sort((a,b)=>String(b.publishedAt||'').localeCompare(String(a.publishedAt||''))),[store.articles]);
  const orderedJourney=useMemo(()=>[...store.journeyLogs].sort((a,b)=>String(a.publishedAt||a.date||'').localeCompare(String(b.publishedAt||b.date||''))),[store.journeyLogs]);
  const [adminPassword, setAdminPassword] = useState('');
  const [adminAuthError, setAdminAuthError] = useState('');
  const [adminAuthLoading, setAdminAuthLoading] = useState(false);
  const rhythm=useManhattanRhythm();
  const [era, setEra] = useState<TemporalEra>(rhythm.liveEra);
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
    if(autoEra)setEra(rhythm.liveEra);
  }, [autoEra,rhythm.liveEra]);

  const selectEra=(phase:TemporalEra)=>{setAutoEra(false);setEra(phase);};
  const followManhattan=()=>{setAutoEra(true);setTypographyOverride(null);setLayoutOverride(null);setEra(rhythm.liveEra);};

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
    if (response.ok) {setStore(await response.json() as JournalStoreState);setPublicAvailability('available');}else setPublicAvailability('unavailable');
  };

  useEffect(() => {
    let cancelled = false;
    fetch('/api/state?view=public', {cache:'no-store'})
      .then((res) => (res.ok ? res.json() : null))
      .then((data: JournalStoreState | null) => {
        if (!cancelled && data && Array.isArray(data.articles)) {
          setStore(data);setPublicAvailability('available');
        } else if(!cancelled)setPublicAvailability('unavailable');
      })
      .catch(() => {if(!cancelled)setPublicAvailability('unavailable');});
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
    <div className="well-app min-h-screen bg-[var(--bg-canvas)] text-[var(--text-ink)]" data-view={viewMode}>
      {/* 3-Zone Top Bar About this journal */}
      <header className="well-masthead sticky top-0 z-40 backdrop-blur-sm border-b border-[var(--border-hairline)]">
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
            {PUBLIC_SECTIONS.map(({label,href}) => <a key={href} href={href} onClick={()=>setViewMode('reader')} className="hover:underline underline-offset-4 whitespace-nowrap">{label}</a>)}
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
          {PUBLIC_SECTIONS.map(({label, href}) => (
            <a key={href} href={href} onClick={() => setMobileMenuOpen(false)} className="py-2 text-[var(--text-secondary)] hover:text-[var(--text-ink)]">
              {label}
            </a>
          ))}
        </nav>
      )}

      <div className="well-status-wrap"><ManhattanRhythm rhythm={rhythm} era={era} autoEra={autoEra} onSelect={selectEra} onAuto={followManhattan}/></div>
      {viewMode==='console'&&<div className="well-cadence">
        <label>Layout <select aria-label="Layout cadence" value={generativeTheme.layoutPattern} onChange={e=>setLayoutOverride(e.target.value as LayoutPatternMood)}><option value="asymmetric">Monograph</option><option value="broadsheet">Broadsheet</option><option value="gallery">Gallery</option></select></label>
        <label>Typography <select aria-label="Typography mood" value={generativeTheme.typographyMood} onChange={e=>setTypographyOverride(e.target.value as TypographyStyleMood)}><option value="monograph">Upright serif</option><option value="gazette">Gazette</option><option value="salon">Salon</option><option value="notebook">Notebook</option></select></label>
      </div>}

      {viewMode === 'console' ? (
        adminAuthenticated ? (
          <AuthorConsole
            store={privateStore}
            theme={generativeTheme}
            onExitConsole={handleAdminLogout}
            onRefreshState={setPrivateStore}
          />
        ) : (
          <main className="well-login max-w-md mx-auto px-6 py-24">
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
        <main className="well-reader max-w-[1360px] mx-auto px-4 sm:px-8">
          <ManhattanCulturalPlate
            theme={generativeTheme}
            journeyCount={store.journeyLogs.length}
            investigationCount={store.investigations.length}
          />

          <PublicChronicle store={publicStore} availability={publicAvailability}/>
          <JuanJourneySection
            logs={orderedJourney}
            mediaArtifacts={store.mediaArtifacts}
            onAddLog={handleAddJourneyLog}
          />

          <ManhattanInvestigationsDashboard
            investigations={store.investigations}
            releasedDispatches={orderedArticles.filter(article => article.category === 'Manhattan & Institutions' || (article.category === 'Research & Methods' && article.manhattanDistrict === 'Manhattan'))}
            air={rhythm.air}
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
                      {orderedArticles.filter(article => article.linkedNodeIds?.includes(node.id)).map(article => (
                        <a key={article.id} href={'/articles/'+encodeURIComponent(article.slug)} className="block text-sm underline text-[var(--accent-primary)]">Method, sources &amp; return · {article.title}</a>
                      ))}
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>

          <JournalSection
            articles={orderedArticles}
            graphNodes={store.graphNodes}
            mediaArtifacts={store.mediaArtifacts}
            onPublishArticle={handlePublishArticle}
          />

          <EvidenceGraphSection
            nodes={store.graphNodes}
            articles={orderedArticles}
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
                while human judgment stays accountable for every claim. Artistic interpretations are
                not proof of travel, and a public claim is not the same as independently verified evidence.
              </p>
              <p className="font-display text-2xl text-[var(--text-ink)]">I do not want a reality that agrees with me. I want a reality that can answer back.</p>
              <p className="text-sm">The position of this journal is open to correction. An observation can contradict an expectation; a missing record remains a gap. The Wall preserves those distinctions, and the experiments link their methods and returns.</p>
              <div className="flex flex-wrap gap-4 text-sm">
                {orderedArticles.filter(article => article.category === 'Systems & Governance').slice(0,1).map(article => (
                  <a key={article.id} href={'/articles/'+encodeURIComponent(article.slug)} className="underline text-[var(--accent-primary)]">Read the editorial position</a>
                ))}
                <a href="#evidence-graph-section" className="underline text-[var(--accent-primary)]">Inspect the evidence wall</a>
              </div>
              <div className="pt-2 font-mono text-xs text-[var(--text-muted)]">
                APTYMOK (Juan Antonio Marín Liera) · WELL, HERE WE ARE. · Editorial Journal
              </div>
            </div>
          </section>
        </main>
      )}

      <footer className="border-t border-[var(--border-hairline)] py-8 px-4 sm:px-8">
        <div className="max-w-[1360px] mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-[var(--text-muted)]">
          <span>WELL, HERE WE ARE. · Independent Research &amp; Chronicle · <a href="/about/juan-antonio-marin-liera" className="underline">Juan Antonio Marín Liera (APTYMOK)</a></span>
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
            <a href="/articles" className="hover:text-[var(--text-ink)]">All dispatches</a>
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


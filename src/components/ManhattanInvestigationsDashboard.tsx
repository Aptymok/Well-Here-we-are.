import React, { useState } from 'react';
import { ExternalLink, Globe, Search, Sparkles } from 'lucide-react';
import type { ArticleDispatch, OrganizationInvestigation } from '../types';
import { aqiColor } from '../lib/manhattanRhythm';
import type { AirQuality } from '../lib/manhattanRhythm';

interface ManhattanInvestigationsDashboardProps {
  investigations: OrganizationInvestigation[];
  releasedDispatches?: ArticleDispatch[];
  air?: AirQuality|null;
  onAddInvestigation: (inv: OrganizationInvestigation) => void;
}

const MANHATTAN_DISTRICTS = [
  'Midtown Manhattan',
  'Financial District & Lower Manhattan',
  'Upper West Side & Lincoln Center',
  'Harlem & Washington Heights',
  'Chelsea & Hudson Yards',
  'Lower East Side & Chinatown',
  'Manhattan Island-Wide',
];

export const ManhattanInvestigationsDashboard: React.FC<
  ManhattanInvestigationsDashboardProps
> = ({ investigations, onAddInvestigation, air, releasedDispatches = [] }) => {
  const [mapLayer,setMapLayer]=useState<'records'|'air'>('records');
  const [selectedId, setSelectedId] = useState<string>(investigations[0]?.id || '');
  const [orgInput, setOrgInput] = useState('');
  const [challengeInput, setChallengeInput] = useState('');
  const [districtInput, setDistrictInput] = useState(MANHATTAN_DISTRICTS[0]);
  const [useSearchGrounding, setUseSearchGrounding] = useState(true);
  const [deepThinking, setDeepThinking] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeInv =
    investigations.find((inv) => inv.id === selectedId) || investigations[0];

  const handleInvestigate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/investigate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organization: orgInput,
          challenge: challengeInput,
          district: districtInput,
          useSearchGrounding,
          deepThinking,
          saveToDossier: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Investigation failed.');
      }
      onAddInvestigation(data.investigation);
      setSelectedId(data.investigation.id);
      setOrgInput('');
      setChallengeInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete AI inquiry.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      id="investigations-section"
      className="py-12 sm:py-16 border-b border-[var(--border-hairline)]"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
        <div className="space-y-2 max-w-2xl">
          <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
            02. The Work · Manhattan Organizational Inquiry
          </div>
          <h2
            className="font-display text-3xl sm:text-4xl text-[var(--text-ink)] font-medium leading-tight"
            style={{ textWrap: 'balance' }}
          >
            Where SFI adds value across Manhattan’s institutions
          </h2>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
            Explore released public-source cases or run a temporary inquiry. New live searches require a configured search provider; public requests never enter the private dossier.
          </p>
        </div>
      </div>

      {releasedDispatches.length > 0 && <div className="mb-8 space-y-4">
        <h3 className="font-display text-2xl text-[var(--text-ink)]">Released inquiries</h3>
        <div className="grid gap-4 md:grid-cols-2">
          {releasedDispatches.map(article => <article key={article.id} className="p-5 border border-[var(--border-hairline)] rounded-xl bg-[var(--bg-surface)] space-y-3">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">{article.category} · {article.publishedAt}</div>
            <h4 className="font-display text-xl text-[var(--text-ink)]">{article.title}</h4>
            <p className="text-sm text-[var(--text-secondary)]">{article.excerpt}</p>
            <a href={'/?article='+encodeURIComponent(article.slug)+'#journal-section'} className="inline-flex items-center gap-2 text-sm underline text-[var(--accent-primary)]">Read inquiry, sources and limitations <ExternalLink className="w-3.5 h-3.5" /></a>
          </article>)}
        </div>
      </div>}

      {/* Launch New Investigation Bar */}
      <form
        onSubmit={handleInvestigate}
        className="mb-10 p-6 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-2xl text-[var(--text-ink)]">
            Commission a Manhattan Organizational Investigation
          </h3>
          <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--text-secondary)]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={useSearchGrounding}
                onChange={(e) => setUseSearchGrounding(e.target.checked)}
                className="accent-[var(--accent-primary)]"
              />
              <Globe className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />
              <span>Request live Google Search</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={deepThinking}
                onChange={(e) => setDeepThinking(e.target.checked)}
                className="accent-[var(--accent-primary)]"
              />
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>Request deep synthesis</span>
            </label>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--accent-friction)] text-xs text-[var(--accent-friction)]">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-4 space-y-1.5">
            <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Manhattan Organization or Agency
            </label>
            <input
              type="text"
              required
              value={orgInput}
              onChange={(e) => setOrgInput(e.target.value)}
              placeholder="e.g., Hudson River Park Trust, Manhattan Community Board 4"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm text-[var(--text-ink)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              District / Corridor
            </label>
            <select
              value={districtInput}
              onChange={(e) => setDistrictInput(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm text-[var(--text-ink)] focus:outline-none focus:border-[var(--accent-primary)]"
            >
              {MANHATTAN_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-5 space-y-1.5">
            <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Systemic Problem to Investigate
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={challengeInput}
                onChange={(e) => setChallengeInput(e.target.value)}
                placeholder="e.g., Public hearing backlog & resident notice friction"
                className="flex-1 px-3.5 py-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm text-[var(--text-ink)] focus:outline-none focus:border-[var(--accent-primary)]"
              />
              <button
                type="submit"
                disabled={loading || orgInput.trim().length < 2}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-ink)',
                }}
              >
                <Search className="w-3.5 h-3.5" />
                {loading ? 'Analyzing...' : 'Investigate'}
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Curated + Generated Investigation Dossiers */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left List + Spatial Map (4 Cols) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="well-map well-frame">
            <div className="well-meta">Manhattan spatial index</div>
            <div className="well-map-controls" role="group" aria-label="Map layer">
              <button type="button" aria-pressed={mapLayer==='records'} onClick={()=>setMapLayer('records')}>Inquiry locations</button>
              <button type="button" aria-pressed={mapLayer==='air'} onClick={()=>setMapLayer('air')}>Air quality</button>
            </div>
            <figure className="well-map-figure">
              <img src="/images/Designer%20(22).png" alt="Editorial aerial illustration of Manhattan" loading="lazy"/>
              <div className="well-map-overlay">
                {mapLayer==='air'?<div className="well-map-reading"><span className="well-meta">Regional model</span><strong style={{color:air?aqiColor(air.aqi):undefined}}>{air?'US AQI '+air.aqi:'No data'}</strong>{air?.pm25!=null&&<span>PM₂.₅ {air.pm25.toFixed(1)} µg/m³</span>}</div>:<div className="well-map-reading"><span className="well-meta">Inquiry records</span><strong>{investigations.length}</strong><span>{investigations.length?'Select a dossier below':'No inquiry records here'}</span></div>}
              </div>
            </figure>
            {mapLayer==='records'&&<svg viewBox="0 0 280 120" className="well-map-schematic" aria-label="Schematic location of inquiry records">
              <path
                d="M 28 96 L 56 76 L 128 54 L 204 28 L 252 16 L 260 28 L 214 48 L 146 74 L 64 106 Z"
                fill="var(--well-map-land)"
                stroke="var(--well-gold)"
                strokeWidth="1.2"
              />
              {investigations.map((inv) => {
                const cx = 30 + (inv.coordinates.x / 100) * 220;
                const cy = 14 + (inv.coordinates.y / 100) * 90;
                const active = activeInv?.id === inv.id;
                return (
                  <g
                    key={inv.id}
                    onClick={() => setSelectedId(inv.id)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r={active ? 6.5 : 4.5}
                      fill={active ? 'var(--well-gold)' : 'var(--well-map-marker)'}
                      stroke="var(--bg-elevated)"
                      strokeWidth="1.5"
                    />
                  </g>
                );
              })}
            </svg>}
            <p className="well-map-caption">{mapLayer==='air'?'Open-Meteo / CAMS estimates a single regional grid cell at central Manhattan. Not a street-level pollution map or a sensor reading.':'Editorial aerial illustration and schematic index of stored inquiry coordinates; not a georeferenced map.'}</p>
          </div>

          <div className="space-y-2.5">
            {investigations.map((inv) => {
              const isSelected = activeInv?.id === inv.id;
              return (
                <button
                  key={inv.id}
                  type="button"
                  onClick={() => setSelectedId(inv.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--bg-elevated)] border-[var(--accent-primary)]'
                      : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                    {inv.district} · {inv.epistemic}
                  </div>
                  <div className="font-display text-lg text-[var(--text-ink)] font-medium mt-1 leading-snug">
                    {inv.organization}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] mt-1 line-clamp-2">
                    {inv.headline}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Detailed Epistemic Dossier (8 Cols) */}
        {activeInv && (
          <div className="lg:col-span-8 bg-[var(--bg-elevated)] border border-[var(--border-hairline)] rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[var(--border-hairline)]">
              <div className="space-y-1.5">
                <div className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                  {activeInv.id} · {activeInv.sector} · Updated {activeInv.updatedAt}
                </div>
                <h3 className="font-display text-2xl sm:text-3xl text-[var(--text-ink)] font-medium">
                  {activeInv.organization}
                </h3>
                <div className="text-sm font-medium text-[var(--accent-primary)]">
                  {activeInv.headline}
                </div>
              </div>
              <div className="font-mono text-[11px] text-right space-y-1">
                <div className="text-[var(--accent-secondary)]">{activeInv.epistemic}</div>
                <div className="text-[var(--accent-verified)]">{activeInv.validation}</div>
              </div>
            </div>

            <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
              {activeInv.summary}
            </p>

            {/* Structured SFI Epistemic Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-2">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-secondary)]">
                  ■ Observed Facts
                </div>
                <ul className="space-y-2 text-xs sm:text-sm text-[var(--text-ink)] leading-relaxed list-disc pl-4">
                  {activeInv.observedFacts.map((fact, idx) => (
                    <li key={idx}>{fact}</li>
                  ))}
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-2">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-friction)]">
                  ▲ Systemic Friction Points
                </div>
                <ul className="space-y-2 text-xs sm:text-sm text-[var(--text-ink)] leading-relaxed list-disc pl-4">
                  {activeInv.systemicFrictionPoints.map((point, idx) => (
                    <li key={idx}>{point}</li>
                  ))}
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-2">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-verified)]">
                  ◆ Where SFI Adds Value
                </div>
                <ul className="space-y-2 text-xs sm:text-sm text-[var(--text-ink)] leading-relaxed list-disc pl-4">
                  {activeInv.sfiValueAdd.map((val, idx) => (
                    <li key={idx}>{val}</li>
                  ))}
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-3">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-primary)]">
                    ● Hypothesized Dynamics (Unverified)
                  </div>
                  <ul className="mt-1.5 space-y-1.5 text-xs text-[var(--text-secondary)] leading-relaxed list-disc pl-4">
                    {activeInv.hypothesizedDynamics.map((hyp, idx) => (
                      <li key={idx}>{hyp}</li>
                    ))}
                  </ul>
                </div>
                <div className="pt-2 border-t border-[var(--border-hairline)]">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    Explicit Data &amp; Custody Gaps
                  </div>
                  <ul className="mt-1.5 space-y-1.5 text-xs text-[var(--text-muted)] leading-relaxed list-disc pl-4">
                    {activeInv.knownGaps.map((gap, idx) => (
                      <li key={idx}>{gap}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            {/* Grounded Citations */}
            {activeInv.sources.length > 0 && (
              <div className="pt-4 border-t border-[var(--border-hairline)] space-y-2">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  Grounded Public References
                </div>
                <div className="flex flex-wrap gap-3">
                  {activeInv.sources.map((src, idx) => (
                    <a
                      key={idx}
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs text-[var(--accent-secondary)] hover:underline"
                    >
                      <span>{src.title}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};


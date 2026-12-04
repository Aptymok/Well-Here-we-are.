import React, { useState } from 'react';
import { Compass, ExternalLink, Globe, MapPin, Send } from 'lucide-react';
import type { JourneyLogEntry, MediaArtifact } from '../types';

interface JuanJourneySectionProps {
  logs: JourneyLogEntry[];
  mediaArtifacts: MediaArtifact[];
  onAddLog: (entry: JourneyLogEntry) => void;
  showQuickComposer?: boolean;
  allowContribution?: boolean;
}

const PHASES = [
  'Phase I · Origin & Registration',
  'Phase II · Transit & Spatial Mapping',
  'Phase III · Public Broadsheet Launch',
  'Phase IV · Live Manhattan Fieldwork',
];

const BOROUGH_ZONES = [
  'Midtown Transit Corridor',
  'Lower Manhattan Civic Horizon',
  'Upper West Side & Lincoln Axis',
  'Harlem & Upper Manhattan',
  'Chelsea & Hudson River Park',
  'Origin Studio · Pre-Departure',
];

const MOODS: Array<{ value: JourneyLogEntry['culturalFormMood']; label: string }> = [
  { value: 'origin', label: 'Origin Study' },
  { value: 'transit', label: 'In Transit' },
  { value: 'threshold', label: 'Threshold' },
  { value: 'immersion', label: 'Manhattan Immersion' },
];

const ENERGY_MOODS: Array<{ value: JourneyLogEntry['energyMood']; label: string }> = [
  { value: 'exploratory', label: 'Exploratory' },
  { value: 'reflective', label: 'Reflective' },
  { value: 'anchored', label: 'Anchored' },
  { value: 'pressured', label: 'Pressured' },
];

export const JuanJourneySection: React.FC<JuanJourneySectionProps> = ({
  logs,
  mediaArtifacts,
  onAddLog,
  showQuickComposer = false,
  allowContribution = false,
}) => {
  const [composerOpen, setComposerOpen] = useState(showQuickComposer);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [phase, setPhase] = useState(PHASES[3]);
  const [location, setLocation] = useState('Bryant Park & 42nd St, Manhattan');
  const [boroughZone, setBoroughZone] = useState(BOROUGH_ZONES[0]);
  const [encounteredOrg, setEncounteredOrg] = useState('Metropolitan Transportation Authority (MTA)');
  const [energyMood, setEnergyMood] = useState<JourneyLogEntry['energyMood']>('exploratory');
  const [mood, setMood] = useState<JourneyLogEntry['culturalFormMood']>('immersion');
  const [rawNote, setRawNote] = useState('');
  const [useRealWorldGrounding, setUseRealWorldGrounding] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>(logs[0]?.id || '');

  const activeLog = logs.find((l) => l.id === selectedId) || logs[0];
  const attachedMedia = activeLog
    ? mediaArtifacts.filter((m) => activeLog.attachedMediaIds?.includes(m.id))
    : [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/journey', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date,
          phase,
          location,
          boroughZone,
          encounteredOrg,
          energyMood,
          rawNote,
          mood,
          useRealWorldGrounding,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to register daily journey entry.');
      }
      onAddLog(data.entry);
      setSelectedId(data.entry.id);
      setRawNote('');
      setComposerOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register journey entry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="life-section"
      className="py-12 sm:py-16 border-b border-[var(--border-hairline)]"
    >
      {!logs.length && (
        <p className="mb-8 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
          No public life entries have been released yet.
        </p>
      )}

      {/* Header + Evolving Trajectory Artwork */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center mb-10">
        <div className="lg:col-span-6 space-y-3">
          <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
            01. The Life · Public Field Notes
          </div>
          <h2
            className="font-display text-3xl sm:text-4xl text-[var(--text-ink)] font-medium leading-tight"
            style={{ textWrap: 'balance' }}
          >
            A life in motion, recorded with intention
          </h2>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-2xl">
            Experiences, encounters, places and transitions belong here. Private working notes remain in the
            author’s archive; only entries deliberately prepared for publication appear in this public record.
          </p>
          {allowContribution && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setComposerOpen((v) => !v)}
              className="px-4 py-2 rounded-lg text-xs font-medium cursor-pointer transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-ink)',
              }}
            >
              {composerOpen ? 'Hide Daily Entry Form' : 'Log Today’s Journey Entry'}
            </button>
          </div>
          )}
        </div>

        {/* Editorial route motif; not a record of completed travel */}
        <div className="lg:col-span-6 p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
          <svg
            viewBox="0 0 640 170"
            className="w-full h-auto block"
            role="img"
            aria-label="Harmonic trajectory diagram from Aguascalientes to Manhattan Island"
          >
            <line
              x1="48"
              y1="115"
              x2="592"
              y2="55"
              stroke="var(--border-strong)"
              strokeDasharray="4 4"
            />
            <path
              d={`M 48 115 C 180 ${115 - logs.length * 6}, 360 ${40 + (logs.length % 4) * 10}, 592 55`}
              fill="none"
              stroke="var(--accent-primary)"
              strokeWidth="2"
            />
            <circle
              cx="48"
              cy="115"
              r="7"
              fill="var(--bg-elevated)"
              stroke="var(--accent-secondary)"
              strokeWidth="2"
            />
            <text
              x="48"
              y="142"
              textAnchor="middle"
              fill="var(--text-muted)"
              fontFamily="JetBrains Mono, monospace"
              fontSize="9"
            >
              AGS · 21.88°N
            </text>

            <polygon points="592,43 603,55 592,67 581,55" fill="var(--accent-primary)" />
            <text
              x="580"
              y="92"
              textAnchor="end"
              fill="var(--text-ink)"
              fontFamily="JetBrains Mono, monospace"
              fontSize="9"
            >
              MANHATTAN · 40.78°N
            </text>

            {logs.slice(0, 8).map((entry, idx) => {
              const t = (idx + 1) / (Math.min(logs.length, 8) + 1);
              const x = 48 + t * (592 - 48);
              const y = 115 - t * 60 - Math.sin(t * Math.PI) * 22;
              const isSel = activeLog?.id === entry.id;
              return (
                <g
                  key={entry.id}
                  onClick={() => setSelectedId(entry.id)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={x}
                    cy={y}
                    r={isSel ? 9 : 6}
                    fill={isSel ? 'var(--accent-primary)' : 'var(--bg-elevated)'}
                    stroke="var(--accent-primary)"
                    strokeWidth="1.5"
                  />
                  {isSel && (
                    <circle
                      cx={x}
                      cy={y}
                      r="14"
                      fill="none"
                      stroke="var(--accent-primary)"
                      strokeOpacity="0.4"
                    />
                  )}
                </g>
              );
            })}
          </svg>
          <div className="flex items-center justify-between font-mono text-[10px] text-[var(--text-muted)] pt-2 border-t border-[var(--border-hairline)] tabular-nums">
            <span>{logs.length} Daily Chronicle Entries</span>
            <span>Editorial route motif · not a record of completed travel</span>
          </div>
        </div>
      </div>

      {/* Collapsible Daily Entry Form */}
      {allowContribution && composerOpen && (
        <form
          onSubmit={handleSubmit}
          className="mb-10 p-6 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-strong)] space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-[var(--accent-primary)]" />
              <h3 className="font-display text-2xl text-[var(--text-ink)]">
                Daily Life &amp; Manhattan Field Entry
              </h3>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={useRealWorldGrounding}
                onChange={(e) => setUseRealWorldGrounding(e.target.checked)}
                className="accent-[var(--accent-primary)]"
              />
              <Globe className="w-3.5 h-3.5 text-[var(--accent-secondary)]" />
              <span>Analyze against live Manhattan data (Google Search)</span>
            </label>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--accent-friction)] text-xs text-[var(--accent-friction)]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label className="block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Entry Date
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-ink)] tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Journey Phase
              </label>
              <select
                value={phase}
                onChange={(e) => setPhase(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-ink)]"
              >
                {PHASES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Manhattan Corridor
              </label>
              <select
                value={boroughZone}
                onChange={(e) => setBoroughZone(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-ink)]"
              >
                {BOROUGH_ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Encountered Organization
              </label>
              <input
                type="text"
                value={encounteredOrg}
                onChange={(e) => setEncounteredOrg(e.target.value)}
                placeholder="e.g., MTA, NYPL, NYC DOB"
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-ink)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Specific Location
              </label>
              <input
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-ink)]"
              />
            </div>
            <div className="space-y-1">
              <label className="block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Personal State
              </label>
              <select
                value={energyMood}
                onChange={(e) => setEnergyMood(e.target.value as JourneyLogEntry['energyMood'])}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-ink)]"
              >
                {ENERGY_MOODS.map((em) => (
                  <option key={em.value} value={em.value}>
                    {em.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="block font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Visual Rhythm
              </label>
              <select
                value={mood}
                onChange={(e) => setMood(e.target.value as JourneyLogEntry['culturalFormMood'])}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-ink)]"
              >
                {MOODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block font-mono text-[10px] uppercase text-[var(--text-muted)]">
              Daily Experience &amp; Friction Observed
            </label>
            <textarea
              required
              rows={4}
              value={rawNote}
              onChange={(e) => setRawNote(e.target.value)}
              placeholder="Write what happened today—transit delays, housing/office contacts, library access, or cultural reflections..."
              className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm text-[var(--text-ink)] leading-relaxed"
            />
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="px-4 py-2 rounded-lg border border-[var(--border-hairline)] text-xs text-[var(--text-secondary)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || rawNote.trim().length < 8}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-ink)',
              }}
            >
              <Send className="w-3.5 h-3.5" />
              {submitting ? 'Analyzing Against Manhattan Data...' : 'Register & Ground Entry'}
            </button>
          </div>
        </form>
      )}

      {/* Main Chronicle View: Left Entry Timeline + Right AI Grounded Dossier */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-4 space-y-2.5">
          {logs.map((entry) => {
            const isSel = activeLog?.id === entry.id;
            return (
              <button
                key={entry.id}
                type="button"
                onClick={() => setSelectedId(entry.id)}
                className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                  isSel
                    ? 'bg-[var(--bg-elevated)] border-[var(--accent-primary)]'
                    : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                  {entry.date || entry.timestamp} · {entry.boroughZone || entry.location}
                </div>
                <div className="font-display text-lg text-[var(--text-ink)] font-medium mt-1">
                  {entry.systemicTheme}
                </div>
                <div className="text-xs text-[var(--text-secondary)] mt-1 line-clamp-2">
                  {entry.rawNote}
                </div>
              </button>
            );
          })}
        </div>

        {activeLog && (
          <div className="lg:col-span-8 p-6 sm:p-8 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[var(--border-hairline)]">
              <div className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                {activeLog.timestamp} · {activeLog.epistemic}
              </div>
              <div className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--accent-secondary)]">
                <MapPin className="w-3.5 h-3.5" />
                <span>{activeLog.location}</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-primary)]">
                {activeLog.phase}
              </div>
              <h3 className="font-display text-2xl sm:text-3xl text-[var(--text-ink)] font-medium">
                {activeLog.systemicTheme}
              </h3>
              <p className="font-display italic text-xl text-[var(--text-secondary)] leading-relaxed pt-1">
                “{activeLog.rawNote}”
              </p>
            </div>

            {/* Optional public supporting context; private AI analysis is never exposed here */}
            {(activeLog.manhattanRealWorldSignals?.length || activeLog.aiInsight) ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-2">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-secondary)]">
                  Real-World Manhattan Data Points
                </div>
                <ul className="space-y-2 text-xs sm:text-sm text-[var(--text-ink)] leading-relaxed list-disc pl-4">
                  {(activeLog.manhattanRealWorldSignals?.length
                    ? activeLog.manhattanRealWorldSignals
                    : [activeLog.manhattanConnection]
                  ).map((sig, i) => (
                    <li key={i}>{sig}</li>
                  ))}
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-2">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-verified)]">
                  AI Navigation Analysis
                </div>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                  {activeLog.aiInsight}
                </p>
              </div>
            </div>
            ) : null}

            {/* Actionable Next Moves & Grounded Sources */}
            {(activeLog.actionableNextMoves?.length || activeLog.nextStep || activeLog.groundedSources?.length) ? (
            <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-3">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-primary)]">
                Actionable Next Moves
              </div>
              <ul className="space-y-1.5 text-xs sm:text-sm text-[var(--text-ink)] list-disc pl-4">
                {(activeLog.actionableNextMoves?.length
                  ? activeLog.actionableNextMoves
                  : [activeLog.nextStep]
                ).map((move, i) => (
                  <li key={i}>{move}</li>
                ))}
              </ul>

              {activeLog.groundedSources && activeLog.groundedSources.length > 0 && (
                <div className="pt-3 border-t border-[var(--border-hairline)] flex flex-wrap gap-3">
                  {activeLog.groundedSources.map((src, i) => (
                    <a
                      key={i}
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
              )}
            </div>
            ) : null}

            {/* Attached Field Media (Photos, Videos, Talks) */}
            {attachedMedia.length > 0 && (
              <div className="space-y-3 pt-2">
                <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  Attached Field Evidence
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {attachedMedia.map((med) => (
                    <div
                      key={med.id}
                      className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-2"
                    >
                      {med.kind === 'photo' && (
                        <img
                          src={med.url}
                          alt={med.title}
                          className="w-full h-40 object-cover rounded-lg"
                        />
                      )}
                      {med.kind === 'video' && (
                        <video controls src={med.url} className="w-full h-40 rounded-lg bg-black" />
                      )}
                      {med.kind === 'talk' && (
                        <audio controls src={med.url} className="w-full" />
                      )}
                      <div className="text-xs font-medium text-[var(--text-ink)]">{med.title}</div>
                      {med.caption && (
                        <div className="text-[11px] text-[var(--text-muted)]">{med.caption}</div>
                      )}
                    </div>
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

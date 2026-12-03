import React, { useState } from 'react';
import { HERO_EVIDENCE_ITEMS } from '../data/sfiSeedData';
import type { GenerativeCulturalTheme, HeroEvidenceItem } from '../types';

interface ManhattanCulturalPlateProps {
  theme: GenerativeCulturalTheme;
  journeyCount: number;
  investigationCount: number;
}

function renderPinShape(shape: HeroEvidenceItem['shape'], active: boolean) {
  const ring = active ? 'ring-2 ring-offset-2 ring-offset-[var(--bg-canvas)]' : '';
  if (shape === 'diamond') {
    return (
      <span
        className={`block w-3.5 h-3.5 rotate-45 border-2 transition-transform ${ring}`}
        style={{
          backgroundColor: 'var(--accent-primary)',
          borderColor: 'var(--bg-canvas)',
        }}
      />
    );
  }
  if (shape === 'square') {
    return (
      <span
        className={`block w-3.5 h-3.5 border-2 transition-transform ${ring}`}
        style={{
          backgroundColor: 'var(--accent-secondary)',
          borderColor: 'var(--bg-canvas)',
        }}
      />
    );
  }
  if (shape === 'triangle') {
    return (
      <span
        className="block w-0 h-0 border-l-[8px] border-l-transparent border-r-[8px] border-r-transparent border-b-[14px]"
        style={{
          borderBottomColor: 'var(--accent-friction)',
          filter: active ? 'drop-shadow(0 0 4px var(--accent-friction))' : 'none',
        }}
      />
    );
  }
  return (
    <span
      className={`block w-3.5 h-3.5 rounded-full border-2 transition-transform ${ring}`}
      style={{
        backgroundColor: 'var(--accent-verified)',
        borderColor: 'var(--bg-canvas)',
      }}
    />
  );
}

export const ManhattanCulturalPlate: React.FC<ManhattanCulturalPlateProps> = ({
  theme,
  journeyCount,
  investigationCount,
}) => {
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [customCoverUrl, setCustomCoverUrl] = useState<string | null>(null);

  const selected = HERO_EVIDENCE_ITEMS[selectedIndex] || HERO_EVIDENCE_ITEMS[0];
  const { era, harmonicSeed, layoutPattern, typographyLabel, layoutLabel, culturalNote } = theme;

  const sunAngle =
    era === 'dawn'
      ? { cx: 260, cy: 210, r: 92 }
      : era === 'day'
        ? { cx: 820, cy: 130, r: 74 }
        : era === 'dusk'
          ? { cx: 1290, cy: 250, r: 108 }
          : { cx: 1360, cy: 155, r: 58 };

  const dynamicPulseArc = 155 + ((harmonicSeed + investigationCount * 13) % 135);
  const ribbonCurve = 120 + (harmonicSeed % 90);

  const handleCoverUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      if (typeof e.target?.result === 'string') {
        setCustomCoverUrl(e.target.result);
      }
    };
    reader.readAsDataURL(file);
  };

  // Generative layout proportions shift gracefully by layoutPattern
  const headlineColClass =
    layoutPattern === 'gallery'
      ? 'lg:col-span-7'
      : layoutPattern === 'broadsheet'
        ? 'lg:col-span-6'
        : 'lg:col-span-5';
  const legendColClass =
    layoutPattern === 'gallery'
      ? 'lg:col-span-5'
      : layoutPattern === 'broadsheet'
        ? 'lg:col-span-6'
        : 'lg:col-span-7';

  return (
    <section
      id="plate-section"
      className="py-10 sm:py-14 border-b border-[var(--border-hairline)]"
    >
      {/* Editorial Header Split — shifts cadence across Monograph / Broadsheet / Gallery */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end mb-8">
        <div className={`${headlineColClass} space-y-4`}>
          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tracking-[0.1em] uppercase text-[var(--text-muted)] tabular-nums">
            <span style={{ color: 'var(--accent-primary)' }}>SFI Opening Record</span>
            <span aria-hidden="true">·</span>
            <span>03 Dec 2026</span>
            <span aria-hidden="true">·</span>
            <span>{theme.eraLabel}</span>
          </div>

          <h1
            className="font-display leading-[0.95] text-[var(--text-ink)] transition-all duration-500"
            style={{
              fontSize: 'clamp(2.4rem, 4.4vw, 4.1rem)',
              textWrap: 'balance',
              letterSpacing: theme.headlineTracking,
              fontStyle: theme.headlineStyle,
            }}
          >
            <span className="block text-xl sm:text-2xl text-[var(--text-muted)] line-through decoration-[var(--accent-friction)] decoration-2 mb-2 font-normal not-italic">
              Fuck, here we are.
            </span>
            Well, here we are.
          </h1>

          <p
            className="font-display italic text-xl sm:text-2xl text-[var(--text-secondary)] max-w-2xl"
            style={{ lineHeight: theme.bodyLeading }}
          >
            “The interface must make relationships visible without making unsupported
            relationships appear real.”
          </p>
        </div>

        {/* Epistemic Shape + Color Legend & Cultural Pulse */}
        <div
          className={`${legendColClass} flex flex-col justify-between gap-4 p-5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)]`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-[10px] tracking-[0.12em] uppercase text-[var(--accent-primary)]">
              {typographyLabel} · {layoutLabel}
            </span>
            <div className="flex items-center gap-2">
              {customCoverUrl && (
                <button
                  type="button"
                  onClick={() => setCustomCoverUrl(null)}
                  className="px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] font-mono text-[10px] uppercase tracking-wider text-[var(--text-ink)] hover:border-[var(--accent-primary)] transition whitespace-nowrap cursor-pointer"
                >
                  Restore Living Form
                </button>
              )}
              <label className="cursor-pointer px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] hover:border-[var(--accent-primary)] font-mono text-[10px] uppercase tracking-wider text-[var(--text-ink)] transition whitespace-nowrap">
                <span>Upload Plate</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleCoverUpload}
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono text-[11px] text-[var(--text-secondary)]">
            <div className="flex items-center gap-2">
              <span
                className="inline-block w-2.5 h-2.5 rotate-45 shrink-0"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              />
              <span>Decision</span>
            </div>
            <div className="flex items-center gap-2">
              <span
                className="inline-block w-2.5 h-2.5 shrink-0"
                style={{ backgroundColor: 'var(--accent-secondary)' }}
              />
              <span>Source</span>
            </div>
            <div className="flex items-center gap-2">
              <span
                className="inline-block w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-b-[9px] shrink-0"
                style={{ borderBottomColor: 'var(--accent-friction)' }}
              />
              <span>Open Question</span>
            </div>
            <div className="flex items-center gap-2">
              <span
                className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: 'var(--accent-verified)' }}
              />
              <span>Milestone</span>
            </div>
          </div>

          <p className="text-xs text-[var(--text-muted)] leading-relaxed">{culturalNote}</p>
        </div>
      </div>

      {/* 16:9 Architectural & Cultural Form Plate */}
      <div className="relative rounded-2xl overflow-hidden border border-[var(--border-strong)] bg-[var(--bg-surface)]">
        <div className="relative w-full aspect-[16/9] overflow-hidden">
          {customCoverUrl ? (
            <img
              src={customCoverUrl}
              alt="Custom uploaded editorial scene overlooking Manhattan"
              className="w-full h-full object-cover object-center"
            />
          ) : (
            <svg
              viewBox="0 0 1600 900"
              className="w-full h-full block transition-all duration-700"
              role="img"
              aria-label="Evolving cultural and architectural form study of Manhattan Island"
            >
              <defs>
                <linearGradient id="manhattanSky" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--art-sky-top)" />
                  <stop offset="100%" stopColor="var(--art-sky-bottom)" />
                </linearGradient>
                <linearGradient id="hudsonRibbon" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="var(--art-river)" stopOpacity="0.85" />
                  <stop offset="100%" stopColor="var(--art-sky-bottom)" stopOpacity="0.2" />
                </linearGradient>
                <pattern
                  id="commissionersGrid"
                  width={layoutPattern === 'broadsheet' ? '40' : '56'}
                  height={layoutPattern === 'broadsheet' ? '40' : '56'}
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 56 0 L 0 0 0 56"
                    fill="none"
                    stroke="var(--art-grid)"
                    strokeWidth="1"
                  />
                </pattern>
              </defs>

              <rect width="1600" height="900" fill="url(#manhattanSky)" />
              <rect width="1600" height="900" fill="url(#commissionersGrid)" />

              {/* Evolving Celestial & Cultural Harmonics */}
              <g>
                <circle
                  cx={sunAngle.cx}
                  cy={sunAngle.cy}
                  r={sunAngle.r}
                  fill="var(--accent-primary)"
                  fillOpacity={era === 'night' ? '0.18' : '0.24'}
                />
                <circle
                  cx={sunAngle.cx}
                  cy={sunAngle.cy}
                  r={sunAngle.r + 42}
                  fill="none"
                  stroke="var(--accent-primary)"
                  strokeOpacity="0.35"
                  strokeWidth="1"
                  strokeDasharray="6 6"
                />
                <circle
                  cx={sunAngle.cx}
                  cy={sunAngle.cy}
                  r={dynamicPulseArc}
                  fill="none"
                  stroke="var(--accent-secondary)"
                  strokeOpacity="0.22"
                  strokeWidth="1"
                />
              </g>

              {/* Hudson & East River Sculptural Ribbons */}
              <path
                d={`M 0 650 C 260 ${610 - (harmonicSeed % 30)}, 460 720, 760 680 C 1090 635, 1340 520, 1600 570 L 1600 900 L 0 900 Z`}
                fill="url(#hudsonRibbon)"
              />
              <path
                d="M 1180 0 C 1150 180, 1280 340, 1240 530 C 1210 680, 1080 790, 960 900"
                fill="none"
                stroke="var(--accent-secondary)"
                strokeOpacity="0.35"
                strokeWidth="2.5"
              />

              {/* Manhattan Island Abstract Monolith & Diagonal Broadway Cut */}
              <g transform="translate(180, 110)">
                <path
                  d="M 140 690 L 210 560 L 420 430 L 760 220 L 1050 75 L 1125 140 L 895 320 L 580 510 L 310 685 Z"
                  fill="var(--bg-elevated)"
                  fillOpacity="0.82"
                  stroke="var(--border-strong)"
                  strokeWidth="1.5"
                />

                <polygon
                  points="635,280 765,205 795,248 665,324"
                  fill="var(--accent-verified)"
                  fillOpacity="0.22"
                  stroke="var(--accent-verified)"
                  strokeWidth="1.2"
                />

                <line
                  x1="210"
                  y1="670"
                  x2="1080"
                  y2="115"
                  stroke="var(--accent-friction)"
                  strokeWidth="2"
                  strokeDasharray="8 6"
                />

                <g
                  fill="var(--art-monolith)"
                  fillOpacity="0.14"
                  stroke="var(--art-monolith)"
                  strokeOpacity="0.28"
                >
                  <rect x="275" y="545" width="46" height="90" />
                  <rect x="330" y="510" width="38" height="125" />
                  <rect x="495" y="385" width="54" height="115" />
                  <rect x="560" y="340" width="42" height="160" />
                  <rect x="820" y="185" width="50" height="105" />
                </g>

                <path
                  d={`M 110 380 Q 430 ${ribbonCurve}, 820 390 T 1260 260`}
                  fill="none"
                  stroke="var(--accent-primary)"
                  strokeWidth="1.75"
                  strokeOpacity="0.65"
                />
              </g>

              <text
                x="54"
                y="72"
                fill="var(--text-muted)"
                fontFamily="JetBrains Mono, monospace"
                fontSize="13"
                letterSpacing="3"
              >
                PLATE I · MANHATTAN ISLAND MORPHOLOGY ({journeyCount} JOURNEYS ·{' '}
                {investigationCount} INQUIRIES)
              </text>
              <text
                x="54"
                y="98"
                fill="var(--text-secondary)"
                fontFamily="Cormorant Garamond, serif"
                fontStyle="italic"
                fontSize="22"
              >
                {theme.eraLabel} · {typographyLabel} · 40.7831° N, 73.9712° W
              </text>
            </svg>
          )}

          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/55 via-black/20 to-transparent" />

          {HERO_EVIDENCE_ITEMS.map((item, idx) => {
            const isActive = idx === selectedIndex;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSelectedIndex(idx)}
                style={{ left: `${item.pinX}%`, top: `${item.pinY}%` }}
                aria-label={`Inspect ${item.type}: ${item.title}`}
                className={`group absolute -translate-x-1/2 -translate-y-1/2 z-20 cursor-pointer transition-all duration-200 focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] ${
                  isActive ? 'scale-110 z-30' : 'opacity-85 hover:opacity-100 hover:scale-105'
                }`}
              >
                <span className="flex flex-col items-center">
                  {renderPinShape(item.shape, isActive)}
                  <span
                    className="mt-1.5 px-2 py-0.5 rounded font-mono text-[10px] tracking-wider uppercase whitespace-nowrap border shadow-sm"
                    style={{
                      backgroundColor: isActive ? 'var(--accent-primary)' : 'var(--bg-elevated)',
                      color: isActive ? 'var(--accent-primary-ink)' : 'var(--text-ink)',
                      borderColor: isActive ? 'var(--accent-primary)' : 'var(--border-strong)',
                    }}
                  >
                    {item.title}
                  </span>
                </span>
              </button>
            );
          })}

          <div className="absolute bottom-3 left-5 right-5 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] tracking-wider uppercase text-white/90">
            <span>{selected.boroughZone}</span>
            <span>Select any spatial marker to inspect its four metadata layers</span>
          </div>
        </div>
      </div>

      {/* Four-Layer Evidence Inspector */}
      <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {HERO_EVIDENCE_ITEMS.map((item, idx) => {
          const active = idx === selectedIndex;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedIndex(idx)}
              className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--bg-elevated)] border-[var(--accent-primary)]'
                  : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                {item.type} · {item.epistemic}
              </div>
              <div className="font-display text-xl text-[var(--text-ink)] mt-1.5 font-medium">
                {item.title}
              </div>
              <div className="font-mono text-[10px] text-[var(--text-muted)] mt-1">
                {item.boroughZone}
              </div>
            </button>
          );
        })}
      </div>

      <div
        className="mt-4 bg-[var(--bg-elevated)] border border-[var(--border-hairline)] rounded-xl p-6 grid grid-cols-1 lg:grid-cols-12 gap-6"
        aria-live="polite"
      >
        <div className="lg:col-span-5 space-y-2 lg:border-r lg:border-[var(--border-hairline)] lg:pr-6">
          <div className="font-mono text-[10px] uppercase tracking-widest text-[var(--accent-primary)]">
            Layer 1 · Identity &amp; Narrative
          </div>
          <div className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
            {selected.id} · {selected.type}
          </div>
          <h2 className="font-display text-2xl sm:text-3xl text-[var(--text-ink)] font-medium">
            {selected.title}
          </h2>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
            {selected.copy}
          </p>
        </div>

        <div className="lg:col-span-4 space-y-3 lg:border-r lg:border-[var(--border-hairline)] lg:pr-6 font-mono text-xs">
          <div className="text-[10px] uppercase tracking-widest text-[var(--accent-secondary)]">
            Layers 2 &amp; 3 · Provenance &amp; Epistemic State
          </div>
          <div>
            <span className="block text-[10px] uppercase text-[var(--text-muted)]">
              Origin &amp; Custody
            </span>
            <span className="text-[var(--text-ink)]">{selected.origin}</span>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="p-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
              <span className="block text-[9px] uppercase text-[var(--text-muted)]">
                How Known
              </span>
              <span className="text-[var(--accent-primary)] font-medium">{selected.epistemic}</span>
            </div>
            <div className="p-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
              <span className="block text-[9px] uppercase text-[var(--text-muted)]">
                Validation
              </span>
              <span className="text-[var(--accent-verified)] font-medium">
                {selected.validation}
              </span>
            </div>
          </div>
          <div className="text-[11px] text-[var(--text-muted)] tabular-nums">{selected.times}</div>
        </div>

        <div className="lg:col-span-3 space-y-2 font-mono text-xs">
          <div className="text-[10px] uppercase tracking-widest text-[var(--accent-verified)]">
            Layer 4 · Typed Relations
          </div>
          <div className="space-y-2 pt-1">
            {selected.relations.map((rel, i) => (
              <div
                key={i}
                className="p-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-0.5"
              >
                <div className="text-[10px] text-[var(--accent-primary)]">
                  {rel.dir === 'OUT' ? '→' : '←'} {rel.type}
                </div>
                <div className="text-[11px] text-[var(--text-ink)]">{rel.target}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

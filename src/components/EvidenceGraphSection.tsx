import React, { useMemo, useState } from 'react';
import type {
  AccessLayer,
  EpistemicState,
  GraphEdge,
  GraphNode,
  MediaArtifact,
  NodeInquiry,
  ReconstructionMode,
  SpatialLayout,
} from '../types';

interface EvidenceGraphSectionProps {
  nodes: GraphNode[];
  edges: GraphEdge[];
  mediaArtifacts: MediaArtifact[];
  inquiries: Record<string, NodeInquiry[]>;
  onAddInquiry: (nodeId: string, inquiry: NodeInquiry) => void;
}

const EPISTEMIC_FILTERS: Array<'ALL' | EpistemicState> = [
  'ALL',
  'OBSERVED',
  'DECLARED',
  'HYPOTHESIZED',
  'SIMULATED',
  'UNKNOWN',
];

function getEpistemicColor(epistemic: EpistemicState): string {
  switch (epistemic) {
    case 'OBSERVED':
      return 'var(--accent-secondary)';
    case 'DECLARED':
      return 'var(--accent-primary)';
    case 'DERIVED':
      return 'var(--accent-verified)';
    case 'HYPOTHESIZED':
      return 'var(--accent-friction)';
    case 'SIMULATED':
      return 'var(--accent-secondary)';
    case 'UNKNOWN':
      return 'var(--text-muted)';
  }
}

export const EvidenceGraphSection: React.FC<EvidenceGraphSectionProps> = ({
  nodes,
  edges,
  mediaArtifacts,
  inquiries,
  onAddInquiry,
}) => {
  const [selectedNodeId, setSelectedNodeId] = useState<string>(nodes[2]?.id || nodes[0]?.id || '');
  const [layout, setLayout] = useState<SpatialLayout>('WALL');
  const [reconMode, setReconMode] = useState<ReconstructionMode>('ALL');
  const [epistemicFilter, setEpistemicFilter] = useState<'ALL' | EpistemicState>('ALL');
  const [accessLayer, setAccessLayer] = useState<AccessLayer>('PUBLIC');
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [inquiryInput, setInquiryInput] = useState('');
  const [submittingInquiry, setSubmittingInquiry] = useState(false);
  const [inquiryError, setInquiryError] = useState<string | null>(null);

  const visibleNodes = useMemo(() => {
    return nodes.filter((n) => {
      if (n.access === 'RESTRICTED' && accessLayer === 'PUBLIC') return false;
      if (epistemicFilter !== 'ALL' && n.epistemic !== epistemicFilter) return false;
      if (
        reconMode === 'IDEA_TO_PRODUCT' &&
        !['N-FN01', 'N-JUAN', 'N-MIHM', 'N-MTA', 'N-DOB'].includes(n.id)
      ) {
        return false;
      }
      if (
        reconMode === 'CLAIM_RECON' &&
        !['N-MIHM', 'N-MTA', 'N-CASE14', 'N-GAP'].includes(n.id)
      ) {
        return false;
      }
      return true;
    });
  }, [nodes, accessLayer, epistemicFilter, reconMode]);

  const visibleEdges = useMemo(() => {
    const ids = new Set(visibleNodes.map((n) => n.id));
    return edges.filter((e) => ids.has(e.source) && ids.has(e.target));
  }, [edges, visibleNodes]);

  const activeNode =
    visibleNodes.find((n) => n.id === selectedNodeId) || visibleNodes[0] || null;

  const nodeMedia = useMemo(() => {
    if (!activeNode) return [];
    return mediaArtifacts.filter(
      (m) =>
        m.linkedNodeIds.includes(activeNode.id) ||
        activeNode.attachedMediaIds?.includes(m.id)
    );
  }, [activeNode, mediaArtifacts]);

  const coords = useMemo(() => {
    const map: Record<string, { x: number; y: number }> = {};
    if (layout === 'WALL') {
      visibleNodes.forEach((n) => {
        map[n.id] = { x: n.x, y: n.y };
      });
    } else if (layout === 'RADIAL') {
      const cx = 460;
      const cy = 270;
      const r = 185;
      const focusId = activeNode?.id;
      if (focusId) map[focusId] = { x: cx, y: cy };
      const others = visibleNodes.filter((n) => n.id !== focusId);
      others.forEach((n, idx) => {
        const angle = (2 * Math.PI * idx) / Math.max(1, others.length);
        map[n.id] = {
          x: cx + r * Math.cos(angle),
          y: cy + r * Math.sin(angle),
        };
      });
    } else if (layout === 'DIRECTED') {
      const cols: Record<GraphNode['family'], number> = {
        'Founder Note': 130,
        Observation: 140,
        Experiment: 340,
        Project: 380,
        Method: 620,
        Publication: 620,
        Contradiction: 800,
        'Missing Evidence': 800,
      };
      const rowCounters: Record<number, number> = {};
      visibleNodes.forEach((n) => {
        const x = cols[n.family] || 460;
        rowCounters[x] = (rowCounters[x] || 0) + 1;
        map[n.id] = { x, y: rowCounters[x] * 130 };
      });
    } else if (layout === 'TIMELINE') {
      const sorted = [...visibleNodes].sort((a, b) =>
        a.eventTime.localeCompare(b.eventTime)
      );
      sorted.forEach((n, i) => {
        const x = 110 + i * (700 / Math.max(1, sorted.length - 1));
        const y = i % 2 === 0 ? 190 : 350;
        map[n.id] = { x, y };
      });
    }
    return map;
  }, [layout, visibleNodes, activeNode]);

  const handleInquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeNode || !inquiryInput.trim()) return;
    setInquiryError(null);
    setSubmittingInquiry(true);
    try {
      const res = await fetch(`/api/nodes/${encodeURIComponent(activeNode.id)}/inquiries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: inquiryInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not append inquiry.');
      onAddInquiry(activeNode.id, data.inquiry);
      setInquiryInput('');
    } catch (err) {
      setInquiryError(err instanceof Error ? err.message : 'Unable to save note.');
    } finally {
      setSubmittingInquiry(false);
    }
  };

  const incoming = activeNode
    ? visibleEdges.filter((e) => e.target === activeNode.id)
    : [];
  const outgoing = activeNode
    ? visibleEdges.filter((e) => e.source === activeNode.id)
    : [];
  const activeInquiries = activeNode ? inquiries[activeNode.id] || [] : [];

  return (
    <section
      id="evidence-graph-section"
      className="py-12 sm:py-16 border-b border-[var(--border-hairline)] space-y-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
            04. Interactive Evidence Wall &amp; Temporal Reconstruction
          </div>
          <h2 className="font-display text-3xl sm:text-4xl text-[var(--text-ink)] font-medium">
            Relationships, provenance, and explicit knowledge gaps
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <div
            className="flex items-center p-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)]"
            role="group"
            aria-label="Access layer selector"
          >
            <button
              type="button"
              onClick={() => setAccessLayer('PUBLIC')}
              className={`px-2.5 py-1 rounded text-[11px] transition cursor-pointer ${
                accessLayer === 'PUBLIC'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-ink)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
              }`}
            >
              Public (N3)
            </button>
            <button
              type="button"
              onClick={() => setAccessLayer('RESTRICTED')}
              className={`px-2.5 py-1 rounded text-[11px] transition cursor-pointer ${
                accessLayer === 'RESTRICTED'
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-ink)] font-medium'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
              }`}
            >
              Project (N2)
            </button>
          </div>

          <select
            value={layout}
            onChange={(e) => setLayout(e.target.value as SpatialLayout)}
            aria-label="Spatial layout mode"
            className="px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[11px] text-[var(--text-ink)]"
          >
            <option value="WALL">Layout: Evidence Wall</option>
            <option value="RADIAL">Layout: Radial Focus</option>
            <option value="DIRECTED">Layout: Directed Graph</option>
            <option value="TIMELINE">Layout: Chronological</option>
            <option value="MATRIX">Layout: Matrix Table</option>
          </select>

          <select
            value={reconMode}
            onChange={(e) => setReconMode(e.target.value as ReconstructionMode)}
            aria-label="Reconstruction mode"
            className="px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[11px] text-[var(--text-ink)]"
          >
            <option value="ALL">Mode: Full Chronology</option>
            <option value="IDEA_TO_PRODUCT">Mode: Idea-to-Product Trail</option>
            <option value="CLAIM_RECON">Mode: Claim Reconstruction</option>
          </select>

          <button
            type="button"
            onClick={() => setInspectorCollapsed((v) => !v)}
            className="px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[11px] text-[var(--text-ink)] hover:border-[var(--accent-primary)] transition cursor-pointer whitespace-nowrap"
          >
            {inspectorCollapsed ? 'Show Inspector' : 'Expand Canvas'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <aside className="lg:col-span-2 p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex flex-col justify-between gap-4 font-mono text-[11px]">
          <div className="space-y-3">
            <div className="text-[10px] uppercase tracking-wider text-[var(--accent-primary)]">
              Epistemic Filter
            </div>
            <div className="space-y-1">
              {EPISTEMIC_FILTERS.map((ep) => {
                const active = epistemicFilter === ep;
                return (
                  <button
                    key={ep}
                    type="button"
                    onClick={() => setEpistemicFilter(ep)}
                    className={`w-full text-left px-2.5 py-1.5 rounded text-[10px] transition cursor-pointer ${
                      active
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-ink)] border border-[var(--accent-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
                    }`}
                  >
                    {ep === 'ALL' ? 'All States' : ep}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--border-hairline)] text-[10px] text-[var(--text-muted)] space-y-1 tabular-nums">
            <div>
              Nodes: {visibleNodes.length} · Edges: {visibleEdges.length}
            </div>
            <div className="leading-relaxed">
              Dashed lines denote candidate or unverified links. Gaps remain explicit.
            </div>
          </div>
        </aside>

        <div
          className={`${
            inspectorCollapsed ? 'lg:col-span-10' : 'lg:col-span-7'
          } rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] overflow-hidden flex flex-col min-h-[480px]`}
        >
          {layout === 'MATRIX' ? (
            <div className="p-4 overflow-auto flex-1">
              <table className="w-full text-left border-collapse font-mono text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] text-[var(--accent-primary)]">
                    <th className="py-2.5 px-2">ID</th>
                    <th className="py-2.5 px-2">Node</th>
                    <th className="py-2.5 px-2">Family</th>
                    <th className="py-2.5 px-2">Epistemic</th>
                    <th className="py-2.5 px-2">Validation</th>
                    <th className="py-2.5 px-2">Event Date</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleNodes.map((n) => (
                    <tr
                      key={n.id}
                      onClick={() => setSelectedNodeId(n.id)}
                      className={`border-b border-[var(--border-hairline)] cursor-pointer transition-colors ${
                        activeNode?.id === n.id
                          ? 'bg-[var(--bg-surface)]'
                          : 'hover:bg-[var(--bg-surface)]'
                      }`}
                    >
                      <td className="py-2.5 px-2 text-[var(--text-muted)]">{n.id}</td>
                      <td className="py-2.5 px-2 font-sans font-medium text-[var(--text-ink)]">
                        {n.label}
                      </td>
                      <td className="py-2.5 px-2 text-[var(--text-secondary)]">{n.family}</td>
                      <td
                        className="py-2.5 px-2"
                        style={{ color: getEpistemicColor(n.epistemic) }}
                      >
                        {n.epistemic}
                      </td>
                      <td className="py-2.5 px-2 text-[var(--text-secondary)]">{n.validation}</td>
                      <td className="py-2.5 px-2 text-[var(--text-muted)]">{n.eventTime}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <svg
              viewBox="0 0 920 520"
              className="w-full h-full min-h-[480px] select-none"
              role="img"
              aria-label="Interactive SFI evidence relationship graph"
            >
              <g stroke="var(--border-hairline)" strokeWidth="1" opacity="0.45">
                <path d="M0 104H920M0 208H920M0 312H920M0 416H920M184 0V520M368 0V520M552 0V520M736 0V520" />
              </g>

              {visibleEdges.map((edge, idx) => {
                const p1 = coords[edge.source];
                const p2 = coords[edge.target];
                if (!p1 || !p2) return null;
                const isConnected =
                  activeNode &&
                  (edge.source === activeNode.id || edge.target === activeNode.id);
                const strokeColor =
                  edge.type === 'CONTRADICTS'
                    ? 'var(--accent-friction)'
                    : edge.verified
                      ? 'var(--accent-primary)'
                      : 'var(--text-muted)';
                const dash =
                  edge.style === 'dashed'
                    ? '6 5'
                    : edge.style === 'dotted'
                      ? '2 4'
                      : undefined;
                const mx = (p1.x + p2.x) / 2;
                const my = (p1.y + p2.y) / 2 - 7;

                return (
                  <g
                    key={`${edge.source}-${edge.target}-${idx}`}
                    opacity={isConnected ? 0.95 : 0.28}
                  >
                    <line
                      x1={p1.x}
                      y1={p1.y}
                      x2={p2.x}
                      y2={p2.y}
                      stroke={strokeColor}
                      strokeWidth={isConnected ? 2 : 1.2}
                      strokeDasharray={dash}
                    />
                    {isConnected && (
                      <text
                        x={mx}
                        y={my}
                        fill={strokeColor}
                        fontFamily="JetBrains Mono, monospace"
                        fontSize="8.5"
                        textAnchor="middle"
                      >
                        {edge.type}
                      </text>
                    )}
                  </g>
                );
              })}

              {visibleNodes.map((n) => {
                const pt = coords[n.id];
                if (!pt) return null;
                const isSel = activeNode?.id === n.id;
                const accent = getEpistemicColor(n.epistemic);
                const isUncertain =
                  n.epistemic === 'HYPOTHESIZED' ||
                  n.epistemic === 'SIMULATED' ||
                  n.epistemic === 'UNKNOWN';

                return (
                  <g
                    key={n.id}
                    transform={`translate(${pt.x}, ${pt.y})`}
                    onClick={() => setSelectedNodeId(n.id)}
                    className="cursor-pointer"
                  >
                    {isSel && (
                      <circle
                        r="29"
                        fill="none"
                        stroke={accent}
                        strokeOpacity="0.35"
                        strokeWidth="1.5"
                      />
                    )}

                    {n.shape === 'hex' && (
                      <polygon
                        points="0,-21 18,-10 18,10 0,21 -18,10 -18,-10"
                        fill="var(--bg-elevated)"
                        stroke={accent}
                        strokeWidth={isSel ? 2.5 : 1.5}
                        strokeDasharray={isUncertain ? '4 3' : undefined}
                      />
                    )}
                    {n.shape === 'triangle' && (
                      <polygon
                        points="0,-21 20,15 -20,15"
                        fill="var(--bg-elevated)"
                        stroke={accent}
                        strokeWidth={isSel ? 2.5 : 1.5}
                        strokeDasharray={isUncertain ? '4 3' : undefined}
                      />
                    )}
                    {n.shape === 'circle' && (
                      <circle
                        r="18"
                        fill="var(--bg-elevated)"
                        stroke={accent}
                        strokeWidth={isSel ? 2.5 : 1.5}
                        strokeDasharray={isUncertain ? '4 3' : undefined}
                      />
                    )}
                    {n.shape === 'container' && (
                      <rect
                        x="-23"
                        y="-16"
                        width="46"
                        height="32"
                        rx="7"
                        fill="var(--bg-elevated)"
                        stroke={accent}
                        strokeWidth={isSel ? 2.5 : 1.5}
                        strokeDasharray={isUncertain ? '4 3' : undefined}
                      />
                    )}
                    {n.shape === 'rect' && (
                      <rect
                        x="-21"
                        y="-14"
                        width="42"
                        height="28"
                        rx="3"
                        fill="var(--bg-elevated)"
                        stroke={accent}
                        strokeWidth={isSel ? 2.5 : 1.5}
                        strokeDasharray={isUncertain ? '4 3' : undefined}
                      />
                    )}

                    <text
                      y="33"
                      fill="var(--text-ink)"
                      fontFamily="Plus Jakarta Sans, sans-serif"
                      fontSize="11"
                      fontWeight={isSel ? '600' : '500'}
                      textAnchor="middle"
                    >
                      {n.label}
                    </text>
                    <text
                      y="46"
                      fill={accent}
                      fontFamily="JetBrains Mono, monospace"
                      fontSize="8.5"
                      textAnchor="middle"
                    >
                      {n.epistemic}
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
        </div>

        {!inspectorCollapsed && (
          <aside className="lg:col-span-3 p-5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex flex-col justify-between gap-4">
            {activeNode ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between font-mono text-[10px] text-[var(--text-muted)]">
                  <span>{activeNode.id}</span>
                  <span>{activeNode.family}</span>
                </div>
                <h3 className="font-display text-2xl text-[var(--text-ink)] font-medium leading-snug">
                  {activeNode.label}
                </h3>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                  {activeNode.summary}
                </p>

                <div className="grid grid-cols-2 gap-2 font-mono text-[10px]">
                  <div className="p-2 rounded bg-[var(--bg-elevated)] border border-[var(--border-hairline)]">
                    <span className="block text-[9px] text-[var(--text-muted)]">Epistemic</span>
                    <span style={{ color: getEpistemicColor(activeNode.epistemic) }}>
                      {activeNode.epistemic}
                    </span>
                  </div>
                  <div className="p-2 rounded bg-[var(--bg-elevated)] border border-[var(--border-hairline)]">
                    <span className="block text-[9px] text-[var(--text-muted)]">Validation</span>
                    <span className="text-[var(--accent-verified)]">
                      {activeNode.validation}
                    </span>
                  </div>
                </div>

                {/* Linked Media Previews (Photos, Videos, Talks) */}
                {nodeMedia.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <div className="font-mono text-[9px] uppercase text-[var(--accent-primary)]">
                      Linked Field Media ({nodeMedia.length})
                    </div>
                    {nodeMedia.map((med) => (
                      <div
                        key={med.id}
                        className="p-2 rounded bg-[var(--bg-elevated)] border border-[var(--border-hairline)] space-y-1.5"
                      >
                        {med.kind === 'photo' && (
                          <img
                            src={med.url}
                            alt={med.title}
                            className="w-full h-24 object-cover rounded"
                          />
                        )}
                        {med.kind === 'video' && (
                          <video controls src={med.url} className="w-full h-24 rounded bg-black" />
                        )}
                        {med.kind === 'talk' && (
                          <audio controls src={med.url} className="w-full" />
                        )}
                        <div className="text-[11px] font-medium text-[var(--text-ink)]">
                          {med.title}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="p-3 rounded bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-xs text-[var(--text-secondary)]">
                  <div className="font-mono text-[9px] uppercase text-[var(--text-muted)] mb-1">
                    Explicit Boundary
                  </div>
                  {activeNode.limitation}
                </div>

                <div className="font-mono text-[10px] space-y-1">
                  <div className="text-[var(--text-muted)] uppercase text-[9px]">
                    Connected Edges ({incoming.length + outgoing.length})
                  </div>
                  {outgoing.map((e, i) => (
                    <div key={`out-${i}`} className="text-[var(--accent-primary)] truncate">
                      → {e.type}: {e.target}
                    </div>
                  ))}
                  {incoming.map((e, i) => (
                    <div key={`in-${i}`} className="text-[var(--accent-secondary)] truncate">
                      ← {e.type}: {e.source}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-xs text-[var(--text-muted)]">
                No node matches the active filter.
              </div>
            )}

            <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-primary)]">
                Public Inquiry Note
              </div>
              {inquiryError && (
                <div className="text-[11px] text-[var(--accent-friction)]">{inquiryError}</div>
              )}
              <form onSubmit={handleInquirySubmit} className="space-y-2">
                <input
                  type="text"
                  required
                  maxLength={220}
                  value={inquiryInput}
                  onChange={(e) => setInquiryInput(e.target.value)}
                  placeholder="Ask or annotate this node..."
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-xs text-[var(--text-ink)] focus:outline-none focus:border-[var(--accent-primary)]"
                />
                <button
                  type="submit"
                  disabled={submittingInquiry || !activeNode}
                  className="w-full py-2 rounded-lg text-xs font-medium transition cursor-pointer disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-primary-ink)',
                  }}
                >
                  {submittingInquiry ? 'Saving...' : 'Append Trace Note'}
                </button>
              </form>

              <div className="space-y-1.5 max-h-28 overflow-y-auto">
                {activeInquiries.length === 0 ? (
                  <div className="font-mono text-[10px] text-[var(--text-muted)]">
                    No public inquiries recorded yet.
                  </div>
                ) : (
                  activeInquiries.map((inq) => (
                    <div
                      key={inq.id}
                      className="p-2 rounded bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[11px] text-[var(--text-secondary)]"
                    >
                      <div className="font-mono text-[9px] text-[var(--text-muted)] tabular-nums">
                        {inq.createdAt}
                      </div>
                      <div className="mt-0.5">{inq.text}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </aside>
        )}
      </div>
    </section>
  );
};

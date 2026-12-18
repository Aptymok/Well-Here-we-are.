import type { EditorialTopic } from './lib/editorial';

export type TemporalEra = 'dawn' | 'day' | 'dusk' | 'night';

export type TypographyStyleMood = 'monograph' | 'gazette' | 'salon' | 'notebook';
export type LayoutPatternMood = 'asymmetric' | 'broadsheet' | 'gallery';

export interface GenerativeCulturalTheme {
  era: TemporalEra;
  eraLabel: string;
  typographyMood: TypographyStyleMood;
  typographyLabel: string;
  layoutPattern: LayoutPatternMood;
  layoutLabel: string;
  culturalNote: string;
  headlineTracking: string;
  headlineStyle: 'normal' | 'italic';
  bodyLeading: string;
  harmonicSeed: number;
}

export type EpistemicState =
  | 'OBSERVED'
  | 'DECLARED'
  | 'DERIVED'
  | 'HYPOTHESIZED'
  | 'SIMULATED'
  | 'UNKNOWN';

export type ValidationState =
  | 'SUPPORTED'
  | 'PARTIALLY SUPPORTED'
  | 'UNREVIEWED'
  | 'CONTRADICTED';

export type AccessLayer = 'PUBLIC' | 'RESTRICTED';

export type SpatialLayout = 'WALL' | 'RADIAL' | 'DIRECTED' | 'TIMELINE' | 'MATRIX';

export type ReconstructionMode =
  | 'ALL'
  | 'PROJECT_EVOLUTION'
  | 'CROSS_PROJECT'
  | 'CLAIM_RECON'
  | 'IDEA_TO_PRODUCT';

export interface HeroEvidenceItem {
  id: string;
  type: string;
  title: string;
  copy: string;
  origin: string;
  epistemic: EpistemicState;
  validation: ValidationState;
  times: string;
  pinX: number;
  pinY: number;
  shape: 'diamond' | 'square' | 'triangle' | 'circle';
  boroughZone: string;
  relations: Array<{
    dir: 'IN' | 'OUT';
    type: string;
    target: string;
  }>;
}

export interface ArticleDispatch {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  category:
    | EditorialTopic
    | 'Civic & Transit'
    | 'Cultural Institutions'
    | 'Housing & Urban Form'
    | 'Founder Chronicles'
    | 'Methodology';
  author: string;
  publishedAt: string;
  readTimeMinutes: number;
  seoTitle: string;
  seoDescription: string;
  keywords: string[];
  epistemic: EpistemicState;
  manhattanDistrict: string;
  excerpt: string;
  pullQuote: string;
  bodyParagraphs: string[];
  marginNotes: Array<{
    ref: string;
    text: string;
  }>;
  linkedNodeIds?: string[];
  attachedMediaIds?: string[];
}

export interface GroundedSource {
  title: string;
  uri: string;
}

export interface MediaArtifact {
  id: string;
  kind: 'photo' | 'video' | 'talk' | 'document';
  title: string;
  caption: string;
  mimeType: string;
  url: string;
  uploadedAt: string;
  location: string;
  epistemic: EpistemicState;
  linkedNodeIds: string[];
  linkedJourneyIds: string[];
  archivedAt?: string;
}

export interface JourneyLogEntry {
  id: string;
  date: string;
  timestamp: string;
  phase: string;
  location: string;
  boroughZone: string;
  coordinatesLabel: string;
  encounteredOrg: string;
  energyMood: 'reflective' | 'pressured' | 'exploratory' | 'anchored';
  rawNote: string;
  epistemic: EpistemicState;
  systemicTheme: string;
  manhattanRealWorldSignals: string[];
  aiInsight: string;
  actionableNextMoves: string[];
  nextStep: string;
  manhattanConnection: string;
  groundedSources: GroundedSource[];
  attachedMediaIds: string[];
  linkedNodeIds: string[];
  culturalFormMood: 'origin' | 'transit' | 'threshold' | 'immersion';
  archivedAt?: string;
  publicExcerpt?: string;
  publishedAt?: string;
}

export interface OrganizationInvestigation {
  id: string;
  organization: string;
  district: string;
  sector: string;
  headline: string;
  summary: string;
  observedFacts: string[];
  systemicFrictionPoints: string[];
  sfiValueAdd: string[];
  hypothesizedDynamics: string[];
  knownGaps: string[];
  epistemic: EpistemicState;
  validation: ValidationState;
  updatedAt: string;
  sources: GroundedSource[];
  coordinates: { x: number; y: number };
}

export interface GraphNode {
  id: string;
  label: string;
  family:
    | 'Founder Note'
    | 'Experiment'
    | 'Project'
    | 'Publication'
    | 'Method'
    | 'Observation'
    | 'Contradiction'
    | 'Missing Evidence';
  shape: 'rect' | 'container' | 'hex' | 'triangle' | 'circle';
  epistemic: EpistemicState;
  validation: ValidationState;
  section: string;
  project: string;
  access: AccessLayer;
  eventTime: string;
  createdTime: string;
  x: number;
  y: number;
  summary: string;
  limitation: string;
  attachedMediaIds?: string[];
  archivedAt?: string;
}

export interface GraphEdge {
  source: string;
  target: string;
  type: string;
  verified: boolean;
  style: 'solid' | 'dashed' | 'dotted';
  note: string;
  archivedAt?: string;
}

export interface NodeInquiry {
  id: string;
  text: string;
  createdAt: string;
}

export interface ArticleRevision {
  id: string;
  articleId: string;
  savedAt: string;
  action: 'UPDATED' | 'UNPUBLISHED';
  snapshot: ArticleDispatch;
}

export interface FounderProject {
  id: string;
  title: string;
  nextAction: string;
  description?: string;
  status?: 'ACTIVE' | 'PAUSED' | 'COMPLETED';
  mediaIds?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface FounderWorkflow {
  noteId: string;
  projectId: string;
  title: string;
  body: string;
  updatedAt: string;
}

export interface ArticleDraft {
  id:string; title:string; subtitle:string; category:EditorialTopic; bodyText:string;
  attachedMediaIds:string[]; linkedNodeIds:string[]; updatedAt:string;
}
export interface EditorialSettings { defaultTopic:EditorialTopic }
export interface McpAuditEntry {
  id:string; at:string; tool:string; state:'STARTED'|'RETURNED'|'REJECTED'|'UNKNOWN'; endedAt?:string;
}
export interface JournalStoreState {
  mcpAudit?: McpAuditEntry[];
  articleDrafts?: ArticleDraft[];
  editorialSettings?: EditorialSettings;
  founderProjects?: FounderProject[];
  founderWorkflows?: FounderWorkflow[];
  articles: ArticleDispatch[];
  articleRevisions: ArticleRevision[];
  journeyLogs: JourneyLogEntry[];
  investigations: OrganizationInvestigation[];
  mediaArtifacts: MediaArtifact[];
  graphNodes: GraphNode[];
  graphEdges: GraphEdge[];
  inquiries: Record<string, NodeInquiry[]>;
}

// Private founder command records: local declared decisions, not SFI canonical objects.
export type ActionStatus = 'OPEN' | 'BLOCKED' | 'DONE' | 'DROPPED';
export interface CommandAction {
  id: string; title: string; projectId?: string; due?: string; status: ActionStatus;
  blockedReason?: string; createdAt: string; updatedAt: string; closedAt?: string;
}
export interface CommandDecision {
  id: string; title: string; rationale: string; actionId?: string; decidedAt: string; createdAt: string;
}
export const RETURN_MATCHES = ['PENDING', 'CONFIRMED', 'PARTIAL', 'CONTRADICTED'] as const;
export type ReturnMatch = typeof RETURN_MATCHES[number];
export interface CommandReturn {
  id: string; subject: { kind: 'action' | 'decision'; id: string };
  expected: string; observed: string; match: ReturnMatch; recordedAt: string;
  // A founder's record of a contrast; never a canonical SFI RETURN.
  epistemic: 'DECLARED';
  supersedes?: string;
}
export const SFI_READ_TOOLS = [
  'get_institution', 'get_epistemic_contract', 'get_public_world_state',
  'search_concepts', 'search_methods', 'search_instruments', 'get_public_research',
] as const;
export type SfiReadTool = typeof SFI_READ_TOOLS[number];
export type OperationStatus = 'RUNNING' | 'DONE' | 'FAILED' | 'BLOCKED' | 'INTERRUPTED';
export interface CommandOperation {
  id: string; tool: SfiReadTool; purpose: string; args: { q?: string; limit?: number; type?: string };
  actor: 'founder'; status: OperationStatus; createdAt: string; endedAt?: string;
  result?: { summary: string; httpStatus?: number; payload?: unknown; truncated: boolean; availability: 'AVAILABLE' | 'UNAVAILABLE' | 'UNKNOWN' };
}
export interface CommandState {
  actions: CommandAction[]; decisions: CommandDecision[]; returns: CommandReturn[]; operations: CommandOperation[];
}
export interface ObserverSnapshot {
  status: 'NOT_CONFIGURED' | 'AVAILABLE' | 'DEGRADED' | 'BLOCKED' | 'UNAVAILABLE';
  retrievedAt: string; generatedAt?: string; source: string; summary: string;
  agents: { id: string; name: string; status: string; layer: string; lastExecutedAt: string | null }[];
  events: { eventId: string; eventName: string; epistemicClass: string; occurredAt: string | null; sourceId: string | null }[];
  warnings: string[];
}


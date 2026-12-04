import type { HeroEvidenceItem, JournalStoreState } from '../types.ts';

import type { JournalStoreState } from '../types.ts';

export const INITIAL_STORE_STATE: JournalStoreState = {
  articles: [],
  articleRevisions: [],
  journeyLogs: [],
  investigations: [],
  mediaArtifacts: [],
  graphNodes: [],
  graphEdges: [],
  inquiries: {},
};

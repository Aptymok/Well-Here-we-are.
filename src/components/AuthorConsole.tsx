import React, { useState } from 'react';
import { EDITORIAL_TOPICS, DEFAULT_TOPIC, editorialTopic, type EditorialTopic } from '../lib/editorial';
import { AgentStudio } from './AgentStudio';
import { ResearchExchange } from './ResearchExchange';
import { FounderDesk } from './FounderDesk';
import { ProjectDesk } from './ProjectDesk';
import { CommandCenter } from './CommandCenter';
import { PHASES } from '../lib/manhattanRhythm';
import type { GenerativeCulturalTheme } from '../types';
import { Compass, Activity, Network, Bot, BookOpen, History, ArrowUpRight, NotebookPen, FolderOpen } from 'lucide-react';
import {
  FileText,
  Film,
  Image as ImageIcon,
  Link2,
  Mic,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AccessLayer,
  ArticleDispatch,
  EpistemicState,
  GraphEdge,
  GraphNode,
  JournalStoreState,
  JourneyLogEntry,
  MediaArtifact,
  ValidationState,
} from '../types';

interface AuthorConsoleProps {
  store: JournalStoreState;
  theme: GenerativeCulturalTheme;
  onExitConsole: () => void;
  onRefreshState: (next: JournalStoreState) => void;
}

type ConsoleTab = 'research' | 'agents' | 'command' | 'projects' | 'founder' | 'dispatches' | 'media' | 'nodes' | 'journey' | 'revisions' | 'audit';

const CATEGORIES = EDITORIAL_TOPICS;

const NODE_FAMILIES: GraphNode['family'][] = [
  'Founder Note',
  'Observation',
  'Experiment',
  'Project',
  'Method',
  'Publication',
  'Contradiction',
  'Missing Evidence',
];

const NODE_SHAPES: GraphNode['shape'][] = ['circle', 'rect', 'hex', 'triangle', 'container'];
const EPISTEMIC_STATES: EpistemicState[] = [
  'OBSERVED',
  'DECLARED',
  'DERIVED',
  'HYPOTHESIZED',
  'SIMULATED',
  'UNKNOWN',
];
const VALIDATION_STATES: ValidationState[] = [
  'SUPPORTED',
  'PARTIALLY SUPPORTED',
  'UNREVIEWED',
  'CONTRADICTED',
];

const EDGE_TYPES = [
  'ORIGINATES_FROM',
  'SUPPORTS',
  'REFERENCES',
  'INFORMS',
  'PRODUCES',
  'DEPENDS_ON',
  'TESTS',
  'CONTRADICTS',
];

export const AuthorConsole: React.FC<AuthorConsoleProps> = ({
  store,
  theme,
  onExitConsole,
  onRefreshState,
}) => {
  const [tab, setTab] = useState<ConsoleTab>('command');
  const [initialNoteId,setInitialNoteId]=useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Dispatch Editor State
  const [editingDraftId,setEditingDraftId]=useState<string|null>(null);
  const [editingArticleId, setEditingArticleId] = useState<string | null>(null);
  const [artTitle, setArtTitle] = useState('');
  const [artSubtitle, setArtSubtitle] = useState('');
  const [artCategory, setArtCategory] =
    useState<EditorialTopic>(store.editorialSettings?.defaultTopic??DEFAULT_TOPIC);
  const [artDistrict, setArtDistrict] = useState('');
  const [artBody, setArtBody] = useState('');
  const [artLinkedNodes, setArtLinkedNodes] = useState<string[]>([]);
  const [artMediaIds, setArtMediaIds] = useState<string[]>([]);
  const [seoOptimizing, setSeoOptimizing] = useState(false);
  const [seoPreview, setSeoPreview] = useState<{
    seoTitle: string;
    seoDescription: string;
    keywords: string[];
    pullQuote: string;
    broadAudienceSummary: string;
  } | null>(null);

  // Media Upload State
  const [mediaKind, setMediaKind] = useState<MediaArtifact['kind']>('photo');
  const [mediaTitle, setMediaTitle] = useState('');
  const [mediaCaption, setMediaCaption] = useState('');
  const [mediaLocation, setMediaLocation] = useState('');
  const [mediaLinkedNodes, setMediaLinkedNodes] = useState<string[]>([]);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  // Node Editor State
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [nodeLabel, setNodeLabel] = useState('');
  const [nodeFamily, setNodeFamily] = useState<GraphNode['family']>('Observation');
  const [nodeShape, setNodeShape] = useState<GraphNode['shape']>('circle');
  const [nodeEpistemic, setNodeEpistemic] = useState<EpistemicState>('DECLARED');
  const [nodeValidation, setNodeValidation] = useState<ValidationState>('UNREVIEWED');
  const [nodeProject, setNodeProject] = useState('MANHATTAN CHRONICLE');
  const [nodeAccess, setNodeAccess] = useState<AccessLayer>('RESTRICTED');
  const [nodeSummary, setNodeSummary] = useState('');
  const [nodeLimitation, setNodeLimitation] = useState('');

  // Edge Linker State
  const [edgeSource, setEdgeSource] = useState(store.graphNodes[0]?.id || '');
  const [edgeTarget, setEdgeTarget] = useState(store.graphNodes[1]?.id || '');
  const [edgeType, setEdgeType] = useState(EDGE_TYPES[0]);
  const [edgeVerified, setEdgeVerified] = useState(false);
  const [edgeNote, setEdgeNote] = useState('');

  // Journey Quick Logger in Console
  const [jDate, setJDate] = useState(new Date().toISOString().slice(0, 10));
  const [jLocation, setJLocation] = useState('');
  const [jOrg, setJOrg] = useState('');
  const [jNote, setJNote] = useState('');
  const [jMediaIds, setJMediaIds] = useState<string[]>([]);
  const [jNodeIds, setJNodeIds] = useState<string[]>([]);
  const [jSubmitting, setJSubmitting] = useState(false);

  const reloadServerState = async () => {
    const res = await fetch('/api/state');
    if (res.ok) {
      const next = (await res.json()) as JournalStoreState;
      onRefreshState(next);
    }
  };

  const clearAlerts = () => {
    setStatusMsg(null);
    setErrorMsg(null);
  };

  // --- DISPATCH HANDLERS ---
  const loadArticleForEdit = (art: ArticleDispatch) => {
    clearAlerts();
    setEditingDraftId(null);
    setEditingArticleId(art.id);
    setArtTitle(art.title);
    setArtSubtitle(art.subtitle);
    setArtCategory(editorialTopic(art.category));
    setArtDistrict(art.manhattanDistrict);
    setArtBody(art.bodyParagraphs.join('\n\n'));
    setArtLinkedNodes(art.linkedNodeIds || []);
    setArtMediaIds(art.attachedMediaIds || []);
    setSeoPreview(null);
  };

  const resetArticleForm = () => {
    setEditingDraftId(null);
    setEditingArticleId(null);
    setArtCategory(store.editorialSettings?.defaultTopic??DEFAULT_TOPIC);
    setArtTitle('');
    setArtSubtitle('');
    setArtDistrict('');
    setArtBody('');
    setArtLinkedNodes([]);
    setArtMediaIds([]);
    setSeoPreview(null);
  };

  const savePrivateDraft=async()=>{
    clearAlerts();
    try{
      const response=await fetch('/api/editorial/drafts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:editingDraftId??undefined,title:artTitle,subtitle:artSubtitle,category:artCategory,bodyText:artBody,linkedNodeIds:artLinkedNodes,attachedMediaIds:artMediaIds})});
      const data=await response.json();if(!response.ok)throw Error(data.error||'Draft not saved');
      setEditingDraftId(data.draft.id);await reloadServerState();setStatusMsg('Private draft saved. Nothing has been published.');
    }catch(e){setErrorMsg(e instanceof Error?e.message:'Draft could not be saved');}
  };
  const saveDefaultTopic=async(topic:EditorialTopic)=>{
    clearAlerts();try{const res=await fetch('/api/editorial/settings',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({defaultTopic:topic})});if(!res.ok)throw Error('Preference not saved');await reloadServerState();setStatusMsg('Default editorial topic saved.');}catch(e){setErrorMsg(e instanceof Error?e.message:'Preference not saved');}
  };
  const handleSeoOptimize = async () => {
    clearAlerts();
    setSeoOptimizing(true);
    try {
      const res = await fetch('/api/seo-optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: artTitle,
          draftBody: artBody,
          manhattanDistrict: artDistrict,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'SEO optimization failed.');
      setSeoPreview(data);
      setStatusMsg('Search metadata refined for broad audiences.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to optimize.');
    } finally {
      setSeoOptimizing(false);
    }
  };

  const handleSaveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    if(!window.confirm('Publish this exact text and its selected media to the public Dispatches?'))return;
    try {
      const endpoint = editingArticleId
        ? `/api/articles/${encodeURIComponent(editingArticleId)}`
        : '/api/articles';
      const method = editingArticleId ? 'PUT' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: artTitle,
          subtitle: artSubtitle,
          category: artCategory,
          manhattanDistrict: artDistrict,
          bodyText: artBody,
          seoTitle: seoPreview?.seoTitle,
          seoDescription: seoPreview?.seoDescription,
          keywords: seoPreview?.keywords,
          pullQuote: seoPreview?.pullQuote,
          excerpt: seoPreview?.broadAudienceSummary,
          linkedNodeIds: artLinkedNodes,
          attachedMediaIds: artMediaIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save article.');
      await reloadServerState();
      setStatusMsg(editingArticleId ? 'Dispatch updated.' : 'New dispatch published.');
      resetArticleForm();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save dispatch.');
    }
  };

  const handleRestoreRevision = async (articleId: string, revisionId: string) => {
    clearAlerts();
    try {
      const res = await fetch(`/api/articles/${encodeURIComponent(articleId)}/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revisionId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to restore this revision.');
      await reloadServerState();
      setStatusMsg('Previous article version restored. The version it replaced was retained in the history.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to restore this revision.');
    }
  };

  const handleDeleteArticle = async (id: string) => {
    clearAlerts();
    const res = await fetch(`/api/articles/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) {
      await reloadServerState();
      setStatusMsg('Dispatch unpublished. Its complete previous version remains in Revision History.');
    }
  };

  // --- MEDIA UPLOAD HANDLERS ---
  const handleUploadMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    if (!mediaFile) {
      setErrorMsg('Select a photo, video, audio talk, or PDF file to upload.');
      return;
    }
    setUploadingMedia(true);
    try {
      const buf = await mediaFile.arrayBuffer();
      const res = await fetch('/api/media', {
        method: 'POST',
        headers: {
          'Content-Type': mediaFile.type || 'application/octet-stream',
          'X-Media-Title': encodeURIComponent(mediaTitle || mediaFile.name),
          'X-Media-Caption': encodeURIComponent(mediaCaption),
          'X-Media-Location': encodeURIComponent(mediaLocation),
          'X-Media-Kind': mediaKind,
          'X-Linked-Nodes': mediaLinkedNodes.join(','),
        },
        body: buf,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed.');
      await reloadServerState();
      setMediaTitle('');
      setMediaCaption('');
      setMediaLinkedNodes([]);
      setMediaFile(null);
      setStatusMsg(`Uploaded "${data.artifact.title}" to the Evidence Vault.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upload file.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleDeleteMedia = async (id: string) => {
    clearAlerts();
    const res = await fetch(`/api/media/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) {
      await reloadServerState();
      setStatusMsg('Original artifact archived and retained.');
    }
  };

  const handleRestoreMedia = async (id: string) => {
    clearAlerts();
    const res = await fetch(`/api/media/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ archived: false }),
    });
    if (res.ok) {
      await reloadServerState();
      setStatusMsg('Original artifact restored to the active media vault. It is not automatically republished.');
    }
  };

  const handleToggleMediaNode = async (artifact: MediaArtifact, nodeId: string) => {
    const exists = artifact.linkedNodeIds.includes(nodeId);
    const nextNodes = exists
      ? artifact.linkedNodeIds.filter((id) => id !== nodeId)
      : [...artifact.linkedNodeIds, nodeId];
    const res = await fetch(`/api/media/${encodeURIComponent(artifact.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ linkedNodeIds: nextNodes }),
    });
    if (res.ok) {
      await reloadServerState();
    }
  };

  // --- NODE & EDGE HANDLERS ---
  const loadNodeForEdit = (node: GraphNode) => {
    clearAlerts();
    setEditingNodeId(node.id);
    setNodeLabel(node.label);
    setNodeFamily(node.family);
    setNodeShape(node.shape);
    setNodeEpistemic(node.epistemic);
    setNodeValidation(node.validation);
    setNodeProject(node.project);
    setNodeAccess(node.access);
    setNodeSummary(node.summary);
    setNodeLimitation(node.limitation);
  };

  const resetNodeForm = () => {
    setEditingNodeId(null);
    setNodeLabel('');
    setNodeSummary('');
    setNodeLimitation('');
  };

  const handleSaveNode = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    try {
      const endpoint = editingNodeId
        ? `/api/nodes/${encodeURIComponent(editingNodeId)}`
        : '/api/nodes';
      const method = editingNodeId ? 'PUT' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: nodeLabel,
          family: nodeFamily,
          shape: nodeShape,
          epistemic: nodeEpistemic,
          validation: nodeValidation,
          project: nodeProject,
          access: nodeAccess,
          summary: nodeSummary,
          limitation: nodeLimitation,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save node.');
      await reloadServerState();
      setStatusMsg(editingNodeId ? 'Node updated.' : `Node ${data.node.id} added.`);
      resetNodeForm();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save node.');
    }
  };

  const handleRestoreNode = async (id: string) => {
    clearAlerts();
    const res = await fetch(`/api/nodes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ archived: false }),
    });
    if (res.ok) {
      await reloadServerState();
      setStatusMsg(`Node ${id} restored with its existing links and inquiries.`);
    }
  };

  const handleDeleteNode = async (id: string) => {
    clearAlerts();
    const res = await fetch(`/api/nodes/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) {
      await reloadServerState();
      setStatusMsg(`Node ${id} archived. Its links and inquiries remain available for restoration.`);
    }
  };

  const handleAddEdge = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    try {
      const res = await fetch('/api/edges', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: edgeSource,
          target: edgeTarget,
          type: edgeType,
          verified: edgeVerified,
          style: edgeVerified ? 'solid' : 'dashed',
          note: edgeNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to link nodes.');
      await reloadServerState();
      setEdgeNote('');
      setStatusMsg(`Linked ${edgeSource} → ${edgeTarget}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create link.');
    }
  };

  const handleDeleteEdge = async (edge: GraphEdge) => {
    clearAlerts();
    const res = await fetch('/api/edges', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: edge.source, target: edge.target, type: edge.type }),
    });
    if (res.ok) {
      await reloadServerState();
      setStatusMsg('Relationship archived and retained.');
    }
  };

  const handleRestoreEdge = async (edge: GraphEdge) => {
    clearAlerts();
    const res = await fetch('/api/edges', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source: edge.source, target: edge.target, type: edge.type, archived: false }),
    });
    if (res.ok) {
      await reloadServerState();
      setStatusMsg('Relationship restored.');
    }
  };

  // --- JOURNEY IN CONSOLE ---
  const handleSaveJourney = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    setJSubmitting(true);
    try {
      const res = await fetch('/api/journey', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: jDate,
          location: jLocation,
          encounteredOrg: jOrg,
          rawNote: jNote,
          attachedMediaIds: jMediaIds,
          linkedNodeIds: jNodeIds,
          useRealWorldGrounding: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to log journey.');
      await reloadServerState();
      setJNote('');
      setJMediaIds([]);
      setJNodeIds([]);
      setStatusMsg('Daily journey logged and analyzed against live Manhattan data.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to log journey.');
    } finally {
      setJSubmitting(false);
    }
  };

  const handleDeleteJourney = async (id: string) => {
    clearAlerts();
    const res = await fetch(`/api/journey/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (res.ok) {
      await reloadServerState();
      setStatusMsg('Private life entry archived and retained.');
    }
  };

  const handlePublishJourney = async (entry: JourneyLogEntry) => {
    const excerpt = window.prompt(
      'Write the exact excerpt that may appear in the public Life section. Private notes and AI analysis will remain hidden.',
      entry.publicExcerpt || entry.rawNote.slice(0, 1200)
    );
    if (excerpt === null) return;
    if (!excerpt.trim()) {
      setErrorMsg('A public excerpt is required.');
      return;
    }
    clearAlerts();
    const res = await fetch(`/api/journey/${encodeURIComponent(entry.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ publicExcerpt: excerpt.trim(), published: true }),
    });
    if (res.ok) {
      await reloadServerState();
      setStatusMsg('The approved excerpt is public. Private notes, AI analysis, sources and location remain private.');
    } else {
      const data = await res.json();
      setErrorMsg(data.error || 'Unable to publish the life excerpt.');
    }
  };

  const handleUnpublishJourney = async (id: string) => {
    clearAlerts();
    const res = await fetch(`/api/journey/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ published: false }),
    });
    if (res.ok) {
      await reloadServerState();
      setStatusMsg('Life excerpt unpublished. The original private entry and approved excerpt remain in the archive.');
    }
  };

  const handleRestoreJourney = async (id: string) => {
    clearAlerts();
    const res = await fetch(`/api/journey/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ archived: false }),
    });
    if (res.ok) {
      await reloadServerState();
      setStatusMsg('Private life entry restored to the active journal.');
    }
  };

  return (
    <main className="well-console well-desk max-w-[1600px] mx-auto px-4 sm:px-8 py-8 space-y-6" data-layout={theme.layoutPattern} style={{'--well-body-leading':theme.bodyLeading} as React.CSSProperties}>
      <section className="well-console-cover well-frame">
        <img key={theme.era} src={PHASES[theme.era].image} alt="" className="well-console-bg" />
        <div className="well-console-cover-content">
          <div className="well-meta">WELL / Author console · Private</div>
          <h1 style={{letterSpacing:theme.headlineTracking,fontStyle:theme.headlineStyle}}>WELL, HERE WE ARE.</h1>
          <p>The founder’s private operating desk.</p>
          <button type="button" onClick={onExitConsole} className="well-console-exit">Public reader <ArrowUpRight size={15}/></button>
        </div>
        <div className="well-meta well-console-caption">{PHASES[theme.era].caption} · Editorial artwork</div>
      </section>
      <div className="well-desk-shell"><nav className="well-artifact-grid" aria-label="Founder tools">
        {([
          {id:'command',label:'Command Center',description:'Actions, decisions & RETURN',icon:Activity,image:22,tag:'Operate'},
          {id:'projects',label:'Proyectos',description:(store.founderProjects??[]).length+' proyectos privados',icon:FolderOpen,tag:'Organizar'},
          {id:'founder',label:'Founder Desk',description:'Notas privadas y borradores',icon:NotebookPen,image:21,tag:'Create'},
          {id:'nodes',label:'Connections',description:store.graphNodes.length+' evidence nodes',icon:Network,image:23,tag:'Connect'},
          {id:'agents',label:'Agents / Manhattan',description:'Research & agent operations',icon:Bot,image:24,tag:'Observe'},
          {id:'research',label:'Research Exchange',description:'SFI · MCP · editorial candidates',icon:ArrowUpRight,tag:'Exchange'},
          {id:'dispatches',label:'Dispatches',description:store.articles.length+' published · '+(store.articleDrafts??[]).length+' private drafts',icon:BookOpen,tag:'Write'},
          {id:'media',label:'Media archive',description:store.mediaArtifacts.length+' artifacts',icon:ImageIcon,tag:'Collect'},
          {id:'journey',label:'Journey log',description:store.journeyLogs.length+' records',icon:Compass,tag:'Record'},
          {id:'audit',label:'MCP audit',description:(store.mcpAudit??[]).length+' operation receipts',icon:History,tag:'Audit'},
          {id:'revisions',label:'Revision history',description:store.articleRevisions.length+' revisions',icon:History,tag:'Trace'},
        ] as const).map(item=>{const Icon=item.icon;return <button key={item.id} type="button" aria-pressed={tab===item.id} onClick={()=>{clearAlerts();setInitialNoteId('');setTab(item.id);}} className={'well-artifact '+(tab===item.id?'active':'')+('image' in item?' illustrated':'')}>
          {'image' in item&&<img src={'/images/Designer%20('+item.image+').png'} alt="" loading="lazy"/>}
          <span className="well-artifact-top"><Icon size={21} aria-hidden="true"/><span className="well-meta">{item.tag}</span><ArrowUpRight size={16} aria-hidden="true"/></span>
          <span className="well-artifact-label">{item.label}</span><span className="well-artifact-detail">{item.description}</span>
          {tab===item.id&&<span className="well-artifact-current">Open</span>}
        </button>})}
      </nav><div className="well-desk-content">
      {tab==='research'&&<ResearchExchange onDraft={(title,body)=>{clearAlerts();resetArticleForm();setArtTitle(title);setArtBody(body);setArtCategory('Research & Methods');setArtDistrict('Manhattan');setTab('dispatches');setStatusMsg('Private research text loaded in the editor. Nothing has been published.')}}/>}

      {tab==='audit'&&<section className="space-y-3"><h2 className="font-display text-2xl">MCP operation receipts</h2><p className="text-xs text-[var(--text-muted)]">Returned means a handler supplied a response, not independent validation of the underlying action. Unknown or started operations require a read-back before retrying.</p><button type="button" onClick={reloadServerState} className="border border-[var(--border-hairline)] px-3 py-2 text-xs">Refresh</button>{(store.mcpAudit??[]).slice(0,100).map(a=><div key={a.id} className="border-b border-[var(--border-hairline)] py-2 text-sm"><strong>{a.tool}</strong> · {a.state}<div className="text-xs">{a.at}</div></div>)}</section>}
      {tab === 'agents' && <AgentStudio refresh={reloadServerState} />}
      {tab === 'command' && <CommandCenter store={store} />}
      {tab === 'founder' && <FounderDesk store={store} refresh={reloadServerState} initialNoteId={initialNoteId}/>}
      {tab === 'projects' && <ProjectDesk store={store} refresh={reloadServerState} onOpenNote={id=>{setInitialNoteId(id);setTab('founder')}} onAgents={()=>setTab('agents')} onMedia={()=>setTab('media')} onCommand={()=>setTab('command')}/>}

      {statusMsg && (
        <div className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--accent-verified)] text-xs text-[var(--accent-verified)]">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--accent-friction)] text-xs text-[var(--accent-friction)]">
          {errorMsg}
        </div>
      )}

      {/* TAB 1: DISPATCHES */}
      {tab === 'dispatches' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleSaveArticle}
            className="lg:col-span-7 p-6 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
              <h2 className="font-display text-2xl text-[var(--text-ink)]">
                {editingArticleId ? 'Edit Published Dispatch' : editingDraftId ? 'Edit Private Draft' : 'Write New Dispatch'}
              </h2>
              <button
                type="button"
                onClick={handleSeoOptimize}
                disabled={seoOptimizing || artBody.trim().length < 20}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--accent-primary)] text-xs text-[var(--accent-primary)] cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {seoOptimizing ? 'Optimizing...' : 'Optimize SEO'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Headline
                </label>
                <input
                  type="text"
                  required
                  value={artTitle}
                  onChange={(e) => setArtTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm text-[var(--text-ink)]"
                />
              </div>
              <div className="space-y-1">
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Editorial topic (not a public section)
                </label>
                <select
                  value={artCategory}
                  onChange={(e) => setArtCategory(e.target.value as EditorialTopic)}
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm text-[var(--text-ink)]"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Subtitle / Deck
                </label>
                <input
                  type="text"
                  value={artSubtitle}
                  onChange={(e) => setArtSubtitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm text-[var(--text-ink)]"
                />
              </div>
              <div className="space-y-1">
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Manhattan District
                </label>
                <input
                  type="text"
                  value={artDistrict}
                  onChange={(e) => setArtDistrict(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm text-[var(--text-ink)]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Prose (Separate paragraphs with blank lines)
              </label>
              <textarea
                required
                rows={7}
                value={artBody}
                onChange={(e) => setArtBody(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm text-[var(--text-ink)] leading-relaxed"
              />
            </div>

            <fieldset className="space-y-2">
              <legend className="font-mono text-[10px] uppercase text-[var(--text-muted)]">Select media to publish with this dispatch</legend>
              <p className="text-xs text-[var(--text-muted)]">Upload originals in Media archive first. Selected files become public only when you publish.</p>
              {store.mediaArtifacts.filter(m=>!m.archivedAt).map(m=><label key={m.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={artMediaIds.includes(m.id)} onChange={()=>setArtMediaIds(prev=>prev.includes(m.id)?prev.filter(id=>id!==m.id):[...prev,m.id])}/>{m.title}</label>)}
            </fieldset>
            {/* Link Nodes to Article */}
            <div className="space-y-1.5">
              <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Link Evidence Nodes
              </div>
              <div className="flex flex-wrap gap-2">
                {store.graphNodes.map((n) => {
                  const checked = artLinkedNodes.includes(n.id);
                  return (
                    <label
                      key={n.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setArtLinkedNodes((prev) =>
                            checked ? prev.filter((id) => id !== n.id) : [...prev, n.id]
                          )
                        }
                      />
                      <span>{n.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {seoPreview && (
              <div className="p-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs space-y-1">
                <div className="font-medium text-[var(--accent-secondary)]">
                  {seoPreview.seoTitle}
                </div>
                <div className="text-[var(--text-secondary)]">{seoPreview.seoDescription}</div>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2">
              {(editingArticleId || editingDraftId) && (
                <button
                  type="button"
                  onClick={resetArticleForm}
                  className="px-4 py-2 rounded-lg border border-[var(--border-hairline)] text-xs cursor-pointer"
                >
                  New Draft
                </button>
              )}
              {!editingArticleId&&<button type="button" disabled={!artTitle.trim()||!artBody.trim()} onClick={savePrivateDraft} className="px-4 py-2 rounded-lg border border-[var(--border-hairline)] text-xs">Save private draft</button>}
              <button
                type="submit"
                className="px-5 py-2 rounded-lg text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary-ink)',
                }}
              >
                {editingArticleId ? 'Update Dispatch' : 'Publish Dispatch'}
              </button>
            </div>
          </form>

          {/* Existing Dispatches */}
          <div className="lg:col-span-5 space-y-3">
            <label className="block text-xs">Default topic for new drafts
              <select className="block w-full border border-[var(--border-hairline)] p-2 mt-1" value={store.editorialSettings?.defaultTopic??DEFAULT_TOPIC} onChange={e=>void saveDefaultTopic(e.target.value as EditorialTopic)}>
                {CATEGORIES.map(c=><option key={c}>{c}</option>)}
              </select>
            </label>
            <h3 className="font-display text-xl">Private drafts</h3>
            {(store.articleDrafts??[]).map(d=><button key={d.id} type="button" className="block w-full text-left p-3 border border-[var(--border-hairline)]" onClick={()=>{resetArticleForm();setEditingDraftId(d.id);setArtTitle(d.title);setArtSubtitle(d.subtitle);setArtCategory(d.category);setArtBody(d.bodyText);setArtMediaIds(d.attachedMediaIds);setArtLinkedNodes(d.linkedNodeIds);}}>{d.title}<span className="block text-xs">{d.category} · Private</span></button>)}
            <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Published Dispatches
            </div>
            {store.articles.map((art) => (
              <div
                key={art.id}
                className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-start justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                    {editorialTopic(art.category)} · {art.publishedAt}
                  </div>
                  <div className="font-display text-lg text-[var(--text-ink)] font-medium">
                    {art.title}
                  </div>
                  <div className="text-xs text-[var(--text-secondary)] line-clamp-2">
                    {art.excerpt}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => loadArticleForEdit(art)}
                    className="px-2.5 py-1 rounded border border-[var(--border-hairline)] text-xs text-[var(--text-ink)] cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteArticle(art.id)}
                    aria-label={`Delete ${art.title}`}
                    className="p-1.5 rounded border border-[var(--border-hairline)] text-[var(--accent-friction)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: MEDIA EVIDENCE VAULT */}
      {tab === 'media' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleUploadMedia}
            className="lg:col-span-5 p-6 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] space-y-4"
          >
            <div className="flex items-center gap-2 pb-3 border-b border-[var(--border-hairline)]">
              <Upload className="w-4 h-4 text-[var(--accent-primary)]" />
              <h2 className="font-display text-2xl text-[var(--text-ink)]">
                Upload Photos, Videos, Talks &amp; Docs
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Evidence Type
                </label>
                <select
                  value={mediaKind}
                  onChange={(e) => setMediaKind(e.target.value as MediaArtifact['kind'])}
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-ink)]"
                >
                  <option value="photo">Photo</option>
                  <option value="video">Video</option>
                  <option value="talk">Audio Talk / Plática</option>
                  <option value="document">PDF Document</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Location Captured
                </label>
                <input
                  type="text"
                  value={mediaLocation}
                  onChange={(e) => setMediaLocation(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-ink)]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Artifact Title
              </label>
              <input
                type="text"
                required
                value={mediaTitle}
                onChange={(e) => setMediaTitle(e.target.value)}
                placeholder="e.g., Penn Station Escalator Outage Sign or Talk #04"
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm text-[var(--text-ink)]"
              />
            </div>

            <div className="space-y-1">
              <label className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Context / Caption
              </label>
              <textarea
                rows={2}
                value={mediaCaption}
                onChange={(e) => setMediaCaption(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-ink)]"
              />
            </div>

            <div className="space-y-1">
              <label className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Select File (JPG, PNG, MP4, WebM, MP3, WAV, M4A, PDF — max 3.5 MB in production; 20 MB local)
              </label>
              <input
                type="file"
                accept="image/*,video/mp4,video/webm,audio/*,application/pdf"
                onChange={(e) => setMediaFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-[var(--text-secondary)]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Link Directly to Graph Nodes
              </div>
              <div className="flex flex-wrap gap-1.5">
                {store.graphNodes.map((n) => {
                  const checked = mediaLinkedNodes.includes(n.id);
                  return (
                    <label
                      key={n.id}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[11px] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setMediaLinkedNodes((prev) =>
                            checked ? prev.filter((id) => id !== n.id) : [...prev, n.id]
                          )
                        }
                      />
                      <span>{n.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={uploadingMedia || !mediaFile}
              className="w-full py-2.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-ink)',
              }}
            >
              {uploadingMedia ? 'Uploading Evidence...' : 'Upload to Evidence Vault'}
            </button>
          </form>

          {/* Media Gallery */}
          <div className="lg:col-span-7 space-y-4">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Uploaded Field Evidence &amp; Node Bindings
            </div>
            {store.mediaArtifacts.length === 0 ? (
              <div className="p-8 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm text-[var(--text-muted)]">
                No photos, videos, or audio talks uploaded yet. Upload your first field artifact on
                the left to link it to Evidence Graph nodes.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {store.mediaArtifacts.map((med) => (
                  <div
                    key={med.id}
                    className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-3"
                  >
                    {med.kind === 'photo' && (
                      <img
                        src={med.url}
                        alt={med.title}
                        className="w-full h-44 object-cover rounded-lg"
                      />
                    )}
                    {med.kind === 'video' && (
                      <video controls src={med.url} className="w-full h-44 rounded-lg bg-black" />
                    )}
                    {med.kind === 'talk' && (
                      <div className="p-3 rounded-lg bg-[var(--bg-elevated)] space-y-2">
                        <div className="flex items-center gap-2 text-xs text-[var(--accent-primary)]">
                          <Mic className="w-3.5 h-3.5" />
                          <span>Audio Talk / Plática</span>
                        </div>
                        <audio controls src={med.url} className="w-full" />
                      </div>
                    )}
                    {med.kind === 'document' && (
                      <a
                        href={med.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 text-xs text-[var(--accent-secondary)] underline"
                      >
                        <FileText className="w-4 h-4" />
                        <span>Open PDF Document</span>
                      </a>
                    )}

                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 font-mono text-[10px] text-[var(--text-muted)]">
                          {med.kind === 'photo' && <ImageIcon className="w-3 h-3" />}
                          {med.kind === 'video' && <Film className="w-3 h-3" />}
                          {med.kind === 'talk' && <Mic className="w-3 h-3" />}
                          <span>
                            {med.uploadedAt} · {med.location}
                          </span>
                        </div>
                        <div className="font-display text-lg text-[var(--text-ink)] font-medium mt-0.5">
                          {med.title}
                        </div>
                        {med.archivedAt && <div className="font-mono text-[9px] uppercase tracking-wider text-[var(--accent-friction)]">Archived · {new Date(med.archivedAt).toLocaleString()}</div>}
                        {med.caption && (
                          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                            {med.caption}
                          </p>
                        )}
                      </div>
                      {med.archivedAt ? (
                        <button type="button" onClick={() => handleRestoreMedia(med.id)} className="px-2 py-1 border border-[var(--border-hairline)] text-[10px] text-[var(--text-secondary)]">Restore</button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleDeleteMedia(med.id)}
                          aria-label={`Archive ${med.title}`}
                          className="p-1.5 rounded border border-[var(--border-hairline)] text-[var(--accent-friction)] cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="pt-2 border-t border-[var(--border-hairline)] space-y-1">
                      <div className="font-mono text-[9px] uppercase text-[var(--text-muted)]">
                        Linked Nodes (click to toggle)
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {store.graphNodes.map((n) => {
                          const linked = med.linkedNodeIds.includes(n.id);
                          return (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => handleToggleMediaNode(med, n.id)}
                              className={`px-2 py-0.5 rounded text-[10px] border cursor-pointer transition ${
                                linked
                                  ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-ink)] border-[var(--accent-primary)]'
                                  : 'bg-[var(--bg-elevated)] text-[var(--text-muted)] border-[var(--border-hairline)]'
                              }`}
                            >
                              {n.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: NODES & LINKS */}
      {tab === 'nodes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Add / Edit Node + Add Edge (5 Cols) */}
          <div className="lg:col-span-5 space-y-6">
            <form
              onSubmit={handleSaveNode}
              className="p-6 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[var(--border-hairline)]">
                <h2 className="font-display text-2xl text-[var(--text-ink)]">
                  {editingNodeId ? `Edit Node ${editingNodeId}` : 'Add Evidence Node'}
                </h2>
                <Plus className="w-4 h-4 text-[var(--accent-primary)]" />
              </div>

              <div className="space-y-1">
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Node Label
                </label>
                <input
                  type="text"
                  required
                  value={nodeLabel}
                  onChange={(e) => setNodeLabel(e.target.value)}
                  placeholder="e.g., Bryant Park Reading Room Study"
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm text-[var(--text-ink)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                    Family
                  </label>
                  <select
                    value={nodeFamily}
                    onChange={(e) => setNodeFamily(e.target.value as GraphNode['family'])}
                    className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-ink)]"
                  >
                    {NODE_FAMILIES.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                    Geometry Shape
                  </label>
                  <select
                    value={nodeShape}
                    onChange={(e) => setNodeShape(e.target.value as GraphNode['shape'])}
                    className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-ink)]"
                  >
                    {NODE_SHAPES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <label className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                    Epistemic
                  </label>
                  <select
                    value={nodeEpistemic}
                    onChange={(e) => setNodeEpistemic(e.target.value as EpistemicState)}
                    className="w-full px-2 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[11px] text-[var(--text-ink)]"
                  >
                    {EPISTEMIC_STATES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                    Validation
                  </label>
                  <select
                    value={nodeValidation}
                    onChange={(e) => setNodeValidation(e.target.value as ValidationState)}
                    className="w-full px-2 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[11px] text-[var(--text-ink)]"
                  >
                    {VALIDATION_STATES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                    Access
                  </label>
                  <select
                    value={nodeAccess}
                    onChange={(e) => setNodeAccess(e.target.value as AccessLayer)}
                    className="w-full px-2 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[11px] text-[var(--text-ink)]"
                  >
                    <option value="PUBLIC">PUBLIC</option>
                    <option value="RESTRICTED">RESTRICTED</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Summary
                </label>
                <textarea
                  rows={2}
                  value={nodeSummary}
                  onChange={(e) => setNodeSummary(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-ink)]"
                />
              </div>

              <div className="space-y-1">
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Limitation / Epistemic Boundary
                </label>
                <input
                  type="text"
                  value={nodeLimitation}
                  onChange={(e) => setNodeLimitation(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-ink)]"
                />
              </div>

              <div className="flex justify-end gap-2">
                {editingNodeId && (
                  <button
                    type="button"
                    onClick={resetNodeForm}
                    className="px-3 py-2 rounded-lg border border-[var(--border-hairline)] text-xs cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-primary-ink)',
                  }}
                >
                  {editingNodeId ? 'Update Node' : 'Create Node'}
                </button>
              </div>
            </form>

            {/* Link Nodes Form */}
            <form
              onSubmit={handleAddEdge}
              className="p-6 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] space-y-3"
            >
              <div className="flex items-center gap-2 pb-2 border-b border-[var(--border-hairline)]">
                <Link2 className="w-4 h-4 text-[var(--accent-secondary)]" />
                <h3 className="font-display text-xl text-[var(--text-ink)]">
                  Link Two Evidence Nodes
                </h3>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={edgeSource}
                  onChange={(e) => setEdgeSource(e.target.value)}
                  className="px-2.5 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-ink)]"
                >
                  {store.graphNodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      From: {n.label}
                    </option>
                  ))}
                </select>
                <select
                  value={edgeTarget}
                  onChange={(e) => setEdgeTarget(e.target.value)}
                  className="px-2.5 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-ink)]"
                >
                  {store.graphNodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      To: {n.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-3">
                <select
                  value={edgeType}
                  onChange={(e) => setEdgeType(e.target.value)}
                  className="flex-1 px-2.5 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-ink)]"
                >
                  {EDGE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={edgeVerified}
                    onChange={(e) => setEdgeVerified(e.target.checked)}
                  />
                  <span>Verified Link</span>
                </label>
              </div>

              <input
                type="text"
                value={edgeNote}
                onChange={(e) => setEdgeNote(e.target.value)}
                placeholder="Reason or evidence for this connection..."
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-ink)]"
              />

              <button
                type="submit"
                className="w-full py-2 rounded-lg border border-[var(--accent-secondary)] text-xs font-medium text-[var(--accent-secondary)] cursor-pointer hover:bg-[var(--bg-surface)]"
              >
                Create Typed Link
              </button>
            </form>
          </div>

          {/* Right: Existing Nodes & Edges (7 Cols) */}
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-2.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Evidence Graph Nodes
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {store.graphNodes.map((n) => (
                  <div
                    key={n.id}
                    className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="font-mono text-[10px] text-[var(--text-muted)]">
                        {n.id} · {n.family} · {n.epistemic} · {n.access}
                      </div>
                      <div className="font-display text-lg text-[var(--text-ink)] font-medium mt-1">
                        {n.label}
                      </div>
                      {n.archivedAt && <div className="font-mono text-[9px] uppercase text-[var(--accent-friction)]">Archived · {new Date(n.archivedAt).toLocaleString()}</div>}
                      <p className="text-xs text-[var(--text-secondary)] mt-1 line-clamp-2">
                        {n.summary}
                      </p>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => loadNodeForEdit(n)}
                        className="px-2.5 py-1 rounded border border-[var(--border-hairline)] text-xs text-[var(--text-ink)] cursor-pointer"
                      >
                        Edit
                      </button>
                      {n.archivedAt ? (
                        <button type="button" onClick={() => handleRestoreNode(n.id)} className="px-2.5 py-1 border border-[var(--border-hairline)] text-xs text-[var(--text-secondary)]">Restore</button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleDeleteNode(n.id)}
                          aria-label={`Archive node ${n.label}`}
                          className="p-1.5 rounded border border-[var(--border-hairline)] text-[var(--accent-friction)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Typed Relationship Links · Active {store.graphEdges.filter((edge) => !edge.archivedAt).length} / Archived {store.graphEdges.filter((edge) => edge.archivedAt).length}
              </div>
              <div className="space-y-2">
                {store.graphEdges.map((edge, idx) => (
                  <div
                    key={`${edge.source}-${edge.target}-${idx}`}
                    className="p-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-center justify-between gap-3 font-mono text-xs"
                  >
                    <div className="truncate">
                      <span className="text-[var(--text-ink)]">{edge.source}</span>{' '}
                      <span className="text-[var(--accent-primary)]">── {edge.type} →</span>{' '}
                      <span className="text-[var(--text-ink)]">{edge.target}</span>
                    </div>
                    {edge.archivedAt ? (
                      <button type="button" onClick={() => handleRestoreEdge(edge)} className="text-[11px] text-[var(--text-secondary)] hover:underline cursor-pointer shrink-0">Restore</button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleDeleteEdge(edge)}
                        className="text-[11px] text-[var(--accent-friction)] hover:underline cursor-pointer shrink-0"
                      >
                        Archive
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: DAILY JOURNEY IN CONSOLE */}
      {tab === 'journey' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleSaveJourney}
            className="lg:col-span-5 p-6 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] space-y-4"
          >
            <h2 className="font-display text-2xl text-[var(--text-ink)] pb-2 border-b border-[var(--border-hairline)]">
              Log Daily Entry + Attach Media &amp; Nodes
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Date
                </label>
                <input
                  type="date"
                  value={jDate}
                  onChange={(e) => setJDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Location
                </label>
                <input
                  type="text"
                  value={jLocation}
                  onChange={(e) => setJLocation(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Manhattan Organization Encountered
              </label>
              <input
                type="text"
                value={jOrg}
                onChange={(e) => setJOrg(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs"
              />
            </div>

            <div className="space-y-1">
              <label className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                Daily Reflection
              </label>
              <textarea
                required
                rows={4}
                value={jNote}
                onChange={(e) => setJNote(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm"
              />
            </div>

            {store.mediaArtifacts.length > 0 && (
              <div className="space-y-1">
                <div className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                  Attach Uploaded Media
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {store.mediaArtifacts.filter((m) => !m.archivedAt).map((m) => {
                    const checked = jMediaIds.includes(m.id);
                    return (
                      <label
                        key={m.id}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[11px] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setJMediaIds((prev) =>
                              checked ? prev.filter((id) => id !== m.id) : [...prev, m.id]
                            )
                          }
                        />
                        <span>{m.title}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={jSubmitting || jNote.trim().length < 8}
              className="w-full py-2.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-ink)',
              }}
            >
              {jSubmitting ? 'Grounding with Manhattan Data...' : 'Save & Analyze Entry'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Registered Journey Entries
            </div>
            {store.journeyLogs.map((entry: JourneyLogEntry) => (
              <div
                key={entry.id}
                className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] flex items-start justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                    {entry.date || entry.timestamp} · {entry.location} · {entry.epistemic}
                  </div>
                  {entry.archivedAt && <div className="font-mono text-[9px] uppercase text-[var(--accent-friction)]">Archived · {new Date(entry.archivedAt).toLocaleString()}</div>}
                  <div className="font-display text-lg text-[var(--text-ink)] font-medium">
                    {entry.systemicTheme}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">{entry.rawNote}</p>
                  {entry.publishedAt && <p className="font-mono text-[9px] uppercase text-[var(--accent-verified)]">Public excerpt · {new Date(entry.publishedAt).toLocaleString()}</p>}
                </div>
                {!entry.archivedAt && (entry.publishedAt ? (
                  <button type="button" onClick={() => handleUnpublishJourney(entry.id)} className="px-2 py-1 border border-[var(--border-hairline)] text-[10px] text-[var(--text-secondary)]">Unpublish</button>
                ) : (
                  <button type="button" onClick={() => handlePublishJourney(entry)} className="px-2 py-1 border border-[var(--border-hairline)] text-[10px] text-[var(--accent-verified)]">Publish excerpt</button>
                ))}
                {entry.archivedAt ? (
                  <button type="button" onClick={() => handleRestoreJourney(entry.id)} className="px-2 py-1 border border-[var(--border-hairline)] text-[10px] text-[var(--text-secondary)]">Restore</button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleDeleteJourney(entry.id)}
                    aria-label={`Archive journey entry ${entry.id}`}
                    className="p-1.5 rounded border border-[var(--border-hairline)] text-[var(--accent-friction)] cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      {tab === 'revisions' && (
        <section className="space-y-4">
          <div>
            <h2 className="font-display text-2xl text-[var(--text-ink)]">Editorial Revision History</h2>
            <p className="text-sm text-[var(--text-secondary)]">Before an article is edited or unpublished, its previous complete version is retained here. These snapshots are private and are not exposed to public readers.</p>
          </div>
          {store.articleRevisions.length === 0 ? (
            <p className="border border-[var(--border-hairline)] p-5 text-sm text-[var(--text-muted)]">No revisions have been recorded yet.</p>
          ) : store.articleRevisions.map((revision) => (
            <article key={revision.id} className="border border-[var(--border-hairline)] p-5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase text-[var(--text-muted)]">
                <span>{revision.action} · {revision.articleId}</span>
                <time dateTime={revision.savedAt}>{new Date(revision.savedAt).toLocaleString()}</time>
              </div>
              <h3 className="font-display text-xl text-[var(--text-ink)]">{revision.snapshot.title}</h3>
              <p className="text-sm text-[var(--text-secondary)]">{revision.snapshot.subtitle}</p>
              <p className="text-xs text-[var(--text-muted)]">{revision.snapshot.bodyParagraphs.join(' ').slice(0, 500)}</p>
              <button
                type="button"
                onClick={() => handleRestoreRevision(revision.articleId, revision.id)}
                className="px-3 py-2 border border-[var(--border-hairline)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-ink)]"
              >
                Restore this version
              </button>
            </article>
          ))}
        </section>
      )}
    </div></div>
    </main>
  );
};


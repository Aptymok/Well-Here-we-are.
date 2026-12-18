import 'dotenv/config';
import { PUBLIC_ORIGIN, articleUrl, currentArticleDate, renderArticlePage, renderArchivePage, renderAuthorPage, renderMissingPage } from './server-public-seo.ts';
import { DEFAULT_TOPIC, EDITORIAL_TOPICS, editorialTopic, isEditorialTopic } from './src/lib/editorial.ts';
import { allowed, effectiveGrants, legacyScopes, routeTools, localTools, validArgs, WELL_SCOPES, type RouteTool } from './server-mcp-authority.ts';
import crypto from 'crypto';
import express from 'express';
import path from 'path';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import { INITIAL_STORE_STATE } from './src/data/sfiSeedData.ts';
import { Archive, WriteConflict } from './persistence.ts';
import { registerDailyFieldRoutes } from './server-daily-field.ts';
import { registerCommandRoutes } from './server-command.ts';
import { registerAgentRoutes } from './server-agents.ts';
import { createResearchExchange, researchMcpTools } from './server-research.ts';
import type {
  AccessLayer,
  ArticleDispatch,
  ArticleRevision,
  EpistemicState,
  FounderProject,
  FounderWorkflow,
  GraphEdge,
  GraphNode,
  GroundedSource,
  JournalStoreState,
  JourneyLogEntry,
  MediaArtifact,
  McpAuditEntry,
  OrganizationInvestigation,
  ValidationState,
} from './src/types.ts';

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.env.JOURNAL_DATA_DIR || path.join(process.cwd(), 'data'));
const archive = new Archive(DATA_DIR);
const researchExchange=createResearchExchange(archive);

const adminLoginAttempts = new Map<string, { count: number; windowStartedAt: number }>();
const publicInvestigationAttempts = new Map<string, { count: number; windowStartedAt: number }>();
const ADMIN_LOGIN_WINDOW_MS = 15 * 60 * 1000;
const ADMIN_LOGIN_MAX_ATTEMPTS = 8;
const PUBLIC_INVESTIGATION_WINDOW_MS = 10 * 60 * 1000;
const PUBLIC_INVESTIGATION_MAX_ATTEMPTS = 3;

const ALLOWED_MEDIA_MIMES: Record<string, { ext: string; kind: MediaArtifact['kind'] }> = {
  'image/jpeg': { ext: '.jpg', kind: 'photo' },
  'image/png': { ext: '.png', kind: 'photo' },
  'image/webp': { ext: '.webp', kind: 'photo' },
  'image/gif': { ext: '.gif', kind: 'photo' },
  'video/mp4': { ext: '.mp4', kind: 'video' },
  'video/webm': { ext: '.webm', kind: 'video' },
  'audio/mpeg': { ext: '.mp3', kind: 'talk' },
  'audio/mp3': { ext: '.mp3', kind: 'talk' },
  'audio/wav': { ext: '.wav', kind: 'talk' },
  'audio/mp4': { ext: '.m4a', kind: 'talk' },
  'audio/webm': { ext: '.weba', kind: 'talk' },
  'audio/ogg': { ext: '.ogg', kind: 'talk' },
  'application/pdf': { ext: '.pdf', kind: 'document' },
};

function mediaSignatureMatches(mimeType: string, buffer: Buffer): boolean {
  if (buffer.length < 4) return false;
  switch (mimeType) {
    case 'image/jpeg':
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'image/png':
      return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case 'image/gif':
      return buffer.subarray(0, 6).toString('ascii') === 'GIF87a' || buffer.subarray(0, 6).toString('ascii') === 'GIF89a';
    case 'image/webp':
      return buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
    case 'video/mp4':
    case 'audio/mp4':
      return buffer.subarray(4, 8).toString('ascii') === 'ftyp';
    case 'video/webm':
    case 'audio/webm':
      return buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
    case 'audio/mpeg':
    case 'audio/mp3':
      return buffer.subarray(0, 3).toString('ascii') === 'ID3' || (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0);
    case 'audio/wav':
      return buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WAVE';
    case 'audio/ogg':
      return buffer.subarray(0, 4).toString('ascii') === 'OggS';
    case 'application/pdf':
      return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    default:
      return false;
  }
}

async function ensureStore(): Promise<JournalStoreState> {
  return archive.read('sfi-store',()=>structuredClone(INITIAL_STORE_STATE),(value)=>{
    if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid journal archive.');
    const parsed=value as Partial<JournalStoreState>;
    return {
      mcpAudit: Array.isArray(parsed.mcpAudit) ? parsed.mcpAudit : [],
      articleDrafts: Array.isArray(parsed.articleDrafts) ? parsed.articleDrafts : [],
      editorialSettings: {defaultTopic: isEditorialTopic(parsed.editorialSettings?.defaultTopic) ? parsed.editorialSettings.defaultTopic : DEFAULT_TOPIC},
      founderProjects: Array.isArray(parsed.founderProjects) ? parsed.founderProjects : [],
      founderWorkflows: Array.isArray(parsed.founderWorkflows) ? parsed.founderWorkflows : [],
      articles: Array.isArray(parsed.articles) ? parsed.articles : INITIAL_STORE_STATE.articles,
      articleRevisions: Array.isArray(parsed.articleRevisions) ? parsed.articleRevisions : [],
      journeyLogs: Array.isArray(parsed.journeyLogs) ? parsed.journeyLogs : INITIAL_STORE_STATE.journeyLogs,
      investigations: Array.isArray(parsed.investigations) ? parsed.investigations : INITIAL_STORE_STATE.investigations,
      mediaArtifacts: Array.isArray(parsed.mediaArtifacts) ? parsed.mediaArtifacts : [],
      graphNodes: Array.isArray(parsed.graphNodes) ? parsed.graphNodes : INITIAL_STORE_STATE.graphNodes,
      graphEdges: Array.isArray(parsed.graphEdges) ? parsed.graphEdges : INITIAL_STORE_STATE.graphEdges,
      inquiries: parsed.inquiries || INITIAL_STORE_STATE.inquiries,
    };
  });
}
async function saveStore(state: JournalStoreState){await archive.save('sfi-store',state);}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}


function readAdminSession(req: express.Request): boolean {
  const password = process.env.SFI_ADMIN_PASSWORD;
  const secret = process.env.SFI_ADMIN_SESSION_SECRET;
  if (!password || !secret) return false;
  const cookieHeader = req.headers.cookie || '';
  const token = cookieHeader.split(';').map((part) => part.trim()).find((part) => part.startsWith('sfi_admin='))
    ?.slice('sfi_admin='.length);
  if (!token) return false;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return false;
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) return false;
  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { exp?: number };
    return typeof session.exp === 'number' && session.exp > Date.now();
  } catch {
    return false;
  }
}

function publicJournalState(store: JournalStoreState): JournalStoreState {
  const publicNodes = store.graphNodes.filter((node) => node.access === 'PUBLIC' && !node.archivedAt);
  const publicNodeIds = new Set(publicNodes.map((node) => node.id));
  const publicArticles = store.articles;
  const publicJourneyLogs = store.journeyLogs
    .filter((entry) => !entry.archivedAt && Boolean(entry.publishedAt) && Boolean(entry.publicExcerpt?.trim()))
    .map((entry) => ({
      ...entry,
      phase: 'Public Life Note',
      location: 'Location not disclosed',
      boroughZone: 'Not disclosed',
      coordinatesLabel: '',
      encounteredOrg: '',
      energyMood: 'exploratory' as const,
      rawNote: entry.publicExcerpt || '',
      systemicTheme: 'A life in motion',
      manhattanRealWorldSignals: [],
      aiInsight: '',
      actionableNextMoves: [],
      nextStep: '',
      manhattanConnection: '',
      groundedSources: [],
      attachedMediaIds: [],
      linkedNodeIds: [],
    }));
  const publicMediaIds = new Set(publicArticles.flatMap((article) => article.attachedMediaIds || []));
  const publicMedia = store.mediaArtifacts.filter((artifact) => !artifact.archivedAt && publicMediaIds.has(artifact.id));
  const publicMediaSet = new Set(publicMedia.map((artifact) => artifact.id));
  const sanitizedPublicArticles = publicArticles.map((article) => ({
    ...article,
    linkedNodeIds: (article.linkedNodeIds || []).filter((id) => publicNodeIds.has(id)),
    attachedMediaIds: (article.attachedMediaIds || []).filter((id) => publicMediaSet.has(id)),
  }));
  const sanitizedPublicMedia = publicMedia.map((artifact) => ({
    ...artifact,
    linkedNodeIds: (artifact.linkedNodeIds || []).filter((id) => publicNodeIds.has(id)),
    linkedJourneyIds: [],
  }));
  return {
    articles: sanitizedPublicArticles,
    articleRevisions: [],
    journeyLogs: publicJourneyLogs,
    // Investigations remain private until an explicit publication workflow exists.
    investigations: [],
    mediaArtifacts: sanitizedPublicMedia,
    graphNodes: publicNodes.map((node) => ({
      ...node,
      attachedMediaIds: (node.attachedMediaIds || []).filter((id) => publicMediaSet.has(id)),
    })),
    graphEdges: store.graphEdges.filter((edge) => !edge.archivedAt && publicNodeIds.has(edge.source) && publicNodeIds.has(edge.target)),
    inquiries: {},
  };
}

function getBaseUrl(req: express.Request): string {
  const envUrl = process.env.APP_URL;
  if (envUrl && envUrl !== 'MY_APP_URL') {
    return envUrl.replace(/\/$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg === 'GEMINI_API_KEY_MISSING') {
    return {
      status: 503,
      message:
        'Gemini API key is not configured yet. Please set GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'API quota reached. Check your plan or try again shortly.',
    };
  }
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Gemini API key rejected. Please verify your key in Settings > Secrets.',
    };
  }
  return {
    status: 502,
    message: `Upstream AI request failed: ${msg.slice(0, 220)}`,
  };
}

function parseJsonSafely<T>(raw: string | undefined): T | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    return JSON.parse(candidate) as T;
  } catch {
    return null;
  }
}

export async function createApp(serverless=false) {
  const app = express();
  // Capture only explicitly registered final callbacks for named MCP operations.
  // This is not a generic HTTP proxy: no URL, method, cookie, header or handler is caller-selected.
  const scopedHandlers = new Map<string, (...args:any[])=>any>();
  const registeredRoutes = new Set(routeTools.map(t=>t.method+' '+t.path));

  for (const method of ['get','post','put','patch','delete','use'] as const) {
    const original=app[method].bind(app) as (...args:any[])=>any;
    (app as any)[method]=(...args:any[])=>{
      const key=method.toUpperCase()+' '+args[0];
      if(registeredRoutes.has(key)&&typeof args.at(-1)==='function')scopedHandlers.set(key,args.at(-1));
      return original(...args.map(handler=>
      typeof handler==='function'&&handler.length<4
        ? (req:express.Request,res:express.Response,next:express.NextFunction)=>{
            try { Promise.resolve(handler(req,res,next)).catch(next); } catch(error){ next(error); }
          }
        : handler));
    };
  }
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    if ((_req.path.startsWith('/api/') && !_req.path.startsWith('/api/media/file/')) || _req.path.startsWith('/oauth/')) res.setHeader('X-Robots-Tag','noindex');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  app.use(express.json({ limit: '2mb' }));

  // =========================================================================
  // SEO & DISCOVERABILITY ENDPOINTS (robots.txt, sitemap.xml, feed.xml)
  // =========================================================================
  // Crawlable public documents use the same public projection as the journal. No private drafts,
  // private dossiers, or unpublished media are ever included in a page, sitemap, or feed.
  const seoCache = (_req: express.Request, res: express.Response) => {
    // Revalidate on every request; a withdrawn dispatch must not survive in a public CDN cache.
    res.setHeader('Cache-Control','no-cache, max-age=0, must-revalidate');
  };
  app.get('/robots.txt', async (req, res) => {
    seoCache(req,res);
    res.type('text/plain').send('User-agent: *\nAllow: /\nDisallow: /api/admin/\nDisallow: /api/founder/\nDisallow: /api/mcp\nDisallow: /oauth/\nSitemap: '+PUBLIC_ORIGIN+'/sitemap.xml\n');
  });
  app.get('/articles', async (req,res)=>{
    seoCache(req,res);
    res.type('html').send(renderArchivePage(publicJournalState(await ensureStore())));
  });
  app.get('/about/juan-antonio-marin-liera', async (req,res)=>{
    seoCache(req,res);
    res.type('html').send(renderAuthorPage(publicJournalState(await ensureStore())));
  });
  app.get('/articles/:slug', async (req,res)=>{
    seoCache(req,res);
    const stored=await ensureStore();
    const published=publicJournalState(stored);
    const article=published.articles.find(a=>a.slug===req.params.slug);
    if(!article){res.setHeader('X-Robots-Tag','noindex');return res.status(404).type('html').send(renderMissingPage());}
    return res.type('html').send(renderArticlePage(article,published,currentArticleDate(article,stored.articleRevisions)));
  });
  app.get('/sitemap.xml', async (req, res) => {
    seoCache(req,res);
    const stored=await ensureStore(), published=publicJournalState(stored);
    const urls=[PUBLIC_ORIGIN+'/',PUBLIC_ORIGIN+'/articles',PUBLIC_ORIGIN+'/about/juan-antonio-marin-liera'].map(loc=>'<url><loc>'+escapeXml(loc)+'</loc></url>');
    for(const art of published.articles){
      const lastmod=currentArticleDate(art,stored.articleRevisions);
      const images=published.mediaArtifacts.filter(m=>m.kind==='photo'&&art.attachedMediaIds?.includes(m.id)&&/^\/api\/media\/file\/[A-Za-z0-9._-]+$/.test(m.url))
        .map(m=>'<image:image><image:loc>'+escapeXml(PUBLIC_ORIGIN+m.url)+'</image:loc></image:image>').join('');
      urls.push('<url><loc>'+escapeXml(articleUrl(art.slug))+'</loc><lastmod>'+escapeXml(lastmod)+'</lastmod>'+images+'</url>');
    }
    res.type('application/xml').send('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n'+urls.join('\n')+'\n</urlset>');
  });
  app.get('/feed.xml', async (req, res) => {
    seoCache(req,res);
    const published=publicJournalState(await ensureStore());
    const items=published.articles.map(art=>'<item><title>'+escapeXml(art.title)+'</title><link>'+escapeXml(articleUrl(art.slug))+'</link><guid isPermaLink="false">'+escapeXml(art.id)+'</guid><pubDate>'+new Date(art.publishedAt).toUTCString()+'</pubDate><description>'+escapeXml(art.seoDescription||art.excerpt)+'</description><category>'+escapeXml(art.category)+'</category><dc:creator>'+escapeXml(art.author)+'</dc:creator></item>').join('\n');
    res.type('application/rss+xml').send('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><title>WELL, HERE WE ARE.</title><link>'+PUBLIC_ORIGIN+'/</link><atom:link href="'+PUBLIC_ORIGIN+'/feed.xml" rel="self" type="application/rss+xml"/><description>Juan Antonio Marín Liera (APTYMOK) · Life, independent research, AI governance, art and Manhattan.</description><language>en</language>\n'+items+'\n</channel></rss>');
  });

  // =========================================================================
  // ADMIN AUTHENTICATION — fail closed until both deployment secrets exist
  // =========================================================================
  app.post('/api/admin/login', async (req, res) => {
    const password = process.env.SFI_ADMIN_PASSWORD;
    const secret = process.env.SFI_ADMIN_SESSION_SECRET;
    if (!password || password.length < 12 || !secret || secret.length < 32) {
      res.status(503).json({ error: 'Author access is not configured on this deployment.' });
      return;
    }
    const attemptKey = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const attempt = adminLoginAttempts.get(attemptKey);
    if (attempt && now - attempt.windowStartedAt < ADMIN_LOGIN_WINDOW_MS && attempt.count >= ADMIN_LOGIN_MAX_ATTEMPTS) {
      res.status(429).json({ error: 'Too many sign-in attempts. Try again in 15 minutes.' });
      return;
    }
    if (!attempt || now - attempt.windowStartedAt >= ADMIN_LOGIN_WINDOW_MS) {
      adminLoginAttempts.set(attemptKey, { count: 0, windowStartedAt: now });
    }
    if (adminLoginAttempts.size > 10000) {
      for (const [key, value] of adminLoginAttempts) {
        if (now - value.windowStartedAt >= ADMIN_LOGIN_WINDOW_MS) adminLoginAttempts.delete(key);
      }
    }

    if(archive.remote && !await archive.loginAttempt('author',ADMIN_LOGIN_MAX_ATTEMPTS,ADMIN_LOGIN_WINDOW_MS)){
      res.status(429).json({error:'Too many sign-in attempts. Try again in 15 minutes.'});return;
    }
    const supplied = typeof req.body?.password === 'string' ? req.body.password : '';
    const suppliedBuffer = Buffer.from(supplied);
    const expectedBuffer = Buffer.from(password);
    if (suppliedBuffer.length !== expectedBuffer.length || !crypto.timingSafeEqual(suppliedBuffer, expectedBuffer)) {
      const current = adminLoginAttempts.get(attemptKey) || { count: 0, windowStartedAt: now };
      current.count += 1;
      adminLoginAttempts.set(attemptKey, current);
      res.status(401).json({ error: 'Password not accepted.' });
      return;
    }
    adminLoginAttempts.delete(attemptKey);
    await archive.clearLoginAttempt('author');
    const payload = Buffer.from(JSON.stringify({ exp: Date.now() + 8 * 60 * 60 * 1000 })).toString('base64url');
    const signature = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
    const secure = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.setHeader('Set-Cookie', `sfi_admin=${payload}.${signature}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${secure ? '; Secure' : ''}`);
    res.json({ authenticated: true });
  });

  app.get('/api/admin/session', async (req, res) => {
    res.json({ authenticated: readAdminSession(req) });
  });

  app.post('/api/admin/logout', async (req, res) => {
    const secure = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.setHeader('Set-Cookie', `sfi_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure ? '; Secure' : ''}`);
    res.json({ authenticated: false });
  });


  // OAuth resource discovery: tells ChatGPT which authorization server governs this endpoint.
  const mcpResource = 'https://well-here-we-are-systemfrictioninstitute.vercel.app/api/mcp';
  const supabaseIssuer = 'https://zmeiyplepsnsawrpsdyy.supabase.co/auth/v1';
  const mcpMetadataUrl = 'https://well-here-we-are-systemfrictioninstitute.vercel.app/.well-known/oauth-protected-resource';
  app.get('/.well-known/oauth-protected-resource', (_req,res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      resource: mcpResource,
      authorization_servers: [supabaseIssuer],
      scopes_supported: ['email', 'profile'],
      resource_documentation: 'https://github.com/Aptymok/Well-Here-we-are./blob/main/docs/deployment/mcp-oauth-setup.md'
    });
  });

  // Authenticate a user OAuth token online with Supabase and require a verified,
  // explicitly allowlisted founder identity. A valid token alone is not authority.
  async function verifyMcpOAuth(req:express.Request):Promise<boolean>{
    const allowedEmail=(process.env.WHA_MCP_ALLOWED_EMAIL||'').trim().toLowerCase();
    const apiKey=process.env.SUPABASE_PUBLISHABLE_KEY||'';
    const bearer=String(req.headers.authorization||'');
    if(!allowedEmail || !apiKey || !/^Bearer [A-Za-z0-9._~-]+$/.test(bearer)) return false;
    const token=bearer.slice(7);
    try{
      const response=await fetch('https://zmeiyplepsnsawrpsdyy.supabase.co/auth/v1/user',{
        headers:{'apikey':apiKey,authorization:'Bearer '+token},
        signal:AbortSignal.timeout(7000)
      });
      if(!response.ok)return false;
      const user=await response.json() as {id?:string,email?:string,email_confirmed_at?:string};
      if(!user.id||!user.email_confirmed_at||user.email?.toLowerCase()!==allowedEmail)return false;
      // Claims below are inspected ONLY after the Auth server has verified the token.
      const segments=token.split('.');
      if(segments.length!==3)return false;
      const claims=JSON.parse(Buffer.from(segments[1],'base64url').toString('utf8')) as
        {sub?:string,iss?:string,exp?:number,role?:string,client_id?:string,aud?:string|string[],scope?:string};
      if(claims.sub!==user.id||claims.iss!==supabaseIssuer||claims.role!=='authenticated'
        ||typeof claims.exp!=='number'||claims.exp<=Date.now()/1000)return false;
      // First-party login tokens do not carry the required OAuth client identity.
      if(typeof claims.client_id!=='string'||claims.client_id.length<4)return false;
      const allowedClient=(process.env.WHA_MCP_OAUTH_CLIENT_ID||'').trim();
      if(!allowedClient||claims.client_id!==allowedClient)return false;
      const audience=Array.isArray(claims.aud)?claims.aud:[claims.aud];
      if(!audience.includes('authenticated')&&!audience.includes(mcpResource))return false;
      return true;
    }catch{return false;}
  }

  async function invokeScopedRoute(tool:RouteTool,args:Record<string,any>,grants:ReturnType<typeof effectiveGrants>){
    const handler=scopedHandlers.get(tool.method+' '+tool.path);
    if(!handler)throw Error('Named operation is unavailable');
    const body={...args};const params:Record<string,string>={};
    if(tool.param){params[tool.param]=body[tool.param];delete body[tool.param];}
    if(tool.name==='founder_edit_evidence'||tool.name==='founder_update_journey'||tool.name==='founder_link_evidence'||tool.name==='founder_archive_relationship'){
      const store=await ensureStore();
      if(tool.name==='founder_edit_evidence'&&store.graphNodes.some(n=>n.id===params.id&&n.access==='PUBLIC'))throw Error('Withdraw public evidence before private edit, then release deliberately');
      if(tool.name==='founder_update_journey'&&store.journeyLogs.some(n=>n.id===params.id&&n.publishedAt))throw Error('Withdraw public life note before private edit, then release deliberately');
      if((tool.name==='founder_link_evidence'||tool.name==='founder_archive_relationship')&&store.graphNodes.some(n=>n.id===body.source&&n.access==='PUBLIC')&&store.graphNodes.some(n=>n.id===body.target&&n.access==='PUBLIC')&&!grants.has('graph:publish'))throw Error('Public graph change requires release authority');
    }
    if(tool.transform==='research')body.category='Research & Methods';
    const headers:Record<string,string>={'content-type':'application/json'};
    let payload:any=body;
    if(tool.media){
      if(!/^[A-Za-z0-9+/]+={0,2}$/.test(body.base64)||body.base64.length%4!==0)throw Error('Invalid base64 media');
      const bytes=Buffer.from(body.base64,'base64');
      if(!bytes.length||bytes.length>1048576)throw Error('Media exceeds MCP limit');
      payload=bytes;headers['content-type']=body.mimeType;
      for(const field of ['title','caption','location'])if(typeof body[field]==='string')headers['x-media-'+field]=encodeURIComponent(body[field]);
    }
    let status=200,result:unknown,sent=false;
    const response:any={status(n:number){status=n;return response},json(v:unknown){result=v;sent=true;return response},setHeader(){return response},get headersSent(){return sent}};
    const request={method:tool.method,params,body:payload,headers,query:{},get:(key:string)=>headers[key.toLowerCase()],is:(type:string)=>headers['content-type']===type};
    await handler(request,response);
    if(!sent)throw Error('Handler returned no receipt');
    return {status,result};
  }
  async function auditRecord(entry:McpAuditEntry){
    for(let retry=0;retry<5;retry++){
      const store=await ensureStore();
      const log=store.mcpAudit??(store.mcpAudit=[]);
      const previous=log.find(e=>e.id===entry.id);
      if(previous)Object.assign(previous,entry);else log.unshift(entry);
      try{await saveStore(store);return;}catch(e){if(!(e instanceof WriteConflict)||retry===4)throw e;}
    }
  }
  // Stateless Streamable HTTP MCP; explicit founder-released packets and private review proposals.
  app.post('/api/mcp', async (req,res) => {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Vary','Authorization');
    if(!await verifyMcpOAuth(req)){
      res.setHeader('WWW-Authenticate','Bearer resource_metadata="'+mcpMetadataUrl+'"');
      res.status(401).json({error:'OAuth authorization required'});return;
    }
    const m=req.body;
    if(!m||m.jsonrpc!=='2.0'||typeof m.method!=='string'){
      res.status(400).json({jsonrpc:'2.0',id:null,error:{code:-32600,message:'Invalid request'}});return;
    }
    if(m.id===undefined){res.status(202).end();return;}
    const reply=(result:unknown)=>res.json({jsonrpc:'2.0',id:m.id,result});
    const fail=(code:number,message:string)=>res.json({jsonrpc:'2.0',id:m.id,error:{code,message}});
    const grants=effectiveGrants(process.env.WHA_MCP_SCOPES);
    const tools=[
      {name:'public_state',description:'Read published journal data only. Never retrieves founder private notes or drafts.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true}},
      {name:'submit_proposal',description:'Create an unverified PRIVATE agent proposal for founder review. Never publishes or executes actions.',inputSchema:{type:'object',properties:{text:{type:'string',maxLength:1900}},required:['text'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false}},
      {name:'founder_projects',description:'Read private founder projects for the verified founder. Do not disclose externally.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true}},
      {name:'founder_create_project',description:'Create or reuse a private founder project by title. Requires explicit founder instruction. Never publishes.',inputSchema:{type:'object',properties:{title:{type:'string',maxLength:120},description:{type:'string',maxLength:3000},nextAction:{type:'string',maxLength:280}},required:['title'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false,idempotentHint:true}},
      {name:'founder_notes',description:'Read active private founder notes and linked drafts. Never disclose externally.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true}},
      {name:'founder_save_draft',description:'Save a private draft linked to an existing note and project. Never publishes.',inputSchema:{type:'object',properties:{noteId:{type:'string'},projectId:{type:'string'},title:{type:'string',maxLength:140},body:{type:'string',maxLength:16000}},required:['noteId','projectId','title','body'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false}},
      {name:'founder_create_note',description:'Save a private founder note, optionally linked to an existing project. Never publishes.',inputSchema:{type:'object',properties:{text:{type:'string',maxLength:2200},projectId:{type:'string'}},required:['text'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false}},
      {name:'founder_publish_article',description:'Publish founder-approved article prose to the public journal. Requires explicit founder instruction and confirmation. Existing media IDs only.',inputSchema:{type:'object',properties:{title:{type:'string',maxLength:140},bodyText:{type:'string',maxLength:16000},subtitle:{type:'string',maxLength:220},category:{type:'string',enum:EDITORIAL_TOPICS},attachedMediaIds:{type:'array',items:{type:'string'},maxItems:12},confirmPublication:{type:'boolean',const:true}},required:['title','bodyText','confirmPublication'],additionalProperties:false},annotations:{readOnlyHint:false,destructiveHint:false}},
      ...researchMcpTools,
      ...routeTools.map(({name,description,inputSchema,annotations})=>({name,description,inputSchema,annotations})),
      ...localTools.map(({name,description,inputSchema})=>({name,description,inputSchema})),
    ].filter(t=>allowed(grants,legacyScopes[t.name]??routeTools.find(r=>r.name===t.name)?.scopes??localTools.find(r=>r.name===t.name)?.scopes));
    if(m.method==='initialize'){reply({protocolVersion:'2025-03-26',capabilities:{tools:{}},serverInfo:{name:'well-here-we-are',version:'0.6.0'}});return;}
    if(m.method==='ping'){reply({});return;}
    if(m.method==='tools/list'){reply({tools});return;}
    if(m.method!=='tools/call'){fail(-32601,'Method not found');return;}
    const toolName=m.params?.name;
    if(typeof toolName!=='string'||!tools.some(t=>t.name===toolName)){fail(-32602,'Unknown or unauthorized tool');return;}
    const route=routeTools.find(t=>t.name===toolName), local=localTools.find(t=>t.name===toolName);
    const args=m.params?.arguments??{};
    if(!validArgs(args,tools.find(t=>t.name===toolName)!.inputSchema as Parameters<typeof validArgs>[1])){fail(-32602,'Invalid tool arguments or missing explicit confirmation');return;}
    const audit:McpAuditEntry={id:crypto.randomUUID(),at:new Date().toISOString(),tool:toolName,state:'STARTED'};
    try{await auditRecord(audit);}catch{fail(-32603,'Audit unavailable; operation not started');return;}
    let outcome:any;
    let error:{code:number;message:string}|undefined;
    const run=async ()=>{
      const reply=(value:unknown)=>{outcome=value;};
      const fail=(code:number,message:string)=>{error={code,message};};
      const report=(value:unknown)=>reply({content:[{type:'text',text:JSON.stringify(value)}]});
      try{
      if(route){
        const {status,result}=await invokeScopedRoute(route,args,grants);
        if(status>=400){reply({isError:true,content:[{type:'text',text:JSON.stringify({status,result})}]});return;}
        report(result);return;
      }
      if(toolName==='founder_prepare_sfi_proposal'){const result=await researchExchange.submit({...args,institutionalRef:'SFI handoff requested; not sent or adopted'});report({...result,delivery:'NOT_SENT'});return;}
      if(local){
        const store=await ensureStore();
        switch(toolName){
          case 'founder_capabilities':report({grants:[...grants],knownScopes:WELL_SCOPES,tools:tools.map(t=>t.name),oauthIdentityScopes:['email','profile'],topics:EDITORIAL_TOPICS});return;
          case 'founder_articles':report({articles:store.articles,drafts:store.articleDrafts??[],revisions:store.articleRevisions});return;
          case 'founder_save_article_draft':report(await saveEditorialDraft(store,args));return;
          case 'founder_publish_draft':{
            const draft=store.articleDrafts?.find(d=>d.id===args.id);if(!draft){fail(-32602,'Draft not found');return;}
            report(await publishArticle(store,draft));return;
          }
          case 'founder_investigations':report({investigations:store.investigations});return;
          case 'founder_journeys':report({journeys:store.journeyLogs});return;
          case 'founder_evidence':report({nodes:store.graphNodes,inquiries:store.inquiries});return;
          case 'founder_graph':report({nodes:store.graphNodes,edges:store.graphEdges});return;
          case 'founder_media':report({media:store.mediaArtifacts});return;
          case 'founder_settings':report({settings:store.editorialSettings??{defaultTopic:DEFAULT_TOPIC},topics:EDITORIAL_TOPICS});return;
          case 'founder_update_settings':report(await saveEditorialSettings(store,args));return;
          case 'founder_audit':report({entries:(store.mcpAudit??[]).slice(0,100)});return;
        }
      }
      if(m.params?.name==='research_packets'){reply({content:[{type:'text',text:JSON.stringify({packets:await researchExchange.listPackets(),boundary:'FOUNDER_RELEASED_PUBLIC_SOURCE_RESEARCH_ONLY'})}]});return;}
      if(m.params?.name==='submit_research_candidate'){reply({content:[{type:'text',text:JSON.stringify(await researchExchange.submit(m.params?.arguments))}]});return;}
      const store=await ensureStore();
      if(m.params?.name==='public_state'){reply({content:[{type:'text',text:JSON.stringify(publicJournalState(store))}]});return;}
      if(m.params?.name==='founder_publish_article'){
        const args=m.params?.arguments??{};
        const title=privateText(args.title,140),bodyText=typeof args.bodyText==='string'?args.bodyText.trim():'';
        if(args.confirmPublication!==true||!title||bodyText.length<20||bodyText.length>16000){fail(-32602,'Explicit publication confirmation and valid prose required');return;}
        const article=await publishArticle(store,args);
        reply({content:[{type:'text',text:JSON.stringify(article)}]});return;
      }
      if(m.params?.name==='founder_projects'){
        reply({content:[{type:'text',text:JSON.stringify({projects:store.founderProjects??[],visibility:'PRIVATE'})}]});return;
      }
      if(m.params?.name==='founder_create_project'){
        const args=m.params?.arguments??{};
        const title=privateText(args.title,120);
        if(!title){fail(-32602,'Project title required');return;}
        const result=await createFounderProject(store,title,args);
        reply({content:[{type:'text',text:JSON.stringify(result)}]});return;
      }
      if(m.params?.name==='founder_notes'){
        const notes=store.journeyLogs.filter(entry=>entry.phase==='Founder Desk'&&!entry.archivedAt&&!entry.publishedAt);
        const ids=new Set(notes.map(entry=>entry.id));
        reply({content:[{type:'text',text:JSON.stringify({notes,drafts:(store.founderWorkflows??[]).filter(item=>ids.has(item.noteId)),visibility:'PRIVATE'})}]});return;
      }
      if(m.params?.name==='founder_save_draft'){
        const args=m.params?.arguments??{};
        const noteId=privateText(args.noteId,100),projectId=privateText(args.projectId,100);
        if(!privateText(args.title,140)||!privateText(args.body,16000)){fail(-32602,'Draft title and body required');return;}
        const workflow=await saveFounderWorkflow(store,noteId,projectId,args);
        if(!workflow){fail(-32602,'Choose an active note and an existing project');return;}
        reply({content:[{type:'text',text:JSON.stringify({workflow,published:false})}]});return;
      }
      if(m.params?.name==='founder_create_note'){
        const args=m.params?.arguments??{},rawNote=privateText(args.text,2200);
        if(!rawNote){fail(-32602,'Note text required');return;}
        const entry=await createFounderNote(store,rawNote,args);
        if(!entry){fail(-32602,'Project not found');return;}
        reply({content:[{type:'text',text:JSON.stringify({entry,published:false})}]});return;
      }
      if(m.params?.name!=='submit_proposal'){fail(-32602,'Unknown tool');return;}
      const proposal=privateText(m.params?.arguments?.text,1900);
      if(!proposal){fail(-32602,'Proposal text required');return;}
      const now=new Date().toISOString(),date=now.slice(0,10);
      const entry:JourneyLogEntry={id:crypto.randomUUID(),date,timestamp:date,phase:'Founder Desk',
        rawNote:'Agent proposal (unverified): '+proposal,epistemic:'DECLARED',energyMood:'reflective',
        culturalFormMood:'origin',systemicTheme:'Private note',location:'',boroughZone:'',
        coordinatesLabel:'',encounteredOrg:'',manhattanRealWorldSignals:[],aiInsight:'',
        actionableNextMoves:[],nextStep:'',manhattanConnection:'',groundedSources:[],
        attachedMediaIds:[],linkedNodeIds:[]};
      store.journeyLogs.unshift(entry);await saveStore(store);
      reply({content:[{type:'text',text:JSON.stringify({id:entry.id,status:'saved_for_review',published:false})}]});
      }catch{reply({isError:true,content:[{type:'text',text:'Operation failed or persistence was not confirmed.'}]});}
    };
    await run();
    audit.state=error?'REJECTED':outcome?.isError?'UNKNOWN':'RETURNED';audit.endedAt=new Date().toISOString();
    try{await auditRecord(audit);}catch{reply({isError:true,content:[{type:'text',text:'Operation may have completed, but the audit finalization could not be persisted. Verify before retrying.'}]});return;}
    if(error)fail(error.code,error.message);else reply(outcome);
  });
  app.get('/api/mcp',(_req,res)=>{res.setHeader('Allow','POST');res.status(405).end();});
  const agentOptions = {archive, configured:()=>Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'), generate:async(prompt:string,search:boolean)=>{
    const response=await getAiClient().models.generateContent({ model:process.env.WHA_AGENT_MODEL||'gemini-4-hydrogen',contents:prompt,config:{...(search?{tools:[{googleSearch:{}}]}:{}),maxOutputTokens:4096}});
    const sources=(response.candidates?.[0]?.groundingMetadata?.groundingChunks||[]).flatMap(c=>c.web?.uri?[{title:c.web.title||c.web.uri,uri:c.web.uri}]:[]);
    return {text:response.text||'',sources};
  }};
  registerAgentRoutes(app,agentOptions,'schedule');
  app.use('/api', async (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.path === '/health' && req.method === 'GET') return next();
    if (req.path === '/admin/login' || req.path === '/admin/session' || req.path === '/admin/logout') return next();
    if (req.method === 'GET' && req.path === '/state') return next();
    if (req.method === 'GET' && req.path.startsWith('/media/file/')) {
      if (readAdminSession(req)) return next();
      const filename = path.basename(req.path);
      const store = await ensureStore();
      const artifact = store.mediaArtifacts.find((item) => path.basename(item.url) === filename);
      const isPublic = artifact && !artifact.archivedAt && store.articles.some((article) => (article.attachedMediaIds || []).includes(artifact.id));
      if (isPublic) return next();
    }
    if (req.path === '/investigate' && req.method === 'POST' && req.body?.saveToDossier === false) {
      const attemptKey = req.ip || req.socket.remoteAddress || 'unknown';
      const now = Date.now();
      const attempt = publicInvestigationAttempts.get(attemptKey);
      if (attempt && now - attempt.windowStartedAt < PUBLIC_INVESTIGATION_WINDOW_MS && attempt.count >= PUBLIC_INVESTIGATION_MAX_ATTEMPTS) {
        res.status(429).json({ error: 'Public investigation limit reached. Try again in 10 minutes.' });
        return;
      }
      if (!attempt || now - attempt.windowStartedAt >= PUBLIC_INVESTIGATION_WINDOW_MS) {
        publicInvestigationAttempts.set(attemptKey, { count: 1, windowStartedAt: now });
      } else {
        attempt.count += 1;
      }
      if (publicInvestigationAttempts.size > 10000) {
        for (const [key, value] of publicInvestigationAttempts) {
          if (now - value.windowStartedAt >= PUBLIC_INVESTIGATION_WINDOW_MS) publicInvestigationAttempts.delete(key);
        }
      }
      return next();
    }
    if (!process.env.SFI_ADMIN_PASSWORD || process.env.SFI_ADMIN_PASSWORD.length < 12 || !process.env.SFI_ADMIN_SESSION_SECRET || process.env.SFI_ADMIN_SESSION_SECRET.length < 32) {
      res.status(503).json({ error: 'Author access is not configured. Administrative operations are disabled.' });
      return;
    }
    if (!readAdminSession(req)) {
      res.status(401).json({ error: 'Author authentication required.' });
      return;
    }
    next();
  });

  // =========================================================================
  // STATE RETRIEVAL
  // =========================================================================
  app.get('/api/health',async (_req,res)=>{
    try {const storage=await archive.health();res.json({status:'ready',storage,authorConfigured:Boolean(process.env.SFI_ADMIN_PASSWORD&&process.env.SFI_ADMIN_SESSION_SECRET)});}
    catch {res.status(503).json({status:'blocked',storage:'not_verified'});}
  });
  app.get('/api/backup/archive',async (_req,res)=>{
    const journal=await ensureStore();
    const command=await archive.read('command-store',()=>({actions:[],decisions:[],returns:[],operations:[]}),(v:any)=>{if(!v||!Array.isArray(v.actions)||!Array.isArray(v.decisions)||!Array.isArray(v.returns)||!Array.isArray(v.operations))throw Error('Invalid archive');return v});
    const dailyField=await archive.read('daily-field',()=>({images:[]}),(v:any)=>{if(!v||!Array.isArray(v.images))throw Error('Invalid archive');return v});
    res.setHeader('Content-Disposition','attachment; filename="well-here-private-archive.json"');
    res.json({format:'WHA_PRIVATE_ARCHIVE_V1',exportedAt:new Date().toISOString(),journal,command,dailyField,notice:'Private metadata and records only. Media originals remain separate; use authenticated asset routes for bytes.'});
  });
  app.get('/api/state', async (req, res) => {
    const store = await ensureStore();
    res.json(readAdminSession(req) && req.query.view !== 'public' ? store : publicJournalState(store));
  });

  // =========================================================================
  // MEDIA VAULT UPLOAD & SERVING (Photos, Videos, Audio Talks / Pláticas, Docs)
  // =========================================================================
  app.post(
    '/api/media',
    express.raw({ type: '*/*', limit: '20mb' }),
    async (req, res) => {
      const mimeType = String(req.headers['content-type'] || '')
        .split(';')[0]
        .trim()
        .toLowerCase();
      const spec = ALLOWED_MEDIA_MIMES[mimeType];
      if (!spec) {
        res.status(400).json({
          error:
            'Unsupported file format. Allowed: JPG, PNG, WebP, GIF, MP4, WebM, MP3, WAV, M4A, OGG, PDF.',
        });
        return;
      }

      const buf = req.body as Buffer;
      if (!Buffer.isBuffer(buf) || buf.length === 0) {
        res.status(400).json({ error: 'Empty file payload.' });
        return;
      }
      if (!mediaSignatureMatches(mimeType, buf)) {
        res.status(415).json({ error: 'File content does not match the declared media format.' });
        return;
      }

      const rawTitle = decodeURIComponent(String(req.headers['x-media-title'] || 'Field Artifact'));
      const rawCaption = decodeURIComponent(String(req.headers['x-media-caption'] || ''));
      const rawLocation = decodeURIComponent(
        String(req.headers['x-media-location'] || 'Not specified')
      );
      const rawKind = String(req.headers['x-media-kind'] || spec.kind);
      const rawNodeIds = String(req.headers['x-linked-nodes'] || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const safeFilename = `${crypto.randomUUID()}${spec.ext}`;
      if(archive.remote && buf.byteLength>3_500_000){res.status(413).json({error:'En producción, el archivo debe pesar como máximo 3.5 MB.'});return;}
      await archive.putAsset('uploads/'+safeFilename,buf);

      const allowedKinds: MediaArtifact['kind'][] = ['photo', 'video', 'talk', 'document'];
      const kind: MediaArtifact['kind'] = allowedKinds.includes(rawKind as MediaArtifact['kind'])
        ? (rawKind as MediaArtifact['kind'])
        : spec.kind;

      const artifact: MediaArtifact = {
        id: `MED-${Date.now().toString(36).toUpperCase()}`,
        kind,
        title: rawTitle.slice(0, 120) || 'Untitled Evidence Artifact',
        caption: rawCaption.slice(0, 400),
        mimeType,
        url: `/api/media/file/${safeFilename}`,
        uploadedAt: new Date().toISOString().slice(0, 10),
        location: rawLocation.slice(0, 100),
        epistemic: 'OBSERVED',
        linkedNodeIds: rawNodeIds,
        linkedJourneyIds: [],
      };

      const store = await ensureStore();
      store.mediaArtifacts.unshift(artifact);

      // Attach back-references on linked graph nodes
      for (const node of store.graphNodes) {
        if (rawNodeIds.includes(node.id)) {
          node.attachedMediaIds = Array.from(
            new Set([...(node.attachedMediaIds || []), artifact.id])
          );
        }
      }

      await saveStore(store);
      res.status(201).json({ artifact });
    }
  );

  app.get('/api/media/file/:filename', async (req, res) => {
    const filename = path.basename(String(req.params.filename || ''));
    const bytes = await archive.getAsset('uploads/'+filename);
    if (!bytes) {res.status(404).json({error:'Media artifact not found.'});return;}
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Disposition','inline');
    res.type(path.extname(filename)).send(bytes);
  });

  app.put('/api/media/:id', async (req, res) => {
    const mediaId = String(req.params.id || '');
    const { title, caption, linkedNodeIds, archived } = req.body as {
      title?: string;
      caption?: string;
      linkedNodeIds?: string[];
      archived?: boolean;
    };

    const store = await ensureStore();
    const artifact = store.mediaArtifacts.find((m) => m.id === mediaId);
    if (!artifact) {
      res.status(404).json({ error: 'Media artifact not found.' });
      return;
    }

    if (typeof title === 'string' && title.trim()) {
      artifact.title = title.trim().slice(0, 120);
    }
    if (typeof caption === 'string') {
      artifact.caption = caption.trim().slice(0, 400);
    }
    if (typeof archived === 'boolean') {
      artifact.archivedAt = archived ? new Date().toISOString() : undefined;
      if (archived) {
        for (const article of store.articles) {
          article.attachedMediaIds = (article.attachedMediaIds || []).filter((id) => id !== mediaId);
        }
      }
    }
    if (Array.isArray(linkedNodeIds)) {
      artifact.linkedNodeIds = linkedNodeIds.slice(0, 20);
      for (const node of store.graphNodes) {
        const current = new Set(node.attachedMediaIds || []);
        if (artifact.linkedNodeIds.includes(node.id)) {
          current.add(artifact.id);
        } else {
          current.delete(artifact.id);
        }
        node.attachedMediaIds = Array.from(current);
      }
    }

    await saveStore(store);
    res.json({ artifact });
  });

  app.delete('/api/media/:id', async (req, res) => {
    const mediaId = String(req.params.id || '');
    const store = await ensureStore();
    const idx = store.mediaArtifacts.findIndex((m) => m.id === mediaId);
    if (idx === -1) {
      res.status(404).json({ error: 'Media artifact not found.' });
      return;
    }
    const artifact = store.mediaArtifacts[idx];
    artifact.archivedAt = new Date().toISOString();
    for (const article of store.articles) {
      article.attachedMediaIds = (article.attachedMediaIds || []).filter((id) => id !== mediaId);
    }
    for (const node of store.graphNodes) {
      if (node.attachedMediaIds) node.attachedMediaIds = node.attachedMediaIds.filter((id) => id !== mediaId);
    }
    // Keep the original file and metadata; archival only removes it from public publication.
    await saveStore(store);
    res.json({ archivedId: mediaId, retainedOriginal: true });
  });

  // =========================================================================
  // JUAN'S DAILY JOURNEY & AI REAL-WORLD MANHATTAN GROUNDING
  // =========================================================================
  // Founder Desk: authenticated, local-only; never calls a provider or a publication route.
  const privateText = (value: unknown, limit: number) =>
    typeof value === 'string' ? value.trim().slice(0, limit) : '';

  async function createFounderNote(store:Awaited<ReturnType<typeof ensureStore>>,rawNote:string,body:Record<string,unknown>){
    const now = new Date();
    const date = typeof body?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
      ? body.date : now.toISOString().slice(0, 10);
    const entry: JourneyLogEntry = {
      id: crypto.randomUUID(), date, timestamp: date, phase: 'Founder Desk',
      rawNote, epistemic: 'DECLARED', energyMood: 'reflective', culturalFormMood: 'origin',
      systemicTheme: 'Private note', location: '', boroughZone: '', coordinatesLabel: '',
      encounteredOrg: '', manhattanRealWorldSignals: [], aiInsight: '', actionableNextMoves: [],
      nextStep: '', manhattanConnection: '', groundedSources: [], attachedMediaIds: [], linkedNodeIds: [],
    };
    const projectId = privateText(body?.projectId, 100);
    if (projectId && !store.founderProjects?.some(p => p.id === projectId)) {
      return null;
    }
    store.journeyLogs.unshift(entry);
    if (projectId) store.founderWorkflows = [{noteId:entry.id,projectId,title:'',body:'',updatedAt:now.toISOString()}, ...(store.founderWorkflows??[])];
    await saveStore(store);
    return entry;
  }
  app.post('/api/founder/notes',async(req,res)=>{
    const rawNote=privateText(req.body?.text,2200);
    if(!rawNote){res.status(400).json({error:'Write something before saving your note.'});return;}
    const entry=await createFounderNote(await ensureStore(),rawNote,req.body??{});
    if(!entry){res.status(404).json({error:'Proyecto inexistente.'});return;}
    res.status(201).json({entry});
  });

  async function createFounderProject(store: Awaited<ReturnType<typeof ensureStore>>, title:string, body:Record<string,unknown>){
    const projects=store.founderProjects??[];
    const existing=projects.find(project=>project.title.toLowerCase()===title.toLowerCase());
    if(existing)return {project:existing,created:false};
    const now=new Date().toISOString();
    const project:FounderProject={id:crypto.randomUUID(),title,nextAction:privateText(body.nextAction,280),
      description:privateText(body.description,3000),status:'ACTIVE',mediaIds:[],createdAt:now,updatedAt:now};
    store.founderProjects=[project,...projects];
    await saveStore(store);
    return {project,created:true};
  }

  app.post('/api/founder/projects', async (req,res)=>{
    const title=privateText(req.body?.title,120);
    if(!title){res.status(400).json({error:'Give the project a name.'});return;}
    const result=await createFounderProject(await ensureStore(),title,req.body??{});
    res.status(result.created?201:200).json({project:result.project});
  });

  app.patch('/api/founder/projects/:id', async (req,res) => {
    const store=await ensureStore(), project=store.founderProjects?.find(p=>p.id===req.params.id);
    if(!project)return res.status(404).json({error:'Proyecto inexistente.'});
    const body=req.body??{};
    if('title' in body){
      const title=privateText(body.title,120);
      if(!title)return res.status(400).json({error:'Escribe el nombre del proyecto.'});
      if(store.founderProjects?.some(p=>p.id!==project.id&&p.title.toLowerCase()===title.toLowerCase()))return res.status(409).json({error:'Ya existe un proyecto con ese nombre.'});
      project.title=title;
    }
    if('description' in body)project.description=privateText(body.description,3000);
    if('nextAction' in body)project.nextAction=privateText(body.nextAction,280);
    if('status' in body){
      if(!['ACTIVE','PAUSED','COMPLETED'].includes(body.status))return res.status(400).json({error:'Estado inválido.'});
      project.status=body.status;
    }
    if('mediaIds' in body){
      if(!Array.isArray(body.mediaIds)||body.mediaIds.length>100||body.mediaIds.some((id:unknown)=>typeof id!=='string'||!store.mediaArtifacts.some(m=>m.id===id&&!m.archivedAt)))return res.status(400).json({error:'Selecciona archivos existentes y activos.'});
      project.mediaIds=[...new Set<string>(body.mediaIds)];
    }
    project.updatedAt=new Date().toISOString();
    await saveStore(store);return res.json({project});
  });

  async function saveFounderWorkflow(store:Awaited<ReturnType<typeof ensureStore>>,noteId:string,projectId:string,body:Record<string,unknown>){
    if(!store.journeyLogs.some(entry=>entry.id===noteId&&!entry.archivedAt&&!entry.publishedAt)
      ||!store.founderProjects?.some(project=>project.id===projectId))return null;
    const workflow:FounderWorkflow={noteId,projectId,title:privateText(body.title,140),
      body:privateText(body.body,16000),updatedAt:new Date().toISOString()};
    store.founderWorkflows=[workflow,...(store.founderWorkflows??[]).filter(item=>item.noteId!==noteId)];
    await saveStore(store);return workflow;
  }
  app.put('/api/founder/workflows/:noteId',async(req,res)=>{
    const workflow=await saveFounderWorkflow(await ensureStore(),req.params.noteId,privateText(req.body?.projectId,100),req.body??{});
    if(!workflow){res.status(404).json({error:'Choose an active note and an existing project.'});return;}
    res.json({workflow});
  });

  registerDailyFieldRoutes(app,archive);
  registerAgentRoutes(app,agentOptions,'private');
  researchExchange.register(app);
  registerCommandRoutes(app, { archive, projectExists: async (id) => ((await ensureStore()).founderProjects ?? []).some(project => project.id === id) });

  app.post('/api/journey', async (req, res) => {
    try {
      const {
        date,
        phase,
        location,
        boroughZone,
        encounteredOrg,
        energyMood,
        rawNote,
        mood,
        attachedMediaIds,
        linkedNodeIds,
        useRealWorldGrounding,
      } = req.body as {
        date?: string;
        phase?: string;
        location?: string;
        boroughZone?: string;
        encounteredOrg?: string;
        energyMood?: JourneyLogEntry['energyMood'];
        rawNote?: string;
        mood?: string;
        attachedMediaIds?: string[];
        linkedNodeIds?: string[];
        useRealWorldGrounding?: boolean;
      };

      if (!rawNote || typeof rawNote !== 'string' || rawNote.trim().length < 8) {
        res.status(400).json({ error: 'Please write a daily entry of at least 8 characters.' });
        return;
      }

      const safeDate =
        typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
          ? date
          : new Date().toISOString().slice(0, 10);
      const safePhase = (phase || 'Unassigned').slice(0, 80);
      const safeLocation = (location || 'Not specified').slice(0, 100);
      const safeBorough = (boroughZone || 'Not specified').slice(0, 80);
      const safeOrg = (encounteredOrg || 'Not specified').slice(0, 120);
      const allowedEnergy: JourneyLogEntry['energyMood'][] = [
        'reflective',
        'pressured',
        'exploratory',
        'anchored',
      ];
      const safeEnergy: JourneyLogEntry['energyMood'] = allowedEnergy.includes(
        energyMood as JourneyLogEntry['energyMood']
      )
        ? (energyMood as JourneyLogEntry['energyMood'])
        : 'exploratory';

      const safeRawNote = rawNote.trim().slice(0, 2200);
      const allowedMoods = ['origin', 'transit', 'threshold', 'immersion'] as const;
      const safeMood = allowedMoods.includes(mood as (typeof allowedMoods)[number])
        ? (mood as JourneyLogEntry['culturalFormMood'])
        : 'immersion';

      const ai = getAiClient();
      const store = await ensureStore();

      const orgContext = store.investigations
        .map((inv) => `- ${inv.organization} (${inv.district}): ${inv.headline}`)
        .join('\n');

      const shouldGround = useRealWorldGrounding !== false;
      const groundedSources: GroundedSource[] = [];

      let parsed: {
        epistemic: EpistemicState;
        systemicTheme: string;
        manhattanRealWorldSignals: string[];
        aiInsight: string;
        actionableNextMoves: string[];
        manhattanConnection: string;
      } | null = null;

      if (shouldGround) {
        const prompt = `You are SFI's analytical field companion assisting Juan Antonio Marín Liera ("APTYMOK") as he gets to Manhattan and registers his daily life.
Use Google Search to check real-world, current operational facts about Manhattan's organizations, transit, housing, public libraries, or civic systems relevant to Juan's entry.
Honor SFI's epistemic discipline: separate OBSERVED facts from DECLARED intent and HYPOTHESIZED dynamics.

Juan's Daily Entry (${safeDate}):
- Phase: ${safePhase}
- Location / Zone: ${safeLocation} (${safeBorough})
- Organization / System Encountered: ${safeOrg}
- State / Energy: ${safeEnergy}
- Journal Note: "${safeRawNote}"

Active SFI Manhattan Investigations:
${orgContext}

Return ONLY a valid JSON block wrapped in \`\`\`json ... \`\`\` with:
{
  "epistemic": "OBSERVED" | "DECLARED" | "HYPOTHESIZED",
  "systemicTheme": "3-7 word thematic title",
  "manhattanRealWorldSignals": ["2-3 concrete real-world facts/data points about this Manhattan organization or corridor"],
  "aiInsight": "2-3 insightful sentences analyzing Juan's lived experience against Manhattan's institutional realities",
  "actionableNextMoves": ["2 concrete, practical next moves for navigating Manhattan"],
  "manhattanConnection": "how this entry connects to one of Manhattan's organizations or neighborhoods"
}`;

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            tools: [{ googleSearch: {} }],
          },
        });

        parsed = parseJsonSafely(response.text);
        const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (Array.isArray(chunks)) {
          for (const chunk of chunks) {
            if (chunk.web?.uri) {
              groundedSources.push({
                title: chunk.web.title || chunk.web.uri,
                uri: chunk.web.uri,
              });
            }
          }
        }
      } else {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Analyze Juan's daily journey note (${safeDate}) at ${safeLocation} involving ${safeOrg}: "${safeRawNote}". Active Manhattan investigations:\n${orgContext}`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                epistemic: { type: Type.STRING },
                systemicTheme: { type: Type.STRING },
                manhattanRealWorldSignals: { type: Type.ARRAY, items: { type: Type.STRING } },
                aiInsight: { type: Type.STRING },
                actionableNextMoves: { type: Type.ARRAY, items: { type: Type.STRING } },
                manhattanConnection: { type: Type.STRING },
              },
              required: [
                'epistemic',
                'systemicTheme',
                'manhattanRealWorldSignals',
                'aiInsight',
                'actionableNextMoves',
                'manhattanConnection',
              ],
            },
          },
        });
        parsed = parseJsonSafely(response.text);
      }

      if (!parsed) {
        res.status(502).json({ error: 'Unable to parse AI response for daily journey entry.' });
        return;
      }

      const validEpistemic: EpistemicState[] = ['OBSERVED', 'DECLARED', 'HYPOTHESIZED'];
      const epistemic: EpistemicState = validEpistemic.includes(parsed.epistemic)
        ? parsed.epistemic
        : 'DECLARED';

      const now = new Date();
      const formattedTime = `${safeDate} · ${now.toTimeString().slice(0, 5)}`;

      const entry: JourneyLogEntry = {
        id: `JRN-${Date.now().toString(36).toUpperCase()}`,
        date: safeDate,
        timestamp: formattedTime,
        phase: safePhase,
        location: safeLocation,
        boroughZone: safeBorough,
        coordinatesLabel: '40.7580° N, 73.9855° W',
        encounteredOrg: safeOrg,
        energyMood: safeEnergy,
        rawNote: safeRawNote,
        epistemic,
        systemicTheme: parsed.systemicTheme || 'Manhattan Field Observation',
        manhattanRealWorldSignals: Array.isArray(parsed.manhattanRealWorldSignals)
          ? parsed.manhattanRealWorldSignals
          : [],
        aiInsight: parsed.aiInsight || '',
        actionableNextMoves: Array.isArray(parsed.actionableNextMoves)
          ? parsed.actionableNextMoves
          : [],
        nextStep: parsed.actionableNextMoves?.[0] || '',
        manhattanConnection: parsed.manhattanConnection || safeOrg,
        groundedSources,
        attachedMediaIds: Array.isArray(attachedMediaIds) ? attachedMediaIds.slice(0, 12) : [],
        linkedNodeIds: Array.isArray(linkedNodeIds) ? linkedNodeIds.slice(0, 12) : [],
        culturalFormMood: safeMood,
      };

      store.journeyLogs.unshift(entry);
      await saveStore(store);

      res.status(201).json({ entry });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.put('/api/journey/:id', async (req, res) => {
    const id = String(req.params.id || '');
    const store = await ensureStore();
    const entry = store.journeyLogs.find((item) => item.id === id);
    if (!entry) {
      res.status(404).json({ error: 'Journey entry not found.' });
      return;
    }
    if(typeof req.body?.rawNote==='string'&&req.body.rawNote.trim())entry.rawNote=req.body.rawNote.trim().slice(0,2200);
    if (typeof req.body?.archived === 'boolean') {
      entry.archivedAt = req.body.archived ? new Date().toISOString() : undefined;
    }
    if (typeof req.body?.publicExcerpt === 'string') {
      entry.publicExcerpt = req.body.publicExcerpt.trim().slice(0, 1200);
    }
    if (req.body?.published === true) {
      if (!entry.publicExcerpt?.trim()) {
        res.status(400).json({ error: 'A public excerpt is required before publishing a life entry.' });
        return;
      }
      entry.publishedAt = new Date().toISOString();
    } else if (req.body?.published === false) {
      entry.publishedAt = undefined;
    }
    await saveStore(store);
    res.json({ entry });
  });

  app.delete('/api/journey/:id', async (req, res) => {
    const id = String(req.params.id || '');
    const store = await ensureStore();
    const entry = store.journeyLogs.find((item) => item.id === id);
    if (!entry) {
      res.status(404).json({ error: 'Journey entry not found.' });
      return;
    }
    entry.archivedAt = new Date().toISOString();
    await saveStore(store);
    res.json({ archivedId: id, retainedOriginal: true });
  });

  // =========================================================================
  // AI INVESTIGATION OF MANHATTAN ORGANIZATIONS
  // =========================================================================
  app.post('/api/investigate', async (req, res) => {
    try {
      const { organization, challenge, district, useSearchGrounding, deepThinking, saveToDossier } =
        req.body as {
          organization?: string;
          challenge?: string;
          district?: string;
          useSearchGrounding?: boolean;
          deepThinking?: boolean;
          saveToDossier?: boolean;
        };

      if (!organization || typeof organization !== 'string' || organization.trim().length < 2) {
        res.status(400).json({ error: 'Please specify a Manhattan organization or institution.' });
        return;
      }

      const safeOrg = organization.trim().slice(0, 140);
      const safeChallenge = (challenge || 'Systemic operational friction and public access barriers')
        .trim()
        .slice(0, 500);
      const safeDistrict = (district || 'Manhattan, New York City').trim().slice(0, 100);

      // Reuse deliberately published public-source work when live search is unavailable.
      // This is an archive read, NOT a fresh web search or AI-generated finding.
      if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'MY_GEMINI_API_KEY') {
        const store = await ensureStore();
        const alias = safeOrg.toLowerCase();
        const isMyCity = /\bmycity\b|\boti\b|office of technology and innovation/.test(alias);
        const is311 = /\b311\b/.test(alias);
        const article = store.articles.find(a => isMyCity ? a.category === 'Manhattan & Institutions' && a.keywords.some(k => k.toLowerCase() === 'mycity') : is311 && a.category === 'Research & Methods' && a.keywords.some(k => k.toLowerCase() === 'nyc 311'));
        if (!article) return res.status(503).json({ error: 'Live search is unavailable. Published MyCity and NYC 311 inquiries remain available; other organizations require the configured live search provider.' });
        const select = (...labels: string[]) => article.bodyParagraphs.filter(p => labels.some(label => p.startsWith('**'+label+'**'))).map(p=>p.replace(/^\*\*[^*]+\*\*\s*/,''));
        const sources: GroundedSource[] = article.bodyParagraphs.flatMap(p => {
          const value = p.trim();
          return /^https:\/\/(?:comptroller\.nyc\.gov|data\.cityofnewyork\.us)\/[^\s]+$/.test(value) ? [{title: isMyCity ? 'NYC Comptroller primary audit' : 'NYC Open Data · NYC 311',uri:value}] : [];
        });
        if (!sources.length) return res.status(503).json({error:'Published inquiry source links are unavailable. No new search has been run.'});
        const investigation: OrganizationInvestigation = {
          id: 'INV-'+crypto.randomUUID(),
          organization:isMyCity?'NYC Office of Technology and Innovation · MyCity':'NYC 311 · Manhattan',
          district:isMyCity?'Manhattan civic services':'Manhattan Island-Wide',
          sector:'Municipal services',
          headline:article.title,
          summary:'Published source review · no fresh live search. '+article.excerpt,
          observedFacts:select('The case.','Observed in the retained source responses.','Derived.'),
          systemicFrictionPoints:select('Method.','Limitations.'),
          sfiValueAdd:select('Proposed independent test.','Partial RETURN.'),
          hypothesizedDynamics:[],
          knownGaps:[...select('Open questions.','Limitations.','Status.'),'The requested challenge has not been independently investigated beyond this published source record. Current conditions and new conclusions remain unverified.'],
          epistemic:'DECLARED',validation:'PARTIALLY SUPPORTED',
          updatedAt:article.publishedAt,sources,
          coordinates:{x:50,y:50}
        };
        if(saveToDossier === true) {store.investigations.unshift(investigation);await saveStore(store);}
        return res.status(201).json({investigation, sourceMode:'PUBLISHED_SOURCE_REVIEW', liveSearch:false});
      }

      const ai = getAiClient();

      const systemInstruction = `You are SFI's Manhattan Systemic Inquiry Analyst.
Analyze real organizational, operational, or civic access challenges on Manhattan Island where Systemic Friction Institute (SFI) methods—evidence-chain traceability, epistemic labeling (Observed vs. Hypothesized vs. Unknown Gap), and homeostatic load balancing—can add tangible value.
Always be concrete, culturally informed, and scrupulously honest about what is unknown or unverified. Never invent statistics.`;

      let parsedInvestigation: {
        headline: string;
        sector: string;
        summary: string;
        observedFacts: string[];
        systemicFrictionPoints: string[];
        sfiValueAdd: string[];
        hypothesizedDynamics: string[];
        knownGaps: string[];
        epistemic: EpistemicState;
        validation: ValidationState;
      } | null = null;

      const groundedSources: GroundedSource[] = [];

      if (useSearchGrounding) {
        const groundedPrompt = `Investigate "${safeOrg}" in ${safeDistrict}, focusing on: "${safeChallenge}".
Use Google Search to ground your answer in real, current public facts about this Manhattan organization or civic system.
Return ONLY a valid JSON object (wrapped in \`\`\`json ... \`\`\`) with these exact keys:
{
  "headline": "concise editorial headline",
  "sector": "e.g., Public Transit, Cultural Institution, Municipal Housing, Healthcare",
  "summary": "2-3 sentence editorial summary",
  "observedFacts": ["2-3 verifiable facts grounded in public records"],
  "systemicFrictionPoints": ["2-3 specific organizational or handoff bottlenecks"],
  "sfiValueAdd": ["2-3 concrete ways SFI evidence-chain or homeostatic methods add value"],
  "hypothesizedDynamics": ["1-2 testable hypotheses clearly marked as unverified"],
  "knownGaps": ["1-2 explicit data gaps or private records not publicly observable"],
  "epistemic": "OBSERVED" | "HYPOTHESIZED" | "DERIVED",
  "validation": "SUPPORTED" | "PARTIALLY SUPPORTED" | "UNREVIEWED"
}`;

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: groundedPrompt,
          config: {
            systemInstruction,
            tools: [{ googleSearch: {} }],
            ...(deepThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH } } : {}),
          },
        });

        parsedInvestigation = parseJsonSafely(response.text);

        const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
        if (Array.isArray(chunks)) {
          for (const chunk of chunks) {
            if (chunk.web?.uri) {
              groundedSources.push({
                title: chunk.web.title || chunk.web.uri,
                uri: chunk.web.uri,
              });
            }
          }
        }
      } else {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Investigate "${safeOrg}" in ${safeDistrict}, focusing on: "${safeChallenge}". Provide an editorial SFI dossier separating observed realities, systemic friction bottlenecks, concrete SFI value-add, hypotheses, and explicit gaps.`,
          config: {
            systemInstruction,
            ...(deepThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH } } : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                headline: { type: Type.STRING },
                sector: { type: Type.STRING },
                summary: { type: Type.STRING },
                observedFacts: { type: Type.ARRAY, items: { type: Type.STRING } },
                systemicFrictionPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
                sfiValueAdd: { type: Type.ARRAY, items: { type: Type.STRING } },
                hypothesizedDynamics: { type: Type.ARRAY, items: { type: Type.STRING } },
                knownGaps: { type: Type.ARRAY, items: { type: Type.STRING } },
                epistemic: { type: Type.STRING },
                validation: { type: Type.STRING },
              },
              required: [
                'headline',
                'sector',
                'summary',
                'observedFacts',
                'systemicFrictionPoints',
                'sfiValueAdd',
                'hypothesizedDynamics',
                'knownGaps',
                'epistemic',
                'validation',
              ],
            },
          },
        });

        parsedInvestigation = parseJsonSafely(response.text);
      }

      if (!parsedInvestigation) {
        res.status(502).json({
          error: 'Could not structure the AI investigation response. Please try again.',
        });
        return;
      }

      const store = await ensureStore();
      const investigation: OrganizationInvestigation = {
        id: `INV-${Date.now().toString(36).toUpperCase()}`,
        organization: safeOrg,
        district: safeDistrict,
        sector: parsedInvestigation.sector || 'Manhattan Civic Systems',
        headline: parsedInvestigation.headline || `${safeOrg}: Systemic Friction Inquiry`,
        summary: parsedInvestigation.summary || '',
        observedFacts: parsedInvestigation.observedFacts || [],
        systemicFrictionPoints: parsedInvestigation.systemicFrictionPoints || [],
        sfiValueAdd: parsedInvestigation.sfiValueAdd || [],
        hypothesizedDynamics: parsedInvestigation.hypothesizedDynamics || [],
        knownGaps: parsedInvestigation.knownGaps || [],
        epistemic: parsedInvestigation.epistemic || 'HYPOTHESIZED',
        validation: parsedInvestigation.validation || 'UNREVIEWED',
        updatedAt: new Date().toISOString().slice(0, 10),
        sources: groundedSources,
        coordinates: {
          x: 34 + ((store.investigations.length * 11) % 42),
          y: 24 + ((store.investigations.length * 13) % 52),
        },
      };

      if (saveToDossier !== false) {
        store.investigations.unshift(investigation);
        await saveStore(store);
      }

      res.status(201).json({ investigation });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // =========================================================================
  // BLOG DISPATCHES & SEO STUDIO CRUD
  // =========================================================================
  app.post('/api/seo-optimize', async (req, res) => {
    try {
      const { title, draftBody, manhattanDistrict } = req.body as {
        title?: string;
        draftBody?: string;
        manhattanDistrict?: string;
      };

      if (!draftBody || typeof draftBody !== 'string' || draftBody.trim().length < 20) {
        res.status(400).json({ error: 'Provide at least 20 characters of draft prose to optimize.' });
        return;
      }

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Optimize this independent Manhattan editorial dispatch for search discoverability and a broad public audience without losing intellectual integrity or adding clickbait.

Draft Title: ${title || 'Untitled Dispatch'}
Manhattan Area: ${manhattanDistrict || 'Manhattan Island'}
Draft Prose:
${draftBody.slice(0, 4000)}

Return JSON with:
- seoTitle: 38 to 58 characters, compelling and clear
- seoDescription: 125 to 156 characters, actionable summary for search snippets
- slug: clean URL kebab-case slug
- keywords: 4 to 6 natural search phrases
- pullQuote: one striking sentence from or inspired by the draft
- broadAudienceSummary: 1-2 sentence plain-language excerpt`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              seoTitle: { type: Type.STRING },
              seoDescription: { type: Type.STRING },
              slug: { type: Type.STRING },
              keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
              pullQuote: { type: Type.STRING },
              broadAudienceSummary: { type: Type.STRING },
            },
            required: [
              'seoTitle',
              'seoDescription',
              'slug',
              'keywords',
              'pullQuote',
              'broadAudienceSummary',
            ],
          },
        },
      });

      const parsed = parseJsonSafely<{
        seoTitle: string;
        seoDescription: string;
        slug: string;
        keywords: string[];
        pullQuote: string;
        broadAudienceSummary: string;
      }>(response.text);

      if (!parsed) {
        res.status(502).json({ error: 'Failed to parse SEO optimization response.' });
        return;
      }

      res.json(parsed);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  async function publishArticle(store:JournalStoreState, input:any){
    const {
      title,
      subtitle,
      category,
      manhattanDistrict,
      bodyText,
      seoTitle,
      seoDescription,
      keywords,
      pullQuote,
      excerpt,
      linkedNodeIds,
      attachedMediaIds,
    } = input as {
      title?: string;
      subtitle?: string;
      category?: ArticleDispatch['category'];
      manhattanDistrict?: string;
      bodyText?: string;
      seoTitle?: string;
      seoDescription?: string;
      keywords?: string[];
      pullQuote?: string;
      excerpt?: string;
      linkedNodeIds?: string[];
      attachedMediaIds?: string[];
    };

    if (typeof title!=='string'||!title.trim()||title.length>140||typeof bodyText!=='string'||bodyText.trim().length<20||bodyText.length>16000) throw Error('Title and article prose are required.');
    if(category!==undefined&&!isEditorialTopic(category)&&editorialTopic(category)==='Other')throw Error('Unknown editorial topic');
    if(attachedMediaIds?.some(id=>!store.mediaArtifacts.some(m=>m.id===id&&!m.archivedAt)))throw Error('Select active media IDs');
    if(linkedNodeIds?.some(id=>!store.graphNodes.some(n=>n.id===id&&!n.archivedAt)))throw Error('Select active evidence IDs');
    const existing=store.articles.find(a=>a.title===title.trim()&&a.bodyParagraphs.join('\n\n')===bodyText.trim()&&JSON.stringify(a.attachedMediaIds??[])===JSON.stringify(attachedMediaIds??[]));
    if(existing)return {article:existing,reused:true,published:true};
    const paragraphs = bodyText
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    const wordCount = bodyText.trim().split(/\s+/).length;
    const readTimeMinutes = Math.max(2, Math.round(wordCount / 180));

    const safeSlug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 70);

    const article: ArticleDispatch = {
      id: `ART-${crypto.randomUUID()}`,
      slug: `${safeSlug}-${Date.now().toString(36)}`,
      title: title.trim().slice(0, 140),
      subtitle: (subtitle || excerpt || '').trim().slice(0, 220),
      category: category ? editorialTopic(category) : (store.editorialSettings?.defaultTopic??DEFAULT_TOPIC),
      author: 'Juan Antonio Marín Liera (APTYMOK)',
      publishedAt: new Date().toISOString().slice(0, 10),
      readTimeMinutes,
      seoTitle: (seoTitle || title).trim().slice(0, 65),
      seoDescription: (seoDescription || excerpt || bodyText.slice(0, 155)).trim().slice(0, 165),
      keywords:
        Array.isArray(keywords) && keywords.length > 0
          ? keywords.slice(0, 8)
          : ['Manhattan', 'SFI Journal', 'Systemic Friction'],
      epistemic: 'DECLARED',
      manhattanDistrict: (manhattanDistrict || 'Not specified').trim().slice(0, 90),
      excerpt: (excerpt || paragraphs[0] || '').slice(0, 240),
      pullQuote: (pullQuote || `“${paragraphs[0]?.slice(0, 120) || title}”`).trim(),
      bodyParagraphs: paragraphs.length > 0 ? paragraphs : [bodyText.trim()],
      marginNotes: [
        {
          ref: 'Field Log',
          text: `Published to WELL, HERE WE ARE. on ${new Date().toISOString().slice(0, 10)}.`,
        },
      ],
      linkedNodeIds: Array.isArray(linkedNodeIds) ? linkedNodeIds.slice(0, 12) : [],
      attachedMediaIds: Array.isArray(attachedMediaIds) ? attachedMediaIds.slice(0, 12) : [],
    };

    store.articles.unshift(article);
    await saveStore(store);
    return {article,published:true,reused:false};
  }
  async function saveEditorialDraft(store:JournalStoreState,input:any){
    const title=privateText(input.title,140),bodyText=privateText(input.bodyText,16000);
    if(!title||!bodyText)throw Error('Draft title and prose required');
    const previous=input.id?store.articleDrafts?.find(d=>d.id===input.id):undefined;
    if(input.id&&!previous)throw Error('Draft not found');
    const category=input.category??previous?.category??store.editorialSettings?.defaultTopic??DEFAULT_TOPIC;
    if(!isEditorialTopic(category))throw Error('Invalid editorial topic');
    const attachedMediaIds=input.attachedMediaIds??previous?.attachedMediaIds??[];
    const linkedNodeIds=input.linkedNodeIds??previous?.linkedNodeIds??[];
    if(!Array.isArray(attachedMediaIds)||attachedMediaIds.length>12||attachedMediaIds.some(id=>!store.mediaArtifacts.some(m=>m.id===id&&!m.archivedAt)))throw Error('Invalid media links');
    if(!Array.isArray(linkedNodeIds)||linkedNodeIds.length>12||linkedNodeIds.some(id=>!store.graphNodes.some(n=>n.id===id&&!n.archivedAt)))throw Error('Invalid evidence links');
    const draft={id:previous?.id??crypto.randomUUID(),title,bodyText,subtitle:privateText(input.subtitle??previous?.subtitle,220),category,attachedMediaIds,linkedNodeIds,updatedAt:new Date().toISOString()};
    store.articleDrafts=[draft,...(store.articleDrafts??[]).filter(d=>d.id!==draft.id)];
    await saveStore(store);return {draft,published:false};
  }
  async function saveEditorialSettings(store:JournalStoreState,input:any){
    if(!isEditorialTopic(input.defaultTopic))throw Error('Invalid editorial topic');
    store.editorialSettings={defaultTopic:input.defaultTopic};await saveStore(store);return store.editorialSettings;
  }
  app.post('/api/editorial/drafts',async(req,res)=>{
    try{res.json(await saveEditorialDraft(await ensureStore(),req.body??{}));}catch(e){if(e instanceof WriteConflict)throw e;res.status(400).json({error:'Invalid draft or attachments'});}
  });
  app.put('/api/editorial/settings',async(req,res)=>{
    try{res.json(await saveEditorialSettings(await ensureStore(),req.body??{}));}catch(e){if(e instanceof WriteConflict)throw e;res.status(400).json({error:'Invalid editorial preference'});}
  });
  app.post('/api/articles', async (req, res) => {
    try {const result=await publishArticle(await ensureStore(),req.body??{});res.status(result.reused?200:201).json(result);}
    catch(error){if(error instanceof WriteConflict)throw error;res.status(400).json({error:'Invalid article, topic or evidence references, or publication was not confirmed.'});}
  });

  app.put('/api/articles/:id', async (req, res) => {
    const id = String(req.params.id || '');
    const store = await ensureStore();
    const article = store.articles.find((a) => a.id === id);
    if (!article) {
      res.status(404).json({ error: 'Article not found.' });
      return;
    }
    store.articleRevisions.unshift({ id: `REV-${crypto.randomUUID()}`, articleId: article.id, savedAt: new Date().toISOString(), action: 'UPDATED', snapshot: structuredClone(article) });

    const { title, subtitle, category, manhattanDistrict, bodyText, linkedNodeIds, attachedMediaIds, excerpt, seoTitle, seoDescription, pullQuote, keywords } =
      req.body as {
        title?: string;
        subtitle?: string;
        category?: ArticleDispatch['category'];
        manhattanDistrict?: string;
        bodyText?: string;
        linkedNodeIds?: string[];
        attachedMediaIds?: string[];
        excerpt?: string;
        seoTitle?: string;
        seoDescription?: string;
        pullQuote?: string;
        keywords?: string[];
      };

    if (typeof title === 'string' && title.trim()) article.title = title.trim().slice(0, 140);
    if (typeof subtitle === 'string') article.subtitle = subtitle.trim().slice(0, 220);
    if (category) {
      if(!isEditorialTopic(category)&&editorialTopic(category)==='Other'){res.status(400).json({error:'Unknown editorial topic'});return;}
      article.category = editorialTopic(category);
    }
    if (typeof manhattanDistrict === 'string') {
      article.manhattanDistrict = manhattanDistrict.trim().slice(0, 90);
    }
    if (typeof bodyText === 'string' && bodyText.trim().length >= 20) {
      const paragraphs = bodyText
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean);
      article.bodyParagraphs = paragraphs;
      article.excerpt = (paragraphs[0] || '').slice(0, 240);
      article.readTimeMinutes = Math.max(
        2,
        Math.round(bodyText.trim().split(/\s+/).length / 180)
      );
    }
    if (typeof excerpt === 'string' && excerpt.trim()) article.excerpt = excerpt.trim().slice(0, 240);
    if (typeof seoTitle === 'string' && seoTitle.trim()) article.seoTitle = seoTitle.trim().slice(0, 65);
    if (typeof seoDescription === 'string' && seoDescription.trim()) article.seoDescription = seoDescription.trim().slice(0, 165);
    if (typeof pullQuote === 'string' && pullQuote.trim()) article.pullQuote = pullQuote.trim().slice(0, 160);
    if (Array.isArray(keywords)) article.keywords = keywords.filter((k): k is string => typeof k === 'string' && Boolean(k.trim())).slice(0, 8).map(k => k.trim().slice(0, 90));
    if (Array.isArray(linkedNodeIds)) article.linkedNodeIds = linkedNodeIds.slice(0, 12);
    if (Array.isArray(attachedMediaIds)) {
      if(attachedMediaIds.some(id=>!store.mediaArtifacts.some(m=>m.id===id&&!m.archivedAt))){res.status(400).json({error:'Select active media IDs'});return;}
      article.attachedMediaIds=attachedMediaIds.slice(0,12);
    }

    await saveStore(store);
    res.json({ article });
  });

  app.post('/api/articles/:id/restore', async (req, res) => {
    const articleId = String(req.params.id || '');
    const revisionId = typeof req.body?.revisionId === 'string' ? req.body.revisionId : '';
    const store = await ensureStore();
    const revision = store.articleRevisions.find((item) => item.id === revisionId && item.articleId === articleId);
    if (!revision) {
      res.status(404).json({ error: 'Article revision not found.' });
      return;
    }
    const currentIndex = store.articles.findIndex((item) => item.id === articleId);
    if (currentIndex >= 0) {
      const current = store.articles[currentIndex];
      store.articleRevisions.unshift({ id: `REV-${crypto.randomUUID()}`, articleId, savedAt: new Date().toISOString(), action: 'UPDATED', snapshot: structuredClone(current) });
      store.articles[currentIndex] = structuredClone(revision.snapshot);
    } else {
      store.articles.unshift(structuredClone(revision.snapshot));
    }
    await saveStore(store);
    res.json({ article: revision.snapshot, restoredRevisionId: revisionId });
  });

  app.delete('/api/articles/:id', async (req, res) => {
    const id = String(req.params.id || '');
    const store = await ensureStore();
    const idx = store.articles.findIndex((a) => a.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Article not found.' });
      return;
    }
    const [article] = store.articles.splice(idx, 1);
    store.articleRevisions.unshift({ id: `REV-${crypto.randomUUID()}`, articleId: article.id, savedAt: new Date().toISOString(), action: 'UNPUBLISHED', snapshot: structuredClone(article) });
    await saveStore(store);
    res.json({ unpublishedId: id, retainedRevision: true });
  });

  // =========================================================================
  // EVIDENCE GRAPH NODES & EDGES CRUD (Author Console)
  // =========================================================================
  app.post('/api/nodes', async (req, res) => {
    const {
      label,
      family,
      shape,
      epistemic,
      validation,
      project,
      access,
      summary,
      limitation,
      attachedMediaIds,
    } = req.body as Partial<GraphNode>;

    if (!label || typeof label !== 'string' || !label.trim()) {
      res.status(400).json({ error: 'Node label is required.' });
      return;
    }

    const store = await ensureStore();
    const count = store.graphNodes.length;
    const node: GraphNode = {
      id: `N-${Date.now().toString(36).toUpperCase().slice(-5)}`,
      label: label.trim().slice(0, 80),
      family: family || 'Observation',
      shape: shape || 'circle',
      epistemic: epistemic || 'DECLARED',
      validation: validation || 'UNREVIEWED',
      section: 'EVIDENCE WALL',
      project: (project || 'MANHATTAN CHRONICLE').slice(0, 40),
      access: (access as AccessLayer) || 'RESTRICTED',
      eventTime: new Date().toISOString().slice(0, 10),
      createdTime: new Date().toISOString().slice(0, 10),
      x: 160 + ((count * 137) % 620),
      y: 120 + ((count * 97) % 300),
      summary: (summary || 'Field evidence node recorded from SFI Console.').slice(0, 600),
      limitation: (limitation || 'Boundaries and verification criteria remain open.').slice(0, 400),
      attachedMediaIds: Array.isArray(attachedMediaIds) ? attachedMediaIds.slice(0, 12) : [],
    };

    store.graphNodes.push(node);
    await saveStore(store);
    res.status(201).json({ node });
  });

  app.put('/api/nodes/:id', async (req, res) => {
    const id = String(req.params.id || '');
    const store = await ensureStore();
    const node = store.graphNodes.find((n) => n.id === id);
    if (!node) {
      res.status(404).json({ error: 'Node not found.' });
      return;
    }

    const { label, family, shape, epistemic, validation, project, access, summary, limitation, attachedMediaIds, archived } =
      req.body as Partial<GraphNode> & { archived?: boolean };

    if (typeof label === 'string' && label.trim()) node.label = label.trim().slice(0, 80);
    if (family) node.family = family;
    if (shape) node.shape = shape;
    if (epistemic) node.epistemic = epistemic;
    if (validation) node.validation = validation;
    if (typeof project === 'string') node.project = project.trim().slice(0, 40);
    if (access) node.access = access;
    if (typeof summary === 'string') node.summary = summary.trim().slice(0, 600);
    if (typeof limitation === 'string') node.limitation = limitation.trim().slice(0, 400);
    if (Array.isArray(attachedMediaIds)) node.attachedMediaIds = attachedMediaIds.slice(0, 12);
    if (typeof archived === 'boolean') node.archivedAt = archived ? new Date().toISOString() : undefined;

    await saveStore(store);
    res.json({ node });
  });

  app.delete('/api/nodes/:id', async (req, res) => {
    const id = String(req.params.id || '');
    const store = await ensureStore();
    const node = store.graphNodes.find((item) => item.id === id);
    if (!node) {
      res.status(404).json({ error: 'Node not found.' });
      return;
    }
    node.archivedAt = new Date().toISOString();
    // Keep the node, its links, inquiries and attached records for later restoration.
    await saveStore(store);
    res.json({ archivedId: id, retainedRecord: true });
  });

  app.post('/api/edges', async (req, res) => {
    const { source, target, type, verified, style, note } = req.body as Partial<GraphEdge>;
    if (!source || !target || source === target) {
      res.status(400).json({ error: 'Select two distinct nodes to link.' });
      return;
    }

    const store = await ensureStore();
    const hasSrc = store.graphNodes.some((n) => n.id === source);
    const hasTgt = store.graphNodes.some((n) => n.id === target);
    if (!hasSrc || !hasTgt) {
      res.status(404).json({ error: 'Source or target node not found.' });
      return;
    }

    const edge: GraphEdge = {
      source,
      target,
      type: (type || 'REFERENCES').slice(0, 40),
      verified: Boolean(verified),
      style: style || (verified ? 'solid' : 'dashed'),
      note: (note || '').slice(0, 200),
    };
    store.graphEdges.push(edge);
    await saveStore(store);
    res.status(201).json({ edge });
  });

  app.put('/api/edges', async (req, res) => {
    const { source, target, type, archived } = req.body as { source?: string; target?: string; type?: string; archived?: boolean };
    const store = await ensureStore();
    const edge = store.graphEdges.find((item) => item.source === source && item.target === target && item.type === type);
    if (!edge) {
      res.status(404).json({ error: 'Relationship not found.' });
      return;
    }
    if (typeof archived === 'boolean') edge.archivedAt = archived ? new Date().toISOString() : undefined;
    await saveStore(store);
    res.json({ edge });
  });

  app.delete('/api/edges', async (req, res) => {
    const { source, target, type } = req.body as { source?: string; target?: string; type?: string };
    const store = await ensureStore();
    const edge = store.graphEdges.find((item) => item.source === source && item.target === target && (!type || item.type === type));
    if (!edge) {
      res.status(404).json({ error: 'Relationship not found.' });
      return;
    }
    edge.archivedAt = new Date().toISOString();
    await saveStore(store);
    res.json({ archived: true, retainedRelationship: true });
  });

  app.post('/api/nodes/:id/inquiries', async (req, res) => {
    const nodeId = String(req.params.id || '').slice(0, 40);
    const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 240) : '';
    if (!nodeId || !text) {
      res.status(400).json({ error: 'Valid node ID and inquiry text are required.' });
      return;
    }

    const store = await ensureStore();
    if (!store.inquiries[nodeId]) {
      store.inquiries[nodeId] = [];
    }
    const inquiry = {
      id: `INQ-${Date.now().toString(36)}`,
      text,
      createdAt: `${new Date().toISOString().slice(0, 10)} · ${new Date()
        .toTimeString()
        .slice(0, 5)}`,
    };
    store.inquiries[nodeId].unshift(inquiry);
    await saveStore(store);
    res.status(201).json({ inquiry });
  });

  // =========================================================================
  // VITE DEV MIDDLEWARE OR PRODUCTION STATIC ASSETS
  // =========================================================================
  app.use((err:unknown,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{
    if(res.headersSent)return;
    if(err instanceof WriteConflict){res.status(409).json({error:err.message});return;}
    res.status(503).json({error:'No se pudo recuperar o persistir el archivo. No se sustituyó por un registro vacío.'});
  });
  if(serverless){app.use((_req,res)=>res.status(404).json({error:'Route not found.'}));return app;}
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  return app;
}
if(!process.env.VERCEL){
  createApp().then(app=>app.listen(PORT,'0.0.0.0',()=>console.log('Journal running on port '+PORT))).catch(()=>{
    console.error('Journal server failed to start.');process.exit(1);
  });
}


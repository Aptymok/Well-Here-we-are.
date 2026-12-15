import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import { INITIAL_STORE_STATE } from './src/data/sfiSeedData.ts';
import { registerCommandRoutes } from './server-command.ts';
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
  OrganizationInvestigation,
  ValidationState,
} from './src/types.ts';

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.env.JOURNAL_DATA_DIR || path.join(process.cwd(), 'data'));
const STORE_PATH = path.join(DATA_DIR, 'sfi-store.json');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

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

function ensureStore(): JournalStoreState {
  const dir = path.dirname(STORE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(STORE_PATH, JSON.stringify(INITIAL_STORE_STATE, null, 2), 'utf8');
    return structuredClone(INITIAL_STORE_STATE);
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<JournalStoreState>;
    return {
      founderProjects: Array.isArray(parsed.founderProjects) ? parsed.founderProjects : [],
      founderWorkflows: Array.isArray(parsed.founderWorkflows) ? parsed.founderWorkflows : [],
      articles: Array.isArray(parsed.articles) ? parsed.articles : INITIAL_STORE_STATE.articles,
      articleRevisions: Array.isArray(parsed.articleRevisions) ? parsed.articleRevisions : [],
      journeyLogs: Array.isArray(parsed.journeyLogs)
        ? parsed.journeyLogs
        : INITIAL_STORE_STATE.journeyLogs,
      investigations: Array.isArray(parsed.investigations)
        ? parsed.investigations
        : INITIAL_STORE_STATE.investigations,
      mediaArtifacts: Array.isArray(parsed.mediaArtifacts) ? parsed.mediaArtifacts : [],
      graphNodes: Array.isArray(parsed.graphNodes)
        ? parsed.graphNodes
        : INITIAL_STORE_STATE.graphNodes,
      graphEdges: Array.isArray(parsed.graphEdges)
        ? parsed.graphEdges
        : INITIAL_STORE_STATE.graphEdges,
      inquiries: parsed.inquiries || INITIAL_STORE_STATE.inquiries,
    };
  } catch {
    // Never replace an unreadable archive with an empty seed; preserve the original for recovery.
    throw new Error('The journal archive could not be read. The original file was left untouched.');
  }
}

function saveStore(state: JournalStoreState): void {
  const dir = path.dirname(STORE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const temporaryPath = `${STORE_PATH}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(temporaryPath, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(temporaryPath, STORE_PATH);
}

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

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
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
  app.get('/robots.txt', (req, res) => {
    const baseUrl = getBaseUrl(req);
    res.type('text/plain').send(`User-agent: *\nAllow: /\nSitemap: ${baseUrl}/sitemap.xml\n`);
  });

  app.get('/sitemap.xml', (req, res) => {
    const store = ensureStore();
    const baseUrl = getBaseUrl(req);
    const urls = [
      { loc: `${baseUrl}/`, priority: '1.0' },
      ...store.articles.map((art) => ({
        loc: `${baseUrl}/?article=${encodeURIComponent(art.slug)}`,
        lastmod: art.publishedAt,
        priority: '0.8',
      })),
    ];

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${escapeXml(u.loc)}</loc>
    ${'lastmod' in u ? `<lastmod>${escapeXml(u.lastmod)}</lastmod>` : ''}
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>`;
    res.type('application/xml').send(xml);
  });

  app.get('/feed.xml', (req, res) => {
    const store = ensureStore();
    const baseUrl = getBaseUrl(req);
    const items = store.articles
      .map(
        (art) => `    <item>
      <title>${escapeXml(art.title)}</title>
      <link>${escapeXml(`${baseUrl}/?article=${encodeURIComponent(art.slug)}`)}</link>
      <guid>${escapeXml(art.id)}</guid>
      <pubDate>${new Date(art.publishedAt).toUTCString()}</pubDate>
      <description>${escapeXml(art.seoDescription)}</description>
      <category>${escapeXml(art.category)}</category>
    </item>`
      )
      .join('\n');

    const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>WELL, HERE WE ARE.</title>
    <link>${escapeXml(baseUrl)}</link>
    <description>A personal journal of life, work, experiments, ideas, encounters, and the journey toward new places and possibilities.</description>
    <language>en-us</language>
${items}
  </channel>
</rss>`;
    res.type('application/rss+xml').send(rss);
  });

  // =========================================================================
  // ADMIN AUTHENTICATION — fail closed until both deployment secrets exist
  // =========================================================================
  app.post('/api/admin/login', (req, res) => {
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
    const payload = Buffer.from(JSON.stringify({ exp: Date.now() + 8 * 60 * 60 * 1000 })).toString('base64url');
    const signature = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
    const secure = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.setHeader('Set-Cookie', `sfi_admin=${payload}.${signature}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${secure ? '; Secure' : ''}`);
    res.json({ authenticated: true });
  });

  app.get('/api/admin/session', (req, res) => {
    res.json({ authenticated: readAdminSession(req) });
  });

  app.post('/api/admin/logout', (req, res) => {
    const secure = req.secure || req.headers['x-forwarded-proto'] === 'https';
    res.setHeader('Set-Cookie', `sfi_admin=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure ? '; Secure' : ''}`);
    res.json({ authenticated: false });
  });

  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.path === '/admin/login' || req.path === '/admin/session' || req.path === '/admin/logout') return next();
    if (req.method === 'GET' && req.path === '/state') return next();
    if (req.method === 'GET' && req.path.startsWith('/media/file/')) {
      if (readAdminSession(req)) return next();
      const filename = path.basename(req.path);
      const store = ensureStore();
      const artifact = store.mediaArtifacts.find((item) => path.basename(item.url) === filename);
      const isPublic = artifact && store.articles.some((article) => (article.attachedMediaIds || []).includes(artifact.id));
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
  app.get('/api/state', (req, res) => {
    const store = ensureStore();
    res.json(readAdminSession(req) && req.query.view !== 'public' ? store : publicJournalState(store));
  });

  // =========================================================================
  // MEDIA VAULT UPLOAD & SERVING (Photos, Videos, Audio Talks / Pláticas, Docs)
  // =========================================================================
  app.post(
    '/api/media',
    express.raw({ type: '*/*', limit: '20mb' }),
    (req, res) => {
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
      const targetPath = path.resolve(UPLOADS_DIR, safeFilename);
      if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination.' });
        return;
      }

      fs.writeFileSync(targetPath, buf);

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

      const store = ensureStore();
      store.mediaArtifacts.unshift(artifact);

      // Attach back-references on linked graph nodes
      for (const node of store.graphNodes) {
        if (rawNodeIds.includes(node.id)) {
          node.attachedMediaIds = Array.from(
            new Set([...(node.attachedMediaIds || []), artifact.id])
          );
        }
      }

      saveStore(store);
      res.status(201).json({ artifact });
    }
  );

  app.get('/api/media/file/:filename', (req, res) => {
    const filename = path.basename(String(req.params.filename || ''));
    const resolved = path.resolve(UPLOADS_DIR, filename);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Media artifact not found.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', 'inline');
    res.sendFile(resolved);
  });

  app.put('/api/media/:id', (req, res) => {
    const mediaId = String(req.params.id || '');
    const { title, caption, linkedNodeIds, archived } = req.body as {
      title?: string;
      caption?: string;
      linkedNodeIds?: string[];
      archived?: boolean;
    };

    const store = ensureStore();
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

    saveStore(store);
    res.json({ artifact });
  });

  app.delete('/api/media/:id', (req, res) => {
    const mediaId = String(req.params.id || '');
    const store = ensureStore();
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
    saveStore(store);
    res.json({ archivedId: mediaId, retainedOriginal: true });
  });

  // =========================================================================
  // JUAN'S DAILY JOURNEY & AI REAL-WORLD MANHATTAN GROUNDING
  // =========================================================================
  // Founder Desk: authenticated, local-only; never calls a provider or a publication route.
  const privateText = (value: unknown, limit: number) =>
    typeof value === 'string' ? value.trim().slice(0, limit) : '';

  app.post('/api/founder/notes', (req, res) => {
    const rawNote = privateText(req.body?.text, 2200);
    if (!rawNote) {
      res.status(400).json({ error: 'Write something before saving your note.' });
      return;
    }
    const now = new Date();
    const date = typeof req.body?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.date)
      ? req.body.date : now.toISOString().slice(0, 10);
    const entry: JourneyLogEntry = {
      id: crypto.randomUUID(), date, timestamp: date, phase: 'Founder Desk',
      rawNote, epistemic: 'DECLARED', energyMood: 'reflective', culturalFormMood: 'origin',
      systemicTheme: 'Private note', location: '', boroughZone: '', coordinatesLabel: '',
      encounteredOrg: '', manhattanRealWorldSignals: [], aiInsight: '', actionableNextMoves: [],
      nextStep: '', manhattanConnection: '', groundedSources: [], attachedMediaIds: [], linkedNodeIds: [],
    };
    const store = ensureStore();
    store.journeyLogs.unshift(entry);
    saveStore(store);
    res.status(201).json({ entry });
  });

  app.post('/api/founder/projects', (req, res) => {
    const title = privateText(req.body?.title, 120);
    if (!title) {
      res.status(400).json({ error: 'Give the project a name.' });
      return;
    }
    const store = ensureStore();
    const projects = store.founderProjects ?? [];
    const existing = projects.find((project) => project.title.toLowerCase() === title.toLowerCase());
    if (existing) {
      res.status(200).json({ project: existing });
      return;
    }
    const project: FounderProject = {
      id: crypto.randomUUID(), title, nextAction: privateText(req.body?.nextAction, 280),
    };
    store.founderProjects = [project, ...projects];
    saveStore(store);
    res.status(201).json({ project });
  });

  app.put('/api/founder/workflows/:noteId', (req, res) => {
    const store = ensureStore();
    const noteId = req.params.noteId;
    const projectId = privateText(req.body?.projectId, 100);
    if (!store.journeyLogs.some((entry) => entry.id === noteId && !entry.archivedAt && !entry.publishedAt)
      || !store.founderProjects?.some((project) => project.id === projectId)) {
      res.status(404).json({ error: 'Choose an active note and an existing project.' });
      return;
    }
    const workflow: FounderWorkflow = {
      noteId, projectId, title: privateText(req.body?.title, 140),
      body: privateText(req.body?.body, 16000), updatedAt: new Date().toISOString(),
    };
    store.founderWorkflows = [workflow, ...(store.founderWorkflows ?? []).filter((item) => item.noteId !== noteId)];
    saveStore(store);
    res.json({ workflow });
  });

  registerCommandRoutes(app, { dataDir: DATA_DIR, projectExists: (id) => (ensureStore().founderProjects ?? []).some(project => project.id === id) });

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
      const store = ensureStore();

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
      saveStore(store);

      res.status(201).json({ entry });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.put('/api/journey/:id', (req, res) => {
    const id = String(req.params.id || '');
    const store = ensureStore();
    const entry = store.journeyLogs.find((item) => item.id === id);
    if (!entry) {
      res.status(404).json({ error: 'Journey entry not found.' });
      return;
    }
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
    saveStore(store);
    res.json({ entry });
  });

  app.delete('/api/journey/:id', (req, res) => {
    const id = String(req.params.id || '');
    const store = ensureStore();
    const entry = store.journeyLogs.find((item) => item.id === id);
    if (!entry) {
      res.status(404).json({ error: 'Journey entry not found.' });
      return;
    }
    entry.archivedAt = new Date().toISOString();
    saveStore(store);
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

      const store = ensureStore();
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
        saveStore(store);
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

  app.post('/api/articles', (req, res) => {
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
    } = req.body as {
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

    if (!title || !bodyText || bodyText.trim().length < 20) {
      res.status(400).json({ error: 'Title and article prose are required.' });
      return;
    }

    const store = ensureStore();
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
      id: `ART-${Date.now().toString(36).toUpperCase()}`,
      slug: `${safeSlug}-${Date.now().toString(36)}`,
      title: title.trim().slice(0, 140),
      subtitle: (subtitle || excerpt || '').trim().slice(0, 220),
      category: category || 'Founder Chronicles',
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
    saveStore(store);
    res.status(201).json({ article });
  });

  app.put('/api/articles/:id', (req, res) => {
    const id = String(req.params.id || '');
    const store = ensureStore();
    const article = store.articles.find((a) => a.id === id);
    if (!article) {
      res.status(404).json({ error: 'Article not found.' });
      return;
    }
    store.articleRevisions.unshift({ id: `REV-${crypto.randomUUID()}`, articleId: article.id, savedAt: new Date().toISOString(), action: 'UPDATED', snapshot: structuredClone(article) });

    const { title, subtitle, category, manhattanDistrict, bodyText, linkedNodeIds, attachedMediaIds } =
      req.body as {
        title?: string;
        subtitle?: string;
        category?: ArticleDispatch['category'];
        manhattanDistrict?: string;
        bodyText?: string;
        linkedNodeIds?: string[];
        attachedMediaIds?: string[];
      };

    if (typeof title === 'string' && title.trim()) article.title = title.trim().slice(0, 140);
    if (typeof subtitle === 'string') article.subtitle = subtitle.trim().slice(0, 220);
    if (category) article.category = category;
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
    if (Array.isArray(linkedNodeIds)) article.linkedNodeIds = linkedNodeIds.slice(0, 12);
    if (Array.isArray(attachedMediaIds)) article.attachedMediaIds = attachedMediaIds.slice(0, 12);

    saveStore(store);
    res.json({ article });
  });

  app.post('/api/articles/:id/restore', (req, res) => {
    const articleId = String(req.params.id || '');
    const revisionId = typeof req.body?.revisionId === 'string' ? req.body.revisionId : '';
    const store = ensureStore();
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
    saveStore(store);
    res.json({ article: revision.snapshot, restoredRevisionId: revisionId });
  });

  app.delete('/api/articles/:id', (req, res) => {
    const id = String(req.params.id || '');
    const store = ensureStore();
    const idx = store.articles.findIndex((a) => a.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'Article not found.' });
      return;
    }
    const [article] = store.articles.splice(idx, 1);
    store.articleRevisions.unshift({ id: `REV-${crypto.randomUUID()}`, articleId: article.id, savedAt: new Date().toISOString(), action: 'UNPUBLISHED', snapshot: structuredClone(article) });
    saveStore(store);
    res.json({ unpublishedId: id, retainedRevision: true });
  });

  // =========================================================================
  // EVIDENCE GRAPH NODES & EDGES CRUD (Author Console)
  // =========================================================================
  app.post('/api/nodes', (req, res) => {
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

    const store = ensureStore();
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
    saveStore(store);
    res.status(201).json({ node });
  });

  app.put('/api/nodes/:id', (req, res) => {
    const id = String(req.params.id || '');
    const store = ensureStore();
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

    saveStore(store);
    res.json({ node });
  });

  app.delete('/api/nodes/:id', (req, res) => {
    const id = String(req.params.id || '');
    const store = ensureStore();
    const node = store.graphNodes.find((item) => item.id === id);
    if (!node) {
      res.status(404).json({ error: 'Node not found.' });
      return;
    }
    node.archivedAt = new Date().toISOString();
    // Keep the node, its links, inquiries and attached records for later restoration.
    saveStore(store);
    res.json({ archivedId: id, retainedRecord: true });
  });

  app.post('/api/edges', (req, res) => {
    const { source, target, type, verified, style, note } = req.body as Partial<GraphEdge>;
    if (!source || !target || source === target) {
      res.status(400).json({ error: 'Select two distinct nodes to link.' });
      return;
    }

    const store = ensureStore();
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
    saveStore(store);
    res.status(201).json({ edge });
  });

  app.put('/api/edges', (req, res) => {
    const { source, target, type, archived } = req.body as { source?: string; target?: string; type?: string; archived?: boolean };
    const store = ensureStore();
    const edge = store.graphEdges.find((item) => item.source === source && item.target === target && item.type === type);
    if (!edge) {
      res.status(404).json({ error: 'Relationship not found.' });
      return;
    }
    if (typeof archived === 'boolean') edge.archivedAt = archived ? new Date().toISOString() : undefined;
    saveStore(store);
    res.json({ edge });
  });

  app.delete('/api/edges', (req, res) => {
    const { source, target, type } = req.body as { source?: string; target?: string; type?: string };
    const store = ensureStore();
    const edge = store.graphEdges.find((item) => item.source === source && item.target === target && (!type || item.type === type));
    if (!edge) {
      res.status(404).json({ error: 'Relationship not found.' });
      return;
    }
    edge.archivedAt = new Date().toISOString();
    saveStore(store);
    res.json({ archived: true, retainedRelationship: true });
  });

  app.post('/api/nodes/:id/inquiries', (req, res) => {
    const nodeId = String(req.params.id || '').slice(0, 40);
    const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 240) : '';
    if (!nodeId || !text) {
      res.status(400).json({ error: 'Valid node ID and inquiry text are required.' });
      return;
    }

    const store = ensureStore();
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
    saveStore(store);
    res.status(201).json({ inquiry });
  });

  // =========================================================================
  // VITE DEV MIDDLEWARE OR PRODUCTION STATIC ASSETS
  // =========================================================================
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SFI Manhattan Journal running at http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});

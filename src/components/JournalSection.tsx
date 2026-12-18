import React, { useEffect, useState } from 'react';
import { BookOpen, Globe, Search, Share2, Sparkles, Check } from 'lucide-react';
import { EDITORIAL_TOPICS, DEFAULT_TOPIC, editorialTopic } from '../lib/editorial';
import type { ArticleDispatch, GraphNode, MediaArtifact } from '../types';

interface JournalSectionProps {
  articles: ArticleDispatch[];
  mediaArtifacts?: MediaArtifact[];
  graphNodes?: GraphNode[];
  onPublishArticle: (article: ArticleDispatch) => void;
  allowAuthoring?: boolean;
}

const CATEGORIES: Array<'All' | ArticleDispatch['category']> = ['All', ...EDITORIAL_TOPICS];

// Render the author's lightweight editorial markup as React elements, never raw HTML.
function editorialInline(value: string): React.ReactNode[] {
  if (/^https:\/\/[^\s]+$/.test(value.trim())) {
    const url = value.trim();
    return [<a key="source" href={url} target="_blank" rel="noreferrer" className="break-all underline text-[var(--accent-primary)]">{url}</a>];
  }
  return value.split(/(\*\*[^*\n]+\*\*|~~[^~\n]+~~|\*[^*\n]+\*|_[^_\n]+_)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) return <strong key={i} className="font-semibold">{part.slice(2,-2)}</strong>;
    if (part.startsWith('~~') && part.endsWith('~~') && part.length > 4) return <del key={i} className="text-[var(--text-muted)]">{part.slice(2,-2)}</del>;
    if ((part.startsWith('*') && part.endsWith('*') || part.startsWith('_') && part.endsWith('_')) && part.length > 2) return <em key={i}>{part.slice(1,-1)}</em>;
    return part;
  });
}
function editorialBlock(para: string, i: number): React.ReactNode {
  const block = para.trim();
  if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(block)) return <hr key={i} className="my-8 border-0 border-t border-[var(--border-hairline)]" />;
  const heading = block.match(/^(#{1,6})\s+(.+)$/);
  if (heading) {
    const prominent = heading[1].length <= 2;
    const Heading = prominent ? 'h3' : 'h4';
    return <Heading key={i} className={prominent ? 'font-display text-3xl sm:text-4xl leading-tight text-[var(--text-ink)]' : 'font-display text-xl sm:text-2xl leading-snug text-[var(--text-ink)]'}>{editorialInline(heading[2])}</Heading>;
  }
  return <p key={i} className="text-[16px] leading-[1.8] whitespace-pre-line text-[var(--text-ink)]">{editorialInline(block)}</p>;
}
function hasEditorialHeading(article: ArticleDispatch, value: string): boolean {
  return Boolean(value) && article.bodyParagraphs.slice(0, 7).some(para => para.match(/^#{1,6}\s+(.+)$/)?.[1].trim() === value.trim());
}


export const JournalSection: React.FC<JournalSectionProps> = ({
  articles,
  mediaArtifacts = [],
  graphNodes = [],
  onPublishArticle,
  allowAuthoring = false,
}) => {
  const [selectedCategory, setSelectedCategory] =
    useState<'All' | ArticleDispatch['category']>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSlug, setActiveSlug] = useState<string>(articles[0]?.slug || '');
  const [showStudio, setShowStudio] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Composer / SEO Studio state
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDistrict, setDraftDistrict] = useState('Upper West Side, Manhattan');
  const [draftCategory, setDraftCategory] =
    useState<ArticleDispatch['category']>(DEFAULT_TOPIC);
  const [draftBody, setDraftBody] = useState('');
  const [seoResult, setSeoResult] = useState<{
    seoTitle: string;
    seoDescription: string;
    slug: string;
    keywords: string[];
    pullQuote: string;
    broadAudienceSummary: string;
  } | null>(null);
  const [optimizing, setOptimizing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [studioError, setStudioError] = useState<string | null>(null);

  // Sync URL ?article= query param for SEO deep linking
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const slugFromUrl = params.get('article');
    if (slugFromUrl && articles.some((a) => a.slug === slugFromUrl)) {
      setActiveSlug(slugFromUrl);
    }
  }, [articles]);

  const filtered = articles.filter((art) => {
    const matchesCat = selectedCategory === 'All' || editorialTopic(art.category) === selectedCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      art.title.toLowerCase().includes(q) ||
      art.category.toLowerCase().includes(q) ||
      art.excerpt.toLowerCase().includes(q) ||
      art.manhattanDistrict.toLowerCase().includes(q) ||
      art.keywords.some((k) => k.toLowerCase().includes(q));
    return matchesCat && matchesSearch;
  });

  const activeArticle =
    filtered.find((a) => a.slug === activeSlug) || filtered[0];

  // Keep the root page's identity. Only the legacy interactive article link gets an article canonical.
  useEffect(() => {
    const slug = new URLSearchParams(window.location.search).get('article');
    if (!activeArticle || slug !== activeArticle.slug) return;
    const canonical = 'https://well-here-we-are-systemfrictioninstitute.vercel.app/articles/' + encodeURIComponent(activeArticle.slug);
    document.title = `${activeArticle.seoTitle} | Juan Antonio Marín Liera · WELL, HERE WE ARE.`;
    document.querySelector('meta[name="description"]')?.setAttribute('content', activeArticle.seoDescription);
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', canonical);
    for (const property of ['og:title','twitter:title']) document.querySelector(`meta[property="${property}"],meta[name="${property}"]`)?.setAttribute('content',document.title);
    for (const property of ['og:description','twitter:description']) document.querySelector(`meta[property="${property}"],meta[name="${property}"]`)?.setAttribute('content',activeArticle.seoDescription);
    document.querySelector('meta[property="og:url"]')?.setAttribute('content',canonical);
    const ldEl=document.getElementById('sfi-jsonld');
    if(ldEl) ldEl.textContent=JSON.stringify({'@context':'https://schema.org','@type':'BlogPosting',headline:activeArticle.title,description:activeArticle.seoDescription,author:{'@type':'Person',name:'Juan Antonio Marín Liera',alternateName:'APTYMOK',url:'https://well-here-we-are-systemfrictioninstitute.vercel.app/about/juan-antonio-marin-liera'},datePublished:activeArticle.publishedAt,mainEntityOfPage:canonical,url:canonical});
  }, [activeArticle]);

  const selectArticle = (slug: string) => {
    setActiveSlug(slug);
    const url = new URL(window.location.href);
    url.searchParams.set('article', slug);
    window.history.replaceState({}, '', url.toString());
  };

  const handleCopyPermalink = async () => {
    if (!activeArticle) return;
    const shareUrl = `https://well-here-we-are-systemfrictioninstitute.vercel.app/articles/${encodeURIComponent(activeArticle.slug)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleOptimizeSeo = async () => {
    setStudioError(null);
    setOptimizing(true);
    try {
      const res = await fetch('/api/seo-optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: draftTitle,
          draftBody,
          manhattanDistrict: draftDistrict,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Optimization failed');
      }
      setSeoResult(data);
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Unable to optimize draft.');
    } finally {
      setOptimizing(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setStudioError(null);
    setPublishing(true);
    try {
      const res = await fetch('/api/articles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: draftTitle,
          category: draftCategory,
          manhattanDistrict: draftDistrict,
          bodyText: draftBody,
          seoTitle: seoResult?.seoTitle,
          seoDescription: seoResult?.seoDescription,
          keywords: seoResult?.keywords,
          pullQuote: seoResult?.pullQuote,
          excerpt: seoResult?.broadAudienceSummary,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Publishing failed');
      }
      onPublishArticle(data.article);
      selectArticle(data.article.slug);
      setDraftTitle('');
      setDraftBody('');
      setSeoResult(null);
      setShowStudio(false);
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Unable to publish dispatch.');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <section id="journal-section" className="py-12 sm:py-16 border-b border-[var(--border-hairline)]">
      {/* Section Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
        <div className="space-y-2 max-w-2xl">
          <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--accent-primary)]">
            04. The Dispatches · Independent Editorial Broadsheet
          </div>
          <h2 className="font-display text-3xl sm:text-4xl text-[var(--text-ink)] font-medium">
            Essays, observations and public dispatches
          </h2>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
            Personal reflections, institutional questions and ideas in writing. Browse by topic, not by private workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <a
            href="/feed.xml"
            target="_blank"
            rel="noreferrer"
            className="px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] font-mono text-xs text-[var(--text-ink)] hover:border-[var(--accent-primary)] transition whitespace-nowrap"
          >
            RSS Feed
          </a>
          <a
            href="/sitemap.xml"
            target="_blank"
            rel="noreferrer"
            className="px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] font-mono text-xs text-[var(--text-ink)] hover:border-[var(--accent-primary)] transition whitespace-nowrap"
          >
            XML Sitemap
          </a>
          {allowAuthoring && <button
            type="button"
            onClick={() => setShowStudio((v) => !v)}
            className="px-4 py-2 rounded-lg font-medium text-xs transition whitespace-nowrap cursor-pointer"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-primary-ink)',
            }}
          >
            {showStudio ? 'Close Editorial Studio' : 'Write & Optimize Dispatch'}
          </button>}
        </div>
      </div>

      {/* Collapsible Writer & SEO Studio */}
      {allowAuthoring && showStudio && (
        <form
          onSubmit={handlePublish}
          className="mb-10 p-6 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-strong)] space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
            <div>
              <h3 className="font-display text-2xl text-[var(--text-ink)]">
                Independent Dispatch Composer &amp; Search Optimizer
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Draft in natural prose, then refine search titles, snippets, and Schema.org tags
                for broad discoverability.
              </p>
            </div>
            <button
              type="button"
              onClick={handleOptimizeSeo}
              disabled={optimizing || draftBody.trim().length < 20}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[var(--accent-primary)] text-xs font-medium text-[var(--accent-primary)] hover:bg-[var(--bg-surface)] disabled:opacity-50 transition cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {optimizing ? 'Refining Metadata...' : 'Optimize for Search & Audience'}
            </button>
          </div>

          {studioError && (
            <div className="p-3 rounded-lg bg-[var(--bg-surface)] border border-[var(--accent-friction)] text-xs text-[var(--accent-friction)]">
              {studioError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 space-y-1.5">
              <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Headline
              </label>
              <input
                type="text"
                required
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="e.g., How Morning Deliveries Reshaped SoHo Sidewalks"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm text-[var(--text-ink)] focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Topic
              </label>
              <select
                value={draftCategory}
                onChange={(e) => setDraftCategory(e.target.value as ArticleDispatch['category'])}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm text-[var(--text-ink)] focus:outline-none focus:border-[var(--accent-primary)]"
              >
                {CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Manhattan Neighborhood / Corridor
            </label>
            <input
              type="text"
              value={draftDistrict}
              onChange={(e) => setDraftDistrict(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm text-[var(--text-ink)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Article Prose (Separate paragraphs with blank lines)
            </label>
            <textarea
              required
              rows={5}
              value={draftBody}
              onChange={(e) => setDraftBody(e.target.value)}
              placeholder="Write your observation, civic investigation, or field note..."
              className="w-full px-3.5 py-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm text-[var(--text-ink)] leading-relaxed focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          {seoResult && (
            <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-3">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-verified)]">
                Search Snippet Preview &amp; Discoverability Check
              </div>
              <div className="space-y-1">
                <div className="text-base font-medium text-[var(--accent-secondary)]">
                  {seoResult.seoTitle}{' '}
                  <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                    ({seoResult.seoTitle.length} chars)
                  </span>
                </div>
                <div className="font-mono text-[11px] text-[var(--accent-verified)]">
                  /?article={seoResult.slug}
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {seoResult.seoDescription}{' '}
                  <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                    ({seoResult.seoDescription.length} chars)
                  </span>
                </p>
              </div>
              <div className="font-mono text-[11px] text-[var(--text-muted)]">
                Keywords: {seoResult.keywords.join(' · ')}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowStudio(false)}
              className="px-4 py-2 rounded-lg border border-[var(--border-hairline)] text-xs text-[var(--text-secondary)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={publishing}
              className="px-5 py-2 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-primary-ink)',
              }}
            >
              {publishing ? 'Publishing...' : 'Publish to Broadsheet'}
            </button>
          </div>
        </form>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-8">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-ink)]'
                    : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-ink)]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-72 shrink-0">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search essays, districts, topics..."
            aria-label="Search blog dispatches"
            className="w-full pl-9 pr-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs text-[var(--text-ink)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)]"
          />
        </div>
      </div>

      {/* Two-Column Broadsheet: Left Index List + Right Reading Canvas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Archive List (4 Cols) */}
        <div className="lg:col-span-4 space-y-3">
          {filtered.length === 0 ? (
            <div className="p-6 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm text-[var(--text-muted)]">
              No dispatches match that topic or search term.
            </div>
          ) : (
            filtered.map((art) => {
              const isSelected = activeArticle?.id === art.id;
              return (
                <a
                  key={art.id}
                  href={'/articles/'+encodeURIComponent(art.slug)}
                  onClick={(e) => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && e.button===0) {e.preventDefault();selectArticle(art.slug);} }}
                  className={`block w-full text-left p-5 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--bg-elevated)] border-[var(--accent-primary)]'
                      : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)] tabular-nums">
                    <span>{editorialTopic(art.category)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{art.publishedAt}</span>
                    <span aria-hidden="true">·</span>
                    <span>{art.readTimeMinutes} min read</span>
                  </div>
                  <h3 className="font-display text-xl text-[var(--text-ink)] font-medium mt-2 leading-snug">
                    {art.title}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-2 line-clamp-2 leading-relaxed">
                    {art.excerpt}
                  </p>
                  <div className="font-mono text-[10px] text-[var(--text-muted)] mt-3">
                    {art.manhattanDistrict} · {art.epistemic}
                  </div>
                </a>
              );
            })
          )}
        </div>

        {/* Broadsheet Reading Column (8 Cols) */}
        {activeArticle && (
          <article className="lg:col-span-8 bg-[var(--bg-elevated)] border border-[var(--border-hairline)] rounded-2xl p-6 sm:p-10">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-[var(--border-hairline)]">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)] tabular-nums">
                <span className="font-medium text-[var(--accent-primary)]">
                  {editorialTopic(activeArticle.category)}
                </span>
                <span aria-hidden="true">·</span>
                <span>{activeArticle.manhattanDistrict}</span>
                <span aria-hidden="true">·</span>
                <span>{activeArticle.publishedAt}</span>
                <span aria-hidden="true">·</span>
                <span>{activeArticle.readTimeMinutes} min read</span>
              </div>

              <a href={'/articles/'+encodeURIComponent(activeArticle.slug)} className="inline-flex items-center text-xs underline text-[var(--text-secondary)]">Read full article page</a>
              <button
                type="button"
                onClick={handleCopyPermalink}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-ink)] transition cursor-pointer whitespace-nowrap"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                {copiedLink ? 'Permalink Copied' : 'Share Link'}
              </button>
            </div>

            <div className="mt-6 space-y-3 max-w-2xl">
              {!hasEditorialHeading(activeArticle, activeArticle.title) && <h3
                className="font-display text-3xl sm:text-4xl text-[var(--text-ink)] font-medium leading-tight"
                style={{ textWrap: 'balance' }}
              >
                {activeArticle.title}
              </h3>}
              {!hasEditorialHeading(activeArticle, activeArticle.subtitle) && <p className="text-base sm:text-lg text-[var(--text-secondary)] leading-relaxed">
                {activeArticle.subtitle}
              </p>}
              <div className="font-mono text-xs text-[var(--text-muted)] pt-1">
                By <a href="/about/juan-antonio-marin-liera" rel="author" className="underline">{activeArticle.author}</a> · Epistemic status: {activeArticle.epistemic}
              </div>
            </div>

            {mediaArtifacts.filter(m=>!m.archivedAt&&activeArticle.attachedMediaIds?.includes(m.id)).map(m=><figure key={m.id} className="mt-6">
              {m.kind==='photo'?<img src={m.url} alt={m.title} className="max-w-full max-h-[480px] object-contain" loading="lazy"/>:m.kind==='video'?<video src={m.url} controls preload="metadata" className="max-w-full"/>:m.kind==='talk'?<audio src={m.url} controls preload="metadata"/>:<a href={m.url} target="_blank" rel="noreferrer">{m.title}</a>}
              {m.caption&&<figcaption className="text-xs text-[var(--text-muted)] mt-2">{m.caption}</figcaption>}
            </figure>)}

            {/* Asymmetric Reading Canvas + Margin Notes */}
            <div className="mt-8 grid grid-cols-1 xl:grid-cols-12 gap-8">
              <div className="xl:col-span-8 space-y-5 max-w-prose">
                {activeArticle.bodyParagraphs.map(editorialBlock)}

                {/* Editorial Pull Quote (Hairline top/bottom dividers, no thick left bar) */}
                <blockquote className="my-8 py-6 border-y border-[var(--border-hairline)] font-display italic text-2xl text-[var(--text-ink)] leading-snug">
                  {activeArticle.pullQuote}
                </blockquote>
              </div>

              {/* Margin Notes & Search Indexing Summary */}
              <aside className="xl:col-span-4 space-y-6">
                {graphNodes.some(node => activeArticle.linkedNodeIds?.includes(node.id)) && <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-3">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-primary)]">Related evidence</div>
                  {graphNodes.filter(node => node.access === 'PUBLIC' && activeArticle.linkedNodeIds?.includes(node.id)).map(node => <a key={node.id} href={'/?node='+encodeURIComponent(node.id)+'#evidence-graph-section'} className="block text-xs underline text-[var(--text-secondary)] leading-relaxed">{node.label} · {node.epistemic}</a>)}
                </div>}
                <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-3">
                  <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[var(--accent-primary)]">
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Margin Notes</span>
                  </div>
                  {activeArticle.marginNotes.map((note, idx) => (
                    <div
                      key={idx}
                      className="pt-2 border-t border-[var(--border-hairline)] text-xs text-[var(--text-secondary)] leading-relaxed"
                    >
                      <span className="font-mono text-[10px] uppercase text-[var(--text-muted)] mr-1.5">
                        [{note.ref}]
                      </span>
                      {note.text}
                    </div>
                  ))}
                </div>

                <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] space-y-2">
                  <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[var(--accent-secondary)]">
                    <Globe className="w-3.5 h-3.5" />
                    <span>Search &amp; Schema Metadata</span>
                  </div>
                  <div className="text-xs font-medium text-[var(--text-ink)]">
                    {activeArticle.seoTitle}
                  </div>
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    {activeArticle.seoDescription}
                  </p>
                  <div className="text-[11px] font-mono text-[var(--text-muted)] pt-1">
                    Topics: {activeArticle.keywords.join(' · ')}
                  </div>
                </div>
              </aside>
            </div>
          </article>
        )}
      </div>
    </section>
  );
};


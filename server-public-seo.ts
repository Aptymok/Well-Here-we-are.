import type { ArticleDispatch, ArticleRevision, JournalStoreState, MediaArtifact } from './src/types.ts';

// A single, verified production identity. Never derive canonical URLs from Host headers.
export const PUBLIC_ORIGIN = 'https://well-here-we-are-systemfrictioninstitute.vercel.app';
const BRAND = 'WELL, HERE WE ARE.';
const AUTHOR = 'Juan Antonio Marín Liera';
const PROFILE = PUBLIC_ORIGIN + '/about/juan-antonio-marin-liera';
const DESCRIPTION = 'Juan Antonio Marín Liera (APTYMOK), founder of System Friction Institute: independent writing, AI governance, institutional accountability, evidence, art and the journey toward Manhattan.';
const WEBSITE_ID = PUBLIC_ORIGIN + '/#website';
const PERSON_ID = PROFILE + '#person';
const ARCHIVE = PUBLIC_ORIGIN + '/articles';

export const articlePath = (slug: string) => '/articles/' + encodeURIComponent(slug);
export const articleUrl = (slug: string) => PUBLIC_ORIGIN + articlePath(slug);
const html = (value: unknown) => String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
const jsonLd = (value: unknown) => JSON.stringify(value).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');
const person = {'@type':'Person','@id':PERSON_ID,name:AUTHOR,alternateName:'APTYMOK',url:PROFILE,jobTitle:'Founder, System Friction Institute',affiliation:{'@type':'Organization',name:'System Friction Institute',url:'https://systemfriction.org/'},sameAs:['https://www.linkedin.com/in/juanliera/']};
const website = {'@type':'WebSite','@id':WEBSITE_ID,url:PUBLIC_ORIGIN+'/',name:BRAND,description:DESCRIPTION,inLanguage:'en',creator:{'@id':PERSON_ID}};
const safeHttp = (value: string) => {try {const u=new URL(value);return ['http:','https:'].includes(u.protocol)?u.href:null;}catch{return null;}};
function publicMediaUrl(m: MediaArtifact): string | null {
  if (!/^\/api\/media\/file\/[0-9a-zA-Z._-]+$/.test(m.url)) return null;
  return PUBLIC_ORIGIN + m.url;
}
export function currentArticleDate(article: ArticleDispatch, revisions: ArticleRevision[] = []):string {
  const dates=[article.publishedAt,...revisions.filter(r=>r.articleId===article.id).map(r=>r.savedAt)].filter(v=>typeof v==='string'&&!Number.isNaN(Date.parse(v)));
  return dates.sort((a,b)=>Date.parse(b)-Date.parse(a))[0]??article.publishedAt;
}
function photos(article: ArticleDispatch, publicStore: JournalStoreState) {
  return publicStore.mediaArtifacts.filter(m=>m.kind==='photo' && article.attachedMediaIds?.includes(m.id) && publicMediaUrl(m));
}
function siteImage(store:JournalStoreState):string|undefined {
  const logo=store.mediaArtifacts.find(m=>m.kind==='photo' && m.title.toLowerCase()==='logo' && publicMediaUrl(m));
  return logo?publicMediaUrl(logo)??undefined:undefined;
}
function inline(text:string):string {
  const chunks=text.split(/(\*\*[^*\n]+\*\*|~~[^~\n]+~~|\*[^*\n]+\*|_[^_\n]+_)/g);
  return chunks.map(part=>{
    if(part.startsWith('**')&&part.endsWith('**')&&part.length>4)return '<strong>'+html(part.slice(2,-2))+'</strong>';
    if(part.startsWith('~~')&&part.endsWith('~~')&&part.length>4)return '<del>'+html(part.slice(2,-2))+'</del>';
    if(((part.startsWith('*')&&part.endsWith('*'))||(part.startsWith('_')&&part.endsWith('_')))&&part.length>2)return '<em>'+html(part.slice(1,-1))+'</em>';
    return html(part);
  }).join('');
}
function prose(paragraph:string):string {
  const text=paragraph.trim();
  if(/^(?:-{3,}|\*{3,}|_{3,})$/.test(text))return '<hr>';
  const heading=text.match(/^(#{1,6})\s+(.+)$/);
  if(heading)return '<h2>'+inline(heading[2])+'</h2>';
  const url=/^https?:\/\/[^\s]+$/.test(text)?safeHttp(text):null;
  if(url)return '<p class="source"><a href="'+html(url)+'" rel="noopener noreferrer">'+html(text)+'</a></p>';
  return '<p>'+inline(text).replace(/\n/g,'<br>')+'</p>';
}
type Page = {title:string;description:string;url:string;content:string;structured:unknown;image?:string;type?:string;published?:string;modified?:string;noindex?:boolean};
function page(p:Page):string {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<title>'+html(p.title)+'</title><meta name="description" content="'+html(p.description)+'">'+
    '<meta name="author" content="'+html(AUTHOR)+'"><meta name="robots" content="'+(p.noindex?'noindex, follow':'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1')+'">'+
    '<link rel="canonical" href="'+html(p.url)+'"><link rel="alternate" type="application/rss+xml" title="WELL RSS" href="/feed.xml">'+
    '<meta property="og:type" content="'+html(p.type??'website')+'"><meta property="og:site_name" content="'+html(BRAND)+'"><meta property="og:title" content="'+html(p.title)+'">'+
    '<meta property="og:description" content="'+html(p.description)+'"><meta property="og:url" content="'+html(p.url)+'"><meta property="og:locale" content="en_US">'+
    '<meta name="twitter:card" content="'+(p.image?'summary_large_image':'summary')+'"><meta name="twitter:title" content="'+html(p.title)+'"><meta name="twitter:description" content="'+html(p.description)+'">'+
    (p.image?'<meta property="og:image" content="'+html(p.image)+'"><meta name="twitter:image" content="'+html(p.image)+'">':'')+
    (p.published?'<meta property="article:published_time" content="'+html(p.published)+'">':'')+(p.modified?'<meta property="article:modified_time" content="'+html(p.modified)+'">':'')+
    '<script type="application/ld+json">'+jsonLd(p.structured)+'</script>'+
    '<style>:root{color-scheme:dark;background:#11110f;color:#f2eee6;font-family:Georgia,serif}*{box-sizing:border-box}body{margin:0}a{color:#dbc084;text-underline-offset:4px}header,footer{border-bottom:1px solid #73644a;padding:22px clamp(20px,5vw,70px)}header{display:flex;gap:20px;justify-content:space-between;align-items:center;flex-wrap:wrap}nav{display:flex;gap:20px;flex-wrap:wrap}header a,nav a,footer a,.meta{font-family:ui-monospace,monospace;font-size:13px}main{max-width:1050px;margin:auto;padding:60px 24px 70px}article{max-width:760px;margin:auto}h1{font-size:clamp(40px,7vw,77px);font-weight:400;line-height:1.04;letter-spacing:-.045em;margin:22px 0}h2{font-weight:400;font-size:clamp(26px,4vw,40px);line-height:1.2}p,li{font-size:20px;line-height:1.65}p{margin:1.2em 0}.meta{color:#bcb3a1;line-height:1.65}.subtitle{color:#dbc084;font-size:24px}.source{overflow-wrap:anywhere}figure{margin:32px 0}img{display:block;width:100%;height:auto;max-height:540px;object-fit:contain;background:#171613}figcaption{font-size:14px;color:#bcb3a1;margin-top:10px;line-height:1.5}hr{border:0;border-top:1px solid #73644a;margin:40px 0}aside{margin-top:48px;border-top:1px solid #73644a;padding-top:25px}ul{padding-left:23px}.dispatch{padding:22px 0;border-top:1px solid #4d4535}.dispatch h2{margin:12px 0}.dispatch p{margin:8px 0}footer{border-top:1px solid #73644a;border-bottom:0;display:flex;gap:18px;flex-wrap:wrap}a:focus-visible{outline:2px solid #dbc084;outline-offset:4px}@media(prefers-color-scheme:light){:root{color-scheme:light;background:#faf6ed;color:#26221c}a,.subtitle{color:#795b27}.meta,figcaption{color:#5b554b}img{background:#f2ebdf}}</style></head><body>'+
    '<header><a href="/">'+html(BRAND)+'</a><nav aria-label="Public journal"><a href="/articles">Dispatches</a><a href="/about/juan-antonio-marin-liera">About Juan</a><a href="/#evidence-graph-section">Evidence wall</a><a href="https://systemfriction.org/">SFI</a></nav></header>'+
    '<main>'+p.content+'</main><footer><a href="/">Interactive journal</a><a href="/feed.xml">RSS</a><a href="/sitemap.xml">Sitemap</a><a href="/about/juan-antonio-marin-liera">'+html(AUTHOR)+'</a></footer></body></html>';
}
function listing(articles:ArticleDispatch[]):string {
  return articles.map(a=>'<section class="dispatch"><div class="meta">'+html(a.category)+' · <time datetime="'+html(a.publishedAt)+'">'+html(a.publishedAt.slice(0,10))+'</time></div><h2><a href="'+html(articlePath(a.slug))+'">'+html(a.title)+'</a></h2><p>'+html(a.excerpt||a.seoDescription)+'</p></section>').join('');
}
export function renderArticlePage(a:ArticleDispatch, publicStore:JournalStoreState, modified:string):string {
  const url=articleUrl(a.slug), media=photos(a,publicStore), imageUrls=media.map(m=>publicMediaUrl(m)!).filter(Boolean);
  const authorName=a.author?.trim()||AUTHOR;
  const related=publicStore.articles.filter(x=>x.id!==a.id);
  const schema={'@context':'https://schema.org','@graph':[website,person,{'@type':'BlogPosting','@id':url+'#article',mainEntityOfPage:{'@type':'WebPage','@id':url},url,headline:a.title,description:a.seoDescription||a.excerpt,author:{'@id':PERSON_ID},publisher:{'@id':PERSON_ID},datePublished:a.publishedAt,...(modified!==a.publishedAt?{dateModified:modified}:{}),inLanguage:'en',articleSection:a.category,keywords:a.keywords,articleBody:a.bodyParagraphs.join('\n\n'),...(imageUrls.length?{image:imageUrls}:{}),isPartOf:{'@id':WEBSITE_ID}},{'@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:BRAND,item:PUBLIC_ORIGIN+'/'},{'@type':'ListItem',position:2,name:'Dispatches',item:ARCHIVE},{'@type':'ListItem',position:3,name:a.title,item:url}]}]};
  const content='<article><div class="meta">'+html(a.category)+' · <time datetime="'+html(a.publishedAt)+'">'+html(a.publishedAt.slice(0,10))+'</time> · '+html(a.readTimeMinutes)+' min read</div><h1>'+html(a.title)+'</h1>'+(a.subtitle?'<div class="subtitle">'+html(a.subtitle)+'</div>':'')+'<p class="meta">By <a rel="author" href="/about/juan-antonio-marin-liera">'+html(authorName)+'</a> · '+html(a.epistemic)+'</p>'+
    media.map(m=>'<figure><img src="'+html(publicMediaUrl(m))+'" alt="'+html(m.title)+'" decoding="async"><figcaption>'+html(m.caption||m.title)+'</figcaption></figure>').join('')+
    a.bodyParagraphs.map(prose).join('')+(publicStore.graphNodes.some(n=>a.linkedNodeIds?.includes(n.id))?'<aside><h2>Related public evidence</h2><ul>'+publicStore.graphNodes.filter(n=>a.linkedNodeIds?.includes(n.id)).map(n=>'<li><a href="/?node='+html(encodeURIComponent(n.id))+'#evidence-graph-section">'+html(n.label)+' · '+html(n.epistemic)+'</a></li>').join('')+'</ul></aside>':'')+'<aside><h2>Continue exploring</h2><p><a href="/?article='+html(encodeURIComponent(a.slug))+'#journal-section">Open in the interactive broadsheet</a></p><ul>'+related.map(x=>'<li><a href="'+html(articlePath(x.slug))+'">'+html(x.title)+'</a></li>').join('')+'</ul></aside></article>';
  return page({title:(a.seoTitle||a.title)+' | '+AUTHOR+' · '+BRAND,description:a.seoDescription||a.excerpt,url,content,structured:schema,image:imageUrls[0]||siteImage(publicStore),type:'article',published:a.publishedAt,modified:modified!==a.publishedAt?modified:undefined});
}
export function renderArchivePage(store:JournalStoreState):string {
  return page({title:'Dispatches | '+AUTHOR+' · '+BRAND,description:DESCRIPTION,url:ARCHIVE,image:siteImage(store),structured:{'@context':'https://schema.org','@graph':[website,person,{'@type':'CollectionPage','@id':ARCHIVE,url:ARCHIVE,name:'WELL Dispatches',description:DESCRIPTION,mainEntity:{'@type':'ItemList',itemListElement:store.articles.map((a,i)=>({'@type':'ListItem',position:i+1,name:a.title,url:articleUrl(a.slug)}))},isPartOf:{'@id':WEBSITE_ID}}]},content:'<h1>The Dispatches</h1><p>'+html(DESCRIPTION)+'</p>'+listing(store.articles)});
}
export function renderAuthorPage(store:JournalStoreState):string {
  return page({title:AUTHOR+' (APTYMOK) | Founder, System Friction Institute',description:DESCRIPTION,url:PROFILE,image:siteImage(store),type:'profile',structured:{'@context':'https://schema.org','@graph':[website,person,{'@type':'ProfilePage','@id':PROFILE,url:PROFILE,name:AUTHOR,mainEntity:{'@id':PERSON_ID},isPartOf:{'@id':WEBSITE_ID}}]},content:'<article><div class="meta">APTYMOK · Founder</div><h1>'+html(AUTHOR)+'</h1><p class="subtitle">Founder of the System Friction Institute</p><p>Juan Antonio Marín Liera, also known as APTYMOK, is the founder of the <a href="https://systemfriction.org/">System Friction Institute (SFI)</a>, an independent research initiative based in Mexico. His public work examines evidence, institutional accountability, AI governance, perception, and the reconstruction of decisions over time.</p><p>WELL, HERE WE ARE. is his independent journal, following his life and research and his journey toward Manhattan. Its essays distinguish personal reflections, source-grounded observations, hypotheses and evidence still missing.</p><p><a href="https://www.linkedin.com/in/juanliera/" rel="me">LinkedIn · Juan Antonio Marín Liera</a> · <a href="https://systemfriction.org/">System Friction Institute</a></p><h2>Published work</h2>'+listing(store.articles)+'</article>'});
}
export function renderMissingPage():string {
  return page({title:'Article not found | '+BRAND,description:'This record is no longer available in the public journal.',url:ARCHIVE,noindex:true,structured:{'@context':'https://schema.org','@type':'WebPage',name:'Article not found'},content:'<h1>Article not found.</h1><p>This record is not available in the public archive. <a href="/articles">Browse the current dispatches.</a></p>'});
}

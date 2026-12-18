// Application grants are distinct from the OAuth provider's identity scopes.
// No caller can invent grants in a request. Only the verified founder + allowed OAuth client may use these.
export const WELL_SCOPES = [
  'well:read','articles:read','articles:write','articles:publish','articles:unpublish',
  'journeys:read','journeys:write','journeys:publish','projects:read','projects:write',
  'research:read','research:write','research:publish','research:unpublish',
  'evidence:read','evidence:write','media:read','media:write','media:delete',
  'graph:read','graph:write','graph:publish','agents:read','agents:write','agents:execute',
  'sfi:read','sfi:propose','settings:read','settings:write','audit:read',
] as const;
export type WellScope = typeof WELL_SCOPES[number];
export function effectiveGrants(config:string|undefined):Set<WellScope>{
  // The existing explicitly allowed founder client receives the founder delegation.
  // Set WHA_MCP_SCOPES (including an empty string) to restrict or revoke it.
  const values=config===undefined?WELL_SCOPES:config.split(/[\s,]+/);
  return new Set(WELL_SCOPES.filter(s=>values.includes(s)));
}
export const legacyScopes:Record<string,WellScope[]> = {
  public_state:['well:read'], submit_proposal:['journeys:write'],
  founder_projects:['projects:read'], founder_create_project:['projects:write'],
  founder_notes:['journeys:read','articles:read'], founder_create_note:['journeys:write'],
  founder_save_draft:['articles:write'], founder_publish_article:['articles:publish'],
  research_packets:['research:read'], submit_research_candidate:['research:write'],
};
type Field={type:'string'|'boolean'|'array'|'object'|'number';maxLength?:number;maxItems?:number;items?:Field;enum?:readonly string[];const?:boolean;properties?:Record<string,Field>;required?:string[];additionalProperties?:boolean};
const str=(maxLength=100):Field=>({type:'string',maxLength});
const bool:Field={type:'boolean'};
const confirm:Field={type:'boolean',const:true};
const arr=(maxItems=12):Field=>({type:'array',items:str(),maxItems});
const obj=(properties:Record<string,Field>,required:string[]=[]):Field=>({type:'object',properties,required,additionalProperties:false});
const choice=(...values:string[]):Field=>({type:'string',enum:values});
const id=str();
const article={title:str(140),subtitle:str(220),category:str(90),bodyText:str(16000),manhattanDistrict:str(90),seoTitle:str(65),seoDescription:str(165),keywords:arr(8),excerpt:str(240),pullQuote:str(160),linkedNodeIds:arr(),attachedMediaIds:arr()};
const node={label:str(80),family:choice('Founder Note','Experiment','Project','Publication','Method','Observation','Contradiction','Missing Evidence'),shape:choice('rect','container','hex','triangle','circle'),epistemic:choice('OBSERVED','DECLARED','DERIVED','HYPOTHESIZED','SIMULATED','UNKNOWN'),validation:choice('SUPPORTED','PARTIALLY SUPPORTED','UNREVIEWED','CONTRADICTED'),project:str(40),summary:str(600),limitation:str(400),attachedMediaIds:arr()};
const edge={source:id,target:id,type:str(40)};
export type RouteTool={name:string;description:string;scopes:WellScope[];method:string;path:string;inputSchema:Field;annotations:{readOnlyHint:boolean;destructiveHint:boolean};param?:string;media?:boolean;transform?:'publish'|'research'|'graph-public'|'life-public'};
const route=(name:string,description:string,scopes:WellScope[],method:string,path:string,properties:Record<string,Field>={},required:string[]=[],extras:Partial<RouteTool>={}):RouteTool=>({name,description,scopes,method,path,inputSchema:obj(properties,required),annotations:{readOnlyHint:method==='GET',destructiveHint:method==='DELETE'},...extras});
export const routeTools:RouteTool[]=[
  route('founder_update_project','Update a private project.', ['projects:write'],'PATCH','/api/founder/projects/:id',{id,title:str(120),description:str(3000),nextAction:str(280),status:choice('ACTIVE','PAUSED','COMPLETED'),mediaIds:arr(100)},['id'],{param:'id'}),
  route('founder_edit_article','Explicitly edit a LIVE article; a revision is retained.', ['articles:write','articles:publish'],'PUT','/api/articles/:id',{id,...article,confirmed:confirm},['id','confirmed'],{param:'id'}),
  route('founder_unpublish_article','Withdraw an article; preserve its revision.', ['articles:unpublish'],'DELETE','/api/articles/:id',{id,confirmed:confirm},['id','confirmed'],{param:'id'}),
  route('founder_restore_article','Restore a prior article revision to the PUBLIC journal.', ['articles:publish'],'POST','/api/articles/:id/restore',{id,revisionId:id,confirmed:confirm},['id','revisionId','confirmed'],{param:'id'}),
  route('founder_media_upload','Upload a private file (base64, max 1 MiB decoded); returns a media ID for attaching to a dispatch.', ['media:write'],'POST','/api/media',{base64:str(1400000),mimeType:str(80),title:str(120),caption:str(400),location:str(100)},['base64','mimeType','title'],{media:true}),
  route('founder_media_update','Update private media metadata and evidence links.', ['media:write'],'PUT','/api/media/:id',{id,title:str(120),caption:str(400),linkedNodeIds:arr(20)},['id'],{param:'id'}),
  route('founder_media_archive','Archive media and remove public article attachments; retains bytes.', ['media:delete'],'DELETE','/api/media/:id',{id,confirmed:confirm},['id','confirmed'],{param:'id'}),
  route('founder_update_journey','Update or archive a private life note. Does not publish.', ['journeys:write'],'PUT','/api/journey/:id',{id,rawNote:str(2200),publicExcerpt:str(1200),archived:bool},['id'],{param:'id'}),
  route('founder_publish_journey','Publish or withdraw the deliberately selected public excerpt, never the whole private note.', ['journeys:publish'],'PUT','/api/journey/:id',{id,publicExcerpt:str(1200),published:bool,confirmed:confirm},['id','published','confirmed'],{param:'id',transform:'life-public'}),
  route('founder_investigate','Run a source-grounded Manhattan inquiry; only saves privately when expressly requested.', ['research:write','agents:execute'],'POST','/api/investigate',{organization:str(120),challenge:str(1000),district:str(90),useSearchGrounding:bool,deepThinking:bool,saveToDossier:bool,confirmed:confirm},['organization','saveToDossier','confirmed']),
  route('founder_research_state','Private research candidates, packets and eligible runs.', ['research:read'],'GET','/api/research/state'),
  route('founder_review_research','Append a founder research disposition; not an institutional RETURN.', ['research:write'],'POST','/api/research/review',{id,requestId:id,decision:choice('DEVELOP','NEEDS_EVIDENCE','ARCHIVE'),note:str(2000)},['id','requestId','decision','note']),
  route('founder_release_research_packet','Explicitly release an eligible public-source research packet for external agents (not a public essay).', ['research:publish'],'POST','/api/research/release',{runId:id,includeContrast:bool,confirmed:confirm},['runId','confirmed']),
  route('founder_revoke_research_packet','Withdraw previously released research packet.', ['research:unpublish'],'POST','/api/research/revoke',{id,confirmed:confirm},['id','confirmed']),
  route('founder_publish_research_dispatch','Publish expressly approved research prose with method, sources, limitations and status; does not certify findings.', ['research:publish','articles:publish'],'POST','/api/articles',{...article,confirmed:confirm},['title','bodyText','confirmed'],{transform:'research'}),
  route('founder_create_evidence','Create a restricted evidence node; declared evidence is not verified by creation.', ['evidence:write','graph:write'],'POST','/api/nodes',node,['label']),
  route('founder_edit_evidence','Edit a restricted evidence node; no public release.', ['evidence:write','graph:write'],'PUT','/api/nodes/:id',{id,...node},['id'],{param:'id'}),
  route('founder_publish_evidence','Change evidence visibility with explicit confirmation; never asserts experimental validation.', ['evidence:write','graph:publish'],'PUT','/api/nodes/:id',{id,access:choice('PUBLIC','RESTRICTED'),confirmed:confirm},['id','access','confirmed'],{param:'id',transform:'graph-public'}),
  route('founder_link_evidence','Create a declared relationship between existing evidence nodes.', ['graph:write'],'POST','/api/edges',{...edge,style:choice('solid','dashed','dotted'),note:str(200),verified:bool},['source','target','type']),
  route('founder_archive_relationship','Archive a relationship while retaining its record.', ['graph:write'],'DELETE','/api/edges',{...edge,confirmed:confirm},['source','target','type','confirmed']),
  route('founder_agents_state','Read private agents, schedules, provider availability and run receipts.', ['agents:read'],'GET','/api/agents/state'),
  route('founder_agent_schedule','Change the existing daily observation schedule.', ['agents:write'],'POST','/api/agents/schedule',{enabled:bool,confirmed:confirm},['enabled','confirmed']),
  route('founder_agent_run','Run a configured agent with explicit provider-disclosure consent. Never send private material without approval.', ['agents:execute'],'POST','/api/agents/run',{id,role:str(50),brief:str(3000),consent:confirm,provider:choice('gemini','freeai'),model:str(120),publicOnly:bool},['id','role','brief','consent']),
  route('founder_agent_review','Review candidate output without publishing or executing recommendations.', ['agents:write'],'POST','/api/agents/review',{id,decision:choice('KEEP','DISCARD'),note:str(1000)},['id','decision']),
  route('founder_observe_manhattan','Execute existing public-source Manhattan observer.', ['agents:execute'],'POST','/api/agents/observe-manhattan',{id,confirmed:confirm},['id','confirmed']),
  route('founder_contrast_manhattan','Contrast an existing baseline using public sources.', ['agents:execute'],'POST','/api/agents/contrast-manhattan',{id,confirmed:confirm},['id','confirmed']),
  route('founder_read_sfi','Run an allowlisted institutional read and persist the real operation receipt.', ['sfi:read'],'POST','/api/command/operations',{requestId:id,tool:str(80),purpose:str(300),args:obj({q:str(120),limit:{type:'number'},type:str(30)})},['requestId','tool','purpose']),
  route('founder_sfi_observer','Read institutional observer feed through WELL.', ['sfi:read'],'GET','/api/command/observer'),
];
export const localTools=[
  {name:'founder_capabilities',description:'Show effective founder delegation and implemented capabilities (not OAuth identity scopes).',scopes:['well:read'] as WellScope[],inputSchema:obj({})},
  {name:'founder_articles',description:'Read public articles, private article drafts and revision history.',scopes:['articles:read'] as WellScope[],inputSchema:obj({})},
  {name:'founder_save_article_draft',description:'Create or update a private article draft. Never publishes.',scopes:['articles:write'] as WellScope[],inputSchema:obj({id,...article},['title','bodyText'])},
  {name:'founder_publish_draft',description:'Deliberately publish an existing editorial draft and its attached media.',scopes:['articles:publish'] as WellScope[],inputSchema:obj({id,confirmed:confirm},['id','confirmed'])},
  {name:'founder_investigations',description:'Read saved private Manhattan inquiries.',scopes:['research:read'] as WellScope[],inputSchema:obj({})},
  {name:'founder_journeys',description:'Read private and public journeys; keep private entries private.',scopes:['journeys:read'] as WellScope[],inputSchema:obj({})},
  {name:'founder_evidence',description:'Read evidence records, including restricted nodes and inquiries.',scopes:['evidence:read'] as WellScope[],inputSchema:obj({})},
  {name:'founder_graph',description:'Read the private node graph and relationships.',scopes:['graph:read'] as WellScope[],inputSchema:obj({})},
  {name:'founder_media',description:'Read media asset metadata, including private resources.',scopes:['media:read'] as WellScope[],inputSchema:obj({})},
  {name:'founder_settings',description:'Read editorial preferences, not credentials or OAuth configuration.',scopes:['settings:read'] as WellScope[],inputSchema:obj({})},
  {name:'founder_update_settings',description:'Update the default editorial topic. Cannot change access grants or secrets.',scopes:['settings:write'] as WellScope[],inputSchema:obj({defaultTopic:str(90)},['defaultTopic'])},
  {name:'founder_audit',description:'Read recent durable MCP operation receipts (no prompt or secret contents).',scopes:['audit:read'] as WellScope[],inputSchema:obj({})},
  {name:'founder_prepare_sfi_proposal',description:'Prepare a private research candidate for an authorized SFI handoff; does NOT send to SFI or claim adoption.',scopes:['sfi:propose','research:write'] as WellScope[],inputSchema:obj({requestId:id,title:str(140),question:str(600),analysis:str(14000),limitations:str(3000),returnPlan:str(2000),sources:{type:'array',maxItems:20,items:obj({title:str(240),uri:str(2000)},['title','uri'])}},['requestId','title','question','analysis','limitations','returnPlan','sources'])},
];
export function allowed(grants:Set<WellScope>,required:WellScope[]|undefined){return !!required?.length&&required.every(s=>grants.has(s));}
export function validArgs(value:unknown,schema:Field):boolean{
  if(schema.type==='string')return typeof value==='string'&&(!schema.maxLength||value.length<=schema.maxLength)&&(!schema.enum||schema.enum.includes(value));
  if(schema.type==='boolean')return typeof value==='boolean'&&(schema.const===undefined||value===schema.const);
  if(schema.type==='number')return typeof value==='number'&&Number.isFinite(value);
  if(schema.type==='array')return Array.isArray(value)&&value.length<=(schema.maxItems??100)&&value.every(x=>validArgs(x,schema.items!));
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const v=value as Record<string,unknown>, props=schema.properties??{};
  return (schema.required??[]).every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>Object.hasOwn(props,k)&&validArgs(v[k],props[k]));
}

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';

// Created on demand: without these build-time variables the client constructor throws at import time,
// which used to blank the entire application (including the public reader), not only /oauth/consent.
let supabaseClient: SupabaseClient | null = null;
function getSupabase(): SupabaseClient | null {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  supabaseClient ??= createClient(url, key, { auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true } });
  return supabaseClient;
}
const NOT_CONFIGURED = 'Private access is not configured in this build (VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are missing).';

export function OAuthConsent() {
  const authorizationId = useMemo(() => new URLSearchParams(window.location.search).get('authorization_id'), []);
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [signedIn,setSignedIn]=useState(false);
  const [details,setDetails]=useState<any>(null);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const supabase=useMemo(getSupabase,[]);

  async function load() {
    if(!supabase){setError(NOT_CONFIGURED);return;}
    if(!authorizationId){setError('Missing authorization_id');return;}
    const {data:{user},error:authError}=await supabase.auth.getUser();
    if(authError || !user){setSignedIn(false);return;}
    setSignedIn(true);
    const result=await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
    if(result.error){setError(result.error.message);return;}
    if(result.data && !('authorization_id' in result.data)){
      window.location.assign(result.data.redirect_url);return;
    }
    setDetails(result.data);
  }

  useEffect(()=>{void load();},[authorizationId,supabase]);

  async function login(event:React.FormEvent) {
    event.preventDefault();
    if(!supabase){setError(NOT_CONFIGURED);return;}
    setBusy(true);setError('');
    try {
      const {error:signError}=await supabase.auth.signInWithPassword({email,password});
      if(signError)throw signError;
      setPassword('');await load();
    }catch(e){setError(e instanceof Error?e.message:'Sign in failed');}
    finally{setBusy(false);}
  }
  async function decide(approve:boolean){
    if(!authorizationId||!supabase)return;setBusy(true);setError('');
    try{
      const {data,error:decisionError}=approve
        ? await supabase.auth.oauth.approveAuthorization(authorizationId)
        : await supabase.auth.oauth.denyAuthorization(authorizationId);
      if(decisionError||!data)throw decisionError||Error('Consent failed');
      window.location.assign(data.redirect_url);
    }catch(e){setError(e instanceof Error?e.message:'Consent failed');setBusy(false);}
  }
  return <main style={{minHeight:'100vh',background:'#15191b',color:'#f4f1e9',display:'grid',placeItems:'center',padding:24,fontFamily:'Georgia,serif'}}>
    <section style={{width:'min(100%,520px)',border:'1px solid #777',padding:32}}>
      <p style={{letterSpacing:3,fontSize:12}}>WELL, HERE WE ARE. / PRIVATE ACCESS</p>
      <h1 style={{fontSize:36,marginBottom:16}}>Authorize Frictionaut</h1>
      <p style={{lineHeight:1.6}}>Connect the explicitly allowlisted founder client to the private WELL workspace. Depending on the server-side delegation, it may read private records, create drafts, upload media, operate agents, and publish or withdraw content with explicit confirmation. Only approve the client you intend to delegate to.</p>
      {!signedIn && <form onSubmit={login} style={{display:'grid',gap:12,marginTop:24}}>
        <label>Supabase account email<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)} style={{display:'block',width:'100%',padding:10,color:'#111'}}/></label>
        <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} style={{display:'block',width:'100%',padding:10,color:'#111'}}/></label>
        <button type="submit" disabled={busy} style={{padding:14,background:'#e9dcbe',color:'#111'}}>Sign in</button>
        <p style={{fontSize:13}}>This login requires an existing Supabase Auth user. It is separate from the founder's journal password.</p>
      </form>}
      {signedIn && details && <div style={{display:'grid',gap:12,marginTop:24}}>
        <p>Requesting app: <strong>{details.client?.name || 'Unknown OAuth client'}</strong></p>
        <p>Requested OAuth identity scopes: <strong>{details.scope || 'none declared'}</strong></p>
        <p style={{overflowWrap:'anywhere',fontSize:12}}>Return address: {details.redirect_uri}</p>
        <button disabled={busy} onClick={()=>void decide(true)} style={{padding:14,background:'#e9dcbe',color:'#111'}}>Approve access</button>
        <button disabled={busy} onClick={()=>void decide(false)} style={{padding:14,border:'1px solid #aaa'}}>Deny</button>
      </div>}
      {error && <p role="alert" style={{color:'#ffd2c7',marginTop:20}}>{error}</p>}
    </section>
  </main>;
}


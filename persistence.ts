import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import postgres from 'postgres';

export class WriteConflict extends Error { constructor(){super('Otro cambio se guardó primero. Actualiza antes de volver a intentar.');} }
const hash=(s:string|Buffer)=>crypto.createHash('sha256').update(s).digest('hex');
const keys=new Set(['sfi-store','command-store','daily-field']);
const filename=(key:string)=>{if(!keys.has(key))throw Error('Unknown archive');return key+'.json'};
const fileKey=(name:string)=>{if(!/^(uploads|daily-field)\/[a-zA-Z0-9._-]{1,160}$/.test(name)||name.includes('..'))throw Error('Invalid asset key');return name;};
function atomic(file:string,data:string|Buffer){fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});const tmp=file+'.'+crypto.randomUUID()+'.tmp';try{fs.writeFileSync(tmp,data,{mode:0o600});fs.renameSync(tmp,file)}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}}
type Snapshot<T>={value:T; revision:string|null};
export class Archive {
  readonly remote:boolean;
  private sql: ReturnType<typeof postgres>|null;
  private configured:boolean;
  private versions=new WeakMap<object,{key:string;revision:string|null}>();
  readonly dir:string;
  constructor(dir:string, url=process.env.WHA_DATABASE_URL||''){
    this.dir=dir;
    this.remote=Boolean(url);
    this.configured=Boolean(url)||!process.env.VERCEL;
    this.sql=url?postgres(url,{ssl:'require',prepare:false,max:1,idle_timeout:20,connect_timeout:10}):null;
  }
  private ready(){if(!this.configured)throw Error('Persistent production storage is not configured.');}
  async health(){this.ready();if(this.sql)await this.sql`select (select count(*) from wha_archive where false),(select count(*) from wha_asset where false),(select count(*) from wha_login_limit where false)`;return this.remote?'database': 'local-volume';}
  async read<T extends object>(key:string,fallback:()=>T,validate:(value:unknown)=>T):Promise<T>{
    this.ready();const file=filename(key);
    let snapshot:Snapshot<T>;
    if(this.sql){
      const rows=await this.sql`select body, revision from wha_archive where name=${key}`;
      snapshot=rows.length?{value:validate(rows[0].body),revision:String(rows[0].revision)}:{value:fallback(),revision:null};
    }else{
      const p=path.join(this.dir,file);
      if(!fs.existsSync(p))snapshot={value:fallback(),revision:null};
      else {const raw=fs.readFileSync(p,'utf8');snapshot={value:validate(JSON.parse(raw)),revision:hash(raw)}}
    }
    this.versions.set(snapshot.value,{key,revision:snapshot.revision});return snapshot.value;
  }
  async save<T extends object>(key:string,value:T){
    this.ready();const file=filename(key);const version=this.versions.get(value);
    if(!version||version.key!==key)throw Error('Archive must be read before write.');
    const body=JSON.stringify(value,null,2);
    if(this.sql){
      // postgres.js serializes JSON parameters. Pass the normalized object, not an already serialized string.
      const json=this.sql.json(JSON.parse(body));
      const rows=version.revision===null
        ? await this.sql`insert into wha_archive(name,body) values (${key},${json}::jsonb) on conflict do nothing returning revision`
        : await this.sql`update wha_archive set body=${json}::jsonb, revision=revision+1, updated_at=now() where name=${key} and revision=${version.revision}::bigint returning revision`;
      if(rows.length!==1)throw new WriteConflict();
      this.versions.set(value,{key,revision:String(rows[0].revision)});
    }else{
      const p=path.join(this.dir,file),current=fs.existsSync(p)?hash(fs.readFileSync(p,'utf8')):null;
      if(current!==version.revision)throw new WriteConflict();
      atomic(p,body);this.versions.set(value,{key,revision:hash(body)});
    }
  }
  async putAsset(key:string,bytes:Buffer){
    this.ready();fileKey(key);
    if(this.sql)await this.sql`insert into wha_asset(name,bytes) values (${key},decode(${bytes.toString('base64')},'base64')) on conflict do nothing`;
    else {const p=path.join(this.dir,key);if(!fs.existsSync(p))atomic(p,bytes)}
  }
  async getAsset(key:string):Promise<Buffer|null>{
    this.ready();fileKey(key);
    if(this.sql){const rows=await this.sql`select encode(bytes,'base64') as body from wha_asset where name=${key}`;return rows.length?Buffer.from(rows[0].body,'base64'):null;}
    const p=path.join(this.dir,key);return fs.existsSync(p)?fs.readFileSync(p):null;
  }
  async loginAttempt(key:string,max:number,windowMs:number){
    this.ready();if(!this.sql)return true;
    const epoch=Math.floor(Date.now()/windowMs);
    const rows=await this.sql`insert into wha_login_limit(name,window_number,attempts) values (${key},${epoch},1)
      on conflict(name) do update set attempts=case when wha_login_limit.window_number=excluded.window_number then wha_login_limit.attempts+1 else 1 end,window_number=excluded.window_number returning attempts`;
    return Number(rows[0].attempts)<=max;
  }
  async clearLoginAttempt(key:string){if(this.sql)await this.sql`delete from wha_login_limit where name=${key}`;}
}

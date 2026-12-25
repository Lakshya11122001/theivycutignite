// JSON data store + streamed media storage, for a single Node server instance.
import {mkdir,readFile,writeFile,rename,unlink} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {DiskBucket} from './media-bucket.mjs';
export class JsonBucket {
 constructor(root,uploads,seed){this.root=resolve(root);this.file=join(this.root,'content.json');this.backup=this.file+'.backup';this.seed=seed;this.media=new DiskBucket(uploads);this.queue=Promise.resolve()}
 async init(){
  await mkdir(this.root,{recursive:true});await this.media.init();
  try{this.records=JSON.parse(await readFile(this.file,'utf8')).records}
  catch(e){if(e.code!=='ENOENT')throw e;this.records=JSON.parse(await readFile(this.seed,'utf8')).records;await this.atomic(this.file,this.serialize(this.records))}
  if(!this.records||typeof this.records!=='object'||Array.isArray(this.records))throw Error('Invalid content.json');
  try{await readFile(this.backup)}catch(e){if(e.code!=='ENOENT')throw e;await this.atomic(this.backup,this.serialize(this.records))}
 }
 serialize(records){return JSON.stringify({version:1,records},null,2)+'\n'}
 async atomic(path,data){const temp=path+'.'+randomUUID()+'.tmp';try{await writeFile(temp,data,{mode:0o600});await rename(temp,path)}finally{await unlink(temp).catch(()=>{})}}
 commit(change){
  const work=this.queue.then(async()=>{const next={...this.records};const result=change(next);if(result===null)return null;await this.atomic(this.backup,this.serialize(this.records));await this.atomic(this.file,this.serialize(next));this.records=next;return result});
  this.queue=work.catch(()=>{});return work;
 }
 async put(key,value,opts={}) {
  if(key.startsWith('media/'))return this.media.put(key,value,opts);
  const raw=typeof value==='string'?value:Buffer.from(value).toString('utf8');const data=JSON.parse(raw);
  const record={key,size:Buffer.byteLength(raw),httpMetadata:opts.httpMetadata||{},etag:randomUUID(),value:data};
  return this.commit(next=>{if(opts.onlyIf?.etagDoesNotMatch==='*'&&Object.hasOwn(next,key))return null;next[key]=record;return record})
 }
 async get(key,opts={}){
  if(key.startsWith('media/'))return this.media.get(key,opts);
  await this.queue;const record=Object.hasOwn(this.records,key)?this.records[key]:null;if(!record)return null;
  const raw=JSON.stringify(record.value);
  return {...record,json:async()=>structuredClone(record.value),get body(){return new Response(raw).body},writeHttpMetadata(h){h.set('Content-Type','application/json')}};
 }
 async list({prefix='',cursor}={}){
  if(prefix.startsWith('media/'))return this.media.list({prefix,cursor});
  await this.queue;const matches=Object.values(this.records).filter(x=>x.key.startsWith(prefix)).sort((a,b)=>a.key.localeCompare(b.key));const start=Number(cursor||0),objects=matches.slice(start,start+1000);return{objects,truncated:start+objects.length<matches.length,cursor:String(start+objects.length)};
 }
 async delete(key){if(key.startsWith('media/'))return this.media.delete(key);return this.commit(next=>{delete next[key];return true})}
}

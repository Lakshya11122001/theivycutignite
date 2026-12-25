import {mkdir,readFile,writeFile,rename,unlink,readdir,stat} from 'node:fs/promises';
import {createReadStream,createWriteStream} from 'node:fs';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {resolve,join} from 'node:path';
import {randomUUID} from 'node:crypto';
const missing=e=>e.code==='ENOENT';
export class DiskBucket {
 constructor(directory){this.root=resolve(directory)}
 async init(){await mkdir(this.root,{recursive:true,mode:0o700})}
 paths(key){const id=Buffer.from(key,'utf8').toString('base64url');return{data:join(this.root,id+'.obj'),meta:join(this.root,id+'.json')}}
 async metadata(key){try{return JSON.parse(await readFile(this.paths(key).meta,'utf8'))}catch(e){if(missing(e))return null;throw e}}
 async put(key,value,opts={}){
  const p=this.paths(key);if(opts.onlyIf?.etagDoesNotMatch==='*'&&await this.metadata(key))return null;
  const temp=p.data+'.'+randomUUID()+'.tmp',mt=p.meta+'.'+randomUUID()+'.tmp';
  try{if(value&&typeof value.getReader==='function')await pipeline(Readable.fromWeb(value),createWriteStream(temp,{mode:0o600}));else await writeFile(temp,typeof value==='string'?value:Buffer.from(value),{mode:0o600});
   const info={key,size:(await stat(temp)).size,httpMetadata:opts.httpMetadata||{},etag:randomUUID()};
   await writeFile(mt,JSON.stringify(info),{mode:0o600});await rename(temp,p.data);await rename(mt,p.meta);return info;
  }finally{await Promise.all([unlink(temp).catch(()=>{}),unlink(mt).catch(()=>{})])}
 }
 async get(key,opts={}){
  const meta=await this.metadata(key);if(!meta)return null;const p=this.paths(key);let start=0,end=meta.size-1,range;
  const header=opts.range instanceof Headers?opts.range.get('range'):null;
  if(header){const match=/^bytes=(\d*)-(\d*)$/.exec(header);if(match){if(match[1]){start=Number(match[1]);end=match[2]?Math.min(Number(match[2]),meta.size-1):meta.size-1}else if(match[2]){start=Math.max(0,meta.size-Number(match[2]))}if(start>=meta.size||end<start)return null;range={offset:start,length:end-start+1}}}
  return{...meta,range,get body(){return meta.size===0?new ReadableStream({start(c){c.close()}}):Readable.toWeb(createReadStream(p.data,{start,end}))},json:async()=>JSON.parse(await readFile(p.data,'utf8')),writeHttpMetadata(h){if(meta.httpMetadata?.contentType)h.set('Content-Type',meta.httpMetadata.contentType)}}
 }
 async list({prefix='',cursor}={}){const files=(await readdir(this.root)).filter(n=>n.endsWith('.json')).sort();const records=(await Promise.all(files.map(async n=>{try{return JSON.parse(await readFile(join(this.root,n),'utf8'))}catch{return null}}))).filter(x=>x?.key.startsWith(prefix));const start=Number(cursor||0),objects=records.slice(start,start+1000);return{objects,truncated:start+objects.length<records.length,cursor:String(start+objects.length)}}
 async delete(key){const p=this.paths(key);await unlink(p.meta).catch(e=>{if(!missing(e))throw e});await unlink(p.data).catch(e=>{if(!missing(e))throw e})}
}

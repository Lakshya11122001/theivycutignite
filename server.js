import http from 'node:http';
import {Readable,Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {existsSync,readFileSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {JsonBucket} from './bucket.mjs';
import worker from './app.mjs';
const root=dirname(fileURLToPath(import.meta.url));
if(existsSync(join(root,'.env'))&&process.loadEnvFile)process.loadEnvFile(join(root,'.env'));
const config=JSON.parse(readFileSync(join(root,'data/config.json'),'utf8'));
const user=JSON.parse(readFileSync(join(root,'data/user.json'),'utf8'));
const password=process.env.IVY_ADMIN_PASSWORD||'',secret=process.env.IVY_SESSION_SECRET||'';
if(password.length<12||password==='replace-with-a-strong-unique-password'||secret.length<32||secret.startsWith('replace-with-')){console.error('Set IVY_ADMIN_PASSWORD (12+ characters) and IVY_SESSION_SECRET (32+ random characters) before starting.');process.exit(1)}
const dataDir=resolve(process.env.DATA_DIR||join(root,'data'));
const uploadDir=resolve(process.env.UPLOAD_DIR||(process.env.DATA_DIR?join(dataDir,'uploads'):join(root,'public/uploads')));
const bucket=new JsonBucket(dataDir,uploadDir,join(root,'data/content.json'));await bucket.init();
const env={BUCKET:bucket,IVY_ADMIN_PASSWORD:password,IVY_SESSION_SECRET:secret,IVY_ADMIN_USERNAME:user.username,INDEX_HTML:readFileSync(join(root,'public/index.html'),'utf8'),ADMIN_HTML:readFileSync(join(root,'public/admin.html'),'utf8'),RESEND_API_KEY:process.env.RESEND_API_KEY,IVY_EMAIL_FROM:process.env.IVY_EMAIL_FROM};
const port=Number(process.env.PORT||config.port||3000),max=75*1024*1024;
http.createServer(async(req,res)=>{
 try{
  const proto=process.env.RENDER||process.env.NODE_ENV==='production'?'https':'http';
  const host=req.headers.host||'localhost:'+port;
  const url=new URL(req.url,proto+'://'+host);
  if(url.pathname==='/health'){res.writeHead(200,{'Content-Type':'text/plain'});return res.end('OK')}
  let length=Number(req.headers['content-length']||0);if(length>max){res.writeHead(413,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:'Maximum upload size is 75 MB'}))}
  const headers=new Headers();for(const [k,v] of Object.entries(req.headers))if(v!=null)headers.set(k,Array.isArray(v)?v.join(', '):v);
  const method=req.method||'GET',opts={method,headers};if(!['GET','HEAD'].includes(method)){let used=0;const limiter=new Transform({transform(chunk,_,cb){used+=chunk.length;cb(used>max?new Error('Request exceeds upload limit'):null,chunk)}});req.pipe(limiter);opts.body=Readable.toWeb(limiter);opts.duplex='half'}
  const r=await worker.fetch(new Request(url,opts),env);
  res.statusCode=r.status;for(const [k,v] of r.headers)if(k!=='set-cookie')res.setHeader(k,v);if(r.headers.has('set-cookie'))res.setHeader('Set-Cookie',r.headers.getSetCookie());
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  if(r.body&&method!=='HEAD')await pipeline(Readable.fromWeb(r.body),res);else res.end();
 }catch(e){console.error('Request error:',e.message);if(!res.headersSent){res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Server error'}))}else res.destroy()}
}).listen(port,'0.0.0.0',()=>console.log('The Ivy Cuts listening on port '+port));

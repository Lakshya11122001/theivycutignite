import seed from './seed.js';
const json=(o,s=200,h={})=>new Response(JSON.stringify(o),{status:s,headers:{'content-type':'application/json','cache-control':'no-store',...h}});
const rnd=()=>crypto.randomUUID().replace(/-/g,'');
async function hash(pw,salt){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveBits']);
 const b=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:20000},k,256);return btoa(String.fromCharCode(...new Uint8Array(b)))}
const site=async env=>await env.KV.get('site','json')||{work:seed,cats:[]};
const users=async env=>await env.KV.get('users','json')||[];
async function who(req,env){const t=/(?:^|; )s=(\w+)/.exec(req.headers.get('cookie')||'')?.[1];if(!t)return;
 const name=await env.KV.get('s:'+t);if(!name)return;if(name==='owner')return{u:'owner',role:'admin',t};
 const x=(await users(env)).find(x=>x.u===name&&x.active);return x&&{u:x.u,role:x.role,t}}

async function api(req,env,url){
 const p=url.pathname,post=req.method==='POST';
 if(p==='/api/work')return json((await site(env)).work.filter(x=>x.visible!==false));
 if(post&&req.headers.get('origin')!==url.origin)return json({error:'Blocked'},403);
 if(p==='/api/login'&&post){
  const ip='fail:'+req.headers.get('cf-connecting-ip'),n=+await env.KV.get(ip)||0;
  if(n>=5)return json({error:'Too many attempts. Wait a few minutes.'},429);
  const {username,password}=await req.json();let ok=false;
  if(username==='owner')ok=(env.ADMIN_PASSWORD||'').length>=8&&password===env.ADMIN_PASSWORD;
  else{const x=(await users(env)).find(x=>x.u===username);ok=!!x&&x.active&&await hash(String(password),x.salt)===x.hash}
  if(!ok){await env.KV.put(ip,String(n+1),{expirationTtl:300});return json({error:'Wrong login, or account not authorized.'},401)}
  const t=rnd();await env.KV.put('s:'+t,username,{expirationTtl:43200});
  return json({ok:1},200,{'set-cookie':`s=${t}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=43200`})}
 const me=await who(req,env);if(!me)return json({error:'Please log in'},401);
 const admin=me.role==='admin',editor=admin||me.role==='editor';
 if(p==='/api/admin/state')return json({me:{u:me.u,role:me.role},...await site(env),users:admin?(await users(env)).map(({u,role,active})=>({u,role,active})):[]});
 if(!post)return json({error:'Not found'},404);
 if(p==='/api/admin/logout'){await env.KV.delete('s:'+me.t);return json({ok:1})}
 if(p==='/api/admin/upload'){
  const type=req.headers.get('content-type')||'',size=+req.headers.get('content-length');
  if(!/^(image\/(png|jpeg|webp|gif)|video\/(mp4|webm))$/.test(type))return json({error:'Use JPG, PNG, WEBP, GIF, MP4 or WEBM.'},400);
  if(!size||size>25*1024*1024)return json({error:'Files must be under 25 MB.'},400);
  const id=rnd();await env.KV.put('f:'+id,req.body,{metadata:{type}});return json({src:'/media/'+id})}
 const b=await req.json(),a=p.slice('/api/admin/'.length);
 if(a==='add'){const s=await site(env);
  if(!b.title||!b.category||!/^(\/media\/\w+$|https:\/\/)/.test(b.src)||!['image','video','link'].includes(b.kind))return json({error:'Fill in the title, category and file or link.'},400);
  s.work.push({id:rnd(),title:b.title,category:b.category,description:b.description||'',kind:b.kind,src:b.src,visible:true});
  await env.KV.put('site',JSON.stringify(s));return json({ok:1})}
 if(a==='hide'||a==='delete'){if(!editor)return json({error:'Your role does not allow this.'},403);
  const s=await site(env),x=s.work.find(x=>x.id===b.id);if(!x)return json({error:'Not found'},404);
  if(a==='hide')x.visible=x.visible===false;else{s.work=s.work.filter(y=>y!==x);if(x.src?.startsWith('/media/'))await env.KV.delete('f:'+x.src.slice(7))}
  await env.KV.put('site',JSON.stringify(s));return json({ok:1})}
 if(!admin)return json({error:'Your role does not allow this.'},403);
 if(a==='cat-add'||a==='cat-delete'){const s=await site(env),name=String(b.name||'').trim();if(!name)return json({error:'Enter a name.'},400);
  s.cats=s.cats.filter(c=>c!==name);if(a==='cat-add')s.cats.push(name);
  else if(s.work.some(x=>x.category===name))return json({error:'Delete its items first.'},400);
  await env.KV.put('site',JSON.stringify(s));return json({ok:1})}
 let all=await users(env);const x=all.find(x=>x.u===b.u),roles=['admin','editor','uploader'];
 if(a==='user-add'){if(!/^[\w.-]{3,30}$/.test(b.u)||b.u==='owner'||x||String(b.password).length<8||!roles.includes(b.role))return json({error:'Use a new username (3+ characters) and a password of 8+.'},400);
  const salt=rnd();all.push({u:b.u,salt,hash:await hash(b.password,salt),role:b.role,active:false})}
 else if(x&&a==='user-toggle')x.active=!x.active;
 else if(x&&a==='user-role'&&roles.includes(b.role))x.role=b.role;
 else if(x&&a==='user-delete')all=all.filter(y=>y!==x);
 else return json({error:'Not found'},404);
 await env.KV.put('users',JSON.stringify(all));return json({ok:1})}

export default{async fetch(req,env){
 const url=new URL(req.url);
 try{
  if(url.pathname.startsWith('/api/'))return await api(req,env,url);
  if(url.pathname.startsWith('/media/')){
   const {value,metadata}=await env.KV.getWithMetadata('f:'+url.pathname.slice(7),'arrayBuffer');
   if(!value)return new Response('Not found',{status:404});
   const h={'content-type':metadata.type,'accept-ranges':'bytes','x-content-type-options':'nosniff'},m=/bytes=(\d+)-(\d*)/.exec(req.headers.get('range')||'');
   if(!m)return new Response(value,{headers:h});
   const a=+m[1],z=Math.min(m[2]?+m[2]:value.byteLength-1,value.byteLength-1);
   return new Response(value.slice(a,z+1),{status:206,headers:{...h,'content-range':`bytes ${a}-${z}/${value.byteLength}`}})}
  const res=await env.ASSETS.fetch(req);
  if(!(res.headers.get('content-type')||'').includes('text/html')||url.pathname.startsWith('/admin'))return res;
  // Show live admin content on the existing pages without editing their files
  const {cats}=await site(env),list=JSON.stringify(cats).replace(/</g,'\\u003c');
  const html=(await res.text())
   .replace('if(d[u])return d[u];',()=>"if(u==='/api/work'){try{const r=await fetch(u);if(r.ok)return r.json()}catch(e){}}if(d[u])return d[u];")
   .replace('function render(){',()=>`function render(){for(const c of ${list})if(!groups.some(g=>g.name===c))groups.push({id:c,name:c,legacy:[c],sub:[c]});`);
  const h=new Headers(res.headers);h.delete('etag');h.delete('content-length');return new Response(html,{status:res.status,headers:h});
 }catch(e){return json({error:'Something went wrong. Try again.'},500)}
}}

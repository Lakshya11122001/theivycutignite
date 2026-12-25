import assert from 'node:assert/strict';
import vm from 'node:vm';
function checkScripts(html){for(const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);}
import {spawn} from 'node:child_process';
import {mkdtemp,rm,readFile,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const data=await mkdtemp(join(tmpdir(),'ivy-host-test-'));const port=19873,base='http://127.0.0.1:'+port;const testPass='test-only-strong-password';let child;
async function start(){child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:String(port),DATA_DIR:data,IVY_ADMIN_PASSWORD:testPass,IVY_SESSION_SECRET:'test-only-long-secret-12345678901234567890',NODE_ENV:'development'},stdio:'ignore'});for(let n=0;n<60;n++){try{if((await fetch(base+'/health')).ok)return}catch{}await new Promise(r=>setTimeout(r,100))}throw Error('server startup failed')}
async function stop(){if(child&&!child.killed){child.kill();await new Promise(r=>child.once('exit',r));child=null}}
try{
 await start();const home=await fetch(base);assert.equal(home.status,200);const html=await home.text();assert.match(html,/Five disciplines/);assert.match(html,/id="pricingCards"/);assert.ok(html.indexOf('id="pricing"')<html.indexOf('id="contact"'));checkScripts(html);
 assert.equal((await fetch(base+'/services/graphic-design/social-media-posts')).status,200);
 assert.equal((await fetch(base+'/api/admin/items')).status,401);
 assert.match(await (await fetch(base+'/admin')).text(),/Admin login/);assert.match(await (await fetch(base+'/admin.html')).text(),/Admin login/);assert.equal((await fetch(base+'/data/content.json')).status,404);
 const login=await fetch(base+'/admin/login',{method:'POST',body:new URLSearchParams({username:'ivycut',password:testPass}),redirect:'manual'});assert.equal(login.status,303);
 const cookie=login.headers.get('set-cookie').split(';')[0],headers={Cookie:cookie};const admin=await(await fetch(base+'/admin',{headers})).text();assert.match(admin,/Media manager/);checkScripts(admin);const plans=await(await fetch(base+'/api/packages')).json();assert.equal(plans.length,3);assert.equal((await fetch(base+'/api/admin/packages')).status,401);plans[0].price='₹12,000';plans[2].visible=false;assert.equal((await fetch(base+'/api/admin/packages',{method:'PUT',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(plans)})).status,200);const publicPlans=await(await fetch(base+'/api/packages')).json();assert.equal(publicPlans.length,2);assert.equal(publicPlans[0].price,'₹12,000');
 const img=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jD+0AAAAASUVORK5CYII=','base64');
 let upload=await fetch(base+'/api/admin/upload',{method:'POST',headers:{...headers,'Content-Type':'image/png','X-Media-Meta':encodeURIComponent(JSON.stringify({title:'Integration test',category:'Social Media Posts',description:'Test',visible:true}))},body:img});assert.equal(upload.status,201,await upload.clone().text());let item=await upload.json();assert.equal((await(await fetch(base+'/api/work')).json()).some(x=>x.id===item.id),true);
 assert.ok((await readdir(join(data,'uploads'))).some(x=>x.endsWith('.obj')));assert.ok((await readFile(join(data,'content.json'),'utf8')).includes(item.id));assert.ok((await readFile(join(data,'content.json.backup'),'utf8')).includes('₹12,000'));let media=await fetch(base+item.src);assert.equal(media.status,200);assert.deepEqual(Buffer.from(await media.arrayBuffer()),img);
 let range=await fetch(base+item.src,{headers:{Range:'bytes=0-3'}});assert.equal(range.status,206);assert.equal((await range.arrayBuffer()).byteLength,4);
 await fetch(base+'/api/admin/items/'+item.id,{method:'PATCH',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({visible:false})});assert.equal((await fetch(base+item.src)).status,404);assert.equal((await fetch(base+'/public/uploads/'+(await readdir(join(data,'uploads'))).find(x=>x.endsWith('.obj')))).status,404);assert.equal((await fetch(base+item.src,{headers})).status,200);
 await stop();await start();assert.equal((await(await fetch(base+'/api/admin/items',{headers})).json()).some(x=>x.id===item.id),true);await fetch(base+'/api/admin/items/'+item.id,{method:'DELETE',headers});assert.equal((await fetch(base+item.src,{headers})).status,404);
 const enquiry=await fetch(base+'/api/enquiry',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Test Client',email:'test@example.invalid',message:'Test',service:'Design',package:'starter'})});assert.equal(enquiry.status,201);const enquiries=await(await fetch(base+'/api/admin/enquiries',{headers})).json();assert.equal(enquiries.length,1);assert.equal(enquiries[0].emailStatus,'not configured');assert.match(enquiries[0].package,/Starter/);
 console.log('PASS: homepage, detail pages, login, protected APIs, media upload/playback, partial content, hide/show, restart persistence, deletion and enquiry.');
}finally{await stop();await rm(data,{recursive:true,force:true})}

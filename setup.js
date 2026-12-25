import {randomBytes} from 'node:crypto';
import {existsSync,writeFileSync} from 'node:fs';
if(!existsSync('.env')&&!process.env.IVY_ADMIN_PASSWORD){
 const pass=randomBytes(12).toString('hex'),secret=randomBytes(32).toString('hex');
 writeFileSync('.env','IVY_ADMIN_PASSWORD='+pass+'\nIVY_SESSION_SECRET='+secret+'\nPORT=3000\n',{mode:0o600,flag:'wx'});
 console.log('First-time setup complete. Admin username: ivycut\nAdmin password: '+pass+'\nKeep this password private. It is saved in .env.');
}

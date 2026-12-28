import {openDatabase} from './db.mjs';

/** Local operator-only CLI. Never expose an HTTP endpoint to grant admin privileges. */
try{process.loadEnvFile('.env');}
catch(error){if(error.code!=='ENOENT')throw error;}

const email=process.argv[2]?.trim().toLowerCase();
if(!email)throw Error('Usage: npm run api:admin -- email@example.com');
const db=openDatabase();
const changed=db.prepare("UPDATE users SET role='admin' WHERE email=?").run(email).changes;
db.close();
if(changed!==1)throw Error('No matching registered account');
console.log('Granted local admin role to '+email);

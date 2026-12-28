import {createApp} from './app.mjs';
import {openDatabase} from './db.mjs';

// Load local environment values if present; never commit .env or credentials.
try{process.loadEnvFile('.env');}
catch(error){if(error.code!=='ENOENT')throw error;}

const db=openDatabase();
const port=Number(process.env.PORT||3001);
if(!Number.isInteger(port)||port<1||port>65535)throw Error('PORT must be 1..65535');
const allowedOrigins=(process.env.ALLOWED_ORIGINS||'http://localhost:8081,http://127.0.0.1:8081')
  .split(',').map(x=>x.trim()).filter(Boolean);
const server=createApp({db,allowedOrigins});
server.listen(port,'0.0.0.0',()=>console.log('Spotnow API ready on port '+port));
function shutdown(){server.close(()=>{db.close();process.exit(0)});}
process.on('SIGTERM',shutdown);
process.on('SIGINT',shutdown);

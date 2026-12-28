import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,readFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';

/** SQLite is built into Node 22.13+; no cloud credentials are required locally. */
export function openDatabase(path=process.env.SQLITE_PATH||'./data/spotnow.sqlite'){
  if(path!==':memory:')mkdirSync(dirname(resolve(path)),{recursive:true});
  const db=new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys=ON');
  db.exec('PRAGMA busy_timeout=5000');
  if(path!==':memory:')db.exec('PRAGMA journal_mode=WAL');
  db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
  return db;
}

export function transaction(db,fn){
  db.exec('BEGIN IMMEDIATE');
  try{const result=fn();db.exec('COMMIT');return result;}
  catch(error){db.exec('ROLLBACK');throw error;}
}

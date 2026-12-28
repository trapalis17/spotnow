import {randomBytes,randomUUID,scryptSync,timingSafeEqual,createHash} from 'node:crypto';

export const newId=()=>randomUUID();
export const utcNow=()=>new Date().toISOString();
export const tokenHash=token=>createHash('sha256').update(token).digest('hex');
export function hashPassword(password){
  const salt=randomBytes(16).toString('hex');
  return {salt,hash:scryptSync(password,salt,64).toString('hex')};
}
export function verifyPassword(password,salt,hash){
  if(typeof password!=='string'||typeof salt!=='string'||typeof hash!=='string')return false;
  try {
    const expected=Buffer.from(hash,'hex');
    const actual=scryptSync(password,salt,expected.length);
    return expected.length===actual.length&&timingSafeEqual(expected,actual);
  }catch{return false;}
}
export function createSession(db,userId,clock=Date.now){
  const token=randomBytes(32).toString('base64url');
  const expiresAt=clock()+30*24*60*60*1000;
  db.prepare('INSERT INTO sessions(token_hash,user_id,expires_at,created_at) VALUES (?,?,?,?)')
    .run(tokenHash(token),userId,expiresAt,utcNow());
  return {token,expiresAt:new Date(expiresAt).toISOString()};
}
export function publicUser(row){
  return {id:row.id,email:row.email,name:row.name,role:row.role,createdAt:row.created_at};
}
export function currentUser(db,authorization,clock=Date.now){
  const token=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(authorization||'')?.[1];
  if(!token)return null;
  const row=db.prepare('SELECT u.*,s.expires_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?')
    .get(tokenHash(token));
  return row&&row.expires_at>clock()?row:null;
}

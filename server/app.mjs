import {createServer} from 'node:http';
import {newId,utcNow,tokenHash,hashPassword,verifyPassword,createSession,publicUser,currentUser} from './auth.mjs';
import {transaction} from './db.mjs';

export class ApiError extends Error {
  constructor(status,message){super(message);this.status=status;}
}
const bad=(message='Invalid input')=>{throw new ApiError(400,message);};
const required=(value,status=400,message='Invalid input')=>{
  if(!value)throw new ApiError(status,message);
};
const isObject=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const safeText=(x,max=200,min=0)=>typeof x==='string'&&x.trim().length>=min&&x.trim().length<=max;
const safeId=x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{2,150}$/.test(x);
const userEmail=x=>typeof x==='string'&&x.trim().length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x.trim());
const allowedCategories=new Set(['cafe','bar','restaurant']);
const validPreferences=p=>isObject(p)&&Number.isFinite(p.budget)&&p.budget>=0&&p.budget<=60&&
  ['moods','outings','music','neighborhoods','atmosphere','social','timeSlots']
    .every(k=>Array.isArray(p[k])&&p[k].length<=40&&p[k].every(v=>safeText(v,100)));
const preferencesDefault={
  moods:['cozy','creative'],outings:['coffee with friends','date night'],budget:60,
  music:['indie','jazz'],neighborhoods:['Κολωνάκι','Κουκάκι'],atmosphere:['warm','chill'],
  social:['small group'],timeSlots:['evening']
};
const readState=(db,userId,key)=>{
  const row=db.prepare('SELECT value_json FROM app_state WHERE user_id=? AND state_key=?').get(userId,key);
  return row?JSON.parse(row.value_json):null;
};
const writeState=(db,userId,key,value)=>{
  const serialized=JSON.stringify(value);
  required(serialized&&Buffer.byteLength(serialized,'utf8')<=60000,413,'State exceeds limit');
  db.prepare('INSERT INTO app_state(user_id,state_key,value_json,updated_at) VALUES (?,?,?,?) ON CONFLICT(user_id,state_key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at')
    .run(userId,key,serialized,utcNow());
};
const STATE_KEYS=new Set(['taste','daily','visits','onboarded']);
const publicVenue=r=>({
  id:r.id,name:r.name,category:r.category,neighborhood:r.neighborhood,address:r.address,
  description:r.description,capacity:r.capacity,latitude:r.latitude,longitude:r.longitude,
  status:r.status,createdAt:r.created_at,updatedAt:r.updated_at
});
const publicReservation=r=>({
  id:r.id,venueId:r.venue_id,venueName:r.venue_name||null,userId:r.user_id,
  startAt:r.start_at,partySize:r.party_size,notes:r.notes,status:r.status,
  createdAt:r.created_at,updatedAt:r.updated_at
});
function validateVenue(data){
  required(isObject(data));
  required(safeText(data.name,120,2),400,'Venue name must be 2–120 characters');
  required(allowedCategories.has(data.category),400,'Invalid venue category');
  required(safeText(data.neighborhood,100,2)&&safeText(data.address,250,5),400,'Venue address/area required');
  required(data.description===undefined||safeText(data.description,1500),400,'Invalid description');
  required(Number.isInteger(data.capacity)&&data.capacity>=1&&data.capacity<=1000,400,'Capacity must be 1–1000');
  for(const key of ['latitude','longitude'])required(data[key]===undefined||data[key]===null||typeof data[key]==='number'&&Number.isFinite(data[key])&&Math.abs(data[key])<=(key==='latitude'?90:180),400,'Invalid coordinates');
  return {
    name:data.name.trim(),category:data.category,neighborhood:data.neighborhood.trim(),
    address:data.address.trim(),description:(data.description||'').trim(),capacity:data.capacity,
    latitude:data.latitude??null,longitude:data.longitude??null
  };
}
const rateKey=req=>String(req.socket.remoteAddress||'unknown');
export function createApp({db,allowedOrigins=['http://localhost:8081','http://127.0.0.1:8081'],clock=Date.now}){
  const loginAttempts=new Map();
  const isoNow=()=>new Date(clock()).toISOString();
  const checkRate=req=>{
    const key=rateKey(req),now=clock();
    const previous=(loginAttempts.get(key)||[]).filter(t=>t>now-300000);
    if(previous.length>=20)throw new ApiError(429,'Too many authentication attempts');
    previous.push(now);loginAttempts.set(key,previous);
    if(loginAttempts.size>2000)for(const [ip,items] of loginAttempts)if(items.every(t=>t<=now-300000))loginAttempts.delete(ip);
  };
  return createServer(async(req,res)=>{
    const origin=req.headers.origin;
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Vary','Origin');
    if(origin&&allowedOrigins.includes(origin)){
      res.setHeader('Access-Control-Allow-Origin',origin);
      res.setHeader('Access-Control-Allow-Headers','Authorization,Content-Type');
      res.setHeader('Access-Control-Allow-Methods','GET,POST,PUT,PATCH,DELETE,OPTIONS');
    }
    const send=(status,value)=>{
      res.statusCode=status;
      if(status===204){res.end();return;}
      res.setHeader('Content-Type','application/json; charset=utf-8');
      res.end(JSON.stringify(value));
    };
    const body=async()=>{
      let length=0;const chunks=[];
      for await(const chunk of req){
        length+=chunk.length;
        if(length>65536)throw new ApiError(413,'Request body too large');
        chunks.push(chunk);
      }
      if(!length)return {};
      let parsed;
      try{parsed=JSON.parse(Buffer.concat(chunks).toString('utf8'));}
      catch{bad('Expected valid JSON');}
      required(isObject(parsed),400,'Expected JSON object');
      return parsed;
    };
    const authed=()=>{
      const user=currentUser(db,req.headers.authorization,clock);
      required(user,401,'Authentication required or session expired');
      return user;
    };
    const owner=()=>{
      const user=authed();
      required(user.role==='venue_owner'||user.role==='admin',403,'Venue owner role required');
      return user;
    };
    const ownedVenue=(user,id)=>{
      const venue=db.prepare('SELECT * FROM venues WHERE id=?').get(id);
      required(venue&& (venue.owner_id===user.id||user.role==='admin'),404,'Venue not found');
      return venue;
    };
    try{
      if(req.method==='OPTIONS'){
        required(!origin||allowedOrigins.includes(origin),403,'Origin not allowed');
        return send(204);
      }
      const url=new URL(req.url||'/','http://localhost');
      const path=url.pathname;
      const method=req.method;
      if(method==='GET'&&path==='/health'){
        db.prepare('SELECT 1').get();
        return send(200,{ok:true,service:'spotnow-api',database:'sqlite',at:isoNow()});
      }
      if(method==='POST'&&path==='/auth/register'){
        checkRate(req);
        const data=await body();
        required(safeText(data.name,80,2),400,'Name must be 2–80 characters');
        required(userEmail(data.email),400,'Valid email required');
        required(typeof data.password==='string'&&data.password.length>=12&&data.password.length<=128,400,'Password must be 12–128 characters');
        required(data.accountType===undefined||['user','venue_owner'].includes(data.accountType),400,'Invalid account type');
        const email=data.email.trim().toLowerCase();
        if(db.prepare('SELECT 1 FROM users WHERE email=?').get(email))throw new ApiError(409,'Email already registered');
        const {salt,hash}=hashPassword(data.password);
        const id=newId();
        db.prepare('INSERT INTO users(id,email,name,password_hash,password_salt,role,created_at) VALUES (?,?,?,?,?,?,?)')
          .run(id,email,data.name.trim(),hash,salt,data.accountType||'user',isoNow());
        const row=db.prepare('SELECT * FROM users WHERE id=?').get(id);
        return send(201,{user:publicUser(row),...createSession(db,id,clock)});
      }
      if(method==='POST'&&path==='/auth/login'){
        checkRate(req);
        const data=await body();
        required(userEmail(data.email)&&typeof data.password==='string',400,'Email and password required');
        const row=db.prepare('SELECT * FROM users WHERE email=?').get(data.email.trim().toLowerCase());
        if(!row||!verifyPassword(data.password,row.password_salt,row.password_hash))throw new ApiError(401,'Invalid email or password');
        return send(200,{user:publicUser(row),...createSession(db,row.id,clock)});
      }
      if(method==='POST'&&path==='/auth/logout'){
        authed();
        const token=/^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization||'')?.[1];
        db.prepare('DELETE FROM sessions WHERE token_hash=?').run(tokenHash(token));
        return send(200,{ok:true});
      }
      if(method==='GET'&&path==='/auth/me')return send(200,{user:publicUser(authed())});
      if(method==='PATCH'&&path==='/me'){
        const user=authed(),data=await body();
        required(safeText(data.name,80,2),400,'Name must be 2–80 characters');
        db.prepare('UPDATE users SET name=? WHERE id=?').run(data.name.trim(),user.id);
        return send(200,{user:publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(user.id))});
      }
      if(method==='DELETE'&&path==='/me'){
        const user=authed(),data=await body();
        required(verifyPassword(data.password,user.password_salt,user.password_hash),403,'Password verification failed');
        db.prepare('DELETE FROM users WHERE id=?').run(user.id);
        return send(200,{deleted:true});
      }
      if(path==='/me/preferences'){
        const user=authed();
        if(method==='GET')return send(200,{preferences:readState(db,user.id,'preferences')||preferencesDefault});
        if(method==='PUT'){
          const data=await body();
          required(validPreferences(data.preferences),400,'Invalid preference object');
          writeState(db,user.id,'preferences',data.preferences);
          return send(200,{preferences:data.preferences});
        }
      }
      const stateMatch=/^\/me\/state\/([a-z_-]+)$/.exec(path);
      if(stateMatch){
        const user=authed(),key=stateMatch[1];
        required(STATE_KEYS.has(key),404,'Unknown state key');
        if(method==='GET')return send(200,{value:readState(db,user.id,key)});
        if(method==='PUT'){
          const data=await body();
          required(Object.hasOwn(data,'value'),400,'Missing value');
          if(key==='onboarded')required(typeof data.value==='boolean',400,'Expected boolean');
          if(key==='taste'||key==='visits')required(isObject(data.value)&&Object.keys(data.value).length<=1000,400,'Expected bounded map');
          if(key==='daily'){
            required(isObject(data.value)&&Array.isArray(data.value.batchIds)&&data.value.batchIds.length<=8&&
              Array.isArray(data.value.seenIds)&&data.value.seenIds.length<=400&&
              isObject(data.value.votes)&&isObject(data.value.batchVotes),400,'Invalid daily swipe state');
          }
          writeState(db,user.id,key,data.value);
          return send(200,{value:data.value});
        }
      }
      if(path==='/me/favorites'){
        const user=authed();
        if(method==='GET'){
          const ids=db.prepare('SELECT venue_id FROM favorites WHERE user_id=? ORDER BY created_at,venue_id').all(user.id).map(r=>r.venue_id);
          return send(200,{ids});
        }
        if(method==='PUT'){
          const data=await body();
          required(Array.isArray(data.ids)&&data.ids.length<=500&&data.ids.every(safeId),400,'Invalid favorites list');
          const ids=[...new Set(data.ids)];
          transaction(db,()=>{
            db.prepare('DELETE FROM favorites WHERE user_id=?').run(user.id);
            const stmt=db.prepare('INSERT INTO favorites(user_id,venue_id,created_at) VALUES (?,?,?)');
            for(const id of ids)stmt.run(user.id,id,isoNow());
          });
          return send(200,{ids});
        }
        if(method==='POST'){
          const data=await body();
          required(safeId(data.venueId),400,'Invalid venue id');
          db.prepare('INSERT OR IGNORE INTO favorites(user_id,venue_id,created_at) VALUES (?,?,?)').run(user.id,data.venueId,isoNow());
          return send(200,{saved:true,venueId:data.venueId});
        }
      }
      const favoriteMatch=/^\/me\/favorites\/([a-zA-Z0-9_-]+)$/.exec(path);
      if(favoriteMatch&&method==='DELETE'){
        const user=authed();
        db.prepare('DELETE FROM favorites WHERE user_id=? AND venue_id=?').run(user.id,favoriteMatch[1]);
        return send(200,{saved:false,venueId:favoriteMatch[1]});
      }
      if(path==='/me/collections'){
        const user=authed();
        if(method==='GET'){
          const collections=db.prepare('SELECT id,name,venue_ids_json FROM collections WHERE user_id=? ORDER BY rowid').all(user.id)
            .map(r=>({id:r.id,name:r.name,venueIds:JSON.parse(r.venue_ids_json)}));
          return send(200,{collections});
        }
        if(method==='PUT'){
          const data=await body();
          required(Array.isArray(data.collections)&&data.collections.length<=50,400,'Invalid collections');
          const used=new Set();
          const collections=data.collections.map(c=>{
            required(isObject(c)&&safeId(c.id)&&safeText(c.name,60,1)&&Array.isArray(c.venueIds)&&
              c.venueIds.length<=500&&c.venueIds.every(safeId)&&!used.has(c.id),400,'Invalid collection entry');
            used.add(c.id);
            return {id:c.id,name:c.name.trim(),venueIds:[...new Set(c.venueIds)]};
          });
          transaction(db,()=>{
            db.prepare('DELETE FROM collections WHERE user_id=?').run(user.id);
            const stmt=db.prepare('INSERT INTO collections(id,user_id,name,venue_ids_json,created_at) VALUES (?,?,?,?,?)');
            for(const c of collections)stmt.run(c.id,user.id,c.name,JSON.stringify(c.venueIds),isoNow());
          });
          return send(200,{collections});
        }
      }
      if(method==='POST'&&path==='/me/top-swipes'){
        const user=authed(),data=await body();
        required(safeId(data.venueId)&&data.venueId.startsWith('google-demo_'),400,'Expected demo venue id');
        transaction(db,()=>{
          db.prepare('INSERT OR IGNORE INTO favorites(user_id,venue_id,created_at) VALUES (?,?,?)')
            .run(user.id,data.venueId,isoNow());
          const all=db.prepare('SELECT * FROM collections WHERE user_id=? ORDER BY rowid').all(user.id);
          const old=all.find(c=>c.id==='top-swipes'||c.name.trim().toLowerCase()==='top swipes');
          if(old){
            const ids=JSON.parse(old.venue_ids_json);
            if(!ids.includes(data.venueId))ids.push(data.venueId);
            db.prepare('UPDATE collections SET name=?,venue_ids_json=? WHERE user_id=? AND id=?')
              .run('Top Swipes',JSON.stringify(ids),user.id,old.id);
          }else{
            db.prepare('INSERT INTO collections(id,user_id,name,venue_ids_json,created_at) VALUES (?,?,?,?,?)')
              .run('top-swipes',user.id,'Top Swipes',JSON.stringify([data.venueId]),isoNow());
          }
        });
        return send(200,{ok:true});
      }
      if(path==='/me/swipes'){
        const user=authed();
        if(method==='GET'){
          const rows=db.prepare('SELECT venue_id,decision FROM swipe_votes WHERE user_id=?').all(user.id);
          return send(200,{feedback:Object.fromEntries(rows.map(r=>[r.venue_id,r.decision]))});
        }
        if(method==='PUT'){
          const data=await body();
          required(isObject(data.feedback)&&Object.keys(data.feedback).length<=500&&
            Object.entries(data.feedback).every(([k,v])=>safeId(k)&&['like','pass'].includes(v)),400,'Invalid swipe feedback');
          transaction(db,()=>{
            db.prepare('DELETE FROM swipe_votes WHERE user_id=?').run(user.id);
            const stmt=db.prepare('INSERT INTO swipe_votes(user_id,venue_id,decision,updated_at) VALUES (?,?,?,?)');
            for(const [id,vote] of Object.entries(data.feedback))stmt.run(user.id,id,vote,isoNow());
          });
          return send(200,{feedback:data.feedback});
        }
      }
      if(method==='GET'&&path==='/me/export'){
        const user=authed();
        const preferences=readState(db,user.id,'preferences')||preferencesDefault;
        const states=db.prepare('SELECT state_key,value_json FROM app_state WHERE user_id=?').all(user.id);
        const favorites=db.prepare('SELECT venue_id FROM favorites WHERE user_id=?').all(user.id).map(r=>r.venue_id);
        const collections=db.prepare('SELECT id,name,venue_ids_json FROM collections WHERE user_id=?').all(user.id)
          .map(c=>({id:c.id,name:c.name,venueIds:JSON.parse(c.venue_ids_json)}));
        const swipes=db.prepare('SELECT venue_id,decision FROM swipe_votes WHERE user_id=?').all(user.id);
        const reservations=db.prepare('SELECT * FROM reservations WHERE user_id=?').all(user.id).map(publicReservation);
        const reviews=db.prepare('SELECT * FROM reviews WHERE user_id=?').all(user.id);
        return send(200,{user:publicUser(user),preferences,states:Object.fromEntries(states.map(s=>[s.state_key,JSON.parse(s.value_json)])),
          favorites,collections,swipes,reservations,reviews});
      }
      // Public venue directory never mixes fictional demo spots with published partner listings.
      if(method==='GET'&&path==='/venues'){
        const category=url.searchParams.get('category');
        const q=(url.searchParams.get('q')||'').trim();
        const neighborhood=(url.searchParams.get('neighborhood')||'').trim();
        const limit=Math.min(100,Math.max(1,Number(url.searchParams.get('limit'))||20));
        const offset=Math.min(100000,Math.max(0,Number(url.searchParams.get('offset'))||0));
        required(!category||allowedCategories.has(category),400,'Invalid category');
        required(q.length<=100&&neighborhood.length<=100,400,'Filter too long');
        let sql="SELECT * FROM venues WHERE status='published'";
        const args=[];
        if(category){sql+=' AND category=?';args.push(category);}
        if(neighborhood){sql+=' AND neighborhood=?';args.push(neighborhood);}
        if(q){sql+=' AND (name LIKE ? OR address LIKE ?)';args.push('%'+q+'%','%'+q+'%');}
        sql+=' ORDER BY updated_at DESC LIMIT ? OFFSET ?';
        const venues=db.prepare(sql).all(...args,Math.floor(limit),Math.floor(offset)).map(publicVenue);
        return send(200,{venues});
      }
      if(method==='GET'&&path==='/owner/venues'){
        const user=owner();
        const sql=user.role==='admin'?'SELECT * FROM venues ORDER BY created_at DESC':'SELECT * FROM venues WHERE owner_id=? ORDER BY created_at DESC';
        const venues=(user.role==='admin'?db.prepare(sql).all():db.prepare(sql).all(user.id)).map(publicVenue);
        return send(200,{venues});
      }
      if(method==='POST'&&path==='/owner/venues'){
        const user=owner(),data=validateVenue(await body()),id=newId();
        db.prepare('INSERT INTO venues(id,owner_id,name,category,neighborhood,address,description,capacity,latitude,longitude,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)')
          .run(id,user.id,data.name,data.category,data.neighborhood,data.address,data.description,data.capacity,data.latitude,data.longitude,'draft',isoNow(),isoNow());
        return send(201,{venue:publicVenue(db.prepare('SELECT * FROM venues WHERE id=?').get(id))});
      }
      const ownedMatch=/^\/owner\/venues\/([a-zA-Z0-9-]+)$/.exec(path);
      if(ownedMatch&&method==='PATCH'){
        const user=owner(),old=ownedVenue(user,ownedMatch[1]),data=await body();
        const next=validateVenue({...publicVenue(old),...data});
        db.prepare("UPDATE venues SET name=?,category=?,neighborhood=?,address=?,description=?,capacity=?,latitude=?,longitude=?,status='draft',updated_at=? WHERE id=?")
          .run(next.name,next.category,next.neighborhood,next.address,next.description,next.capacity,next.latitude,next.longitude,isoNow(),old.id);
        return send(200,{venue:publicVenue(db.prepare('SELECT * FROM venues WHERE id=?').get(old.id))});
      }
      const submitMatch=/^\/owner\/venues\/([a-zA-Z0-9-]+)\/submit$/.exec(path);
      if(submitMatch&&method==='POST'){
        const user=owner(),venue=ownedVenue(user,submitMatch[1]);
        required(venue.status==='draft',409,'Only drafts can be submitted');
        db.prepare("UPDATE venues SET status='pending_review',updated_at=? WHERE id=?").run(isoNow(),venue.id);
        return send(200,{venue:publicVenue(db.prepare('SELECT * FROM venues WHERE id=?').get(venue.id))});
      }
      if(method==='GET'&&path==='/admin/venues'){
        const user=authed();required(user.role==='admin',403,'Admin required');
        return send(200,{venues:db.prepare("SELECT * FROM venues WHERE status='pending_review' ORDER BY updated_at").all().map(publicVenue)});
      }
      const publishMatch=/^\/admin\/venues\/([a-zA-Z0-9-]+)\/publish$/.exec(path);
      if(publishMatch&&method==='POST'){
        const user=authed();required(user.role==='admin',403,'Admin required');
        const venue=db.prepare('SELECT * FROM venues WHERE id=?').get(publishMatch[1]);
        required(venue,404,'Venue not found');
        required(venue.status==='pending_review',409,'Venue not pending review');
        db.prepare("UPDATE venues SET status='published',updated_at=? WHERE id=?").run(isoNow(),venue.id);
        return send(200,{venue:publicVenue(db.prepare('SELECT * FROM venues WHERE id=?').get(venue.id))});
      }
      const availability=/^\/venues\/([a-zA-Z0-9-]+)\/availability$/.exec(path);
      if(availability&&method==='GET'){
        const venue=db.prepare("SELECT * FROM venues WHERE id=? AND status='published'").get(availability[1]);
        required(venue,404,'Venue not found');
        const at=url.searchParams.get('startAt');
        const guests=Number(url.searchParams.get('partySize'));
        const start=parseStart(at,clock);
        required(Number.isInteger(guests)&&guests>=1&&guests<=12,400,'Invalid party size');
        const seats=occupiedSeats(db,venue.id,start);
        return send(200,{venueId:venue.id,startAt:start,partySize:guests,remainingSeats:Math.max(0,venue.capacity-seats),
          available:venue.capacity-seats>=guests,disclaimer:'Indicative confirmed-seat capacity only; business hours and real-time venue confirmation are not verified.'});
      }
      const bookingMatch=/^\/venues\/([a-zA-Z0-9-]+)\/reservations$/.exec(path);
      if(bookingMatch&&method==='POST'){
        const user=authed(),venue=db.prepare("SELECT * FROM venues WHERE id=? AND status='published'").get(bookingMatch[1]);
        required(venue,404,'Venue not found');
        const data=await body(),start=parseStart(data.startAt,clock);
        required(Number.isInteger(data.partySize)&&data.partySize>=1&&data.partySize<=12&&data.partySize<=venue.capacity,400,'Invalid party size');
        required(data.notes===undefined||safeText(data.notes,500),400,'Invalid notes');
        const id=newId();
        transaction(db,()=>{
          const duplicate=db.prepare("SELECT id FROM reservations WHERE user_id=? AND venue_id=? AND start_at=? AND status IN ('pending','confirmed')")
            .get(user.id,venue.id,start);
          required(!duplicate,409,'You already have a reservation request for this time');
          db.prepare('INSERT INTO reservations(id,user_id,venue_id,start_at,party_size,notes,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)')
            .run(id,user.id,venue.id,start,data.partySize,(data.notes||'').trim(),'pending',isoNow(),isoNow());
        });
        return send(201,{reservation:publicReservation(db.prepare('SELECT * FROM reservations WHERE id=?').get(id)),
          notice:'Request is pending; the venue must confirm. This is not a guaranteed table.'});
      }
      if(method==='GET'&&path==='/me/reservations'){
        const user=authed();
        const reservations=db.prepare('SELECT r.*,v.name AS venue_name FROM reservations r JOIN venues v ON v.id=r.venue_id WHERE r.user_id=? ORDER BY r.start_at DESC').all(user.id).map(publicReservation);
        return send(200,{reservations});
      }
      const cancelMatch=/^\/me\/reservations\/([a-zA-Z0-9-]+)$/.exec(path);
      if(cancelMatch&&method==='PATCH'){
        const user=authed(),data=await body();
        required(data.status==='cancelled',400,'Only cancellation is supported');
        const updated=db.prepare("UPDATE reservations SET status='cancelled',updated_at=? WHERE id=? AND user_id=? AND status IN ('pending','confirmed')")
          .run(isoNow(),cancelMatch[1],user.id);
        required(updated.changes===1,404,'Active reservation not found');
        return send(200,{reservation:publicReservation(db.prepare('SELECT * FROM reservations WHERE id=?').get(cancelMatch[1]))});
      }
      const ownerResMatch=/^\/owner\/venues\/([a-zA-Z0-9-]+)\/reservations$/.exec(path);
      if(ownerResMatch&&method==='GET'){
        const user=owner(),venue=ownedVenue(user,ownerResMatch[1]);
        const reservations=db.prepare('SELECT r.*,u.name AS guest_name,u.email AS guest_email FROM reservations r JOIN users u ON u.id=r.user_id WHERE r.venue_id=? ORDER BY r.start_at').all(venue.id);
        return send(200,{reservations:reservations.map(r=>({...publicReservation(r),guestName:r.guest_name,guestEmail:r.guest_email}))});
      }
      const ownerResUpdate=/^\/owner\/reservations\/([a-zA-Z0-9-]+)$/.exec(path);
      if(ownerResUpdate&&method==='PATCH'){
        const user=owner(),data=await body();
        required(['confirmed','rejected','cancelled'].includes(data.status),400,'Invalid reservation status');
        let reservation;
        transaction(db,()=>{
          const row=db.prepare('SELECT * FROM reservations WHERE id=?').get(ownerResUpdate[1]);
          required(row,404,'Reservation not found');
          const venue=ownedVenue(user,row.venue_id);
          required(row.status==='pending'||data.status==='cancelled'&&row.status==='confirmed',409,'Reservation already resolved');
          if(data.status==='confirmed'){
            required(Date.parse(row.start_at)>clock(),409,'Cannot confirm a past reservation');
            const occupied=occupiedSeats(db,venue.id,row.start_at);
            required(occupied+row.party_size<=venue.capacity,409,'Insufficient remaining seats');
          }
          db.prepare('UPDATE reservations SET status=?,updated_at=? WHERE id=?').run(data.status,isoNow(),row.id);
          reservation=db.prepare('SELECT * FROM reservations WHERE id=?').get(row.id);
        });
        return send(200,{reservation:publicReservation(reservation)});
      }
      const reviewMatch=/^\/venues\/([a-zA-Z0-9-]+)\/reviews$/.exec(path);
      if(reviewMatch&&method==='GET'){
        const venue=db.prepare("SELECT id FROM venues WHERE id=? AND status='published'").get(reviewMatch[1]);
        required(venue,404,'Venue not found');
        const rows=db.prepare('SELECT r.id,r.rating,r.comment,r.created_at,u.name AS author FROM reviews r JOIN users u ON u.id=r.user_id WHERE r.venue_id=? ORDER BY r.created_at DESC LIMIT 100').all(venue.id);
        return send(200,{reviews:rows.map(r=>({id:r.id,rating:r.rating,comment:r.comment,author:r.author,createdAt:r.created_at}))});
      }
      if(reviewMatch&&method==='POST'){
        const user=authed();
        const venue=db.prepare("SELECT id FROM venues WHERE id=? AND status='published'").get(reviewMatch[1]);
        required(venue,404,'Venue not found');
        const data=await body();
        required(Number.isInteger(data.rating)&&data.rating>=1&&data.rating<=5,400,'Rating must be 1–5');
        required(safeText(data.comment,1000,2),400,'Review must contain 2–1000 characters');
        const visited=db.prepare("SELECT 1 FROM reservations WHERE user_id=? AND venue_id=? AND status='confirmed' AND start_at<? LIMIT 1")
          .get(user.id,venue.id,new Date(clock()-2*60*60*1000).toISOString());
        required(visited,403,'Reviews require a completed confirmed reservation');
        const id=newId();
        db.prepare('INSERT INTO reviews(id,user_id,venue_id,rating,comment,created_at,updated_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(user_id,venue_id) DO UPDATE SET rating=excluded.rating,comment=excluded.comment,updated_at=excluded.updated_at')
          .run(id,user.id,venue.id,data.rating,data.comment.trim(),isoNow(),isoNow());
        return send(200,{ok:true});
      }
      const venueMatch=/^\/venues\/([a-zA-Z0-9-]+)$/.exec(path);
      if(venueMatch&&method==='GET'){
        const venue=db.prepare("SELECT * FROM venues WHERE id=? AND status='published'").get(venueMatch[1]);
        required(venue,404,'Venue not found');
        return send(200,{venue:publicVenue(venue)});
      }
      return send(404,{error:'Endpoint not found'});
    }catch(error){
      if(!(error instanceof ApiError))console.error('[spotnow-api]',error);
      return send(error.status||500,{error:error instanceof ApiError?error.message:'Internal server error'});
    }
  });
}

function parseStart(at,clock){
  required(typeof at==='string'&&at.length<40,400,'ISO startAt required');
  const ms=Date.parse(at);
  required(Number.isFinite(ms)&&new Date(ms).toISOString()===at,400,'startAt must be UTC ISO 8601');
  required(ms>clock()+5*60*1000&&ms<=clock()+90*24*60*60*1000,400,'Start must be 5 minutes to 90 days ahead');
  return at;
}
function occupiedSeats(db,venueId,startAt){
  const ms=Date.parse(startAt);
  const from=new Date(ms-2*60*60*1000).toISOString();
  const to=new Date(ms+2*60*60*1000).toISOString();
  const r=db.prepare("SELECT COALESCE(SUM(party_size),0) AS seats FROM reservations WHERE venue_id=? AND status='confirmed' AND start_at>? AND start_at<?")
    .get(venueId,from,to);
  return r.seats;
}

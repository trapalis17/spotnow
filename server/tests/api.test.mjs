import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../db.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApp} from '../app.mjs';

async function fixture(t){
 const db=openDatabase(':memory:'),app=createApp({db,allowedOrigins:['http://localhost:8081']});
 await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
 t.after(async()=>{await new Promise(resolve=>app.close(resolve));db.close();});
 const base='http://127.0.0.1:'+app.address().port;
 const call=async(method,path,value,token)=>{
  const response=await fetch(base+path,{method,headers:{
   ...(value===undefined?{}:{'Content-Type':'application/json'}),
   ...(token?{Authorization:'Bearer '+token}:{})
  },...(value===undefined?{}:{body:JSON.stringify(value)})});
  return {status:response.status,data:await response.json()};
 };
 return {db,call,base};
}
const user=(name,email,extra={})=>({name,email,password:'Strong-Password-123!',...extra});

test('health, strong password, session isolation and logout',async t=>{
 const {call}=await fixture(t);
 assert.equal((await call('GET','/health')).status,200);
 assert.equal((await call('POST','/auth/register',user('Test','user@example.com',{password:'weak'}))).status,400);
 const a=await call('POST','/auth/register',user('Alex','alex@example.com'));
 assert.equal(a.status,201);assert.equal(a.data.user.email,'alex@example.com');
 assert.equal((await call('POST','/auth/register',user('Alex','alex@example.com'))).status,409);
 assert.equal((await call('POST','/auth/login',{email:'alex@example.com',password:'incorrect-password'})).status,401);
 assert.equal((await call('GET','/auth/me')).status,401);
 assert.equal((await call('GET','/auth/me',undefined,a.data.token)).status,200);
 const b=await call('POST','/auth/register',user('Bea','bea@example.com'));
 assert.equal(b.status,201);
 assert.equal((await call('POST','/me/favorites',{venueId:'google-demo_0_athens'},a.data.token)).status,200);
 assert.deepEqual((await call('GET','/me/favorites',undefined,b.data.token)).data.ids,[]);
 assert.equal((await call('POST','/auth/logout',{},a.data.token)).status,200);
 assert.equal((await call('GET','/auth/me',undefined,a.data.token)).status,401);
});

test('persistent preferences, swipes, atomic Top Swipes and user data export',async t=>{
 const {call}=await fixture(t);
 const token=(await call('POST','/auth/register',user('Alex','alex2@example.com'))).data.token;
 const preferences={moods:['cozy'],outings:['coffee with friends'],budget:20,music:[],
  neighborhoods:['Κουκάκι'],atmosphere:[],social:[],timeSlots:[]};
 assert.equal((await call('PUT','/me/preferences',{preferences},token)).status,200);
 assert.deepEqual((await call('GET','/me/preferences',undefined,token)).data.preferences,preferences);
 assert.equal((await call('PUT','/me/state/onboarded',{value:true},token)).status,200);
 assert.equal((await call('GET','/me/state/onboarded',undefined,token)).data.value,true);
 assert.equal((await call('PUT','/me/swipes',{feedback:{demo_0_athens:'like'}},token)).status,200);
 assert.deepEqual((await call('GET','/me/swipes',undefined,token)).data.feedback,{demo_0_athens:'like'});
 const favorite='google-demo_0_athens';
 assert.equal((await call('POST','/me/top-swipes',{venueId:favorite},token)).status,200);
 assert.equal((await call('POST','/me/top-swipes',{venueId:favorite},token)).status,200);
 assert.deepEqual((await call('GET','/me/favorites',undefined,token)).data.ids,[favorite]);
 assert.deepEqual((await call('GET','/me/collections',undefined,token)).data.collections,
  [{id:'top-swipes',name:'Top Swipes',venueIds:[favorite]}]);
 const exported=await call('GET','/me/export',undefined,token);
 assert.equal(exported.status,200);
 assert.equal(exported.data.user.email,'alex2@example.com');
 assert.ok(!JSON.stringify(exported.data).includes('password_hash'));
 assert.equal((await call('DELETE','/me',{password:'Strong-Password-123!'},token)).status,200);
 assert.equal((await call('GET','/auth/me',undefined,token)).status,401);
});

test('venue moderation, requests, seat limits and review entitlement',async t=>{
 const {db,call}=await fixture(t);
 const owner=await call('POST','/auth/register',user('Venue Owner','venue@example.com',{accountType:'venue_owner'}));
 const customer=await call('POST','/auth/register',user('Guest','guest@example.com'));
 const extra=await call('POST','/auth/register',user('Another Guest','guest2@example.com'));
 const ownerToken=owner.data.token,guestToken=customer.data.token,extraToken=extra.data.token;
 const venueData={name:'Example Partner Venue',category:'cafe',neighborhood:'Κουκάκι',address:'Example street 1, Athens',capacity:3};
 assert.equal((await call('POST','/owner/venues',venueData,guestToken)).status,403);
 const created=await call('POST','/owner/venues',venueData,ownerToken);
 assert.equal(created.status,201);
 const id=created.data.venue.id;
 assert.equal((await call('GET','/venues')).data.venues.length,0);
 assert.equal((await call('POST','/owner/venues/'+id+'/submit',{},ownerToken)).status,200);
 assert.equal((await call('POST','/admin/venues/'+id+'/publish',{},ownerToken)).status,403);
 db.prepare("UPDATE users SET role='admin' WHERE id=?").run(owner.data.user.id);
 assert.equal((await call('POST','/admin/venues/'+id+'/publish',{},ownerToken)).status,200);
 assert.equal((await call('GET','/venues')).data.venues.length,1);
 const startAt=new Date(Date.now()+3600000).toISOString();
 const booking1=await call('POST','/venues/'+id+'/reservations',{startAt,partySize:2},guestToken);
 const booking2=await call('POST','/venues/'+id+'/reservations',{startAt,partySize:2},extraToken);
 assert.equal(booking1.status,201);assert.equal(booking1.data.reservation.status,'pending');
 assert.equal(booking2.status,201);
 assert.equal((await call('POST','/venues/'+id+'/reservations',{startAt,partySize:2},guestToken)).status,409);
 assert.equal((await call('POST','/venues/'+id+'/reviews',{rating:5,comment:'Nice'},guestToken)).status,403);
 assert.equal((await call('PATCH','/owner/reservations/'+booking1.data.reservation.id,{status:'confirmed'},ownerToken)).status,200);
 assert.equal((await call('PATCH','/owner/reservations/'+booking2.data.reservation.id,{status:'confirmed'},ownerToken)).status,409);
 assert.equal((await call('PATCH','/owner/reservations/'+booking2.data.reservation.id,{status:'rejected'},ownerToken)).status,200);
 assert.equal((await call('GET','/me/reservations',undefined,guestToken)).data.reservations.length,1);
 assert.equal((await call('GET','/owner/venues/'+id+'/reservations',undefined,guestToken)).status,403);
 const previous=new Date(Date.now()-86400000).toISOString();
 db.prepare('UPDATE reservations SET start_at=? WHERE id=?').run(previous,booking1.data.reservation.id);
 assert.equal((await call('POST','/venues/'+id+'/reviews',{rating:5,comment:'Nice service'},guestToken)).status,200);
 assert.equal((await call('GET','/venues/'+id+'/reviews')).data.reviews.length,1);
 assert.equal((await call('PATCH','/me/reservations/'+booking1.data.reservation.id,{status:'cancelled'},extraToken)).status,404);
});

test('request validation, allowed origins and owner isolation',async t=>{
 const {call,base}=await fixture(t);
 const a=(await call('POST','/auth/register',user('Owner One','owner1@example.com',{accountType:'venue_owner'}))).data.token;
 const b=(await call('POST','/auth/register',user('Owner Two','owner2@example.com',{accountType:'venue_owner'}))).data.token;
 const venue=(await call('POST','/owner/venues',{name:'Two Friends',category:'bar',neighborhood:'Παγκράτι',address:'Example street 2',capacity:20},a)).data.venue;
 assert.equal((await call('PATCH','/owner/venues/'+venue.id,{name:'Hacked Name'},b)).status,404);
 assert.equal((await call('PUT','/me/collections',{collections:[{id:'my-list',name:'Test',venueIds:['bad id']}]},a)).status,400);
 const cors=await fetch(base+'/health',{method:'OPTIONS',headers:{Origin:'https://example.invalid'}});
 assert.equal(cors.status,403);
 const accepted=await fetch(base+'/health',{method:'OPTIONS',headers:{Origin:'http://localhost:8081'}});
 assert.equal(accepted.status,204);
 assert.equal(accepted.headers.get('access-control-allow-origin'),'http://localhost:8081');
});


test('SQLite-backed account records persist across database reopen',()=>{
 const directory=mkdtempSync(join(tmpdir(),'spotnow-backend-'));
 const path=join(directory,'spotnow.sqlite');
 try{
  const first=openDatabase(path);
  first.prepare('INSERT INTO users(id,email,name,password_hash,password_salt,role,created_at) VALUES (?,?,?,?,?,?,?)')
   .run('test-persistence','persist@example.com','Persistent User','hash','salt','user',new Date().toISOString());
  first.close();
  const second=openDatabase(path);
  const row=second.prepare('SELECT email,name FROM users WHERE id=?').get('test-persistence');
  assert.equal(row.email,'persist@example.com');
  assert.equal(row.name,'Persistent User');
  second.close();
 }finally{rmSync(directory,{recursive:true,force:true});}
});

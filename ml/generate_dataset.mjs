// Homework 3: deterministic, entirely fictional venue swipes.
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';
export const FEATURE_NAMES=['category_match','mood_match','area_match','within_budget','outdoor_match','venue_cafe','venue_restaurant','venue_bar','venue_budget_tier','user_budget_tier','user_wants_outdoor','venue_has_outdoor'];
export function vectorFor(u,v){
 const ub=Math.floor(u/18)%5,vb=(v*7)%5,wants=u%4===0,outdoor=v%4!==0;
 return [+(u%3===v%3),+(Math.floor(u/3)%6===Math.floor(v/3)%6),+((u*7)%30===(v*11)%30),+(vb<=ub),+(wants&&outdoor),+(v%3===0),+(v%3===1),+(v%3===2),vb/4,ub/4,+wants,+outdoor];
}
export function createRows(){
 const rows=[];
 for(let u=0;u<500;u++)for(let t=0;t<20;t++){
  const v=(u*13+t*7+Math.floor(t/3)*11)%40,x=vectorFor(u,v);
  const probability=.06+.32*x[0]+.23*x[1]+.17*x[3]+.09*x[4]+.08*x[2];
  const hash=(((u+1)*73856093)^((v+1)*19349663)^((t+1)*83492791))>>>0;
  const liked=+(hash%10000/10000<probability);
  rows.push({u,v,t,x,liked});
 }
 return rows;
}
export function toCSV(rows=createRows()){
 const lines=[['user_id','venue_id','swipe_index',...FEATURE_NAMES,'liked'].join(',')];
 for(const r of rows)lines.push(['u'+String(r.u).padStart(3,'0'),'v'+String(r.v).padStart(2,'0'),r.t,...r.x,r.liked].join(','));
 return lines.join('\n')+'\n';
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const path=resolve(dirname(fileURLToPath(import.meta.url)),'synthetic_swipes.csv');
 const csv=toCSV();
 if(process.argv.includes('--check')){
  if(readFileSync(path,'utf8')!==csv)throw Error('Synthetic CSV changed: regenerate with node ml/generate_dataset.mjs');
  console.log('Verified 10,000 synthetic swipes');
 }else{writeFileSync(path,csv);console.log('Generated 10,000 synthetic swipes');}
}

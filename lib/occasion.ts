import type {GooglePlace} from './google-places';
export type Occasion='all'|'date'|'friends'|'brunch'|'study'|'night';
export const OCCASIONS:{id:Occasion;label:string}[]=[
 {id:'all',label:'Όλες'}, {id:'date',label:'Ραντεβού'}, {id:'friends',label:'Παρέα'},
 {id:'brunch',label:'Brunch'}, {id:'study',label:'Διάβασμα'}, {id:'night',label:'Βραδινή έξοδος'}
];
/** Match the selected occasion against the demo venue's explicit signals. */
export function matchesOccasion(p:GooglePlace,o:Occasion):boolean{
 const tags:string[]=p.tasteTags??[];
 const any=(...xs:string[])=>xs.some(x=>tags.includes(x));
 switch(o){
  case 'all':return true;
  case 'date':return any('romantic','intimate','elegant','low-light');
  case 'friends':return p.goodForGroups===true||any('groups','social');
  case 'brunch':return p.servesBrunch===true||any('brunch');
  case 'study':return p.category==='cafe'&&any('quiet','specialty','minimal');
  case 'night':return p.category==='bar'||any('nightlife','live-music');
 }
}

/** All active occasions must match; an empty selection means no occasion restriction. */
export function matchesOccasions(p:GooglePlace,selected:readonly Occasion[]):boolean{return selected.every(o=>matchesOccasion(p,o));}
export function toggleOccasion(selected:Occasion[],next:Occasion):Occasion[]{return next==='all'?[]:selected.includes(next)?selected.filter(o=>o!==next):[...selected.filter(o=>o!=='all'),next];}

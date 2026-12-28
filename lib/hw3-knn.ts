import type {UserPreferences} from '../types';
import type {GooglePlace} from './google-places';
import snapshot from '../ml/knn-model.json';

/** A trained classifier of synthetic demo swipes, not real-world venue success. */
type Model={version:number;featureNames:string[];k:number;trainSize:number;vectors:number[][];labels:number[]};
const model=snapshot as Model;
const moods=['cozy','romantic','quiet','lively','creative','social'];
const fold=(s:string)=>s.toLocaleLowerCase('el-GR').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const tier=(amount:number):number=>amount<=5?0:amount<=10?1:amount<=20?2:amount<=40?3:4;
function preferredCategories(outings:readonly string[]):Set<GooglePlace['category']>{
 const categories=new Set<GooglePlace['category']>();
 for(const outing of outings){
  if(outing==='coffee with friends'||outing==='brunch'||outing==='study session')categories.add('cafe');
  if(outing==='date night'){categories.add('restaurant');categories.add('bar');}
  if(outing==='night out'||outing==='casual drinks')categories.add('bar');
 }
 return categories;
}
/** Use exactly the 12 feature definitions in the committed scikit-learn training data. */
export function hw3Features(preferences:UserPreferences,place:GooglePlace):number[]|null{
 if(!place||!Array.isArray(place.tasteTags)||typeof place.demoBudget!=='number'||!Number.isFinite(place.demoBudget))return null;
 const categories=preferredCategories(preferences.outings??[]);
 const selected=(preferences.moods??[]).filter(m=>moods.includes(m));
 // With no recognizable preferences, the existing ranker is the safer option.
 if(categories.size===0&&selected.length===0)return null;
 const tags=place.tasteTags;
 const budget=tier(preferences.budget);
 const venueBudget=tier(place.demoBudget);
 const wantsOutdoor=(preferences.atmosphere??[]).includes('outdoor');
 const outdoor=place.outdoorSeating===true;
 const location=(place.address??'').split('·').pop()?.trim()??'';
 return [
  +(categories.has(place.category)),
  +(selected.some(m=>tags.includes(m as typeof tags[number]))),
  +(Boolean(location)&&preferences.neighborhoods.some(n=>fold(n)===fold(location))),
  +(preferences.budget>=60||venueBudget<=budget),+(wantsOutdoor&&outdoor),
  +(place.category==='cafe'),+(place.category==='restaurant'),+(place.category==='bar'),
  venueBudget/4,budget/4,+wantsOutdoor,+outdoor
 ];
}
/** Euclidean, inverse-distance k-NN reproduces the fitted portable neighbor snapshot. */
export function predictLikeKnn(features:readonly number[]):number|null{
 if(features.length!==12||features.some(x=>!Number.isFinite(x)||x<0||x>1))return null;
 if(model.version!==1||model.featureNames.length!==12||model.k<1||
    model.trainSize!==model.vectors.length||model.trainSize!==model.labels.length||model.trainSize<model.k)return null;
 const nearest=model.vectors.map((vector,i)=>{
  if(vector.length!==features.length)return {d:Infinity,label:0,i};
  const d=Math.sqrt(vector.reduce((sum,value,j)=>sum+(value-features[j])**2,0));
  return {d,label:model.labels[i],i};
 }).sort((a,b)=>a.d-b.d||a.i-b.i).slice(0,model.k);
 if(!nearest.length||!Number.isFinite(nearest[0].d))return null;
 const same=nearest.filter(x=>x.d<1e-10);
 if(same.length)return same.reduce((n,x)=>n+x.label,0)/same.length;
 let numerator=0,denominator=0;
 for(const n of nearest){
  const w=1/n.d;numerator+=w*n.label;denominator+=w;
 }
 return denominator?numerator/denominator:null;
}
export function predictPlaceLike(preferences:UserPreferences,place:GooglePlace):number|null{
 const features=hw3Features(preferences,place);
 return features===null?null:predictLikeKnn(features);
}
/** Only adjusts rankScore; existing match %, rationale, user vetoes and filters survive. */
export function rerankForYouWithKnn<T extends {place:GooglePlace;rankScore:number;tasteReasons:string[]}>(
 items:readonly T[],preferences:UserPreferences
):T[]{
 return items.map(item=>{
  const p=predictPlaceLike(preferences,item.place);
  if(p===null)return item;
  return {...item,rankScore:item.rankScore+(p-.5)*36,
    tasteReasons:[...item.tasteReasons,'k-NN demo · συνθετικά δεδομένα'].slice(0,3)};
 }).sort((a,b)=>b.rankScore-a.rankScore||a.place.id.localeCompare(b.place.id));
}

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {getDemoPlaces} from '../lib/demo-places';
import {DEFAULT_AREA} from '../lib/places';
import {getForYouMatches} from '../lib/for-you';
import {hw3Features,predictLikeKnn,predictPlaceLike,rerankForYouWithKnn} from '../lib/hw3-knn';
import type {UserPreferences} from '../types';

const prefs:UserPreferences={
 moods:['cozy'],outings:['coffee with friends'],budget:20,neighborhoods:['Κολωνάκι'],
 music:[],atmosphere:[],social:[],timeSlots:[]
};
test('HW3 includes exactly 10,000 synthetic swipe records for 500 fictional users',()=>{
 const rows=readFileSync(new URL('../ml/synthetic_swipes.csv',import.meta.url),'utf8').trim().split('\n');
 assert.equal(rows.length,10001);
 assert.match(rows[0],/^user_id,venue_id,swipe_index/);
 assert.equal(new Set(rows.slice(1).map(x=>x.split(',')[0])).size,500);
});
test('trained k-NN features and scores are bounded and deterministic',()=>{
 const places=getDemoPlaces(DEFAULT_AREA);
 const x=hw3Features(prefs,places[0]);
 assert.equal(x?.length,12);
 const p=predictLikeKnn(x!);
 assert.ok(p!==null&&p>=0&&p<=1);
 assert.equal(p,predictLikeKnn(x!));
 assert.equal(predictLikeKnn([NaN]),null);
 assert.equal(predictLikeKnn(Array(12).fill(Infinity)),null);
});
test('cold start uses original ranking unchanged',()=>{
 const places=getDemoPlaces(DEFAULT_AREA);
 const cold={...prefs,moods:[],outings:[]};
 const baseline=getForYouMatches(places,cold,DEFAULT_AREA,{});
 assert.deepEqual(rerankForYouWithKnn(baseline,cold),baseline);
 assert.equal(predictPlaceLike(cold,places[0]),null);
});
test('existing user dislikes remain excluded after ML reranking',()=>{
 const places=getDemoPlaces(DEFAULT_AREA);
 const disliked=places[0].id;
 const matches=getForYouMatches(places,prefs,DEFAULT_AREA,{},[],{}, {[disliked]:'dislike'});
 assert.equal(matches.length,places.length-1);
 assert.ok(matches.every(m=>m.place.id!==disliked));
});
test('For You integrates k-NN without dropping venues or replacing demo match scores',()=>{
 const places=getDemoPlaces(DEFAULT_AREA);
 const ranked=getForYouMatches(places,prefs,DEFAULT_AREA,{});
 assert.equal(ranked.length,places.length);
 assert.equal(new Set(ranked.map(m=>m.place.id)).size,places.length);
 assert.ok(ranked.some(m=>m.tasteReasons.includes('k-NN demo · συνθετικά δεδομένα')));
 assert.ok(ranked.every(m=>Number.isFinite(m.rankScore)&&m.score>=0&&m.score<=100));
});

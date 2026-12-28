import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import ts from 'typescript';

/** Prevent React Native Web Pressable buttons being nested inside one another. */
function verifyCard(path:string){
 const source=readFileSync(new URL('../components/'+path,import.meta.url),'utf8');
 const ast=ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 function walk(node:ts.Node,inButton:boolean){
  if(ts.isJsxSelfClosingElement(node)){
   const tag=node.tagName.getText(ast);
   assert.ok(!(inButton&&(tag==='Pressable'||tag==='SaveHeart')),path+' has a nested interactive button');
   return;
  }
  if(ts.isJsxElement(node)){
   const tag=node.openingElement.tagName.getText(ast);
   assert.ok(!(inButton&&(tag==='Pressable'||tag==='SaveHeart')),path+' has a nested interactive button');
   const nested=inButton||tag==='Pressable';
   for(const child of node.children)walk(child,nested);
   return;
  }
  ts.forEachChild(node,child=>walk(child,inButton));
 }
 walk(ast,false);
}
test('Discover cards: save-heart button is separate from open-venue button',()=>{
 verifyCard('GoogleVenueCard.tsx');
});
test('For You featured, portrait and row cards avoid nested web buttons',()=>{
 verifyCard('ForYouVenueCard.tsx');
});

"""Fit and evaluate a portable scikit-learn k-NN from fictional venue swipes."""
import argparse
import csv
import json
from pathlib import Path
from sklearn.neighbors import KNeighborsClassifier
from sklearn.metrics import accuracy_score, f1_score, confusion_matrix

ROOT=Path(__file__).parent
FEATURES=['category_match','mood_match','area_match','within_budget','outdoor_match','venue_cafe','venue_restaurant','venue_bar','venue_budget_tier','user_budget_tier','user_wants_outdoor','venue_has_outdoor']

def main(check=False):
 with (ROOT/'synthetic_swipes.csv').open(newline='',encoding='utf-8') as file:
  rows=list(csv.DictReader(file))
 assert len(rows)==10000
 data=[(int(r['user_id'][1:]),int(r['swipe_index']),[float(r[f]) for f in FEATURES],int(r['liked'])) for r in rows]
 train=[r for r in data if r[0]%5>=2 and r[1]%5==0]
 validation=[r for r in data if r[0]%5==1]
 test=[r for r in data if r[0]%5==0]
 assert len(train)==1200 and len(validation)==2000 and len(test)==2000
 X=[r[2] for r in train]; y=[r[3] for r in train]
 model=KNeighborsClassifier(n_neighbors=11,weights='distance',metric='euclidean')
 model.fit(X,y)
 artifact={'version':1,'featureNames':FEATURES,'k':11,'trainSize':len(train),'vectors':X,'labels':y}
 path=ROOT/'knn-model.json'
 if check:
  assert json.loads(path.read_text(encoding='utf-8'))==artifact, 'Trained snapshot mismatch'
 else:
  path.write_text(json.dumps(artifact,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
 for name,subset in [('validation',validation),('held-out test',test)]:
  truth=[r[3] for r in subset]
  pred=model.predict([r[2] for r in subset]).tolist()
  majority=max(sum(truth)/len(truth),1-sum(truth)/len(truth))
  print(f'{name} n={len(subset)} accuracy={accuracy_score(truth,pred):.4f} f1={f1_score(truth,pred,zero_division=0):.4f} majority_baseline={majority:.4f} confusion_matrix={confusion_matrix(truth,pred).tolist()}')
 print('Model artifact checked' if check else 'Model artifact written')
if __name__=='__main__':
 parser=argparse.ArgumentParser()
 parser.add_argument('--check',action='store_true')
 main(parser.parse_args().check)

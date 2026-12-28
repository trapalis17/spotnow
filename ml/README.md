# Homework 3 — Spotnow: trained k-NN venue recommendations

## Step 1 — Synthetic data
Run node ml/generate_dataset.mjs. The committed synthetic_swipes.csv has 10,000 records: 500 **fictional** users, 20 exposure/Like-or-Pass choices each, and 40 imaginary venues. There are 12 reproducible numeric profile–venue features: category match, mood match, area match, budget fit, outdoor match, three venue category indicators, normalized venue/user budget tiers and outdoor flags. The labels follow a noisy *invented* preference rule. No personal data, saved user swipes, real Google venues or IDs enter training.

## Step 2 — Train and evaluate
Install Python requirements from ml/requirements.txt; run python ml/train_knn.py. A scikit-learn KNeighborsClassifier is fitted with k=11, Euclidean distance and inverse-distance voting. Split by fictional user ID to avoid same-user overlap: 300 train users (6,000 records), 100 validation users (2,000 records), 100 held-out test users (2,000 records). The mobile model stores 1,200 deterministically sampled training rows (four per train user); this smaller set keeps on-device inference inexpensive.

Actual local synthetic-only results from scikit-learn:
- Validation: accuracy **75.80%**, majority-class baseline **63.75%**, F1 **0.6355**, confusion matrix [[1094,181],[303,422]].
- Held-out test: accuracy **76.75%**, majority-class baseline **62.85%**, F1 **0.6442**, confusion matrix [[1114,143],[322,421]].

These are results on invented data, **not evidence of accuracy for real customers**. The committed knn-model.json is a portable fitted neighbor snapshot; Python training and TypeScript inference use the same features and Euclidean/distance-weighted algorithm.

## Step 3 — Integrate
lib/hw3-knn.ts extracts features from the current onboarding preferences and fictional venue tags, estimates the probability of a synthetic Like, and applies a bounded (+/-18) ranking adjustment in lib/for-you.ts. The existing match percentage is NOT replaced by a trained likelihood. Vibe Swipe already calls getForYouMatches via rankSwipeRecommendations, so it receives the improved ordering. The original filters, venue dislikes, saved lists, Top Swipes, booking and language flows remain unchanged. When no meaningful preference exists or data is unsupported, the previous recommender remains the fallback. No extra API calls.

## Step 4 — QA and known issues
Commands: node ml/generate_dataset.mjs --check; python ml/train_knn.py --check; npm run typecheck; npm test; npx expo export --platform web. GitHub Actions also checks these. Tests cover record count, 500 fictional users, bounded deterministic k-NN, fallback, user dislikes and integration.

Limitations not repairable within this frontend-only demo: real venue verification, user-consented training on genuine behavior, production authentication, live booking backend, geographic quality, accessibility and physical-device regression testing. The synthetic training model does NOT continuously retrain after live swipes; the existing local Vibe DNA continues to respond to swipes immediately.

## Step 5 — GitHub delivery
All files live on the HW3 feature branch of trapalis17/spotnow; main should be merged only after passing CI and review.

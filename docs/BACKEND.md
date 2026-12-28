# Spotnow backend — Node.js, REST API and persistent SQLite

The HW3 app was frontend-only. This branch adds a **runnable server** with password-based authentication, opaque hashed sessions, per-user preferences and swipes, saved spots and collections, venue-owner workflows, a reviewed public venue directory, reservation requests, venue-owner confirmation with capacity checks, and reviews restricted to confirmed bookings whose two-hour visit window has passed.

## Local launch

Requires **Node 22.13+**, which provides built-in node:sqlite. No cloud API keys or database installation are needed for local development.

Use two Codespaces terminals:

1. Backend: npm run api
2. Expo: EXPO_PUBLIC_API_URL=http://localhost:3001 npm run web

For remote Codespaces preview, forward port **3001** as an HTTPS URL; set EXPO_PUBLIC_API_URL to the forwarded HTTPS URL, and set ALLOWED_ORIGINS to your actual Expo browser origin (the forwarded URL of port 8081). Restart both processes after changing variables. For physical iOS/Android devices, localhost means the phone and is incorrect; use a reachable HTTPS API URL.

### GitHub Codespaces setup

The user running the Expo web app from a Codespaces **browser** cannot access Codespaces via their laptop's localhost. Use these steps:

1. In Codespaces, run npm run api in terminal A and check http://localhost:3001/health from within Codespaces. The API listens on port 3001.
2. Open the **Ports** tab. Copy the forwarded **HTTPS** URL for 3001. A separate port 8081 will appear when Expo starts; its forwarded HTTPS URL is the **web app origin**.
3. Put your Expo origin in .env as ALLOWED_ORIGINS (for example https://YOUR-CODESPACE-8081.app.github.dev) and restart npm run api. The optional .env file is read automatically; do not commit it.
4. In terminal B run: export EXPO_PUBLIC_API_URL=https://YOUR-CODESPACE-3001.app.github.dev, then npm run web.
5. The backend port must be reachable by the browser. A Codespaces *Private* port may block cross-origin fetch even when CORS is correct. If setting it to Public for personal testing, remember that the API becomes internet-accessible; use only test accounts and do **not** treat a Codespaces preview as a production deployment.

Local demo profiles are not automatically uploaded to a remote account: register a new password account in connected mode. This avoids silently transferring private on-device preferences without consent.

With no EXPO_PUBLIC_API_URL, the existing **local-only demo** login and data storage still work. With EXPO_PUBLIC_API_URL set, Login and Register use real email/password sessions, while the app persists profile preferences, likes and saved spots through the API. Existing fictional venue cards and their mock booking controls stay explicitly marked **demo**; real partner reservations are a separate set of API endpoints.

SQLite persists to ./data/spotnow.sqlite by default. The folder is gitignored. Back up the volume/database safely in deployment; ephemeral hosts must use a persistent disk. Docker: docker compose up --build (persistent named volume). Node's built-in SQLite engine is experimental in parts of Node 22; validate your exact runtime before production.

## Authentication and account management

- POST /auth/register {name,email,password,accountType?} (accountType is user or venue_owner)
- POST /auth/login {email,password}
- POST /auth/logout (Bearer token)
- GET /auth/me; PATCH /me {name}
- DELETE /me {password} removes account and dependent records
- GET /me/export returns the account's stored personal data without hashes

Passwords require at least 12 characters and are hashed with salted scrypt. Sessions are random 256-bit bearer tokens; only SHA-256 token hashes are stored server-side. Sessions expire after 30 days and are revoked on logout. The API restricts browser CORS origins, limits request sizes to 64 KiB, uses prepared statements, has basic in-memory auth rate limiting, and implements per-account authorization. For production: configure HTTPS reverse proxy, authentication abuse monitoring, email verification, password reset, scheduled session cleanup, encrypted backups and a secure session-storage solution on native clients; none are included here.

## Personalization and saved data

All require Authorization: Bearer token:
- GET/PUT /me/preferences {preferences}
- GET/PUT /me/state/:key {value}, where key is taste, daily, visits, onboarded
- GET/POST/PUT /me/favorites (POST {venueId}, PUT {ids})
- DELETE /me/favorites/:venueId
- GET/PUT /me/collections (PUT {collections:[{id,name,venueIds}]})
- POST /me/top-swipes {venueId} atomically saves a demo spot + Top Swipes entry
- GET/PUT /me/swipes (PUT {feedback:{venueId:'like'|'pass'}})

Frontend Vibe DNA continues computing locally from the account's stored swipe responses; the trained **HW3 k-NN model stays local**, no prediction server is needed. The 8/24h demo swipe timer is currently **client-enforced**, not a tamper-resistant server quota. This backend does not make synthetic datasets into real customer training data.

## Verified partner venue directory and booking API

Public:
- GET /venues?category=cafe&neighborhood=...&q=...&limit=20&offset=0
- GET /venues/:id
- GET /venues/:id/availability?startAt=UTC_ISO&partySize=2 — **technical confirmed-seat estimate**, not a certified venue schedule
- GET /venues/:id/reviews

Venue-owner Bearer token:
- GET /owner/venues
- POST /owner/venues {name,category,neighborhood,address,description?,capacity,latitude?,longitude?}
- PATCH /owner/venues/:id with changed details; any edit returns venue to draft and hides it until reviewed again
- POST /owner/venues/:id/submit submits draft for moderation
- GET /owner/venues/:id/reservations
- PATCH /owner/reservations/:id {status:'confirmed'|'rejected'|'cancelled'}

Admin Bearer token:
- GET /admin/venues (pending review)
- POST /admin/venues/:id/publish (only pending venues)
- To grant admin privileges to an already registered user, run **locally on your trusted server**: npm run api:admin -- admin@example.com. Never publish this CLI as a web action or self-assign admin from public signup.

Authenticated visitors:
- POST /venues/:id/reservations {startAt:'2027-01-10T18:00:00.000Z',partySize:2,notes?}
- GET /me/reservations
- PATCH /me/reservations/:id {status:'cancelled'}
- POST /venues/:id/reviews {rating:1..5,comment} only when the **confirmed reservation started at least 2 hours earlier** (attendance is not independently verified)

Reservations begin as **pending requests**, not confirmed bookings. Owners explicitly confirm and the server atomically prevents capacity over-allocation for overlapping two-hour windows. This is a conservative seat-capacity model, **not** a real restaurant table-layout/shift/schedule system. It also lacks operator notifications, payments, schedules, no-show handling, commercial agreements and verified venue ownership. Do not tell visitors that a table is booked until the owner confirms; do not claim real-time availability without live business connections.

## Verification

- npm run test:api — backend integration tests using in-memory SQLite (no database installation)
- npm run typecheck
- npm test
- npm run web, manual onboarding, session, storage, Saved and For You testing
- GitHub Actions covers backend tests, frontend unit tests, Python HW3 artifact verification, TypeScript and web export.

This is a substantial working **backend foundation**, not a fully deployed production service. Public deployment, operating policies, identity verification, booking partnerships and live data provider integrations remain separate work.

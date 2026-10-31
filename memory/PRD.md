# Royalbet — PRD

## Original problem statement
Complete technical architecture for fair786 (renamed **Royalbet**) professional betting app: username/password + campaign code + phone/WhatsApp OTP signup, demo login, APK download & share; bottom nav (Sportsbook, In-play, Home, Casino, Preferences); 18 sports sidebar; header balance/exposure/bonus; deposits (Bank, UPI Option 1/2 with QR, copy UPI, UTR + receipt upload, Crypto, WhatsApp, bonus type); withdrawals (bank/crypto, linked accounts, cashable tracking); preferences reports; live odds via Socket.IO; SSL + 18+ disclaimers; WhatsApp/live help widget; admin panel with roles (Super Admin, Finance Manager, Support Agent), deposit approval/rejection, withdrawal pay/refund, monitoring & audit logs.

## User choices
- OTP: real SMS/WhatsApp (Twilio Verify) — keys pending; test mode until set
- Odds: real odds API (The Odds API) — key pending; simulated feed until set
- Betting: users place back/lay bets, admin settles results (default)
- App name: Royalbet; first Super Admin username `superadmin`

## Architecture
- Backend FastAPI + MongoDB (motor) + python-socketio at `/api/socket.io`. Modules: core.py (auth/JWT/bcrypt, ledger, audit), routes_auth.py, routes_user.py, routes_admin.py, odds_feed.py, realtime.py, storage.py (Emergent object storage for receipts)
- Frontend React (CRA) + Tailwind + shadcn, socket.io-client, qrcode.react. User app + `/admin/*` panel

## Implemented (2026-06)
- Auth: register w/ OTP (Twilio Verify when keys set, else test code), login w/ lockout after 5 fails, demo login (₹10,000 practice), change password, profile
- Sportsbook/In-play/Home/Casino(coming-soon tiles)/Multi Markets (pinned); live odds broadcast every 3s with flash
- Bet slip back/lay, stake presets, liability/exposure handling; admin settle (winner/void) & suspend
- Wallet: deposits (UPI 1/2 QR, bank, crypto, WhatsApp) with receipt upload, bonus types (10%/5%), turnover (1x deposit + 3x bonus), cashable; withdrawals with linked accounts, balance hold
- Reports: deposits, withdrawals, bets, statement, P/L, transactions, turnover, deposit turnover, stake settings
- Admin: overview stats, deposits (receipt viewer, approve/reject), withdrawals (pay/refund, turnover check), users (block, adjust), settlement, audit+ledger, staff/roles, payment settings (UPI/bank/crypto/WhatsApp/APK URL)
- Tested: 36/36 backend tests, frontend flows pass (iteration_1)

## Iteration 2 (2026-06)
- Real odds live via The Odds API (4 sports, poll 30 min; ODDS_MAX_SPORTS / ODDS_POLL_SECONDS env)
- Auto-settlement for cricket & football match odds from Odds API /scores (every 15 min, runs comparison; Test matches/unclear results left for manual), admin "Check results now", status persisted
- Cricket Fancy markets (session / over-by-over Yes-No line + rate), admin create/edit/+-/suspend/settle by runs/void, live push via socket, user betting in bet slip
- Twilio credentials validated at startup; invalid keys -> OTP test-mode fallback with status shown on admin overview
- API key log leak fixed (httpx logs at WARNING)
- Tested iteration_2: 46/46 backend, all frontend flows pass; validation bug fixed after
## Iteration 3 (2026-06)
- Live cricket scorecard on match cards (runs/wkts/overs per innings, CRR, target, need, note) pushed via socket
- Auto feed from Odds API /scores every 5 min for in-play cricket (SCORE_POLL_SECONDS); admin manual scorecard + ball-by-ball buttons (0,1,2,3,4,6,W,Wd,Nb) on Fancy Markets page, "Back to auto"
- Twilio keys still invalid -> OTP test mode

## Iteration 4 (2026-06)
- Twilio SMS OTP removed. Email OTP via Emergent managed Resend (sender name "Royalbet"): sign-up email verification, forgot-password reset by email code
- Login with username OR email + password; WhatsApp number optional
- OTP: 6-digit, bcrypt-hashed, 10-min expiry, 60s cooldown, 5/hour, 5 wrong tries max
- Source zip at /app/royalbet_source.zip (no .env; .env.example files added)
- Verified via curl (send, wrong code, register, login by email, duplicate); full testing-agent run pending

## Backlog
- P0: Add Twilio + Odds API keys (code ready)
- P1: Auto-settlement from odds API scores; real casino provider; Android APK build/hosting
- P2: Referral/campaign rewards, push notifications, KYC docs, fancy/session markets for cricket

## 2026-06 Source download update
- Admin > Settings > Download source builds fresh zip on every click (super admin only, 401 without auth)
- Zip now INCLUDES real backend/.env and frontend/.env (user explicitly requested); /app/royalbet_source.zip refreshed (147 files)
- Source zip download now requires re-entering admin password (POST /api/admin/source-zip {password}); wrong pw 403, 5-strike lockout via login_attempts key srczip:<admin_id>

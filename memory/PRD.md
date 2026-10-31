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

## Backlog
- P0: Add Twilio + Odds API keys (code ready)
- P1: Auto-settlement from odds API scores; real casino provider; Android APK build/hosting
- P2: Referral/campaign rewards, push notifications, KYC docs, fancy/session markets for cricket

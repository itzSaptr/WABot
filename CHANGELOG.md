# Changelog

All notable changes to WABot are documented here.

---

## [2.0.0] — 2026-09-21

### 🔁 Full Architecture Rewrite
- Replaced procedural script with a fully object-oriented `NewspaperBot` class for clean separation of concerns and easier future maintenance.

### ✨ New Features
- **Multi-month billing** — `!inv` now supports `+` syntax (e.g. `!inv 988... "TT" 8+9+10`) to calculate and combine multiple months into a single invoice.
- **`!restart` command** — Admin can remotely restart the bot process via WhatsApp without needing server access.
- **`onWhatsApp()` pre-flight check** — Before sending any invoice, the bot now verifies the destination number is actually registered on WhatsApp. If not, the admin receives an `❌ Number is NOT on WhatsApp` notice and the send is aborted cleanly.
- **Full `sendResult` status logging** — The bot now logs the raw status code and message ID returned by the WhatsApp server after every `sendMessage` call, making delivery failures immediately visible in logs.
- **Quoted reply confirmations** — Admin confirmation messages (`✅ Invoice sent...`) now quote the original command message for clean threading.
- **Human-like typing simulation** — Added `sendPresenceUpdate('composing')` and a randomized 2–4 second delay before each invoice send to pass WhatsApp Web anti-spam heuristics.
- **`allowed_lids` whitelist** — Linked device JIDs (`@lid`) are now controlled via an `allowed_lids` array in `Custom.json` instead of blindly trusting all `@lid` senders.
- **`!report` command** — Sends the `ledger.csv` as a document directly to the admin's WhatsApp.
- **`!remind` command** — Admin can manually trigger the reminder blast at any time without waiting for the scheduled cron.

### 🛠 Fixes & Improvements
- Hard-routed all admin confirmations for `!inv` and `!paid` to `admin_number` (via `formatPhoneToJid`) instead of the raw sender JID, which was silently dropping messages when the commands were sent from a `@lid` linked device.
- Added `mimetype: 'image/jpeg'` to all image payloads to prevent silent client-side rendering drops.
- Improved connection restart logic: code `405` now clears the corrupted auth session before reconnecting; `loggedOut` wipes `auth_info_baileys` and restarts fresh.
- `calculateBill` now correctly handles both flat-rate papers and objects with `weekday`/`Saturday`/`Sunday` pricing.
- `sendNotifyParents` renamed parameter from `msg` to `msgText` to avoid shadowing the Baileys message object.
- Health server port now reads from `SERVER_PORT` or `PORT` env variables, with fallback to `3000`.

### 🗂 Repository Hygiene
- `.gitignore` updated to exclude `ledger.csv`, `Archive.zip`, `scratch/`, and all test scripts (`test.js`, `test_send.js`, `send_test.js`).
- `package.json` description updated to accurately reflect the project purpose.

---

## [1.x] — 2026-08 (discord-hosting branch)

- Added full admin commands, notifications, ledger fixes, and auth recovery.
- Added `ledger.csv` logging for historical bills and payments.
- Added full newspaper names inside abbreviated objects.
- Renamed `T` to `TT` for The Tribune.
- Abbreviated newspaper names.
- Added real customers from ledger.
- Implemented balance tracking, reminder cron, and `!paid` listener.
- Updated newspaper prices and list.
- Optimized codebase for Discord Bot Hosting compatibility.
- Added basic HTTP server for hosting panel port binding.

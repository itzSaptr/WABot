# Setup Guide

This guide covers everything you need to install, configure, and run WABot from scratch.

---

## Requirements

- Node.js v18 or higher
- npm
- A dedicated WhatsApp account (a spare SIM or a second number) for the bot
- The admin's WhatsApp number (your main number that will send commands)

---

## Installation

**1. Clone the repository**

```bash
git clone https://github.com/itzSaptr/WABot.git
cd WABot
```

**2. Install dependencies**

```bash
npm install
```

**3. Set up your configuration files**

Copy the example structure and fill in your values:

- `Custom.json` - your UPI ID, admin number, message templates, and schedule dates
- `customers.json` - your customer list with phone numbers and subscriptions
- `papers.json` - newspaper names and their daily prices

See [CONFIG.md](./CONFIG.md) and [DATA.md](./DATA.md) for the full reference on each field.

**4. Add your UPI QR code**

Place your UPI payment QR code image in the root folder as `qr.jpg`. This gets attached to every invoice automatically. If the file is missing, invoices will still send as plain text.

**5. Start the bot**

```bash
node index.js
```

A QR code will appear in your terminal. Open WhatsApp on the **bot phone**, go to Settings > Linked Devices > Link a Device, and scan it.

Once connected the terminal will print:

```
Bot is online and ready.
```

---

## Linking a Linked Device (Second Phone or Same Phone)

If you are sending commands from the same phone that the bot is running on (not recommended), messages will arrive as `fromMe` and be ignored. Use a separate phone or number to send admin commands.

If you send commands from a linked device (like WhatsApp Web or a second phone linked to your admin account), the bot will receive them correctly as long as your linked device ID is in the `allowed_lids` array in `Custom.json`.

---

## Running on a VPS or Hosting Panel

The bot includes a built-in HTTP health server on port `3000` (or the value of `SERVER_PORT` / `PORT` environment variable). This lets hosting panels like Pterodactyl, Railway, or Render detect the process as alive.

To run in the background on a VPS:

```bash
npm install -g pm2
pm2 start index.js --name wabot
pm2 save
pm2 startup
```

The bot will automatically reconnect after any dropped connection.

---

## Session Persistence

When the bot connects for the first time, it saves its WhatsApp session to the `auth_info_baileys/` folder. On restart it resumes the same session without needing a QR scan again.

Do not commit this folder to git. It is already in `.gitignore`.

If the session becomes corrupted or you get error code `405`, delete the folder and restart:

```bash
rm -rf auth_info_baileys
node index.js
```

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `SERVER_PORT` | `3000` | Port for the health check HTTP server |
| `PORT` | `3000` | Fallback port (used by some hosting panels) |

---

## Troubleshooting

**Bot does not receive my commands**
- Make sure you are sending from an authorized number listed in `Custom.json` as `admin_number`, `parent_number_1`, or `parent_number_2`.
- If you are sending from a linked device, add its LID to `allowed_lids` in `Custom.json`.

**Invoice shows "Number is NOT on WhatsApp"**
- The phone number in the command or in `customers.json` is not registered on WhatsApp. Double-check the number including the country code.

**Bot keeps disconnecting**
- This is normal for long-running WhatsApp Web sessions. The bot automatically reconnects.
- If you get repeated logouts (code `401`), delete `auth_info_baileys/` and re-scan.

**Messages send in terminal logs but do not arrive on phone**
- This is a WhatsApp anti-spam issue. The bot already includes typing simulation and random delays.
- Avoid sending more than 10-15 invoices in quick succession from a new number.

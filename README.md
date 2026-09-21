# WABot - WhatsApp Newspaper Billing Bot

A headless WhatsApp bot built with [Baileys](https://github.com/whiskeysockets/baileys) that automates invoice generation, payment tracking, and monthly billing for newspaper delivery agencies.

---

## What It Does

- Generates and sends monthly newspaper invoices directly to customers on WhatsApp
- Tracks customer balances and payment history
- Sends automatic payment reminders on a configurable schedule
- Logs every transaction to a CSV ledger
- Supports a UPI payment QR code attached to every invoice
- Provides admin commands to manage everything through WhatsApp itself

---

## Features

| Feature | Description |
|---|---|
| Invoice generation | Calculate bill for any customer for any month |
| Custom subscriptions | Each customer can have multiple newspapers |
| Skip days | Exclude specific weekdays or dates from billing |
| Previous balance | Carry forward unpaid amounts automatically |
| Payment logging | Every `!paid` entry is written to `ledger.csv` |
| Auto billing | Monthly cron sends bills to all customers on a set date |
| Auto reminders | Reminder cron sends pending balance notices |
| WhatsApp validation | Checks if a number is on WhatsApp before sending |
| Anti-spam bypass | Typing indicator and human-like delay before every send |
| QR code in invoices | Attaches UPI QR image to every invoice message |
| Remote restart | Restart the bot remotely via WhatsApp command |

---

## Quick Start

```bash
git clone https://github.com/itzSaptr/WABot.git
cd WABot
npm install
node index.js
```

Scan the QR code that appears in the terminal using the dedicated bot WhatsApp account. The bot is now live.

---

## Documentation

| File | Contents |
|---|---|
| [SETUP.md](./SETUP.md) | Full installation, configuration, and hosting guide |
| [COMMANDS.md](./COMMANDS.md) | All available bot commands with usage examples |
| [CONFIG.md](./CONFIG.md) | Reference for every field in `Custom.json` |
| [DATA.md](./DATA.md) | Structure of `customers.json` and `papers.json` |
| [CHANGELOG.md](./CHANGELOG.md) | Version history and release notes |

---

## Tech Stack

- **Runtime:** Node.js
- **WhatsApp library:** @whiskeysockets/baileys
- **Scheduler:** node-cron
- **Logger:** pino
- **QR display:** qrcode-terminal

---

## Repository Structure

```
WABot/
├── index.js           Main bot logic
├── Custom.json        Configuration file (UPI, schedule, templates)
├── customers.json     Customer database with balances
├── papers.json        Newspaper pricing reference
├── qr.jpg             UPI payment QR code image
├── package.json       Node.js dependencies
└── docs/
    ├── SETUP.md
    ├── COMMANDS.md
    ├── CONFIG.md
    ├── DATA.md
    └── CHANGELOG.md
```

---

## License

Personal use project for Raman Newspaper Agency. Not intended for public distribution.

const { makeWASocket, useMultiFileAuthState, DisconnectReason, Browsers, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const qrcode = require('qrcode-terminal');
const fs = require('fs');
const pino = require('pino');
const cron = require('node-cron');
const http = require('http');

// ==========================================
// File Management & Utilities
// ==========================================
function loadData() {
    return {
        config: JSON.parse(fs.readFileSync('Custom.json', 'utf8')),
        customers: JSON.parse(fs.readFileSync('customers.json', 'utf8')),
        papers: JSON.parse(fs.readFileSync('papers.json', 'utf8'))
    };
}

function saveCustomers(customers) {
    fs.writeFileSync('customers.json', JSON.stringify(customers, null, 2));
}

function logTransaction(customerName, phone, type, amount, newBalance) {
    if (!fs.existsSync('ledger.csv')) {
        fs.writeFileSync('ledger.csv', `"Date","Time","Customer Name","Phone","Transaction Type","Amount","New Balance"\n`);
    }
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const timeStr = now.toTimeString().split(' ')[0];
    fs.appendFileSync('ledger.csv', `"${dateStr}","${timeStr}","${customerName}","${phone}","${type}","${amount}","${newBalance}"\n`);
}

function buildUpiLink(amount, upiId, merchantName) {
    const params = new URLSearchParams({ pa: upiId, pn: merchantName, am: amount.toString(), cu: 'INR', tn: 'Newspaper Bill' });
    return `upi://pay?${params.toString()}`;
}

// ==========================================
// Billing & Math Logic
// ==========================================
function calculateBill(customer, papers, year, month) {
    let total = 0;
    const daysInMonth = new Date(year, month, 0).getDate();
    const skips = (customer.skip_days || []).map(d => d.toLowerCase().trim());

    for (let d = 1; d <= daysInMonth; d++) {
        const date = new Date(year, month - 1, d);
        const dayName = date.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
        const dateString = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

        if (skips.includes(dayName) || skips.includes(dateString)) continue;

        for (const sub of (customer.subscriptions || [])) {
            const paper = papers[sub];
            if (!paper) continue;

            let price = typeof paper === 'number' ? paper : paper.weekday;
            if (typeof paper === 'object') {
                if (dayName === "saturday") price = paper.Saturday || paper.weekday;
                if (dayName === "sunday") price = paper.Sunday || paper.weekday;
            }
            total += price;
        }
    }
    return total;
}

// ==========================================
// Core WhatsApp Bot Logic
// ==========================================
class NewspaperBot {
    constructor() {
        this.sock = null;
        this.WAIT_TIME = 15000;
        this.reconnectAttempt = 0;
        this.cronScheduled = false;
        this.setupHttpServer();
        this.initLedger();
    }

    setupHttpServer() {
        const port = process.env.SERVER_PORT || process.env.PORT || 3000;
        http.createServer((req, res) => {
            res.writeHead(200, { 'Content-Type': 'text/plain' });
            res.end('Newspaper Bot is running perfectly.\n');
        }).listen(port, () => console.log(`Health server listening on port ${port}`));
    }

    initLedger() {
        if (!fs.existsSync('ledger.csv')) {
            fs.writeFileSync('ledger.csv', `"Date","Time","Customer Name","Phone","Transaction Type","Amount","New Balance"\n`);
        }
    }

    async start() {
        // Schedule cron jobs only once
        if (!this.cronScheduled) {
            this.scheduleJobs();
            this.cronScheduled = true;
        }
        await this.connect();
    }

    async connect() {
        // Clean up old socket before creating a new one
        if (this.sock) {
            try {
                this.sock.ev.removeAllListeners();
                this.sock.end();
            } catch (e) { /* ignore cleanup errors */ }
            this.sock = null;
        }

        const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');
        const { version } = await fetchLatestBaileysVersion();

        this.sock = makeWASocket({
            version,
            auth: state,
            logger: pino({ level: 'silent' }),
            browser: Browsers.macOS('Desktop'),
            syncFullHistory: false,
            connectTimeoutMs: 60000,
            keepAliveIntervalMs: 30000
        });

        this.sock.ev.on('creds.update', saveCreds);
        this.sock.ev.on('connection.update', (update) => this.handleConnectionUpdate(update));
        this.sock.ev.on('messages.upsert', (m) => this.handleMessages(m));
    }

    scheduleJobs() {
        const { config } = loadData();
        cron.schedule(`0 9 ${config.bill_date || 1} * *`, () => this.runMonthlyBilling());
        cron.schedule(`0 9 ${config.reminder_date || 10} * *`, () => this.runReminders());
    }

    handleConnectionUpdate(update) {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
            console.log('\n>>> NEW QR CODE GENERATED - SCAN IT! <<<');
            qrcode.generate(qr, { small: true });
        }

        if (connection === 'close') {
            const error = lastDisconnect?.error;
            const code = error?.output?.statusCode;
            console.log(`Connection dropped. Code: ${code}. Reason: ${error?.message || 'Unknown'}`);

            // Calculate backoff delay: 3s, 6s, 12s, 24s, max 60s
            const baseDelay = code === 405 ? 20000 : 3000;
            const delay = Math.min(baseDelay * Math.pow(2, this.reconnectAttempt), 60000);
            this.reconnectAttempt++;
            console.log(`Reconnecting in ${delay / 1000}s (attempt ${this.reconnectAttempt})...`);

            if (code === 405) {
                if (fs.existsSync('auth_info_baileys/creds.json')) {
                    console.log('Clearing corrupted auth session...');
                    fs.rmSync('auth_info_baileys', { recursive: true, force: true });
                }
            } else if (code === DisconnectReason.loggedOut) {
                console.log('Logged out. Restarting fresh...');
                if (fs.existsSync('auth_info_baileys')) fs.rmSync('auth_info_baileys', { recursive: true, force: true });
            }

            setTimeout(() => this.connect(), delay);
        } else if (connection === 'open') {
            this.reconnectAttempt = 0; // Reset backoff on successful connection
            console.log('Bot is online and ready.');
        }
    }

    async handleMessages({ messages, type }) {
        console.log(`[DEBUG] Upsert Type: ${type}. Message count: ${messages.length}`);

        for (const msg of messages) {
            try {
                if (!msg.message) continue;

                let content = msg.message;
                if (content.deviceSentMessage) content = content.deviceSentMessage.message || content;
                if (content.viewOnceMessageV2) content = content.viewOnceMessageV2.message;

                const text = content.conversation || content.extendedTextMessage?.text || content.imageMessage?.caption || "";
                if (!text) continue;

                const sender = msg.key.remoteJid;
                console.log(`[DEBUG] Received from ${sender} (fromMe: ${msg.key.fromMe}):\n${text}`);

                if (msg.key.fromMe) continue; // Stop here for our own outgoing messages so we don't process them as commands

                const { config } = loadData();

                // Authorization Check
                const isP1 = config.parent_number_1 && sender.includes(config.parent_number_1);
                const isP2 = config.parent_number_2 && sender.includes(config.parent_number_2);
                const isAllowedLid = sender.includes('@lid') && (config.allowed_lids || []).some(lid => sender.includes(lid));
                const isAdmin = sender.includes(config.admin_number) || isP1 || isP2 || isAllowedLid;

                if (!isAdmin) {
                    console.log(`[DEBUG] Message rejected: Not authorized.`);
                    continue;
                }

                await this.processCommand(msg, text, sender);
            } catch (error) {
                console.error('Error handling message:', error);
            }
        }
    }

    async processCommand(msg, text, sender) {
        console.log(`[DEBUG] processCommand started for text: ${text}`);
        const args = text.trim().split(/\s+/);
        const cmd = args[0].toLowerCase();

        console.log(`[DEBUG] Detected command: ${cmd}`);

        const { config } = loadData();
        const adminJid = this.formatPhoneToJid(config.admin_number);

        if (['!inv', '!invoice'].includes(cmd)) {
            console.log(`[DEBUG] Routing to cmdInvoice...`);
            await this.cmdInvoice(msg, text, sender);
            console.log(`[DEBUG] cmdInvoice finished.`);
        } else if (cmd === '!paid') {
            await this.cmdPaid(args, sender);
        } else if (cmd === '!remind') {
            await this.sock.sendMessage(adminJid, { text: "Starting manual reminder blast..." });
            await this.runReminders();
            await this.sock.sendMessage(adminJid, { text: "Manual reminder blast complete." });
        } else if (cmd === '!report') {
            if (fs.existsSync('ledger.csv')) {
                await this.sock.sendMessage(adminJid, { document: fs.readFileSync('./ledger.csv'), mimetype: 'text/csv', fileName: 'ledger.csv' });
            } else {
                await this.sock.sendMessage(adminJid, { text: "Ledger is empty/missing." });
            }
        } else if (cmd === '!customers') {
            await this.cmdCustomers(adminJid);
        } else if (cmd === '!restart') {
            await this.sock.sendMessage(adminJid, { text: "🔄 Restarting bot..." });
            setTimeout(() => process.exit(0), 1500);
        } else if (cmd === '!help') {
            const { customers } = loadData();
            const activeCount = customers.filter(c => (c.subscriptions || []).length > 0).length;
            const helpText = `*Raman Newspaper Agency Bot*
_${customers.length} customers (${activeCount} with active subscriptions)_

*Commands:*

*!inv* <phone> "<papers>" <month> [skip_days]
Send a custom invoice to a customer.
  phone: 10-digit number
  papers: comma-separated codes (TT, PK, AU, DH, etc.)
  month: 1-12 or combine with + (e.g. 8+9+10)
  skip_days: optional, e.g. sunday or 2026-10-15

_Examples:_
!inv 9882218035 "TT,TH" 10
!inv 9882218035 "PK" 8+9+10 sunday
!inv 9418011592 "AU,PK" 10 saturday,sunday

*!paid* <phone> <amount>
Log a payment and reduce balance.
_Example:_ !paid 9882218035 500

*!remind*
Manually send reminder messages to all customers with outstanding balances.

*!report*
Get the transaction ledger.csv file.

*!customers*
Get full customer ledger with balances, subscriptions, and last payment date.

*!restart*
Restart the bot process remotely.

*!help*
Show this message.`;
            await this.sock.sendMessage(adminJid, { text: helpText });
        }
    }

    formatPhoneToJid(phone) {
        let p = phone.startsWith('+') ? phone : (phone.length === 10 ? '+91' + phone : '+' + phone);
        return p.replace('+', '') + '@s.whatsapp.net';
    }

    async sendNotifyParents(msgText) {
        const { config } = loadData();
        if (config.parent_number_1) await this.sock.sendMessage(this.formatPhoneToJid(config.parent_number_1), { text: msgText }).catch(() => { });
        if (config.parent_number_2) await this.sock.sendMessage(this.formatPhoneToJid(config.parent_number_2), { text: msgText }).catch(() => { });
    }

    async cmdCustomers(adminJid) {
        const { customers, papers } = loadData();
        const now = new Date();
        const currentMonth = now.getMonth() + 1;
        const currentYear = now.getFullYear();
        const MONTH_NAMES = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

        // Read ledger.csv to find last payment date per customer
        const lastPayments = {};
        if (fs.existsSync('ledger.csv')) {
            const lines = fs.readFileSync('ledger.csv', 'utf8').split('\n').slice(1); // skip header
            for (const line of lines) {
                if (!line.trim()) continue;
                const parts = line.match(/"([^"]*)"/g);
                if (!parts || parts.length < 5) continue;
                const date = parts[0].replace(/"/g, '');
                const name = parts[2].replace(/"/g, '');
                const type = parts[4].replace(/"/g, '');
                if (type === 'Payment') {
                    lastPayments[name] = date;
                }
            }
        }

        // Build CSV
        let csv = '"Name","Phone","Subscriptions","Skip Days","Current Month Bill (' + MONTH_NAMES[currentMonth] + ')","Outstanding Balance","Last Payment Date"\n';

        for (const c of customers) {
            const subNames = (c.subscriptions || []).map(code => {
                const p = papers[code];
                return p && p.name ? p.name : code;
            }).join(', ');

            const skipDays = (c.skip_days || []).join(', ') || 'None';
            const monthBill = calculateBill(c, papers, currentYear, currentMonth);
            const balance = c.balance || 0;
            const lastPaid = lastPayments[c.name] || 'Never';
            const phone = String(c.phone).replace('+91', '');

            csv += `"${c.name}","${phone}","${subNames}","${skipDays}","${monthBill.toFixed(2)}","${balance.toFixed(2)}","${lastPaid}"\n`;
        }

        // Write temp file and send
        const fileName = `customers_${MONTH_NAMES[currentMonth]}_${currentYear}.csv`;
        const filePath = `./${fileName}`;
        fs.writeFileSync(filePath, csv);

        await this.sock.sendMessage(adminJid, {
            document: fs.readFileSync(filePath),
            mimetype: 'text/csv',
            fileName: fileName
        });

        // Clean up temp file
        try { fs.unlinkSync(filePath); } catch (e) { /* ignore */ }
    }

    async cmdInvoice(msg, text, sender) {
        console.log(`[DEBUG] inside cmdInvoice. Matching regex...`);
        const match = text.match(/^!inv(?:oice)?\s+(\+?\d+)\s+["'“”‘’]([^"'“”‘’]+)["'“”‘’]\s+([\d+]+)(?:\s+(.+))?$/i);
        const { config, customers, papers } = loadData();
        const adminJid = this.formatPhoneToJid(config.admin_number);

        if (!match) {
            console.log(`[DEBUG] Regex match failed! Sending format error to user.`);
            return this.sock.sendMessage(adminJid, { text: "Format: !inv <phone> \"<papers>\" <month or 8+9+10> [skip_days]" });
        }

        console.log(`[DEBUG] Regex match success.`);
        const phone = match[1];
        const subs = match[2].split(',').map(s => s.trim());
        const monthsRaw = match[3].split('+').map(m => parseInt(m.trim())).filter(m => m >= 1 && m <= 12);
        const skipStr = match[4] || '';
        const skips = skipStr ? skipStr.split(',').map(s => s.trim()) : [];
        const year = new Date().getFullYear();
        const MONTH_NAMES = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

        if (monthsRaw.length === 0) {
            return this.sock.sendMessage(adminJid, { text: "Invalid month. Use a number 1-12 or combine like 8+9+10." });
        }

        console.log(`[DEBUG] Months: ${monthsRaw.join(', ')}`);
        console.log(`[DEBUG] Loading data for calculateBill...`);
        const customer = customers.find(c => c.phone.includes(phone));
        const name = customer ? customer.name : "Customer";
        const prevBal = customer ? (customer.balance || 0) : 0;

        console.log(`[DEBUG] Customer: ${name}. PrevBal: ${prevBal}`);

        let currentBill = 0;
        for (const m of monthsRaw) {
            const monthBill = calculateBill({ subscriptions: subs, skip_days: skips }, papers, year, m);
            console.log(`[DEBUG] Month ${m} (${MONTH_NAMES[m]}): Rs.${monthBill}`);
            currentBill += monthBill;
        }

        const totalDue = currentBill + prevBal;
        console.log(`[DEBUG] Combined currentBill: ${currentBill}. TotalDue: ${totalDue}`);

        if (totalDue <= 0) {
            console.log(`[DEBUG] Total due is 0. Aborting.`);
            return this.sock.sendMessage(adminJid, { text: `Total due is 0 for ${name}.` });
        }

        // Build month label: single month or range like "August - October 2026"
        let monthName;
        if (monthsRaw.length === 1) {
            monthName = MONTH_NAMES[monthsRaw[0]];
        } else {
            const sorted = [...monthsRaw].sort((a, b) => a - b);
            monthName = `${MONTH_NAMES[sorted[0]]} - ${MONTH_NAMES[sorted[sorted.length - 1]]}`;
        }

        const jid = this.formatPhoneToJid(phone);
        const upi = buildUpiLink(totalDue, config.upi_id, config.merchant_name);

        console.log(`[DEBUG] Building message payload...`);
        let out = config.message_template
            .replace(/{name}/g, name)
            .replace(/{monthName}/g, monthName)
            .replace(/{year}/g, year)
            .replace(/{current_bill}/g, currentBill.toFixed(2))
            .replace(/{previous_balance}/g, prevBal.toFixed(2))
            .replace(/{total_due}/g, totalDue.toFixed(2))
            .replace(/{upi_id}/g, config.upi_id)
            .replace(/{upi_link}/g, upi);

        let payload = { text: out };

        if (config.qr_image_path && fs.existsSync(config.qr_image_path)) {
            console.log(`[DEBUG] Attaching QR image from ${config.qr_image_path}`);
            payload = { image: fs.readFileSync(config.qr_image_path), caption: out, mimetype: 'image/jpeg' };
        } else {
            console.log(`[DEBUG] No QR image found at ${config.qr_image_path}`);
        }

        try {
            // Verify the destination number is actually on WhatsApp before sending
            console.log(`[DEBUG] Checking if ${jid} exists on WhatsApp...`);
            const [onWA] = await this.sock.onWhatsApp(jid);
            console.log(`[DEBUG] onWhatsApp result for ${jid}: ${JSON.stringify(onWA)}`);
            if (!onWA || !onWA.exists) {
                const adminJid = this.formatPhoneToJid(config.admin_number);
                await this.sock.sendMessage(adminJid, { text: `❌ Number ${phone} is NOT on WhatsApp. Message not sent.` }).catch(() => { });
                console.log(`[DEBUG] Number ${jid} does not exist on WhatsApp. Aborting.`);
                return;
            }

            console.log(`[DEBUG] Sending 'composing' presence to ${jid}...`);
            await this.sock.sendPresenceUpdate('composing', jid).catch(() => { });
            const delayMs = Math.floor(Math.random() * 2000) + 2000;
            await new Promise(r => setTimeout(r, delayMs));

            console.log(`[DEBUG] Awaiting sendMessage to ${jid}...`);
            const sendResult = await this.sock.sendMessage(jid, payload);
            console.log(`[DEBUG] sendMessage to ${jid} FULL RESULT: ${JSON.stringify(sendResult?.status)} | msgId: ${sendResult?.key?.id}`);

            if (customer) {
                customer.balance = totalDue;
                saveCustomers(customers);
                logTransaction(name, phone, `Custom Invoice (${monthName})`, currentBill.toFixed(2), totalDue.toFixed(2));
            }

            const adminJid = this.formatPhoneToJid(config.admin_number);
            await this.sock.sendPresenceUpdate('composing', adminJid).catch(() => { });
            await new Promise(r => setTimeout(r, 1000));

            console.log(`[DEBUG] Awaiting confirmation sendMessage to ${adminJid}...`);
            const confirmResult = await this.sock.sendMessage(adminJid, { text: `✅ Invoice sent to ${name} (${phone}) for ₹${totalDue.toFixed(2)}\nStatus: ${sendResult?.status} | MsgId: ${sendResult?.key?.id}` }, { quoted: msg });
            console.log(`[DEBUG] Confirmation result: ${JSON.stringify(confirmResult?.status)}}`);
        } catch (e) {
            console.log(`[DEBUG] Error inside try-catch: ${e.message}`);
            const adminJid = this.formatPhoneToJid(config.admin_number);
            await this.sock.sendMessage(adminJid, { text: `❌ Failed sending to ${phone}: ${e.message}` }, { quoted: msg }).catch(() => { });
        }
    }

    async cmdPaid(args, sender) {
        const { config } = loadData();
        const adminJid = this.formatPhoneToJid(config.admin_number);

        if (args.length < 3) return this.sock.sendMessage(adminJid, { text: "Format: !paid <phone> <amount>" });

        const phone = args[1];
        const amt = parseFloat(args[2]);
        if (isNaN(amt)) return this.sock.sendMessage(adminJid, { text: "Invalid amount." });

        let { customers } = loadData();
        let found = false;

        for (let c of customers) {
            if (c.phone.includes(phone)) {
                c.balance = Math.max(0, (c.balance || 0) - amt);
                saveCustomers(customers);
                logTransaction(c.name, c.phone, "Payment", amt.toFixed(2), c.balance.toFixed(2));

                await this.sock.sendMessage(adminJid, { text: `✅ Logged Rs.${amt} for ${c.name}. New balance: Rs.${c.balance.toFixed(2)}` });
                await this.sendNotifyParents(`Payment: Rs.${amt} logged for ${c.name}. Balance: Rs.${c.balance.toFixed(2)}`);
                found = true;
                break;
            }
        }
        if (!found) await this.sock.sendMessage(adminJid, { text: `❌ Customer not found for number: ${phone}` });
    }

    async runMonthlyBilling() {
        if (!this.sock) return;

        const now = new Date();
        const date = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const m = date.getMonth() + 1;
        const y = date.getFullYear();
        const key = `${m}/${y}`;
        const monthName = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][m];

        let { config, customers, papers } = loadData();
        let modified = false;

        for (const c of customers) {
            if (c.last_billed_month === key) continue;

            const bill = calculateBill(c, papers, y, m);
            const prev = c.balance || 0;
            const total = bill + prev;
            if (total <= 0) continue;

            const jid = this.formatPhoneToJid(String(c.phone));
            const upi = buildUpiLink(total, config.upi_id, config.merchant_name);

            let msg = config.message_template
                .replace(/{name}/g, c.name)
                .replace(/{monthName}/g, monthName)
                .replace(/{year}/g, y)
                .replace(/{current_bill}/g, bill.toFixed(2))
                .replace(/{previous_balance}/g, prev.toFixed(2))
                .replace(/{total_due}/g, total.toFixed(2))
                .replace(/{upi_id}/g, config.upi_id)
                .replace(/{upi_link}/g, upi);

            let payload = { text: msg };
            if (config.qr_image_path && fs.existsSync(config.qr_image_path)) {
                payload = { image: fs.readFileSync(config.qr_image_path), caption: msg, mimetype: 'image/jpeg' };
            }

            try {
                const [exists] = await this.sock.onWhatsApp(jid);
                if (exists && exists.exists) {
                    await this.sock.sendMessage(jid, payload);
                    c.balance = total;
                    c.last_billed_month = key;
                    modified = true;
                    logTransaction(c.name, c.phone, "Monthly Bill", bill.toFixed(2), total.toFixed(2));
                }
            } catch (e) {
                console.error(`Failed automated bill to ${c.name}:`, e);
            }

            await new Promise(r => setTimeout(r, this.WAIT_TIME));
        }

        if (modified) saveCustomers(customers);
    }

    async runReminders() {
        if (!this.sock) return;
        const { config, customers } = loadData();

        for (const c of customers) {
            const bal = c.balance || 0;
            if (bal <= 0) continue;

            const jid = this.formatPhoneToJid(String(c.phone));
            const upi = buildUpiLink(bal, config.upi_id, config.merchant_name);

            let msg = config.reminder_template
                .replace(/{name}/g, c.name)
                .replace(/{total_due}/g, bal.toFixed(2))
                .replace(/{upi_id}/g, config.upi_id)
                .replace(/{upi_link}/g, upi);

            let payload = { text: msg };
            if (config.qr_image_path && fs.existsSync(config.qr_image_path)) {
                payload = { image: fs.readFileSync(config.qr_image_path), caption: msg, mimetype: 'image/jpeg' };
            }

            try {
                const [exists] = await this.sock.onWhatsApp(jid);
                if (exists && exists.exists) await this.sock.sendMessage(jid, payload);
            } catch (e) {
                console.error(`Failed automated reminder to ${c.name}:`, e);
            }

            await new Promise(r => setTimeout(r, this.WAIT_TIME));
        }
    }
}
// Global crash handlers - prevent the process from dying on stray errors
process.on('uncaughtException', (err) => {
    console.error('[CRASH GUARD] Uncaught Exception:', err.message);
    console.error(err.stack);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('[CRASH GUARD] Unhandled Rejection at:', promise);
    console.error('[CRASH GUARD] Reason:', reason);
});

// Start the bot
new NewspaperBot().start();

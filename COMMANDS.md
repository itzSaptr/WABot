# Bot Commands

All commands are sent via WhatsApp to the bot's number from an authorized admin number.

---

## Command List

| Command | Description |
|---|---|
| `!inv` | Generate and send an invoice to a customer |
| `!paid` | Log a payment received from a customer |
| `!remind` | Manually trigger the payment reminder blast |
| `!report` | Receive the full `ledger.csv` transaction log |
| `!restart` | Remotely restart the bot process |

---

## !inv (Invoice)

Generates a bill for a customer for a specific month and sends it to their WhatsApp.

**Usage:**

```
!inv <phone> "<newspapers>" <month>
!inv <phone> "<newspapers>" <month> <skip_days>
```

**Parameters:**

| Parameter | Description | Example |
|---|---|---|
| `phone` | Customer phone number (10 digits or with country code) | `9882218035` |
| `newspapers` | Comma-separated list of newspaper abbreviations from `papers.json` | `"HT,TT"` |
| `month` | Month number (1-12) | `8` |
| `skip_days` | Optional. Comma-separated weekdays or dates to exclude from billing | `Sunday` or `2026-08-15` |

**Examples:**

```
!inv 9882218035 "HT" 8
```
Send August bill for one newspaper to customer at 9882218035.

```
!inv 9882218035 "HT,TT" 8
```
Send August bill for two newspapers.

```
!inv 9882218035 "HT" 8 Sunday
```
Send August bill excluding all Sundays.

```
!inv 9882218035 "HT" 8 Sunday,2026-08-15
```
Send August bill excluding Sundays and 15th August (Independence Day).

**What happens when you run it:**
1. The bot checks if the phone number is on WhatsApp.
2. It calculates the bill based on the newspaper prices in `papers.json` and the number of valid delivery days.
3. If the customer has a previous balance in `customers.json`, it is added.
4. The invoice message (with UPI QR image) is sent to the customer.
5. The customer's balance in `customers.json` is updated.
6. The transaction is logged in `ledger.csv`.
7. You receive a confirmation on your admin number with the status code and message ID.

---

## !paid

Log a payment received from a customer. Deducts the amount from their balance.

**Usage:**

```
!paid <phone> <amount>
```

**Example:**

```
!paid 9882218035 500
```

Logs a payment of Rs.500 for the customer with that phone number. Their balance in `customers.json` is updated and the parent numbers are notified.

---

## !remind

Manually triggers the reminder blast. The bot will send a reminder message to every customer in `customers.json` who has a non-zero balance.

**Usage:**

```
!remind
```

No parameters needed. The bot sends reminders to all customers with pending balances, waiting 15 seconds between each message to avoid spam filters.

---

## !report

Sends you the full `ledger.csv` file as a document attachment on WhatsApp. The ledger contains every invoice and payment ever logged.

**Usage:**

```
!report
```

---

## !restart

Sends a confirmation message then gracefully exits the Node.js process. If you are running the bot under PM2, systemd, or any process manager, it will automatically restart.

**Usage:**

```
!restart
```

---

## Authorization

Only the following numbers can send commands to the bot:

- `admin_number` in `Custom.json`
- `parent_number_1` in `Custom.json`
- `parent_number_2` in `Custom.json`
- Any linked device JID listed in `allowed_lids` in `Custom.json`

All other numbers are silently ignored.

# Configuration Reference

Everything in `Custom.json` is explained here. This is the only file you need to edit to configure the bot for your agency.

---

## Full Example

```json
{
  "admin_number": "8894072411",
  "parent_number_1": "9882218035",
  "parent_number_2": "9816558782",
  "allowed_lids": ["227332769980587"],
  "bill_date": 1,
  "reminder_date": 10,
  "upi_id": "yourname@upi",
  "merchant_name": "Your Agency Name",
  "qr_image_path": "./qr.jpg",
  "message_template": "Hello {name},...",
  "reminder_template": "Hello {name},..."
}
```

---

## Fields

### admin_number

The primary admin phone number (10 digits, no country code). This number receives all bot confirmations, error reports, and the `!report` ledger file.

```json
"admin_number": "8894072411"
```

---

### parent_number_1 / parent_number_2

Optional. Additional authorized numbers that can send commands to the bot. They also receive payment notifications when a customer pays.

```json
"parent_number_1": "9882218035",
"parent_number_2": "9816558782"
```

Set either to `""` if you do not need a second or third authorized number.

---

### allowed_lids

A list of linked device JIDs that are authorized to send commands. When you send a command from WhatsApp Web, a second phone linked to your WhatsApp account, or another linked device, it arrives with a `@lid` identifier instead of your phone number.

To find your LID, send any command from your linked device and check the terminal log. It will show something like:

```
[DEBUG] Received from 227332769980587@lid (fromMe: false): !inv ...
```

Copy the number before `@lid` and add it to the list:

```json
"allowed_lids": ["227332769980587"]
```

Leave as an empty array `[]` if you only send commands from your primary phone.

---

### bill_date

Day of the month when the automatic monthly billing cron runs (1-31). The bot bills all customers in `customers.json` for the previous month on this day.

```json
"bill_date": 1
```

---

### reminder_date

Day of the month when the automatic payment reminder cron runs. All customers with a non-zero balance receive the `reminder_template` message on this day.

```json
"reminder_date": 10
```

---

### upi_id

Your UPI ID used to build the payment link in every invoice.

```json
"upi_id": "paytmqr5yku4b@ptys"
```

---

### merchant_name

Your agency name used in the UPI payment link metadata.

```json
"merchant_name": "Raman Newspaper Agency"
```

---

### qr_image_path

Path to the UPI QR code image file. The image is attached to every invoice. Supported formats: `.jpg`, `.jpeg`, `.png`.

```json
"qr_image_path": "./qr.jpg"
```

If the file does not exist at this path, invoices will still be sent as plain text without the image.

---

### message_template

The invoice message sent to customers. Supports these placeholders:

| Placeholder | Replaced With |
|---|---|
| `{name}` | Customer name from `customers.json` |
| `{monthName}` | Full month name (e.g. "August") |
| `{year}` | Current year |
| `{current_bill}` | Bill for this month only |
| `{previous_balance}` | Carried-forward unpaid amount |
| `{total_due}` | Total amount due (current + previous) |
| `{upi_id}` | Your UPI ID |
| `{upi_link}` | Auto-generated UPI deep link |

The template supports multiple languages in the same message. Use `\n` for line breaks.

---

### reminder_template

Same placeholder support as `message_template`. This message is sent by `!remind` and by the automatic reminder cron.

Placeholders available:

| Placeholder | Replaced With |
|---|---|
| `{name}` | Customer name |
| `{total_due}` | Current outstanding balance |
| `{upi_id}` | Your UPI ID |
| `{upi_link}` | Auto-generated UPI deep link |

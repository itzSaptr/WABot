# Data Files Reference

The bot uses two JSON data files: `customers.json` and `papers.json`. This document explains the structure of both.

---

## customers.json

An array of customer objects. Each object represents one customer.

### Structure

```json
[
  {
    "name": "Rajesh Kumar",
    "phone": "9882218035",
    "subscriptions": ["HT", "TT"],
    "skip_days": ["Sunday"],
    "balance": 0,
    "last_billed_month": "8/2026"
  }
]
```

### Fields

| Field | Type | Required | Description |
|---|---|---|---|
| `name` | string | Yes | Customer display name. Used in invoice messages. |
| `phone` | string | Yes | 10-digit phone number without country code. |
| `subscriptions` | array | Yes | List of newspaper abbreviations from `papers.json`. |
| `skip_days` | array | No | Weekday names or `YYYY-MM-DD` dates to exclude from billing. |
| `balance` | number | Yes | Current outstanding balance in rupees. Start at `0`. |
| `last_billed_month` | string | No | Set automatically by the auto-billing cron. Format: `"8/2026"`. Prevents double billing. |

### skip_days Values

You can mix weekday names and specific dates in the same array:

```json
"skip_days": ["Sunday", "2026-08-15", "2026-08-26"]
```

Accepted weekday names (case-insensitive):
- `Monday`, `Tuesday`, `Wednesday`, `Thursday`, `Friday`, `Saturday`, `Sunday`

---

## papers.json

A dictionary of newspaper abbreviations to pricing objects.

### Structure

```json
{
  "TT": {
    "name": "The Tribune",
    "weekday": 6,
    "Saturday": 7,
    "Sunday": 7
  }
}
```

### Fields

| Field | Type | Description |
|---|---|---|
| Key (e.g. `"TT"`) | string | Abbreviation used in commands and `subscriptions` |
| `name` | string | Full newspaper name (for display purposes) |
| `weekday` | number | Price per copy on weekdays (Monday to Friday) |
| `Saturday` | number | Price per copy on Saturday |
| `Sunday` | number | Price per copy on Sunday |

If all three prices are the same, you can simplify to a flat number:

```json
{
  "DJ": 5
}
```

---

## Current Newspapers

| Abbreviation | Full Name | Weekday | Saturday | Sunday |
|---|---|---|---|---|
| `ET` | Economic Times | Rs.10 | Rs.10 | Rs.10 |
| `TOI` | Times of India | Rs.5 | Rs.5 | Rs.5 |
| `TH` | The Hindu | Rs.12 | Rs.15 | Rs.15 |
| `IE` | Indian Express | Rs.6 | Rs.7 | Rs.7 |
| `TT` | The Tribune | Rs.6 | Rs.7 | Rs.7 |
| `PK` | Punjab Kesari | Rs.5 | Rs.5 | Rs.5 |
| `AU` | Amar Ujala | Rs.5 | Rs.5 | Rs.5 |
| `DH` | Divya Himachal | Rs.5 | Rs.6 | Rs.5 |
| `DJ` | Danik Jagran | Rs.5 | Rs.5 | Rs.5 |
| `DB` | Danik Bhaskar | Rs.5 | Rs.5 | Rs.5 |

---

## ledger.csv

The bot auto-creates this file on first run. Every invoice sent and every payment logged via `!paid` writes a new row.

### Columns

```
Date, Time, Customer Name, Phone, Transaction Type, Amount, New Balance
```

### Example Rows

```
"2026-08-16","14:30:00","Rajesh Kumar","9882218035","Custom Invoice (August)","196.00","196.00"
"2026-08-20","10:15:33","Rajesh Kumar","9882218035","Payment","196.00","0.00"
```

This file is excluded from git via `.gitignore`.

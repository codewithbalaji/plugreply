# Dodo's answers and messages, one file for each state

Each file has two parts: `subscription` is what `GET /subscriptions/{id}` returns, `message` is the whole webhook body for the same moment. All ids of customers, subscriptions and businesses, the names, the email and the dates are made up. The two product ids are the real ones in Dodo's test mode.

| File | `subscription` | `message` |
| --- | --- | --- |
| `pending.json` | **Recorded** 25 Dec 2026 (ids, names and dates changed) | Documented |
| `cancelled-at-once.json` | Documented. The fields a cancellation changes were **recorded** on one that wasn't paid yet | Documented |
| `active.json`, `active-cancel-at-end.json`, `active-move-down-planned.json` | Documented | Documented |
| `past-due.json`, `on-hold.json`, `expired.json`, `failed.json` | Documented | Documented |

"Documented" means: built by hand on the recorded list of fields, from Dodo's API reference (version 1.128.19) and the types in its TypeScript package. Nobody has seen Dodo send it. The real ones replace these after the trial payments.

Not sure until then:

- `expired.json`: a cancellation at the end may end as `cancelled` instead of `expired`.
- `past-due.json`, `on-hold.json`: whether `next_billing_date` has already moved to the next month.
- `past_due_ends_at` is only in messages, never in the answer to our question. That part is documented.
- `currency` is USD although the price is in rupees. That was recorded; the Growth amount (2689) is a guess.

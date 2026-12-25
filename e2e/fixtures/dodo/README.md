# Dodo's answers and messages, one file for each state

Each file has two parts: `subscription` is what `GET /subscriptions/{id}` returns, `message` is the whole webhook body for the same moment. All ids of customers, subscriptions and businesses, the names, the email and the dates are made up. The two product ids are the real ones in Dodo's test mode.

`subscription` was **recorded** in Dodo's test mode on 25 Dec 2026, except where the table says something else. Recorded means: every field, its form and how the dates stand to each other are as Dodo gave them.

| File | How we got there |
| --- | --- |
| `pending.json` | A payment was started |
| `failed.json` | The first payment was refused |
| `active.json` | Paid, with test UPI and with a test card |
| `active-cancel-at-end.json` | Then a planned cancellation |
| `active-move-down-planned.json` | On Growth, with a planned move to Starter |
| `active-payment-open.json` | The payment date has just passed and the money is still on its way. The dates have already moved a month on |
| `past-due.json` | The monthly payment was refused, with the grace period switched on |
| `cancelled-at-end.json` | A planned cancellation was carried out. `cancel_at_next_billing_date` is false again, and the date is the day it ended |
| `cancelled-at-once.json` | Recorded on one that wasn't paid yet. For a paid one the dates are **documented** |
| `on-hold.json`, `expired.json` | **Documented.** `on_hold` comes 3 days after `past_due`; `expired` only after 20 years |

`message` is **documented** in every file: nobody has caught a real one yet. It is the same `subscription`, plus the fields that Dodo's TypeScript package names. `past_due_ends_at` is only in messages, never in the answer to our question.

`currency` is USD although the price is in rupees. That is how Dodo keeps it.

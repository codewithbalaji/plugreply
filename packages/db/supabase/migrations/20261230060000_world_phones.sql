-- Phone numbers of every country, with their country code. One from India still has to be a mobile number, so all
-- saved numbers fit. The same rule as savedPhone in packages/shared/src/phone.ts.
alter table public.leads
  drop constraint leads_phone_check,
  add constraint leads_phone_check check (phone ~ '^\+(91[6-9][0-9]{9}|(?!91)[1-9][0-9]{7,14})$');
alter table public.welcome_answers
  drop constraint welcome_answers_whatsapp_check,
  add constraint welcome_answers_whatsapp_check check (whatsapp ~ '^\+(91[6-9][0-9]{9}|(?!91)[1-9][0-9]{7,14})$');

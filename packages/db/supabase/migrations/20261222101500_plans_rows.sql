-- The three plans. Every environment needs these rows, and schemas/ can't hold rows.
-- Prices and limits are still open (docs/00): change them with a new migration.
insert into public.plans
  (id, name, price_inr_paise, messages_per_month, max_bots, max_pages, max_pdfs, max_faqs,
   history_days, languages, show_powered_by, auto_relearn, has_insights, has_alerts)
values
  ('free', 'Free', 0, 100, 1, 50, 2, 50, 14, '{en}', true, 'none', false, false),
  ('starter', 'Starter', 99900, 2000, 1, 500, 20, 500, 90, '{en,hi,ta}', false, 'weekly', true, true),
  ('growth', 'Growth', 249900, 6000, 3, 2000, 100, 2000, 365, '{en,hi,ta}', false, 'daily', true, true);

SET local check_function_bodies = off;

CREATE TABLE "public"."accounts" (
  "id"              uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "owner_user_id"   uuid                     NOT NULL,
  "name"            text                     NOT NULL DEFAULT ''::text,
  "plan_id"         text                     NOT NULL DEFAULT 'free'::text,
  "plan_source"     text                     NOT NULL DEFAULT 'default'::text,
  "plan_expires_at" timestamp with time zone,
  "period_anchor"   timestamp with time zone NOT NULL DEFAULT now(),
  "alert_settings"  jsonb                    NOT NULL DEFAULT '{"lead": true, "handover": true, "daily_summary": false}'::jsonb,
  "created_at"      timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at"      timestamp with time zone NOT NULL DEFAULT now(),
  "deleted_at"      timestamp with time zone,
  CONSTRAINT "accounts_name_check" CHECK ((char_length(name) <= 80)),
  CONSTRAINT "accounts_owner_user_id_key" UNIQUE (owner_user_id),
  CONSTRAINT "accounts_pkey" PRIMARY KEY (id),
  CONSTRAINT "accounts_plan_source_check" CHECK ((plan_source = ANY (ARRAY['default'::text, 'subscription'::text, 'beta'::text])))
);

ALTER TABLE "public"."accounts"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."accounts" FROM "anon";

CREATE TABLE "public"."plans" (
  "id"                 text    NOT NULL,
  "name"               text    NOT NULL,
  "price_inr_paise"    integer NOT NULL,
  "messages_per_month" integer NOT NULL,
  "max_bots"           integer NOT NULL,
  "max_pages"          integer NOT NULL,
  "max_pdfs"           integer NOT NULL,
  "max_faqs"           integer NOT NULL,
  "history_days"       integer NOT NULL,
  "languages"          text[]  NOT NULL,
  "show_powered_by"    boolean NOT NULL,
  "auto_relearn"       text    NOT NULL,
  "has_insights"       boolean NOT NULL,
  "has_alerts"         boolean NOT NULL,
  "is_active"          boolean NOT NULL DEFAULT true,
  CONSTRAINT "plans_auto_relearn_check" CHECK ((auto_relearn = ANY (ARRAY['none'::text, 'weekly'::text, 'daily'::text]))),
  CONSTRAINT "plans_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."plans"
  ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.handle_new_user()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
begin
  insert into public.accounts (owner_user_id, name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 80));
  return new;
end $function$;

REVOKE ALL ON FUNCTION "public"."handle_new_user"() FROM PUBLIC, "anon", "authenticated";

CREATE OR REPLACE FUNCTION public.my_account_id()
  RETURNS uuid
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
  select id from public.accounts
  where owner_user_id = (select auth.uid()) and deleted_at is null
$function$;

REVOKE ALL ON FUNCTION "public"."my_account_id"() FROM PUBLIC, "anon";

ALTER TABLE "public"."accounts"
  ADD CONSTRAINT "accounts_owner_user_id_fkey" FOREIGN KEY (owner_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."accounts"
  ADD CONSTRAINT "accounts_plan_id_fkey" FOREIGN KEY (plan_id) REFERENCES public.plans(id);

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON public.accounts
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "accounts_select" ON "public"."accounts"
  FOR SELECT
  TO "authenticated"
  USING ((owner_user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "accounts_update" ON "public"."accounts"
  FOR UPDATE
  TO "authenticated"
  USING ((owner_user_id = ( SELECT auth.uid() AS uid)))
  WITH CHECK ((owner_user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "plans_select" ON "public"."plans"
  FOR SELECT
  TO "anon", "authenticated"
  USING (is_active);

REVOKE ALL ON FUNCTION "public"."handle_new_user"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."handle_new_user"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."handle_new_user"() TO "service_role";

GRANT EXECUTE ON FUNCTION "public"."my_account_id"() TO "authenticated";

REVOKE ALL ON FUNCTION "public"."my_account_id"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."my_account_id"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."my_account_id"() TO "service_role";

REVOKE ALL ON TABLE "public"."accounts" FROM "authenticated";

REVOKE ALL ("alert_settings") ON TABLE "public"."accounts" FROM "authenticated";

GRANT UPDATE ("alert_settings") ON TABLE "public"."accounts" TO "authenticated";

REVOKE ALL ("name") ON TABLE "public"."accounts" FROM "authenticated";

GRANT UPDATE ("name") ON TABLE "public"."accounts" TO "authenticated";

GRANT SELECT ON TABLE "public"."accounts" TO "authenticated";

REVOKE ALL ON TABLE "public"."accounts" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."accounts" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."accounts" TO "service_role";

REVOKE ALL ON TABLE "public"."plans" FROM "anon";

GRANT SELECT ON TABLE "public"."plans" TO "anon";

REVOKE ALL ON TABLE "public"."plans" FROM "authenticated";

GRANT SELECT ON TABLE "public"."plans" TO "authenticated";

REVOKE ALL ON TABLE "public"."plans" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."plans" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."plans" TO "service_role";

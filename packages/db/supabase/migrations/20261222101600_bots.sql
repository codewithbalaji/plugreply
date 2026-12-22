SET local check_function_bodies = off;

CREATE TABLE "public"."bots" (
  "id"              uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "account_id"      uuid                     NOT NULL,
  "name"            text                     NOT NULL,
  "store_name"      text                     NOT NULL,
  "website_url"     text                     NOT NULL,
  "public_key"      text                     NOT NULL DEFAULT ('pk_'::text || encode(extensions.gen_random_bytes(18), 'hex'::text)),
  "allowed_domains" text[]                   NOT NULL DEFAULT '{}'::text[],
  "look"            jsonb                    NOT NULL DEFAULT '{}'::jsonb,
  "rules"           jsonb                    NOT NULL DEFAULT '{}'::jsonb,
  "languages"       text[]                   NOT NULL DEFAULT '{en}'::text[],
  "status"          text                     NOT NULL DEFAULT 'learning'::text,
  "first_seen_at"   timestamp with time zone,
  "last_seen_at"    timestamp with time zone,
  "created_at"      timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at"      timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "bots_allowed_domains_check" CHECK ((cardinality(allowed_domains) <= 3)),
  CONSTRAINT "bots_look_check" CHECK ((pg_column_size(look) < 8192)),
  CONSTRAINT "bots_name_check" CHECK (((char_length(name) >= 2) AND (char_length(name) <= 40))),
  CONSTRAINT "bots_pkey" PRIMARY KEY (id),
  CONSTRAINT "bots_public_key_key" UNIQUE (public_key),
  CONSTRAINT "bots_rules_check" CHECK ((pg_column_size(rules) < 16384)),
  CONSTRAINT "bots_status_check" CHECK ((status = ANY (ARRAY['learning'::text, 'ready'::text, 'paused'::text]))),
  CONSTRAINT "bots_store_name_check" CHECK (((char_length(store_name) >= 1) AND (char_length(store_name) <= 60))),
  CONSTRAINT "bots_website_url_check" CHECK (((website_url ~ '^https://[a-z0-9-]+(\.[a-z0-9-]+)+$'::text) AND (char_length(website_url) <= 261)))
);

ALTER TABLE "public"."bots"
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."bots" FROM "anon";

CREATE OR REPLACE FUNCTION public.bots_enforce_limits()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
declare v_max integer;
begin
  select p.max_bots into v_max
  from public.accounts a join public.plans p on p.id = a.plan_id
  where a.id = new.account_id
  for no key update of a;
  if (select count(*) from public.bots where account_id = new.account_id) > v_max then
    raise exception 'LIMIT_REACHED';
  end if;
  return null;
end $function$;

REVOKE ALL ON FUNCTION "public"."bots_enforce_limits"() FROM PUBLIC, "anon", "authenticated";

CREATE OR REPLACE FUNCTION public.bots_normalize()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
begin
  select coalesce(array_agg(host order by first), '{}') into new.allowed_domains
  from (
    select host, min(position) as first
    from unnest(new.allowed_domains) with ordinality as typed (address, position),
      regexp_replace(lower(trim(address)), '^(https?://)?(www\.)?([^/?#:]*).*$', '\3') as host
    group by host
  ) hosts;
  if exists (
    select from unnest(new.allowed_domains) host
    where coalesce(host, '') !~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$'
  ) then
    raise exception 'INVALID_WEBSITE';
  end if;

  select coalesce(array_agg(lang), '{en}') into new.languages
  from unnest(new.languages) lang
  where lang = any (
    select unnest(p.languages) from public.accounts a join public.plans p on p.id = a.plan_id
    where a.id = new.account_id
  );
  return new;
end $function$;

REVOKE ALL ON FUNCTION "public"."bots_normalize"() FROM PUBLIC, "anon", "authenticated";

ALTER TABLE "public"."bots"
  ADD CONSTRAINT "bots_account_id_fkey" FOREIGN KEY (account_id) REFERENCES public.accounts(id) ON DELETE CASCADE;

CREATE INDEX bots_account_id ON public.bots USING btree (account_id);

CREATE TRIGGER bots_enforce_limits
  AFTER INSERT ON public.bots
  FOR EACH ROW
  EXECUTE FUNCTION public.bots_enforce_limits();

CREATE TRIGGER bots_normalize
  BEFORE INSERT OR UPDATE ON public.bots
  FOR EACH ROW
  EXECUTE FUNCTION public.bots_normalize();

CREATE TRIGGER set_updated_at
  BEFORE UPDATE ON public.bots
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "bots_insert" ON "public"."bots"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((account_id = ( SELECT public.my_account_id() AS my_account_id)));

CREATE POLICY "bots_select" ON "public"."bots"
  FOR SELECT
  TO "authenticated"
  USING ((account_id = ( SELECT public.my_account_id() AS my_account_id)));

CREATE POLICY "bots_update" ON "public"."bots"
  FOR UPDATE
  TO "authenticated"
  USING ((account_id = ( SELECT public.my_account_id() AS my_account_id)))
  WITH CHECK ((account_id = ( SELECT public.my_account_id() AS my_account_id)));

REVOKE ALL ON FUNCTION "public"."bots_enforce_limits"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."bots_enforce_limits"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."bots_enforce_limits"() TO "service_role";

REVOKE ALL ON FUNCTION "public"."bots_normalize"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."bots_normalize"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."bots_normalize"() TO "service_role";

REVOKE ALL ON TABLE "public"."bots" FROM "authenticated";

REVOKE ALL ("account_id") ON TABLE "public"."bots" FROM "authenticated";

GRANT INSERT ("account_id") ON TABLE "public"."bots" TO "authenticated";

REVOKE ALL ("allowed_domains") ON TABLE "public"."bots" FROM "authenticated";

GRANT INSERT ("allowed_domains"), UPDATE ("allowed_domains") ON TABLE "public"."bots" TO "authenticated";

REVOKE ALL ("languages") ON TABLE "public"."bots" FROM "authenticated";

GRANT INSERT ("languages"), UPDATE ("languages") ON TABLE "public"."bots" TO "authenticated";

REVOKE ALL ("look") ON TABLE "public"."bots" FROM "authenticated";

GRANT INSERT ("look"), UPDATE ("look") ON TABLE "public"."bots" TO "authenticated";

REVOKE ALL ("name") ON TABLE "public"."bots" FROM "authenticated";

GRANT INSERT ("name"), UPDATE ("name") ON TABLE "public"."bots" TO "authenticated";

REVOKE ALL ("rules") ON TABLE "public"."bots" FROM "authenticated";

GRANT INSERT ("rules"), UPDATE ("rules") ON TABLE "public"."bots" TO "authenticated";

REVOKE ALL ("store_name") ON TABLE "public"."bots" FROM "authenticated";

GRANT INSERT ("store_name"), UPDATE ("store_name") ON TABLE "public"."bots" TO "authenticated";

REVOKE ALL ("website_url") ON TABLE "public"."bots" FROM "authenticated";

GRANT INSERT ("website_url"), UPDATE ("website_url") ON TABLE "public"."bots" TO "authenticated";

GRANT SELECT ON TABLE "public"."bots" TO "authenticated";

REVOKE ALL ON TABLE "public"."bots" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."bots" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."bots" TO "service_role";

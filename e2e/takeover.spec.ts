import { expect, test } from "@playwright/test";
import { auth, invite, linkFor, mails, newEmail, sql, withPassword } from "./helpers";

// Anybody can call Supabase's sign-in server directly, with the public key that is in every page. These tests do what a
// stranger would, against the real server. Google can't be tested here: production-setup.md has that one by hand.
test.skip(({ isMobile }) => isMobile, "The browser makes no difference, so once is enough.");

const stranger = "the stranger knows this";
const signedOut = { status: 400, body: { error_code: "invalid_credentials" } };
/** So that Supabase sends the next email at once. */
const aMinuteLater = (email: string) =>
  sql(`update auth.users set confirmation_sent_at = confirmation_sent_at - interval '2 minutes',
    recovery_sent_at = recovery_sent_at - interval '2 minutes' where email = '${email}'`);

// The first two need our own rule (forget_early_password). For the last two, Supabase's version of today also throws the
// password away by itself. They stay for the day when it no longer does.
for (const [link, ask] of [
  ["the stranger's own link", undefined],
  ["the same link, sent again", (email: string) => auth("resend", { type: "signup", email })],
  ["a sign-in link", (email: string) => auth("otp", { email })],
  ["a link for a password", (email: string) => auth("recover", { email })],
] as const) {
  test(`a stranger's password on a customer's email is gone when the customer opens ${link}`, async ({
    page,
  }) => {
    const email = newEmail();
    expect((await auth("signup", { email, password: stranger })).status).toBe(200);
    // Right, but not yet: the stranger waits for the customer.
    expect((await withPassword(email, stranger)).body.error_code).toBe("email_not_confirmed");

    let opened = await linkFor(email);
    if (ask) {
      aMinuteLater(email);
      expect((await ask(email)).status).toBe(200);
      opened = await linkFor(email, opened);
    }
    await page.goto(opened);
    await page.getByRole("button", { name: /^(Sign in|Choose a password)$/ }).click();
    await expect(page).toHaveURL(/\/signin\/password$/, { timeout: 15_000 });

    expect(await withPassword(email, stranger)).toMatchObject(signedOut);
    expect(
      sql(`select email_confirmed_at is not null, encrypted_password is null
        from auth.users where email = '${email}'`),
    ).toBe("t|t");
  });
}

test("an account without a password, as Google makes it, gets none from a stranger", async () => {
  const email = newEmail();
  await invite(email, crypto.randomUUID());
  // As Supabase saves somebody who only ever used Google: no password, and Google's identity instead of the email's
  sql(`update auth.users set encrypted_password = null,
    raw_app_meta_data = '{"provider": "google", "providers": ["google"]}' where email = '${email}'`);
  sql(`update auth.identities set provider = 'google', provider_id = '${Date.now()}',
    identity_data = identity_data || '{"email_verified": true}' where email = '${email}'`);
  const tried = await auth("signup", { email, password: stranger });
  expect(await mails(email)).toEqual([]);
  expect(await withPassword(email, stranger)).toMatchObject(signedOut);
  expect(
    sql(`select encrypted_password is null, (select string_agg(i.provider, ',')
      from auth.identities i where i.user_id = u.id) from auth.users u where email = '${email}'`),
  ).toBe("t|google");
  // It doesn't say that the email is known: not to a direct sign-up, and not to the call that our /signup makes.
  expect(tried.status, JSON.stringify(tried.body)).toBe(200);
  expect(await auth("otp", { email })).toEqual({ status: 200, body: {} });
});

test("a stranger can't move a customer's email to the stranger's own account", async () => {
  const [own, customer] = [newEmail(), newEmail()];
  await invite(own, stranger);
  const token = (await withPassword(own, stranger)).body.access_token;
  for (const wish of [{ email: customer }, { email: customer, password: "and a new password" }]) {
    const asked = await auth("user", wish, { method: "PUT", token });
    // 500: the database refused it. Anything from 400 to 499 would mean that the wish never got that far.
    expect(asked.status, JSON.stringify(asked.body)).toBe(500);
  }
  expect(
    sql(`select u.email, coalesce(u.email_change, ''),
        (select count(*) from auth.one_time_tokens t where t.user_id = u.id)
      from auth.users u where u.email in ('${own}', '${customer}') or u.email_change = '${customer}'`),
  ).toBe(`${own}||0`);
  // Supabase sends its email before it asks the database. So ours has no link and no code.
  for (const html of await mails(customer)) {
    expect(html).toContain("Nothing was changed");
    expect(html).not.toMatch(/href|token|\d{6,}/);
  }

  // The customer signs up as if nothing had happened.
  expect((await auth("otp", { email: customer })).status).toBe(200);
  await linkFor(customer);
  expect(await withPassword(customer, stranger)).toMatchObject(signedOut);
  expect((await withPassword(own, stranger)).status).toBe(200); // nothing of the two wishes stayed
});

test("what else a stranger can ask Supabase for is switched off", async () => {
  const email = newEmail();
  await invite(email, stranger);
  const token = (await withPassword(email, stranger)).body.access_token;
  const code = async (...call: Parameters<typeof auth>) => (await auth(...call)).body.error_code;

  expect(await code("signup", {})).toBe("anonymous_provider_disabled"); // an account without an email
  // Google's page for this link could be sent to a customer, whose Google would then belong to the stranger's account.
  const link = "user/identities/authorize?provider=google&skip_http_redirect=true";
  expect(await code(link, {}, { method: "GET", token })).toBe("manual_linking_disabled");
  expect(await code("user", { app_metadata: { a: 1 } }, { method: "PUT", token })).toBe(
    "not_admin",
  );
  expect(await code("invite", { email: newEmail() }, { token })).toBe("not_admin");
  expect(await code("admin/users", {}, { method: "GET", token })).toBe("not_admin");

  // Whoever holds the owner's open phone: a day after signing in, a new password needs a new link.
  const password = "another password";
  sql(`update auth.sessions s set created_at = now() - interval '25 hours'
    from auth.users u where u.id = s.user_id and u.email = '${email}'`);
  expect(await code("user", { password }, { method: "PUT", token })).toBe(
    "reauthentication_needed",
  );
});

test("Supabase answers the same for an email with an account and one without", async () => {
  const [known, unknown] = [newEmail(), newEmail()];
  await invite(known, stranger);
  expect(await auth("recover", { email: known })).toEqual(
    await auth("recover", { email: unknown }),
  );
  aMinuteLater(known);
  expect(await auth("otp", { email: known })).toEqual(await auth("otp", { email: unknown }));
  expect(await withPassword(known, "wrong password")).toMatchObject(signedOut);
  expect(await withPassword(newEmail(), "wrong password")).toMatchObject(signedOut);
});

// @vitest-environment node
import { DbError } from "@bellreply/db/functions";
import { beforeEach, expect, test, vi } from "vitest";
import { answers as rows } from "../../../test/fake-db";
import {
  answers,
  asked,
  atDodo,
  db,
  hasPlan,
  me,
  paymentsOf,
  recorded,
  startDodo,
} from "../../../test/fake-dodo";
import {
  called,
  functions,
  getUser,
  problem,
  queueSend,
  startServer,
} from "../../../test/fake-server";
import { POST as checkout } from "../billing/checkout/route";
import { POST as portal } from "../billing/portal/route";
import { DELETE as deleteBot } from "../bots/[botId]/route";
import { POST as createBot } from "../bots/route";
import { DELETE as deleteSource } from "../sources/[sourceId]/route";
import { POST as deleteAccount } from "./delete/route";
import { POST as keepAccount } from "./keep/route";

vi.mock("next/headers", async () => (await import("../../../test/fake-server")).nextHeaders);
vi.mock(
  "@opennextjs/cloudflare",
  async () => (await import("../../../test/fake-server")).cloudflare,
);
vi.mock("@supabase/ssr", async () => (await import("../../../test/fake-server")).ssr);
vi.mock("@bellreply/db/functions", async (original) => ({
  ...(await original<object>()),
  ...(await import("../../../test/fake-dodo")).db,
}));

const botId = "33333333-3333-4333-8333-333333333333";
const at = "2027-01-01T10:00:00+00:00";
const ask = (method: string, body: unknown, origin = "https://app.test") =>
  new Request("https://app.test/api", {
    method,
    headers: { Origin: origin },
    body: JSON.stringify(body),
  });
const doors = {
  account: (body: unknown = { confirm: "delete" }, origin?: string) =>
    deleteAccount(ask("POST", body, origin)),
  bot: (body: unknown = { confirm: "delete" }, origin?: string) =>
    deleteBot(ask("DELETE", body, origin), { params: Promise.resolve({ botId }) }),
};
const both = ["account", "bot"] as const;
const log = vi.spyOn(console, "log").mockImplementation(() => {});
const errors = vi.spyOn(console, "error").mockImplementation(() => {});
vi.spyOn(console, "warn").mockImplementation(() => {});

let account: {
  id: string;
  name: string;
  plan_source: string;
  deleted_at: string | null;
  let_in_at: string;
};
/** Our database's own functions, called with the secret key. */
const used = () => called().map(([name]) => name);
const untouched = () => {
  expect(db.deleteAccount).not.toHaveBeenCalled();
  expect(used()).not.toContain("delete_bot");
};

beforeEach(() => {
  startServer();
  // Both stand-ins answer: the one for our database gets what isn't for Dodo.
  const ours = fetch;
  startDodo();
  const dodos = fetch;
  vi.stubGlobal("fetch", (url: string, init: RequestInit) =>
    (String(url).startsWith("https://test.dodopayments.com") ? dodos : ours)(url, init),
  );
  Object.assign(functions, { delete_bot: null, keep_account: false });
  log.mockClear();
  errors.mockClear();
  account = { id: me, name: "", plan_source: "default", deleted_at: null, let_in_at: at };
  rows.accounts = () => ({ data: account });
  db.deleteAccount.mockResolvedValue(at);
});

test.each(both)("%s: refused for other websites and signed-out people", async (what) => {
  expect((await doors[what](undefined, "https://evil.test")).status).toBe(403);
  getUser.mockResolvedValue({ data: { user: null } });
  expect((await doors[what]()).status).toBe(401);
  untouched();
});

test.each(both)("%s: refused while deleting isn't switched on", async (what) => {
  hasPlan("active");
  for (const setting of [undefined, "", "off", "true", "ON"]) {
    vi.stubEnv("NEXT_PUBLIC_DELETING", setting);
    const refused = { code: "FORBIDDEN", message: "You can't delete this here yet." };
    expect(await problem(await doors[what]())).toEqual([403, refused]);
  }
  vi.stubEnv("NEXT_PUBLIC_DELETING", "on");
  expect(asked()).toEqual([]);
  untouched();
});

test.each(both)("%s: only with the word, in big or small letters", async (what) => {
  for (const wrong of [null, {}, { confirm: "" }, { confirm: "deleted" }, { confirm: true }]) {
    expect((await doors[what](wrong)).status).toBe(400);
  }
  expect((await doors[what]({ confirm: "delete", accountId: "other" })).status).toBe(400);
  untouched();
  for (const confirm of ["DELETE", " Delete "]) {
    expect((await doors[what]({ confirm })).status).toBe(200);
  }
});

test("a bot: the account is the signed-in owner's, and the files go too", async () => {
  functions.files_to_remove = ["a/1.pdf"];
  const response = await doors.bot();
  expect([response.status, await response.json()]).toEqual([200, {}]);
  expect(called()[0]).toEqual(["delete_bot", { p_account_id: me, p_bot_id: botId }]);
  expect(used()).toEqual(["delete_bot", "files_to_remove", "DELETE private-files", "forget_files"]);
  expect(log.mock.calls.flat()).toEqual([
    JSON.stringify({ event: "bot_deleted", accountId: me, botId }),
  ]);
  functions.delete_bot = new Error("NOT_FOUND");
  expect((await doors.bot()).status).toBe(404);
});

test("on Free there is nothing to end: Dodo isn't asked, and the email goes at once", async () => {
  db.alertsToQueue.mockResolvedValue(["alert-1"]);
  const response = await doors.account();
  expect(await response.json()).toEqual({ deletedAt: at });
  expect(asked()).toEqual([]);
  expect(db.deleteAccount).toHaveBeenCalledWith(expect.anything(), { accountId: me });
  expect(queueSend).toHaveBeenCalledWith({ type: "alert", alertId: "alert-1" });
  expect(log.mock.calls.flat()).toEqual([
    JSON.stringify({ event: "account_deleted", accountId: me }),
  ]);
});

test("on Free nobody reads that a plan has ended when our database fails", async () => {
  db.deleteAccount.mockRejectedValueOnce(new DbError("NO_ANSWER", "delete_account"));
  const [status, error] = await problem(await doors.account());
  expect(status).toBe(500);
  expect(JSON.stringify(error)).not.toMatch(/plan/);
});

const list = "GET /subscriptions";
const end = "PATCH /subscriptions/sub_test_0001";
/** What the owner has at Dodo, and the state of each payment, minutes ago. */
function atDodoWith(
  status: "active" | "pending" | "on-hold",
  payments: [state: string | null, minutes: number][],
  minutes = 24 * 60,
) {
  hasPlan(status);
  const ago = (n: number) => new Date(Date.now() - n * 60_000).toISOString();
  atDodo(status, { created_at: ago(minutes) });
  answers["GET /payments"] = {
    items: payments.map(([status, n]) => ({ status, created_at: ago(n) })),
  };
}

test("a paid plan ends at Dodo first, with an open payment page closed before that", async () => {
  hasPlan("active-cancel-at-end");
  const { customerId } = await db.billingOf();
  const checkout = { planId: "growth", url: "https://pay.test/cks_1", openedAt: at };
  // Ours knows of no plan: only Dodo's own list counts.
  db.billingOf.mockResolvedValue({ customerId, subscription: null, checkout });
  answers["POST /checkouts/cks_1/expire"] = {};
  db.deleteAccount.mockImplementation(async () => {
    expect(asked().at(-1)).toEqual([end, { status: "cancelled" }]);
    return at;
  });
  expect((await doors.account()).status).toBe(200);
  expect(asked().map(([call]) => String(call).split("?")[0])).toEqual([
    "POST /checkouts/cks_1/expire",
    list,
    "GET /payments",
    end,
  ]);
  expect(db.deleteAccount).toHaveBeenCalledOnce();
});

test("every plan that isn't over ends, and the others stay as they are", async () => {
  const one = atDodo("active");
  hasPlan("active");
  answers[list] = {
    items: [
      { ...one, status: "cancelled", subscription_id: "sub_old" },
      { ...one, status: "expired", subscription_id: "sub_older" },
      one,
      { ...one, status: "on_hold", subscription_id: "sub_2" },
    ],
  };
  answers["PATCH /subscriptions/sub_2"] = {};
  expect((await doors.account()).status).toBe(200);
  const ended = asked().filter(([call]) => String(call).startsWith("PATCH"));
  expect(ended.map(([call]) => call)).toEqual([end, "PATCH /subscriptions/sub_2"]);
});

const notEnded = [
  502,
  {
    code: "PAYMENTS_DOWN",
    message: "We couldn't end your plan, so we deleted nothing. Please try again in a few minutes.",
  },
];
test.each([
  ["no answer to the list", () => delete answers[list]],
  ["no answer about the payments", () => delete answers["GET /payments"]],
  ["no answer to ending it", () => delete answers[end]],
  ["a refusal", () => Object.assign(answers, { [end]: [500, { code: "X", message: "o@x.in" }] })],
  ["a missing setting", () => vi.stubEnv("DODO_API_KEY", undefined)],
])("%s: nothing is deleted, and trying again works", async (_, breakIt) => {
  hasPlan("active");
  const before = { ...answers };
  breakIt();
  expect(await problem(await doors.account())).toEqual(notEnded);
  untouched();
  expect(errors.mock.calls.join()).not.toMatch(/o@x\.in|owner@example/);
  Object.assign(answers, before);
  vi.stubEnv("DODO_API_KEY", "dodo-key-only-for-tests");
  expect((await doors.account()).status).toBe(200);
});

const onItsWay = [
  409,
  {
    code: "HAS_PLAN",
    message:
      "A payment was started and isn't finished yet, so we deleted nothing. Please try again in 30 minutes. With UPI it can take up to 3 days.",
  },
];
test.each([
  [
    "a month's payment is on its way",
    () =>
      atDodoWith("active", [
        ["succeeded", 50_000],
        ["processing", 3000],
      ]),
  ],
  ["a payment in a state we don't know", () => atDodoWith("active", [["new_state", 90]])],
  [
    "a move up was begun just now",
    () =>
      atDodoWith("active", [
        ["succeeded", 50_000],
        [null, 5],
      ]),
  ],
  ["active, and its payment isn't in the list yet", () => atDodoWith("active", [], 5)],
  ["a first payment was begun just now", () => atDodoWith("pending", [[null, 5]], 5)],
  ["a first page that nobody paid on yet", () => atDodoWith("pending", [], 5)],
  [
    "Dodo says that it is being paid after all",
    () => {
      atDodoWith("pending", [["failed", 5]]);
      answers[end] = [409, { code: "PAYMENT_IN_PROGRESS", message: "" }];
    },
  ],
])("%s: nothing is deleted", async (_, make) => {
  make();
  expect(await problem(await doors.account())).toEqual(onItsWay);
  untouched();
});

test.each([
  ["a payment that failed", () => atDodoWith("on-hold", [["failed", 5]])],
  ["a page that was left an hour ago", () => atDodoWith("pending", [[null, 60]], 61)],
  ["an old page without a payment", () => atDodoWith("pending", [], 60)],
  ["a trial, which has no payment", () => atDodoWith("active", [], 60)],
  [
    "a move up that was left an hour ago",
    () =>
      atDodoWith("active", [
        ["succeeded", 900],
        [null, 60],
      ]),
  ],
])("%s doesn't hold the owner back", async (_, make) => {
  make();
  expect((await doors.account()).status).toBe(200);
  expect(asked().at(-1)?.[0]).toBe(end);
});

test("the answer to ending it got lost: Dodo says that it is over, so the account is deleted", async () => {
  hasPlan("active");
  delete answers[end];
  atDodo("active");
  Object.assign(answers, { "GET /subscriptions/sub_test_0001": recorded("expired").subscription });
  expect((await doors.account()).status).toBe(200);
  expect(db.deleteAccount).toHaveBeenCalledOnce();
});

test("the paid plan ends last: when the other one gets its money just now, nothing is lost", async () => {
  hasPlan("active");
  const paid = atDodo("active");
  const created_at = new Date(Date.now() - 60 * 60_000).toISOString();
  answers[list] = {
    items: [paid, { ...paid, status: "pending", subscription_id: "sub_2", created_at }],
  };
  paymentsOf.sub_2 = [{ status: null, created_at }];
  answers["PATCH /subscriptions/sub_2"] = [409, { code: "PAYMENT_IN_PROGRESS", message: "" }];
  expect(await problem(await doors.account())).toEqual(onItsWay);
  expect(asked().filter(([call]) => call === end)).toEqual([]);
  untouched();
});

test("the plan has ended, but our database fails: it says so, and the next try goes on", async () => {
  hasPlan("active");
  const [starts] = [atDodo("active")];
  db.deleteAccount.mockRejectedValueOnce(new DbError("NO_ANSWER", "delete_account"));
  expect(await problem(await doors.account())).toEqual([
    500,
    {
      code: "INTERNAL",
      message: "Your plan has ended, but we couldn't delete your account. Please try again.",
    },
  ]);
  answers[list] = { items: [{ ...starts, status: "cancelled" }] };
  expect((await doors.account()).status).toBe(200);
  expect(asked().filter(([call]) => call === end)).toHaveLength(1);
});

test("deleting twice is fine: the second time finds a deleted account", async () => {
  account.deleted_at = at;
  expect(await (await doors.account()).json()).toEqual({ deletedAt: at });
});

test("a deleted account can't buy, see bills, make a bot, or change one", async () => {
  account.deleted_at = at;
  hasPlan("active");
  const params = Promise.resolve({ sourceId: botId });
  const refused = {
    code: "ACCOUNT_DELETED",
    message: "This account will be deleted. To keep it, open BellReply again.",
  };
  for (const answer of [
    checkout(ask("POST", { planId: "starter" })),
    portal(ask("POST", {})),
    createBot(ask("POST", { website: "priyasarees.in", mayUse: true })),
    deleteSource(ask("DELETE", {}), { params }),
    doors.bot(),
  ]) {
    expect(await problem(await answer)).toEqual([403, refused]);
  }
  expect(asked()).toEqual([]);
  expect(used()).toEqual([]);
});

test("keeping: brings the account back, also when deleting is switched off", async () => {
  account.deleted_at = at;
  functions.keep_account = true;
  vi.stubEnv("NEXT_PUBLIC_DELETING", undefined);
  const keep = () => keepAccount(ask("POST", {}));
  expect(await (await keep()).json()).toEqual({ wasPaid: true });
  vi.stubEnv("NEXT_PUBLIC_DELETING", "on");
  expect(called()).toEqual([["keep_account", { p_account_id: me }]]);
  functions.keep_account = new Error("TOO_LATE");
  expect(await problem(await keep())).toEqual([
    409,
    {
      code: "TOO_LATE",
      message: "The 7 days are over, so you can't keep this account any more.",
    },
  ]);
  getUser.mockResolvedValue({ data: { user: null } });
  expect((await keep()).status).toBe(401);
  expect((await keepAccount(ask("POST", {}, "https://evil.test"))).status).toBe(403);
});

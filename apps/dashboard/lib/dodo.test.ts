// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { answers, asked, me, products, recorded, requests, startDodo } from "../test/fake-dodo";
import { DodoError, type DodoSettings, dodo, dodoSettings, mayBuy, planOf } from "./dodo";

const log = vi.spyOn(console, "warn").mockImplementation(() => {});
const ready = () => dodoSettings() as DodoSettings;
beforeEach(() => {
  startDodo();
  log.mockClear();
});

test.each([
  "DODO_API_KEY",
  "DODO_WEBHOOK_SECRET",
  "DODO_PRODUCT_STARTER_MONTHLY",
  "DODO_PRODUCT_GROWTH_MONTHLY",
  "DODO_ENV",
  "APP_ENV",
])("without %s there are no payments, and only its name is logged", (name) => {
  vi.stubEnv(name, undefined);
  expect(dodoSettings()).toBeUndefined();
  expect(log.mock.calls).toEqual([[JSON.stringify({ event: "dodo_settings", names: [name] })]]);
});

test("the stand-in for Dodo works on a computer and on GitHub, and nowhere else", () => {
  vi.stubEnv("DODO_API_ORIGIN", "http://127.0.0.1:8798");
  for (const place of ["dev", "prod", "anything"]) {
    vi.stubEnv("APP_ENV", place);
    expect(dodoSettings()).toBeUndefined();
  }
  for (const place of ["local", "ci"]) {
    vi.stubEnv("APP_ENV", place);
    expect(mayBuy(ready(), "anybody")).toBe(true); // no money there
  }
});

test("only named accounts may buy, and an empty list names nobody", () => {
  expect(mayBuy(ready(), me)).toBe(true);
  expect(mayBuy(ready(), "33333333-3333-4333-8333-333333333333")).toBe(false);
  vi.stubEnv("BILLING_ACCOUNTS", undefined);
  expect(mayBuy(ready(), me)).toBe(false);
});

test("a product belongs to a plan from our settings, or to none", () => {
  expect(planOf(ready(), products.starter)).toBe("starter");
  expect(planOf(ready(), products.growth)).toBe("growth");
  expect(planOf(ready(), "pdt_other")).toBeNull();
});

test("a plan can have older products: all are understood, and the first one is sold", async () => {
  vi.stubEnv("DODO_PRODUCT_STARTER_MONTHLY", `pdt_new, ${products.starter}`);
  expect(planOf(ready(), "pdt_new")).toBe("starter");
  expect(planOf(ready(), products.starter)).toBe("starter"); // still paid by owners who came earlier
  answers["POST /checkouts"] = { checkout_url: "https://pay.test/cks_1" };
  const urls = { paidUrl: "https://app.test/1", backUrl: "https://app.test/2" };
  await dodo(ready()).checkout({ customerId: "cus_1", planId: "starter", ...urls });
  expect(asked()[0]?.[1]).toMatchObject({ product_cart: [{ product_id: "pdt_new" }] });
  vi.stubEnv("DODO_PRODUCT_STARTER_MONTHLY", "pdt_new,");
  expect(dodoSettings()).toBeUndefined();
});

test("test mode and live mode have their own address, and the key is only in the header", async () => {
  answers["GET /subscriptions/sub_1"] = recorded("active").subscription;
  await dodo(ready()).subscription("sub_1");
  vi.stubEnv("DODO_ENV", "live_mode");
  await dodo(ready()).subscription("sub_1");
  expect(requests().map(([url]) => url)).toEqual([
    "https://test.dodopayments.com/subscriptions/sub_1",
    "https://live.dodopayments.com/subscriptions/sub_1",
  ]);
  expect(requests()[0]?.[1]).toMatchObject({
    headers: { Authorization: "Bearer dodo-key-only-for-tests" },
    redirect: "manual",
    signal: expect.any(AbortSignal),
  });
});

test("an id can't lead to another address", async () => {
  await dodo(ready())
    .subscription("../customers?x=")
    .catch(() => {});
  expect(asked()).toEqual([["GET /subscriptions/..%2Fcustomers%3Fx%3D"]]);
});

test.each([
  ["no answer", undefined, "NO_ANSWER"],
  [
    "a refusal",
    [409, { code: "PENDING_PLAN_CHANGE_EXISTS", message: "for owner@example.com" }],
    "PENDING_PLAN_CHANGE_EXISTS",
  ],
  ["a code that isn't one", [500, { code: "owner@example.com broke", message: null }], "REFUSED"],
  ["another place", [302, null], "REFUSED"],
  ["something else", { hello: "owner@example.com" }, "UNEXPECTED_ANSWER"],
])("%s is an error with a code and nothing of the owner", async (_, answer, code) => {
  if (answer) answers["GET /subscriptions/sub_1"] = answer;
  const error = await dodo(ready())
    .subscription("sub_1")
    .catch((thrown) => thrown);
  expect(error).toBeInstanceOf(DodoError);
  expect(error.code).toBe(code);
  expect(`${error} ${JSON.stringify(error)}`).not.toContain("example.com");
});

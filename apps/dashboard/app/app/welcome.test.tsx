import { businessKinds, heardFromPlaces, welcomeWords } from "@bellreply/shared/schemas/welcome";
import { termsVersion, yesWords } from "@bellreply/shared/yes-words";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { OwnerGate } from "../../components/Owner";
import { answers, getSession, type Query, settled, signOut, step, tell } from "../../test/fake-db";
import MenuLayout from "./(menu)/layout";
import Settings from "./(menu)/settings/page";
import Setup from "./setup/page";
import Welcome from "./welcome/page";

let path = "/app";
const router = { replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => path }));
vi.mock("../../lib/supabase", () => import("../../test/fake-db"));

const bot = { id: "bot-1", name: "Asha", website_url: "https://asha.example" };
const isNew = { ...settled, welcome_answers: null };
const answered = { website: "asha.example", kind: "shop", heard_from: "friend", whatsapp: null };
const waits = { ...settled, let_in_at: null, welcome_answers: answered };
let account: typeof settled;
let bots: object[];
const accounts = vi.fn((_: Query): { data?: unknown; error?: unknown } => ({ data: account }));
const server = vi.fn();

const page = (content: ReactNode) => <OwnerGate>{content}</OwnerGate>;
const open = (at: string, content: ReactNode) => {
  path = at;
  return render(page(content));
};
const box = (name: string | RegExp) => screen.getByRole<HTMLInputElement>("checkbox", { name });
const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const alerts = () => screen.queryAllByRole("alert").map((alert) => alert.textContent);
const sent = (n = 0) => {
  const [url, init] = server.mock.calls[n] ?? [];
  return [init?.method, url, JSON.parse(init?.body)];
};
const refuse = (error: object, status = 400) => Response.json({ error }, { status });

beforeEach(() => {
  router.replace.mockReset();
  getSession.mockResolvedValue({ data: { session: { user: { email: "asha@example.com" } } } });
  account = isNew;
  bots = [];
  accounts.mockReset().mockImplementation(() => ({ data: account }));
  answers.accounts = accounts;
  answers.bots = () => ({ data: bots });
  answers.my_plan = () => ({ data: null });
  server.mockReset().mockImplementation(async () => Response.json({ saved: true }));
  vi.stubGlobal("fetch", server);
});

test.each(["/app", "/app/setup", "/app/settings", "/app/plan"])(
  "a new owner goes from %s to the welcome page",
  async (at) => {
    open(at, <p>Inside</p>);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/app/welcome"));
    expect(screen.queryByText("Inside")).toBeNull();
    expect(step(accounts.mock.calls[0]?.[0] as Query, "select")?.[0]).toMatch(
      /^deleted_at, let_in_at, welcome_answers\(.*owner_yeses\(/,
    );
  },
);

test("the welcome page asks what the plan says, with no box ticked", async () => {
  open("/app/welcome", <Welcome />);
  const title = await screen.findByRole("heading", { level: 1 });
  expect(title.textContent).toBe("Welcome! Three quick questions");
  await waitFor(() => expect(document.activeElement).toBe(title));
  const boxes = screen.getAllByRole<HTMLInputElement>("checkbox");
  expect(boxes.map(({ checked }) => checked)).toEqual([false, false, false, false]);
  for (const words of ["I don't have one yet", ...Object.values(yesWords)]) box(words);
  for (const [name, choices] of [
    ["Kind of business", businessKinds],
    ["How did you hear of us?", heardFromPlaces],
  ] as const) {
    const options = [...screen.getByLabelText<HTMLSelectElement>(name).options];
    expect(options.map(({ value }) => value)).toEqual(["", ...Object.keys(choices)]);
    expect(options.map(({ text }) => text)).toEqual([
      "Choose, if you like",
      ...Object.values(choices),
    ]);
  }
  // In a new tab: what is typed here stays.
  for (const [name, href] of [
    ["the Terms", "/terms"],
    ["Privacy", "/privacy"],
  ] as const) {
    const link = screen.getByRole("link", { name });
    expect([link.getAttribute("href"), link.getAttribute("target")]).toEqual([href, "_blank"]);
  }
  expect(screen.queryByLabelText("Your WhatsApp number")).toBeNull();
  fireEvent.click(box(yesWords.whatsapp));
  expect(field("Your WhatsApp number").value).toBe("");
  expect(screen.getByText(/^Your visitors don't see it\./)).toBeDefined();
});

test("somebody with the wrong email sees it on the welcome page, and can sign out there", async () => {
  signOut.mockReset().mockResolvedValue({ error: null });
  open("/app/welcome", <Welcome />);
  expect(await screen.findByText("asha@example.com")).toBeDefined();
  press("Sign out everywhere");
  await waitFor(() => expect(signOut).toHaveBeenCalledWith({ scope: "global" }));
  tell("SIGNED_OUT");
  expect(router.replace).toHaveBeenCalledWith("/signin");
  expect(server).not.toHaveBeenCalled(); // it doesn't send the form
});

test("all that is missing is said at once, next to its field, and nothing is sent", async () => {
  open("/app/welcome", <Welcome />);
  await screen.findByRole("heading", { level: 1 });
  fireEvent.click(box(yesWords.whatsapp));
  type("Your WhatsApp number", "12345");
  press("Go on");
  expect(alerts()).toEqual([welcomeWords.website, welcomeWords.terms, welcomeWords.whatsapp]);
  expect(document.activeElement).toBe(field("Your website"));
  screen.getByRole("checkbox", { name: yesWords.terms, description: welcomeWords.terms });
  screen.getByRole("textbox", {
    name: "Your WhatsApp number",
    description: welcomeWords.whatsapp,
  });

  // A tick takes its own error away, and the focus stays.
  fireEvent.click(box("I don't have one yet"));
  fireEvent.click(box(yesWords.terms));
  expect(alerts()).toEqual([welcomeWords.whatsapp]);
  press("Go on");
  expect(document.activeElement).toBe(field("Your WhatsApp number"));
  expect(server).not.toHaveBeenCalled();
});

test("the answers are sent, and then the owner waits", async () => {
  open("/app/welcome", <Welcome />);
  await screen.findByRole("heading", { level: 1 });
  type("Your website", "asha.example");
  type("Kind of business", "shop");
  fireEvent.click(box(yesWords.terms));
  fireEvent.click(box(yesWords.whatsapp));
  type("Your WhatsApp number", "98765 43210");
  account = waits;
  press("Go on");
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Saving…" }).disabled).toBe(true);
  const title = await screen.findByText("Your account is ready. Now it's our turn.");
  await waitFor(() => expect(document.activeElement).toBe(title));
  expect(sent()).toEqual([
    "POST",
    "/api/welcome",
    {
      website: "asha.example",
      kind: "shop",
      heardFrom: "",
      terms: termsVersion,
      newsByEmail: false,
      newsByWhatsapp: "98765 43210",
    },
  ]);
});

test("a box that is ticked and unticked again says no, and a website that is typed takes its tick away", async () => {
  open("/app/welcome", <Welcome />);
  await screen.findByRole("heading", { level: 1 });
  type("Your website", "asha.example");
  fireEvent.click(box("I don't have one yet"));
  expect(field("Your website").value).toBe("");
  fireEvent.click(box("I don't have one yet"));
  expect(field("Your website").value).toBe("asha.example"); // it came back
  fireEvent.click(box("I don't have one yet"));
  type("Your website", "a");
  expect(box("I don't have one yet").checked).toBe(false);
  fireEvent.click(box("I don't have one yet"));
  fireEvent.click(box(yesWords.whatsapp));
  type("Your WhatsApp number", "98765 43210");
  fireEvent.click(box(yesWords.whatsapp));
  fireEvent.click(box(yesWords.email));
  fireEvent.click(box(yesWords.terms));
  press("Go on");
  await waitFor(() => expect(server).toHaveBeenCalled());
  expect(sent()[2]).toMatchObject({ website: null, newsByEmail: true, newsByWhatsapp: null });
});

test("what the server refuses stands next to its field, and nothing typed is lost", async () => {
  open("/app/welcome", <Welcome />);
  await screen.findByRole("heading", { level: 1 });
  type("Your website", "asha.example");
  type("How did you hear of us?", "friend");
  fireEvent.click(box(yesWords.terms));
  const { newTerms } = welcomeWords;
  server.mockResolvedValueOnce(
    refuse({ code: "VALIDATION_FAILED", message: newTerms, fields: { terms: newTerms } }),
  );
  press("Go on");
  await waitFor(() => expect(alerts()).toEqual([newTerms]));
  await waitFor(() => expect(document.activeElement).toBe(box(yesWords.terms)));

  server.mockRejectedValueOnce(new TypeError("offline"));
  press("Go on");
  await waitFor(() =>
    expect(alerts()).toEqual(["That didn't work. Check your internet and try again."]),
  );
  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Go on" })),
  );

  const message = "Please try again tomorrow.";
  server.mockResolvedValueOnce(refuse({ code: "TOO_SOON", message }, 429));
  press("Go on");
  await waitFor(() => expect(alerts()).toEqual([message]));
  await waitFor(() => expect(accounts).toHaveBeenCalledTimes(4)); // it looked again each time
  expect(field("Your website").value).toBe("asha.example");
  expect(field("How did you hear of us?").value).toBe("friend");
  expect(box(yesWords.terms).checked).toBe(true);
});

test("an answer that got lost on the way back doesn't hold the owner up", async () => {
  open("/app/welcome", <Welcome />);
  await screen.findByRole("heading", { level: 1 });
  fireEvent.click(box("I don't have one yet"));
  fireEvent.click(box(yesWords.terms));
  server.mockRejectedValueOnce(new TypeError("offline"));
  account = settled;
  press("Go on");
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/app/setup"));
});

test("an owner with a bot is through with one tick, isn't asked for the website, and goes home", async () => {
  bots = [bot];
  open("/app/welcome", <Welcome />);
  const title = await screen.findByRole("heading", { level: 1 });
  expect(title.textContent).toBe("Welcome! Two quick questions");
  expect(screen.queryByLabelText("Your website")).toBeNull();
  fireEvent.click(box(yesWords.terms));
  account = settled;
  press("Go on");
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/app"));
  expect(sent()[2]).toEqual({
    kind: "",
    heardFrom: "",
    terms: termsVersion,
    newsByEmail: false,
    newsByWhatsapp: null,
  });
});

test("an error about a website that isn't asked still shows", async () => {
  bots = [bot];
  open("/app/welcome", <Welcome />);
  await screen.findByRole("heading", { level: 1 });
  fireEvent.click(box(yesWords.terms));
  const message = welcomeWords.website;
  server.mockResolvedValueOnce(
    refuse({ code: "VALIDATION_FAILED", message, fields: { website: message } }),
  );
  bots = []; // deleted in another tab
  press("Go on");
  await waitFor(() => expect(alerts()).toEqual([message]));
  expect(await screen.findByLabelText("Your website")).toBeDefined();
});

test.each([
  ["the database says no", { error: {} }],
  ["the answer makes no sense", { data: { deleted_at: null } }],
])("when %s, the owner can try again and isn't sent anywhere", async (_, answer) => {
  accounts.mockReturnValueOnce(answer);
  account = settled;
  bots = [bot];
  open("/app", <p>Inside</p>);
  expect((await screen.findByRole("alert")).textContent).toMatch(/^We couldn't load your account/);
  expect(router.replace).not.toHaveBeenCalled();
  press("Try again");
  expect(await screen.findByText("Inside")).toBeDefined();
});

test("an owner who is in finds the website filled in, and must still say that we may use it", async () => {
  account = { ...settled, welcome_answers: answered };
  open("/app/setup", <Setup />);
  expect((await screen.findByLabelText<HTMLInputElement>("Website address")).value).toBe(
    "asha.example",
  );
  expect(box(/^This is my website/).checked).toBe(false);
  press("Start learning");
  expect(alerts()[0]).toMatch(/^Please tick the box first/);
  expect(server).not.toHaveBeenCalled();
});

test.each([
  ["shop", "asha.example", "Your account is ready. Now it's our turn.", /You get an email when/],
  ["clinic", "asha.example", "We can't take clinics, schools and coaching centres yet.", /90 days/],
  ["school", null, "We can't take clinics, schools and coaching centres yet.", /write to you/],
  [null, null, "BellReply works on a website.", /^When you have one, type it here\.$/],
])("waiting with %s and the website %s: %s", async (kind, website, title, words) => {
  account = { ...waits, welcome_answers: { ...answered, kind, website } };
  bots = [];
  for (const at of ["/app", "/app/setup", "/app/plan", "/app/welcome"]) {
    const { unmount } = open(at, <p>Inside</p>);
    expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe(title);
    expect(screen.queryByText("Inside")).toBeNull();
    unmount();
  }
  open("/app", <p>Inside</p>);
  expect(await screen.findByText(words)).toBeDefined();
  expect(screen.getByRole("link", { name: "Settings" }).getAttribute("href")).toBe("/app/settings");
  expect(screen.getByRole("link", { name: "Help" }).getAttribute("href")).toBe("/help");
  expect(screen.getByRole("button", { name: "Sign out everywhere" })).toBeDefined();
  expect(router.replace).not.toHaveBeenCalled();
});

test("while waiting the answers can be changed, without the Terms and the news", async () => {
  account = waits;
  open("/app", <p>Inside</p>);
  await screen.findByRole("heading", { level: 1 });
  press("Change my answers");
  const title = screen.getByRole("heading", { level: 1 });
  expect(title.textContent).toBe("Change your answers");
  expect(document.activeElement).toBe(title);
  expect(screen.getAllByRole("checkbox")).toHaveLength(1);
  expect(field("Your website").value).toBe("asha.example");
  expect(field("Kind of business").value).toBe("shop");
  expect(field("How did you hear of us?").value).toBe("friend");
  press("Go back");
  expect(document.activeElement?.textContent).toMatch(/^Your account is ready/);

  press("Change my answers");
  type("Your website", " ");
  press("Save my answers");
  expect(alerts()).toEqual([welcomeWords.website]);
  type("Your website", "asha-crafts.example");
  type("Kind of business", "clinic");
  account = { ...waits, welcome_answers: { ...answered, kind: "clinic" } };
  press("Save my answers");
  expect(await screen.findByText(/^We can't take clinics/)).toBeDefined();
  expect(sent()).toEqual([
    "PUT",
    "/api/welcome",
    { website: "asha-crafts.example", kind: "clinic", heardFrom: "friend" },
  ]);
});

const inSettings = async () => {
  open(
    "/app/settings",
    <MenuLayout>
      <Settings />
    </MenuLayout>,
  );
  await screen.findByRole("heading", { name: "News and offers" });
};
const yes = (what: string, created_at: string, is_yes = true) => ({ what, is_yes, created_at });
// Half past eight in the evening in London: the 3rd in India.
const since = "2027-01-02T20:30:00+00:00";

test("Settings opens while waiting, without the plan, which isn't open yet", async () => {
  account = waits;
  await inSettings();
  expect(screen.getByRole("heading", { name: "Settings" })).toBeDefined();
  expect(screen.queryByRole("link", { name: "See your plan" })).toBeNull();
});

test("one tap takes a yes to email back, and one gives it", async () => {
  account = { ...settled, owner_yeses: [yes("terms", since), yes("email", since)] };
  await inSettings();
  expect(box(yesWords.email).checked).toBe(true);
  expect(box(yesWords.whatsapp).checked).toBe(false);
  expect(screen.getByText("You said yes on 3 January 2027.")).toBeDefined();

  server.mockResolvedValueOnce(Response.json({ since: null }));
  fireEvent.click(box(yesWords.email));
  expect(screen.getByText("Saving…")).toBeDefined();
  await waitFor(() => expect(screen.queryByText(/Saving|You said yes/)).toBeNull());
  expect(box(yesWords.email).checked).toBe(false);
  expect(sent()).toEqual(["POST", "/api/account/yes", { what: "email", on: false }]);

  server.mockResolvedValueOnce(Response.json({ since: "2027-02-10T10:00:00+00:00" }));
  fireEvent.click(box(yesWords.email));
  expect(await screen.findByText("You said yes on 10 February 2027.")).toBeDefined();
  expect(box(yesWords.email).checked).toBe(true);
});

test("a yes that isn't saved doesn't look saved", async () => {
  account = settled;
  await inSettings();
  const message = "Please try again tomorrow.";
  server.mockResolvedValueOnce(refuse({ code: "TOO_SOON", message }, 429));
  fireEvent.click(box(yesWords.email));
  await waitFor(() => expect(alerts()).toEqual([message]));
  expect(box(yesWords.email).checked).toBe(false);
});

test("WhatsApp asks for the number first, saves both at once, and a no deletes the number", async () => {
  account = settled;
  await inSettings();
  fireEvent.click(box(yesWords.whatsapp));
  fireEvent.click(box(yesWords.whatsapp)); // changed my mind
  expect(screen.queryByLabelText("Your WhatsApp number")).toBeNull();
  fireEvent.click(box(yesWords.whatsapp));
  press("Save number");
  expect(alerts()).toEqual([welcomeWords.whatsapp]);
  await waitFor(() => expect(document.activeElement).toBe(field("Your WhatsApp number")));
  expect(server).not.toHaveBeenCalled();

  type("Your WhatsApp number", "+91 98765 43210");
  server.mockResolvedValueOnce(Response.json({ since }));
  press("Save number");
  expect(
    await screen.findByText("You said yes on 3 January 2027. Your number for this: 98765 43210"),
  ).toBeDefined();
  expect(sent()[2]).toEqual({ what: "whatsapp", on: true, whatsapp: "+91 98765 43210" });
  expect(screen.queryByLabelText("Your WhatsApp number")).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(box(yesWords.whatsapp)));

  server.mockResolvedValueOnce(Response.json({ since: null }));
  fireEvent.click(box(yesWords.whatsapp));
  await waitFor(() => expect(box(yesWords.whatsapp).checked).toBe(false));
  await waitFor(() => expect(screen.queryByText(/98765/)).toBeNull());
  expect(sent(1)[2]).toEqual({ what: "whatsapp", on: false });
  expect(screen.queryByLabelText("Your WhatsApp number")).toBeNull();
});

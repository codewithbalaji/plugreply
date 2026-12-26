import { createHash } from "node:crypto";
import { AuthImplicitGrantRedirectError, AuthSessionMissingError } from "@supabase/supabase-js";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { FinishGoogle } from "../auth/callback/FinishGoogle";
import SignUp from "../signup/page";
import CheckEmail from "./check-email/page";
import Confirm from "./confirm/page";
import SignIn from "./page";
import ChoosePassword from "./password/page";

const router = { push: vi.fn(), replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const auth = {
  signInWithPassword: vi.fn(),
  signInWithOtp: vi.fn(),
  signInWithOAuth: vi.fn(),
  verifyOtp: vi.fn(),
  initialize: vi.fn(),
  getSession: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
};
const welcomeAnswers = vi.fn();
const hasPassword = vi.fn();
vi.mock("../../lib/supabase", () => ({
  supabase: () => ({
    auth,
    from: () => ({ select: () => ({ maybeSingle: welcomeAnswers }) }),
    rpc: hasPassword,
  }),
}));
let human: string | undefined; // what the next human check gives
let isBroken = false; // the check can't load
const checks = vi.fn();
vi.mock("../../components/HumanCheck", async () => {
  const { useEffect } = await import("react");
  return {
    HumanCheck: (props: {
      onToken: (token?: string) => void;
      onFailed: (failed: true) => void;
    }) => {
      const { onToken, onFailed } = props;
      useEffect(() => {
        checks();
        if (isBroken) onFailed(true);
        else onToken(human);
      }, [onToken, onFailed]);
      return null;
    },
  };
});

beforeEach(() => {
  human = "human";
  isBroken = false;
  sessionStorage.clear();
  location.hash = "";
  vi.clearAllMocks();
  welcomeAnswers.mockResolvedValue({ data: { account_id: "a" }, error: null });
  hasPassword.mockResolvedValue({ data: true, error: null });
});
afterEach(() => vi.useRealTimers());

const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
const askForLink = (email: string) => {
  fireEvent.change(screen.getByLabelText("Your email"), { target: { value: email } });
  fireEvent.click(button("Send me a sign-in link"));
};

test("a wrong email is explained and nothing is sent", async () => {
  render(<SignIn />);
  askForLink("priya");
  expect(await screen.findByText("Enter an email like name@business.in")).toBeDefined();
  expect(auth.signInWithOtp).not.toHaveBeenCalled();
});

test("a good email gets a link, and the address stays out of the web address", async () => {
  auth.signInWithOtp.mockResolvedValue({ error: null });
  render(<SignIn />);
  askForLink(" priya@example.com ");
  expect(button("Sending…").disabled).toBe(true);
  await waitFor(() => expect(router.push).toHaveBeenCalledWith("/signin/check-email"));
  expect(auth.signInWithOtp).toHaveBeenCalledWith({
    email: "priya@example.com",
    options: { captchaToken: "human" },
  });
  expect(sessionStorage.getItem("signin-email")).toBe("priya@example.com");
});

test.each([
  [{ status: 429 }, /wait a minute/],
  [{ status: 400, code: "captcha_failed" }, /safety check didn't work/],
  [{ status: 422, code: "signup_disabled" }, /by invitation for now, and this email isn't invited/],
  [{ status: 500 }, /couldn't send the email/],
])("when sending fails with %o the owner is told what to do", async (error, words) => {
  auth.signInWithOtp.mockResolvedValue({ error });
  render(<SignIn />);
  askForLink("priya@example.com");
  expect((await screen.findByRole("alert")).textContent).toMatch(words);
  expect(button("Send me a sign-in link").disabled).toBe(false);
});

test("nothing is sent before the human check is done", async () => {
  human = undefined;
  render(<SignIn />);
  askForLink("priya@example.com");
  expect((await screen.findByRole("alert")).textContent).toMatch(/tick it/);
  expect(auth.signInWithOtp).not.toHaveBeenCalled();
});

test.each([
  ["signing in", SignIn, "Send me a sign-in link"],
  ["signing up", SignUp, "Send me the link"],
])(
  "%s: when the check couldn't load, a tap loads it again and says what to do",
  async (_, Page, name) => {
    auth.signInWithOtp.mockResolvedValue({ error: null });
    isBroken = true;
    render(<Page />);
    expect(checks).toHaveBeenCalledTimes(1);
    isBroken = false;
    fireEvent.change(screen.getByLabelText("Your email"), { target: { value: "a@example.com" } });
    await act(async () => fireEvent.click(button(name)));
    expect(screen.getByRole("alert").textContent).toMatch(/Refresh the page/);
    expect(checks).toHaveBeenCalledTimes(2);
    expect(auth.signInWithOtp).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(button(name)));
    expect(auth.signInWithOtp).toHaveBeenCalledOnce();
  },
);

const signIn = (email: string, password: string) => {
  fireEvent.change(screen.getByLabelText("Your email"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: password } });
  fireEvent.click(button("Sign in"));
};
const wrong = { status: 400, code: "invalid_credentials" };

test("email and password sign in, and the password is sent as typed and kept nowhere", async () => {
  auth.signInWithPassword.mockResolvedValue({ error: null });
  render(<SignIn />);
  signIn(" priya@example.com ", " my secret ");
  expect(button("Signing in…").disabled).toBe(true);
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/app"));
  expect(auth.signInWithPassword).toHaveBeenCalledExactlyOnceWith({
    email: "priya@example.com",
    password: " my secret ",
    options: { captchaToken: "human" },
  });
  expect(sessionStorage.length).toBe(0);
  expect(auth.signInWithOtp).not.toHaveBeenCalled();
});

test("the browser itself can never put the email or password in the web address", () => {
  const { container } = render(<SignIn />);
  const form = container.querySelector("form") as HTMLFormElement;
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret" } });
  expect([...new FormData(form)]).toEqual([]);
  // Enter in a field presses the form's first submit button. It must be the one for the password.
  expect(form.querySelector("[type=submit]")).toBe(button("Sign in"));
});

test("a password manager can fill the fields without React noticing", async () => {
  auth.signInWithPassword.mockResolvedValue({ error: null });
  render(<SignIn />);
  (screen.getByLabelText("Your email") as HTMLInputElement).value = "priya@example.com";
  (screen.getByLabelText("Password") as HTMLInputElement).value = "secret";
  fireEvent.click(button("Sign in"));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/app"));
});

test("without a password it asks for one, and nothing is sent", async () => {
  render(<SignIn />);
  signIn("priya@example.com", "");
  expect((await screen.findByRole("alert")).textContent).toMatch(/Enter your password, or get/);
  expect(auth.signInWithPassword).not.toHaveBeenCalled();
});

test("no password is sent before the human check is done", async () => {
  human = undefined;
  render(<SignIn />);
  signIn("priya@example.com", "secret");
  expect((await screen.findByRole("alert")).textContent).toMatch(/tick it/);
  expect(auth.signInWithPassword).not.toHaveBeenCalled();
});

test.each([
  [wrong, /^The email or password is wrong\. Try again, or get a sign-in link below\.$/],
  [{ status: 400, code: "captcha_failed" }, /safety check didn't work/],
  [{ status: 429, code: "over_request_rate_limit" }, /Too many tries/],
  [{ status: 0 }, /couldn't sign you in/], // no internet
  [{ status: 422, code: "email_provider_disabled" }, /couldn't sign you in/],
])("when the password fails with %o the owner is told what to do", async (error, words) => {
  auth.signInWithPassword.mockResolvedValue({ error });
  render(<SignIn />);
  signIn("priya@example.com", "secret");
  expect((await screen.findByRole("alert")).textContent).toMatch(words);
  expect(button("Sign in").disabled).toBe(false);
  expect(router.replace).not.toHaveBeenCalled();
});

test("after a wrong password the next try has a new human check, and so has the link", async () => {
  auth.signInWithPassword.mockResolvedValue({ error: wrong });
  auth.signInWithOtp.mockResolvedValue({ error: null });
  render(<SignIn />);
  human = "second";
  await act(async () => signIn("priya@example.com", "secret"));
  expect(screen.getByRole("alert").textContent).toMatch(/password is wrong/);
  human = "third";
  await act(async () => fireEvent.click(button("Sign in")));
  await act(async () => fireEvent.click(button("Send me a sign-in link")));
  expect(router.push).toHaveBeenCalledWith("/signin/check-email");
  const used = [...auth.signInWithPassword.mock.calls, ...auth.signInWithOtp.mock.calls];
  expect(used.map(([sent]) => sent.options.captchaToken)).toEqual(["human", "second", "third"]);
});

test("Google opens, and a failure is explained", async () => {
  auth.signInWithOAuth.mockResolvedValue({ error: { status: 500 } });
  render(<SignIn />);
  fireEvent.click(button("Continue with Google"));
  expect(button("Opening Google…").disabled).toBe(true);
  expect((await screen.findByRole("alert")).textContent).toMatch(/couldn't open Google/);
  expect(auth.signInWithOAuth.mock.calls[0]?.[0].options.redirectTo).toBe(
    `${location.origin}/auth/callback`,
  );
});

test("the link can be sent again after 60 seconds", async () => {
  vi.useFakeTimers();
  auth.signInWithOtp.mockResolvedValue({ error: null });
  sessionStorage.setItem("signin-email", "priya@gmail.com");
  render(<CheckEmail />);
  expect(screen.getByText("priya@gmail.com")).toBeDefined();
  expect(screen.getByRole("link", { name: "Open Gmail" })).toBeDefined();
  expect(button("Send again in 60 sec").disabled).toBe(true);
  for (let second = 0; second < 60; second++) act(() => vi.advanceTimersByTime(1000));
  await act(async () => fireEvent.click(button("Send again")));
  expect(auth.signInWithOtp).toHaveBeenCalledOnce();
  expect(screen.getByRole("status").textContent).toBe("New link sent. Use the newest email.");
});

test("Send again also loads a check again that couldn't load", async () => {
  vi.useFakeTimers();
  auth.signInWithOtp.mockResolvedValue({ error: null });
  sessionStorage.setItem("signin-email", "a@example.com");
  isBroken = true;
  render(<CheckEmail />);
  for (let second = 0; second < 60; second++) act(() => vi.advanceTimersByTime(1000));
  isBroken = false;
  await act(async () => fireEvent.click(button("Send again")));
  expect(screen.getByRole("status").textContent).toMatch(/Refresh the page/);
  expect(auth.signInWithOtp).not.toHaveBeenCalled();
  await act(async () => fireEvent.click(button("Send again")));
  expect(auth.signInWithOtp).toHaveBeenCalledOnce();
});

test("the link in the email signs in only after the tap", async () => {
  auth.verifyOtp.mockResolvedValue({ error: null });
  location.hash = "token_hash=abc";
  render(<Confirm />);
  expect(auth.verifyOtp).not.toHaveBeenCalled();
  fireEvent.click(button("Sign in"));
  expect(button("Signing in…").disabled).toBe(true);
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/app"));
  expect(auth.verifyOtp).toHaveBeenCalledWith({ token_hash: "abc", type: "email" });
});

test.each([
  ["a new owner without a password", null, false, "/signin/password"],
  ["a new owner who has one", null, true, "/app"],
  ["an owner who said Not now before", { account_id: "a" }, false, "/app"],
])("after the link, %s goes on to the right screen", async (_, answers, has, screenAfter) => {
  auth.verifyOtp.mockResolvedValue({ error: null });
  welcomeAnswers.mockResolvedValue({ data: answers, error: null });
  hasPassword.mockResolvedValue({ data: has, error: null });
  location.hash = "token_hash=abc";
  render(<Confirm />);
  fireEvent.click(button("Sign in"));
  await waitFor(() => expect(router.replace).toHaveBeenCalledExactlyOnceWith(screenAfter));
});

test("when we can't find out who it is, the link still signs in", async () => {
  auth.verifyOtp.mockResolvedValue({ error: null });
  welcomeAnswers.mockResolvedValue({ data: null, error: { code: "500" } });
  hasPassword.mockResolvedValue({ data: null, error: { code: "500" } });
  location.hash = "token_hash=abc";
  render(<Confirm />);
  fireEvent.click(button("Sign in"));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/app"));
});

test("the link for a password goes to that screen, also for an owner who has one", async () => {
  auth.verifyOtp.mockResolvedValue({ error: null });
  location.hash = "token_hash=abc&to=password";
  render(<Confirm />);
  expect(auth.verifyOtp).not.toHaveBeenCalled();
  fireEvent.click(button("Choose a password"));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/signin/password"));
  expect(auth.verifyOtp).toHaveBeenCalledWith({ token_hash: "abc", type: "email" });
});

test.each(["token_hash=old", ""])("a used or broken link (%s) offers a new one", async (hash) => {
  auth.verifyOtp.mockResolvedValue({ error: { status: 403 } });
  location.hash = hash;
  render(<Confirm />);
  fireEvent.click(button("Sign in"));
  expect((await screen.findByRole("alert")).textContent).toBe(
    "This link didn't work. Please get a new one.",
  );
  expect(screen.getByRole("link", { name: "Get a new link" })).toBeDefined();
});

const words = () => (document.body.textContent ?? "").replace(/\s+/g, " ");

test("signing up asks for an email and nothing else, and says the same for every email", async () => {
  auth.signInWithOtp.mockResolvedValue({ error: null });
  const { unmount } = render(<SignUp />);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Make your account");
  expect(screen.getByText("Free. We let businesses in one after the other.")).toBeDefined();
  expect(screen.queryByLabelText(/password/i)).toBeNull();
  expect(screen.getByRole("link", { name: "Have an account? Sign in" })).toBeDefined();
  fireEvent.change(screen.getByLabelText("Your email"), { target: { value: "a@example.com" } });
  fireEvent.click(button("Send me the link"));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith("/signin/check-email"));
  expect(auth.signInWithOtp).toHaveBeenCalledExactlyOnceWith({
    email: "a@example.com",
    options: { captchaToken: "human" }, // no password, and nothing about who it is
  });
  unmount();
  render(<CheckEmail />);
  expect(words()).toContain("We've sent a link to a@example.com. Tap it to go on.");
  expect(screen.getByRole("link", { name: "Use a different email" }).getAttribute("href")).toBe(
    "/signup",
  );
});

test("while Supabase lets nobody in, signing up says so and how to ask", async () => {
  auth.signInWithOtp.mockResolvedValue({ error: { status: 422, code: "signup_disabled" } });
  render(<SignUp />);
  fireEvent.change(screen.getByLabelText("Your email"), { target: { value: "a@example.com" } });
  fireEvent.click(button("Send me the link"));
  expect((await screen.findByRole("alert")).textContent).toMatch(/by invitation for now/);
  expect(screen.getByRole("link", { name: "hello@bellreply.in" })).toBeDefined();
});

test("Forgot password? sends the link, and never says whether there is an account", async () => {
  // Without an account Supabase says that all is well. With one, a second try too soon is refused.
  const seen: string[] = [];
  for (const answer of [
    { error: null },
    { error: { status: 429, code: "over_email_send_rate_limit" } },
  ]) {
    auth.resetPasswordForEmail.mockResolvedValue(answer);
    router.push.mockClear();
    const page = render(<SignIn />);
    fireEvent.change(screen.getByLabelText("Your email"), { target: { value: "a@example.com" } });
    fireEvent.click(button("Forgot password?"));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/signin/check-email"));
    expect(auth.resetPasswordForEmail).toHaveBeenLastCalledWith("a@example.com", {
      captchaToken: "human",
      redirectTo: `${location.origin}/auth/callback?to=password`, // for Supabase's standard text
    });
    page.unmount();
    const next = render(<CheckEmail />);
    seen.push(words());
    next.unmount();
  }
  expect(seen[0]).toContain("If there is an account for a@example.com, we've sent a link there.");
  expect(seen[1]).toBe(seen[0]);
});

test("Forgot password? needs the email, and Send again sends the same kind of link", async () => {
  const page = render(<SignIn />);
  fireEvent.click(button("Forgot password?"));
  expect(await screen.findByText("Enter an email like name@business.in")).toBeDefined();
  expect(auth.resetPasswordForEmail).not.toHaveBeenCalled();
  page.unmount();
  vi.useFakeTimers();
  auth.resetPasswordForEmail.mockResolvedValue({ error: null });
  sessionStorage.setItem("signin-email", "a@example.com");
  sessionStorage.setItem("signin-link", "password");
  render(<CheckEmail />);
  for (let second = 0; second < 60; second++) act(() => vi.advanceTimersByTime(1000));
  await act(async () => fireEvent.click(button("Send again")));
  expect(auth.resetPasswordForEmail).toHaveBeenCalledOnce();
  expect(auth.signInWithOtp).not.toHaveBeenCalled();
});

describe("choosing a password", () => {
  const list = vi.fn();
  const good = "blue mango train";
  const scrambled = createHash("sha1").update(good).digest("hex").toUpperCase();
  const choose = async (password: string) => {
    fireEvent.change(await screen.findByLabelText("New password"), { target: { value: password } });
    fireEvent.click(button("Save password"));
  };
  beforeEach(() => {
    auth.getSession.mockResolvedValue({ data: { session: { user: { email: "a@example.com" } } } });
    auth.updateUser.mockResolvedValue({ error: null });
    list.mockReset().mockImplementation(async () => new Response(`${"0".repeat(35)}:3\r\n`));
    vi.stubGlobal("fetch", list);
  });
  afterEach(() => vi.unstubAllGlobals());

  test("a new owner goes on to the welcome page, and only 5 letters leave the browser", async () => {
    welcomeAnswers.mockResolvedValue({ data: null, error: null });
    render(<ChoosePassword />);
    await choose(good);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/app"));
    expect(auth.updateUser).toHaveBeenCalledExactlyOnceWith({ password: good });
    const [url, init] = list.mock.calls[0] ?? [];
    expect(url).toBe(`https://api.pwnedpasswords.com/range/${scrambled.slice(0, 5)}`);
    expect(JSON.stringify([list.mock.calls, init])).not.toContain(scrambled.slice(5));
    expect(init).toMatchObject({ headers: { "Add-Padding": "true" }, credentials: "omit" });
  });

  test("everybody else reads that it worked and that the other devices are signed out", async () => {
    render(<ChoosePassword />);
    await choose(good);
    expect((await screen.findByRole("status")).textContent).toBe(
      "Your password is saved. All your other devices are signed out within an hour.",
    );
    expect(screen.getByRole("link", { name: "Go to BellReply" }).getAttribute("href")).toBe("/app");
  });

  test("too short, or on the list of stolen ones: nothing is saved", async () => {
    render(<ChoosePassword />);
    await choose("short");
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Use at least 10 letters or numbers.",
    );
    expect(list).not.toHaveBeenCalled();
    list.mockImplementation(async () => new Response(`0:1\r\n${scrambled.slice(5)}:42\r\n1:9`));
    await choose(good);
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toMatch(/stolen from another website/),
    );
    expect(auth.updateUser).not.toHaveBeenCalled();
    expect(button("Save password").disabled).toBe(false);
  });

  test.each([
    ["is switched off", async () => new Response("", { status: 503 })],
    ["can't be reached", async () => Promise.reject(new TypeError("Failed to fetch"))],
    ["has it only to fill up", async () => new Response(`${scrambled.slice(5)}:0`)],
  ])("when the list %s, the password is saved", async (_, answer) => {
    list.mockImplementation(answer);
    render(<ChoosePassword />);
    await choose(good);
    expect(await screen.findByText(/Your password is saved/)).toBeDefined();
  });

  test.each([
    [{ status: 422, code: "same_password" }, /have this password already/],
    [{ status: 422, code: "weak_password" }, /too easy/],
    [{ status: 400, code: "reauthentication_needed" }, /Get a new link/],
    [new AuthSessionMissingError(), /Get a new link/],
    [{ status: 0 }, /couldn't save/],
  ])("when saving fails with %o the owner is told what to do", async (error, told) => {
    auth.updateUser.mockResolvedValue({ error });
    render(<ChoosePassword />);
    await choose(good);
    expect((await screen.findByRole("alert")).textContent).toMatch(told);
  });

  test("it can be shown, the browser never puts it in the web address, and Not now goes on", async () => {
    const { container } = render(<ChoosePassword />);
    const field = await screen.findByLabelText<HTMLInputElement>("New password");
    expect(field.type).toBe("password");
    fireEvent.click(button("Show password"));
    expect(field.type).toBe("text");
    fireEvent.change(field, { target: { value: good } });
    expect([...new FormData(container.querySelector("form") as HTMLFormElement)]).toEqual([]);
    const later = screen.getByRole("link", { name: "Not now, I'll use a link" });
    expect(later.getAttribute("href")).toBe("/app");
  });

  test("somebody who isn't signed in goes to the sign-in page", async () => {
    auth.getSession.mockResolvedValue({ data: { session: null } });
    render(<ChoosePassword />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/signin"));
    expect(screen.queryByLabelText("New password")).toBeNull();
  });
});

test("coming back from Google goes on to Home, or says it didn't finish", async () => {
  auth.initialize.mockResolvedValue({ error: null });
  auth.getSession.mockResolvedValue({ data: { session: {} } });
  const { unmount } = render(<FinishGoogle />);
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/app"));
  unmount();
  auth.initialize.mockResolvedValue({ error: { status: 400 } });
  auth.getSession.mockResolvedValue({ data: { session: null } });
  render(<FinishGoogle />);
  expect((await screen.findByRole("alert")).textContent).toMatch(/didn't finish/);
});

test("Supabase's standard link for a password goes on to that screen, or says how to go on", async () => {
  history.replaceState(null, "", "/auth/callback?to=password&code=abc");
  auth.initialize.mockResolvedValue({ error: null });
  auth.getSession.mockResolvedValue({ data: { session: {} } });
  const { unmount } = render(<FinishGoogle />);
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/signin/password"));
  unmount();
  auth.getSession.mockResolvedValue({ data: { session: null } }); // another device than the one that asked
  render(<FinishGoogle />);
  expect((await screen.findByRole("alert")).textContent).toMatch(/only on the phone or computer/);
  expect(screen.getByRole("link", { name: "Back to sign in" })).toBeDefined();
  history.replaceState(null, "", "/");
});

test("a Google account that isn't invited reads why, and how to ask for an invitation", async () => {
  auth.getSession.mockResolvedValue({ data: { session: null } });
  auth.initialize.mockResolvedValue({
    error: new AuthImplicitGrantRedirectError("Signups not allowed for this instance", {
      error: "access_denied",
      code: "signup_disabled",
    }),
  });
  render(<FinishGoogle />);
  expect((await screen.findByRole("alert")).textContent).toMatch(/this email isn't invited/);
  expect(screen.getByRole("link", { name: "hello@bellreply.in" })).toBeDefined();
  expect(screen.getByRole("link", { name: "Back to sign in" })).toBeDefined();
  expect(router.replace).not.toHaveBeenCalled();
});

test("Supabase's own library reads that refusal from the address where Google's sign-in ends", async () => {
  // As Supabase's sign-in server writes it (redirectErrors in supabase/auth).
  const refusal =
    "error=access_denied&error_code=signup_disabled&error_description=Signups+not+allowed+for+this+instance";
  history.replaceState(null, "", `/auth/callback?${refusal}#${refusal}&sb=`);
  const { createBrowserClient } = await import("@supabase/ssr");
  const real = createBrowserClient("http://127.0.0.1:54621", "sb_publishable_test", {
    isSingleton: false,
  });
  auth.initialize.mockImplementation(() => real.auth.initialize());
  auth.getSession.mockResolvedValue({ data: { session: null } });
  render(<FinishGoogle />);
  expect((await screen.findByRole("alert")).textContent).toMatch(/this email isn't invited/);
  history.replaceState(null, "", "/");
});

test("without the setting anybody can start, as on dev", async () => {
  const { default: Home } = await import("../page");
  render(<Home />);
  for (const link of screen.getAllByRole("link", { name: "Get a free account" })) {
    expect(link.getAttribute("href")).toBe("/signup");
  }
  expect(
    screen.getAllByText(/We email you when you can start\. It can take some days\./),
  ).toHaveLength(2);
  expect(screen.queryByText(/invitation/)).toBeNull();
});

test("the sign-in page has the privacy page and the terms", () => {
  render(<SignIn />);
  const place = (name: string) => screen.getByRole("link", { name }).getAttribute("href");
  expect([place("Privacy"), place("Terms")]).toEqual(["/privacy", "/terms"]);
});

describe("by invitation", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_BY_INVITATION", "yes");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  test("the sign-in page asks for the invited email, and offers no new account", async () => {
    const { default: Page } = await import("./page");
    render(<Page />);
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeDefined();
    expect(screen.getByText(/Use the email that we invited/)).toBeDefined();
    expect(screen.getByRole("link", { name: "hello@bellreply.in" })).toBeDefined();
    expect(screen.queryByText(/free|make an account/i)).toBeNull();
  });

  test("signing up has no form, and says how to ask", async () => {
    const { default: Page } = await import("../signup/page");
    render(<Page />);
    expect(screen.getByRole("heading", { name: "By invitation for now" })).toBeDefined();
    // Only the one for light and dark.
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((one) => one.hasAttribute("data-theme-switch"))).toEqual([true]);
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByRole("link", { name: "hello@bellreply.in" })).toBeDefined();
    expect(screen.getByRole("link", { name: "Have an account? Sign in" })).toBeDefined();
  });

  test("the front page says so, and how to ask", async () => {
    const { default: Home } = await import("../page");
    render(<Home />);
    expect(screen.getAllByText(/By invitation for now\./)).toHaveLength(2);
    const signIns = screen.getAllByRole("link", { name: "Sign in" }); // in the bar and in the phone's menu
    expect(signIns.map((link) => link.getAttribute("href"))).toEqual(["/signin", "/signin"]);
    expect(screen.getByRole("link", { name: "hello@bellreply.in" })).toBeDefined();
    for (const link of screen.getAllByRole("link", { name: "Ask for an invitation" })) {
      expect(link.getAttribute("href")).toBe("/signup"); // it says how to ask
    }
    expect(screen.queryByText(/we email you|free account/i)).toBeNull();
  });
});

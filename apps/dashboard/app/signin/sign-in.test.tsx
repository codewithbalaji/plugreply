import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { FinishGoogle } from "../auth/callback/FinishGoogle";
import CheckEmail from "./check-email/page";
import Confirm from "./confirm/page";
import SignIn from "./page";

const router = { push: vi.fn(), replace: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const auth = {
  signInWithOtp: vi.fn(),
  signInWithOAuth: vi.fn(),
  verifyOtp: vi.fn(),
  initialize: vi.fn(),
  getSession: vi.fn(),
};
vi.mock("../../lib/supabase", () => ({ supabase: () => ({ auth }) }));
let human = true;
vi.mock("../../components/HumanCheck", async () => {
  const { useEffect } = await import("react");
  return {
    HumanCheck: ({ onToken }: { onToken: (token?: string) => void }) => {
      useEffect(() => onToken(human ? "human" : undefined), [onToken]);
      return null;
    },
  };
});

beforeEach(() => {
  human = true;
  sessionStorage.clear();
  location.hash = "";
  vi.clearAllMocks();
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
  [{ status: 500 }, /couldn't send the email/],
])("when sending fails with %o the owner is told what to do", async (error, words) => {
  auth.signInWithOtp.mockResolvedValue({ error });
  render(<SignIn />);
  askForLink("priya@example.com");
  expect((await screen.findByRole("alert")).textContent).toMatch(words);
  expect(button("Send me a sign-in link").disabled).toBe(false);
});

test("nothing is sent before the human check is done", async () => {
  human = false;
  render(<SignIn />);
  askForLink("priya@example.com");
  expect((await screen.findByRole("alert")).textContent).toMatch(/tick it/);
  expect(auth.signInWithOtp).not.toHaveBeenCalled();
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

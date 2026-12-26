import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { OwnerGate } from "../../../../components/Owner";
import { answers, getSession, resetPasswordForEmail } from "../../../../test/fake-db";
import { Password } from "./Password";

const router = { replace: vi.fn() };
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/app/settings",
}));
vi.mock("../../../../lib/supabase", () => import("../../../../test/fake-db"));
let human: string | undefined;
let isBroken = false; // the check can't load
const checks = vi.fn();
vi.mock("../../../../components/HumanCheck", async () => {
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
  checks.mockClear();
  getSession.mockResolvedValue({ data: { session: { user: { email: "asha@example.com" } } } });
  answers.bots = () => ({ data: [] });
  answers.has_password = () => ({ data: true });
  resetPasswordForEmail.mockReset().mockResolvedValue({ error: null });
});
const open = () =>
  render(
    <OwnerGate>
      <Password />
    </OwnerGate>,
  );
async function press(name: string) {
  const button = await screen.findByRole("button", { name });
  await act(async () => {}); // the human check
  await act(async () => fireEvent.click(button));
}

test.each([
  [{ data: false }, "Set a password"],
  [{ data: true }, "Change password"],
  [{ data: null, error: { code: "500" } }, "Change password"],
])("with the answer %o the button is %s, and it sends a link", async (answer, name) => {
  answers.has_password = () => answer;
  open();
  await press(name);
  expect(resetPasswordForEmail).toHaveBeenCalledExactlyOnceWith("asha@example.com", {
    captchaToken: "human",
    redirectTo: `${location.origin}/auth/callback?to=password`,
  });
  screen.getByText(
    "We've sent a link to asha@example.com. Tap it to choose your password. It works once, for 1 hour.",
  );
  expect(screen.queryByRole("button")).toBeNull();
});

test("here a second try too soon is told, because it is the owner's own email", async () => {
  resetPasswordForEmail.mockResolvedValue({
    error: { status: 429, code: "over_email_send_rate_limit" },
  });
  open();
  await press("Change password");
  expect(screen.getByRole("alert").textContent).toMatch(/wait a minute/);
});

test("nothing is sent before the human check is done", async () => {
  human = undefined;
  open();
  await press("Change password");
  expect(screen.getByRole("alert").textContent).toMatch(/tick it/);
  expect(resetPasswordForEmail).not.toHaveBeenCalled();
});

test("when the check couldn't load, a tap loads it again and says what to do", async () => {
  isBroken = true;
  open();
  await screen.findByRole("button", { name: "Change password" });
  expect(checks).toHaveBeenCalledTimes(1);
  isBroken = false;
  await press("Change password");
  expect(screen.getByRole("alert").textContent).toMatch(/Refresh the page/);
  expect(checks).toHaveBeenCalledTimes(2);
  expect(resetPasswordForEmail).not.toHaveBeenCalled();
  await press("Change password");
  expect(resetPasswordForEmail).toHaveBeenCalledOnce();
});

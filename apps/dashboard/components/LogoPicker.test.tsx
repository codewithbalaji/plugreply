import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import { smallLogo } from "../lib/logo";
import { ask } from "../lib/send";
import { LogoPicker } from "./LogoPicker";

vi.mock("../lib/logo");
vi.mock("../lib/send");

const id = "0b0a3d0e-7a51-4b0e-9d4e-111111111111";
const logo = `/logo/${id}/${id}.png`;
const changed = vi.fn();
const sending = vi.fn();
function Form({ start = null }: { start?: string | null }) {
  const [logoUrl, setLogoUrl] = useState(start);
  const onChange = (url: string | null) => {
    changed(url);
    setLogoUrl(url);
  };
  const names = { storeName: "Kaveri Crafts", name: "Asha", color: "#0F766E" };
  return (
    <LogoPicker botId={id} logoUrl={logoUrl} {...names} onChange={onChange} onSending={sending} />
  );
}

beforeEach(() => {
  changed.mockReset();
  sending.mockReset();
  vi.mocked(smallLogo).mockReset().mockResolvedValue({ png: "AAAA" });
  vi.mocked(ask)
    .mockReset()
    .mockResolvedValue({ data: { logoUrl: logo } });
});
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const picture = () => document.querySelector("img");
const file = new File(["x"], "logo.png");
const pick = () =>
  act(async () => {
    const input = screen.getByLabelText<HTMLInputElement>("Choose a picture for your logo");
    fireEvent.change(input, { target: { files: [file] } });
  });

test("without a logo the first letters stand there, and nothing can be removed", () => {
  render(<Form />);
  screen.getByRole("group", { name: "Logo" });
  screen.getByText("KC");
  expect(picture()).toBeNull();
  expect(screen.queryByRole("button", { name: "Remove the logo" })).toBeNull();
});

test("the logo is seen once it is loaded; until then, or when it can't, the letters", () => {
  render(<Form start={logo} />);
  expect(picture()?.src).toBe(`https://chat.test${logo}`);
  expect(picture()?.className).toContain("invisible");
  fireEvent.load(picture() as HTMLImageElement);
  expect(picture()?.className).not.toContain("invisible");
});

test("a picked picture is made small and sent, and the form gets its path", async () => {
  let arrive = (_answer: { data: { logoUrl: string } }) => {};
  vi.mocked(ask).mockReturnValue(
    new Promise((done) => {
      arrive = done as typeof arrive;
    }) as never,
  );
  render(<Form />);
  button("Choose a picture").focus();
  await pick();
  expect(smallLogo).toHaveBeenCalledWith(file);
  expect(ask).toHaveBeenCalledWith("POST", "/api/uploads/logo", { botId: id, png: "AAAA" });
  expect(screen.getByRole("status").textContent).toBe("Sending your logo…");
  expect(button("Choose a picture").disabled).toBe(true);
  expect(changed).not.toHaveBeenCalled();
  expect(sending.mock.lastCall).toEqual([true]);

  button("Choose a picture").blur(); // a browser takes the focus from a button that is off
  await act(async () => arrive({ data: { logoUrl: logo } }));
  expect(changed.mock.calls).toEqual([[logo]]);
  expect(sending.mock.lastCall).toEqual([false]);
  expect(screen.getByRole("status").textContent).toBe("The preview shows your new logo.");
  expect(document.activeElement).toBe(button("Choose a picture"));
  button("Remove the logo");
});

test("Remove tells the form, sends nothing and keeps the keyboard in place", async () => {
  render(<Form start={logo} />);
  button("Remove the logo").focus();
  fireEvent.click(button("Remove the logo"));
  expect(changed.mock.calls).toEqual([[null]]);
  expect(picture()).toBeNull();
  expect(ask).not.toHaveBeenCalled();
  await waitFor(() => expect(document.activeElement).toBe(button("Choose a picture")));
});

test("a picture that can't be used: the words, no Try again, and the old logo stays", async () => {
  vi.mocked(smallLogo).mockResolvedValue({ error: "This picture is too big." });
  render(<Form start={logo} />);
  await pick();
  expect(screen.getByRole("alert").textContent).toBe("This picture is too big.");
  expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  expect(picture()?.src).toContain(logo);
  expect(ask).not.toHaveBeenCalled();
  expect(changed).not.toHaveBeenCalled();
  expect(sending.mock.lastCall).toEqual([false]);
});

test("without internet, Try again sends the same small picture", async () => {
  vi.mocked(ask).mockResolvedValueOnce({ error: "Check your internet and try again." });
  render(<Form />);
  await pick();
  expect(screen.getByRole("alert").textContent).toMatch(/Check your internet/);
  expect(sending.mock.lastCall).toEqual([false]);
  await act(async () => fireEvent.click(button("Try again")));
  expect(smallLogo).toHaveBeenCalledOnce();
  expect(vi.mocked(ask).mock.calls[1]).toEqual(vi.mocked(ask).mock.calls[0]);
  expect(changed.mock.calls).toEqual([[logo]]);
  expect(screen.queryByRole("alert")).toBeNull();
});

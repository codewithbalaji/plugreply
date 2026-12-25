import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { Badge } from "./badge";
import { Button } from "./button";
import { Checkbox } from "./checkbox";
import { EmptyState } from "./empty-state";
import { Modal } from "./modal";
import { Progress } from "./progress";
import { Radio } from "./radio";
import { Tabs } from "./tabs";
import { TextArea, TextInput } from "./text-input";

test("a button can be pressed, and never sends a form by accident", () => {
  const press = vi.fn();
  render(<Button onClick={press}>Add website</Button>);
  const button = screen.getByRole("button", { name: "Add website" });
  fireEvent.click(button);
  expect(press).toHaveBeenCalledOnce();
  expect(button.getAttribute("type")).toBe("button");
});

test("a field is found by its label and explains itself", () => {
  render(<TextInput label="Your email" hint="We send a link here." />);
  const field = screen.getByRole("textbox", {
    name: "Your email",
    description: "We send a link here.",
  });
  expect(field.getAttribute("aria-invalid")).toBeNull();
});

test("an error replaces the hint and is read out", () => {
  render(<TextInput label="Your email" hint="We send a link here." error="Enter an email." />);
  expect(screen.getByRole("alert").textContent).toBe("Enter an email.");
  const field = screen.getByRole("textbox", { name: "Your email", description: "Enter an email." });
  expect(field.getAttribute("aria-invalid")).toBe("true");
});

test("a field for longer text works the same way", () => {
  render(<TextArea label="Answer" hint="20 letters left" error="Type an answer." />);
  const field = screen.getByRole("textbox", { name: "Answer", description: "Type an answer." });
  expect(field.tagName).toBe("TEXTAREA");
  expect(field.getAttribute("aria-invalid")).toBe("true");
});

test("a box is ticked by its words too, and says what is wrong", () => {
  render(<Checkbox error="Please tick the box.">I agree</Checkbox>);
  const box = screen.getByRole("checkbox", {
    name: "I agree",
    description: "Please tick the box.",
  });
  expect(box.getAttribute("aria-invalid")).toBe("true");
  expect(screen.getByRole("alert").textContent).toBe("Please tick the box.");
  fireEvent.click(screen.getByText("I agree"));
  expect((box as HTMLInputElement).checked).toBe(true);
});

test("a choice is made by its words too", () => {
  const choose = vi.fn();
  render(
    <Radio name="tone" about="Polite" onChange={choose}>
      Formal
    </Radio>,
  );
  expect(screen.getByRole("radio", { name: /^Formal/ }).getAttribute("name")).toBe("tone");
  fireEvent.click(screen.getByText("Polite"));
  expect(choose).toHaveBeenCalledOnce();
});

test("a choice with a picture is one too: a tap on the picture counts", () => {
  const choose = vi.fn();
  render(
    <Radio
      name="design"
      about="Stands out."
      picture={<i data-testid="picture" />}
      onChange={choose}
    >
      Bold
    </Radio>,
  );
  expect(screen.getByRole("radio", { name: /^Bold/ }).getAttribute("name")).toBe("design");
  fireEvent.click(screen.getByTestId("picture"));
  expect(choose).toHaveBeenCalledOnce();
});

const tabs = ["Pages", "PDFs", "Answers"].map((name) => ({ id: name, name }));
function TabScreen() {
  const [open, setOpen] = useState("Pages");
  return (
    <Tabs label="What it knows" tabs={tabs} open={open} onOpen={setOpen}>
      This is {open}
    </Tabs>
  );
}
test("tabs open with a tap or the arrow keys, and say which part is open", () => {
  render(<TabScreen />);
  expect(screen.getByRole("tablist", { name: "What it knows" })).toBeDefined();
  const tab = (name: string) => screen.getByRole("tab", { name });
  const isOpen = (name: string) => {
    expect(screen.getByRole("tab", { selected: true })).toBe(tab(name));
    expect(screen.getByRole("tabpanel", { name }).textContent).toBe(`This is ${name}`);
    expect(screen.getAllByRole("tab").filter((t) => t.tabIndex === 0)).toEqual([tab(name)]);
  };
  isOpen("Pages");
  fireEvent.click(tab("PDFs"));
  isOpen("PDFs");
  for (const [key, name] of [
    ["ArrowRight", "Answers"],
    ["ArrowRight", "Pages"],
    ["ArrowLeft", "Answers"],
    ["Home", "Pages"],
    ["End", "Answers"],
    ["a", "Answers"],
  ] as const) {
    fireEvent.keyDown(screen.getByRole("tab", { selected: true }), { key });
    isOpen(name);
    if (key !== "a") expect(document.activeElement).toBe(tab(name));
  }
  for (const held of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }]) {
    // The browser's own keys, such as Back. True: nothing stopped them.
    expect(fireEvent.keyDown(tab("Answers"), { key: "ArrowLeft", ...held })).toBe(true);
    isOpen("Answers");
  }
});

test("an empty state says what will appear and what to do next", () => {
  render(
    <EmptyState icon={null} title="No chats yet" action={<Button>Add to website</Button>}>
      They show up here.
    </EmptyState>,
  );
  expect(screen.getByRole("heading", { name: "No chats yet" })).toBeDefined();
  expect(screen.getByRole("button", { name: "Add to website" })).toBeDefined();
});

test("a badge says its status in words, not only in colour", () => {
  render(<Badge tone="error">Couldn't read</Badge>);
  expect(screen.getByText("Couldn't read").className).toContain("text-error");
});

test("progress has a name, and no number while the end isn't known", () => {
  const { rerender } = render(<Progress label="Reading" />);
  const bar = screen.getByRole("progressbar", { name: "Reading" }) as HTMLProgressElement;
  expect(bar.hasAttribute("value")).toBe(false);
  rerender(<Progress label="Reading" value={34} max={50} />);
  expect([bar.value, bar.max]).toEqual([34, 50]);
});

test("a box asks its question over the page, and Escape or the safe choice closes it", () => {
  // jsdom doesn't have these two.
  const show = vi.fn(function (this: HTMLDialogElement) {
    this.open = true;
  });
  const shut = vi.fn();
  Object.assign(HTMLDialogElement.prototype, { showModal: show, close: shut });
  const close = vi.fn();
  const { unmount } = render(
    <Modal
      title="Remove this page?"
      onClose={close}
      actions={<Button onClick={close}>Keep it</Button>}
    >
      Your bot will forget it.
    </Modal>,
  );
  const box = screen.getByRole("dialog", { name: "Remove this page?" });
  expect(show).toHaveBeenCalledOnce();
  // Not the first button: on a phone a long box would open at its end.
  expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Remove this page?" }));
  const pressed = new Event("cancel", { cancelable: true });
  fireEvent(box, pressed);
  expect(pressed.defaultPrevented).toBe(true); // the screen takes the box away, not the browser
  expect(close).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole("button", { name: "Keep it" }));
  expect(close).toHaveBeenCalledTimes(2);
  fireEvent(box, new Event("close")); // the browser closed it by itself: the screen still decides
  expect(show).toHaveBeenCalledTimes(2);
  expect(close).toHaveBeenCalledTimes(3);
  unmount();
  expect(shut).toHaveBeenCalledOnce();

  render(
    <Modal title="Add an answer" onClose={close} actions={<Button>Save</Button>}>
      <TextInput label="Question" />
    </Modal>,
  );
  expect(document.activeElement).toBe(screen.getByLabelText("Question")); // something to type
});

function Asking() {
  const [asks, setAsks] = useState(false);
  const close = () => setAsks(false);
  return (
    <>
      <Button onClick={() => setAsks(true)}>Remove</Button>
      {asks && (
        <Modal
          title="Remove it?"
          onClose={close}
          actions={<Button onClick={close}>Keep it</Button>}
        >
          Your bot will forget it.
        </Modal>
      )}
    </>
  );
}

test("when a box goes away, the keyboard is back at the button that opened it", () => {
  // As browsers do it: close() gives the focus back only while the box is still on the page.
  let before: Element | null = null;
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      before = document.activeElement;
      this.open = true;
    },
    close(this: HTMLDialogElement) {
      this.open = false;
      if (this.isConnected && before instanceof HTMLElement) before.focus();
    },
  });
  render(<Asking />);
  const opener = screen.getByRole("button", { name: "Remove" });
  const closings = [
    () => fireEvent(screen.getByRole("dialog"), new Event("cancel", { cancelable: true })), // Escape
    () => fireEvent.click(screen.getByRole("button", { name: "Keep it" })),
  ];
  for (const closing of closings) {
    opener.focus();
    fireEvent.click(opener);
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Remove it?" }));
    closing();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  }
});

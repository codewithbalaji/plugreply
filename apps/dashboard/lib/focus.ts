import { useEffect, useRef } from "react";

/** Puts the focus on something that took the place of another screen, so that a screen reader reads it out. */
export function useFocus<Part extends HTMLElement>() {
  const part = useRef<Part>(null);
  useEffect(() => part.current?.focus(), []);
  return part;
}

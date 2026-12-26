import { Moon, Sun } from "lucide-react";

/** Light or dark. public/theme.js does the work, so it answers before React has loaded. Without scripts it isn't there. */
export const ThemeSwitch = () => (
  <button
    type="button"
    data-theme-switch
    className="hidden size-12 shrink-0 items-center justify-center rounded-md text-action-text outline-none hover:bg-brand-tint focus-visible:shadow-focus in-[[data-play]]:inline-flex"
  >
    <Moon aria-hidden className="dark:hidden" />
    <Sun aria-hidden className="hidden dark:block" />
    <span className="sr-only dark:hidden">Change to dark</span>
    <span className="sr-only hidden dark:block">Change to light</span>
  </button>
);

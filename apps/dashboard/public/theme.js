// Four things that can't wait until the app has loaded.

// After paying, Dodo puts the owner's email and more into the address. The plan's screen needs only these two.
if (location.pathname === "/app/plan" && location.search) {
  const all = new URLSearchParams(location.search);
  const kept = new URLSearchParams();
  for (const name of ["paid", "status"]) if (all.has(name)) kept.set(name, all.get(name));
  history.replaceState(null, "", `/app/plan${kept.size > 0 ? `?${kept}` : ""}`);
}

// Light or dark: what was chosen with our button for it, or else what the device says. Runs before the page
// paints, so it never flashes. A browser that keeps nothing (some private windows) follows the device.
const dark = matchMedia("(prefers-color-scheme: dark)");
const chosen = () => {
  try {
    return localStorage.getItem("theme");
  } catch {
    return null;
  }
};
const apply = () => {
  const theme = chosen();
  const known = theme === "dark" || theme === "light";
  document.documentElement.dataset.theme = known ? theme : dark.matches ? "dark" : "light";
};
apply();
dark.addEventListener("change", apply);
addEventListener("storage", apply); // chosen in another tab

// The button for it (components/ThemeSwitch.tsx).
document.addEventListener("click", ({ target }) => {
  if (!target.closest?.("[data-theme-switch]")) return;
  const html = document.documentElement;
  html.dataset.theme = html.dataset.theme === "dark" ? "light" : "dark";
  try {
    localStorage.setItem("theme", html.dataset.theme);
  } catch {
    // Then it lasts until the next page.
  }
});

// The motion on the first page may run (app/globals.css). Without this line everything simply stands there.
document.documentElement.dataset.play = "";

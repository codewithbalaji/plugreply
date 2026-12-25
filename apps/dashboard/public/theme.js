// Two things that can't wait until the app has loaded.

// After paying, Dodo puts the owner's email and more into the address. The plan's screen needs only these two.
if (location.pathname === "/app/plan" && location.search) {
  const all = new URLSearchParams(location.search);
  const kept = new URLSearchParams();
  for (const name of ["paid", "status"]) if (all.has(name)) kept.set(name, all.get(name));
  history.replaceState(null, "", `/app/plan${kept.size > 0 ? `?${kept}` : ""}`);
}

// Follows the device's light or dark setting. Runs before the page paints, so it never flashes.
const dark = matchMedia("(prefers-color-scheme: dark)");
const apply = () => {
  document.documentElement.dataset.theme = dark.matches ? "dark" : "light";
};
apply();
dark.addEventListener("change", apply);

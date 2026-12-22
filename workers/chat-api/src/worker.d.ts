// Tells `exports.default` in tests what this Worker exports.
declare namespace Cloudflare {
  interface GlobalProps {
    mainModule: typeof import("./index");
  }
}

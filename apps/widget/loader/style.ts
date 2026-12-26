// The values are in design/system/tokens.css.
const dark =
  "--pr-paper:#263241;--pr-ink:#f1f5f9;--pr-line:#44546a;--pr-strong:#7c8ba0;--pr-shadow:0 12px 32px rgba(0,0,0,.4)";

// --pr-bottom is data-bottom. On a low screen the window goes down again, so that at least 360 px of it stay.
// So do the button and its note, on a phone held sideways: both stay on the screen, whatever the number is.
export const style = `
:host{--pr-paper:#fff;--pr-ink:#0b1f1e;--pr-line:#d7e5e2;--pr-strong:#7a9592;--pr-shadow:0 12px 32px rgba(11,31,30,.18);--pr-edge:0 0 0 1px var(--pr-line),var(--pr-shadow);--pr-round:24px;--pr-bottom:20px}
:host([data-chat-theme=dark]){${dark}}
@media (prefers-color-scheme:dark){:host([data-chat-theme=auto]){${dark}}}
*{box-sizing:border-box}
button,p{--at:min(var(--pr-bottom),max(20px,100vh - 150px))}
button{position:fixed;bottom:calc(var(--at) + env(safe-area-inset-bottom,0px));display:flex;align-items:center;justify-content:center;min-width:60px;height:60px;margin:0;padding:0 16px;border:0;border-radius:30px;background:var(--back);color:var(--text);font:600 16px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 0 0 1px var(--pr-line),var(--pr-shadow);-webkit-tap-highlight-color:transparent}
button:focus-visible{outline:3px solid currentColor;outline-offset:-7px}
button[hidden]{display:none}
@media (prefers-reduced-motion:no-preference){button[aria-busy=true] svg{animation:wait .7s infinite alternate}}
@keyframes wait{to{opacity:.3}}
svg{width:28px;height:28px;fill:none;stroke:currentColor;stroke-width:2;stroke-linejoin:round}
span{margin-left:8px}
div{--low:min(var(--pr-bottom),max(20px,100vh - 380px));position:fixed;bottom:var(--low);width:376px;height:min(640px,100vh - 20px - var(--low));border-radius:var(--pr-round);overflow:hidden;box-shadow:var(--pr-edge);visibility:hidden}
div.open{visibility:visible}
div.full{top:0;bottom:auto;width:100%;height:100%;border-radius:0}
p{position:fixed;bottom:calc(var(--at) + 72px + env(safe-area-inset-bottom,0px));max-width:260px;margin:0;padding:12px 16px;border-radius:min(12px,var(--pr-round));background:var(--pr-paper);color:var(--pr-ink);font:16px/24px system-ui,sans-serif;box-shadow:var(--pr-edge)}
p:empty{display:none}
.right{right:20px}
.left{left:20px}
div.full{left:0;right:0}
:host([data-chat-design=clean]){--pr-round:16px}
:host([data-chat-design=clean]) button{padding:0 13px;border:3px solid var(--back);background:var(--pr-paper);color:var(--pr-ink);box-shadow:0 0 0 1px var(--pr-strong),var(--pr-shadow)}
:host([data-chat-design=friendly]){--pr-round:32px}
:host([data-chat-design=friendly]) button{padding:0 24px}
:host([data-chat-design=bold]){--pr-round:6px;--pr-edge:0 0 0 2px var(--pr-ink)}
:host([data-chat-design=bold]) button{padding:0 14px;border:2px solid var(--pr-ink);border-radius:var(--pr-round)}
iframe{display:block;width:100%;height:100%;border:0}
@media print{button,div,p{display:none}}
`;

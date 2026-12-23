export const style = `
*{box-sizing:border-box}
button{position:fixed;bottom:calc(20px + env(safe-area-inset-bottom,0px));display:flex;align-items:center;justify-content:center;gap:8px;min-width:60px;height:60px;margin:0;padding:0 16px;border:0;border-radius:30px;background:var(--back);color:var(--text);font:600 16px/1 system-ui,sans-serif;cursor:pointer;box-shadow:0 0 0 1px rgba(11,31,30,.12),0 12px 32px rgba(11,31,30,.18);-webkit-tap-highlight-color:transparent}
button:focus-visible{outline:3px solid var(--text);outline-offset:-7px}
button[hidden]{display:none}
button[aria-busy=true] svg{animation:wait .7s infinite alternate}
@keyframes wait{to{opacity:.3}}
svg{width:28px;height:28px;fill:none;stroke:currentColor;stroke-width:2;stroke-linejoin:round}
div{position:fixed;bottom:20px;width:376px;height:min(640px,calc(100vh - 40px));border-radius:24px;overflow:hidden;box-shadow:0 12px 32px rgba(11,31,30,.18);visibility:hidden}
div.open{visibility:visible}
div.full{top:0;bottom:auto;width:100%;height:100%;border-radius:0}
p{position:fixed;bottom:calc(92px + env(safe-area-inset-bottom,0px));max-width:260px;margin:0;padding:12px 16px;border-radius:12px;background:#fff;color:#0b1f1e;font:16px/24px system-ui,sans-serif;box-shadow:0 0 0 1px rgba(11,31,30,.12),0 12px 32px rgba(11,31,30,.18)}
p:empty{display:none}
.right{right:20px}
.left{left:20px}
div.full{left:0;right:0}
iframe{display:block;width:100%;height:100%;border:0}
@media print{button,div,p{display:none}}
`;

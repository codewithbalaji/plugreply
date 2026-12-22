import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";

const file = (name) => readFileSync(new URL(name, import.meta.url));

// Built once: the request path is only ever a key, never part of a file name.
const files = new Map([
  ["/robots.txt", ["text/plain", file("robots.txt")]],
  ["/sitemap.xml", ["application/xml", file("sitemap.xml")]],
]);
for (const name of readdirSync(new URL("pages/", import.meta.url))) {
  const path = name === "index.html" ? "/" : `/${name.slice(0, -5).replaceAll("__", "/")}`;
  files.set(path, ["text/html", file(`pages/${name}`)]);
}

createServer((req, res) => {
  const [type, body] = files.get(req.url.split("?")[0]) ?? ["text/plain", "Not found"];
  res.writeHead(body === "Not found" ? 404 : 200, { "content-type": `${type}; charset=utf-8` });
  res.end(body);
}).listen(Number(process.env.PORT) || 8799, "127.0.0.1");

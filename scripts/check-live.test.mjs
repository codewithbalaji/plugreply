import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { afterEach, expect, test } from "vitest";

const servers = [];
afterEach(() => {
  for (const server of servers.splice(0)) server.close();
});

/** A website on this computer. Gives back its address. */
async function site(answer) {
  const server = createServer(answer);
  servers.push(server);
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  return `http://127.0.0.1:${server.address().port}`;
}
const dashboard = (version) => site((_, out) => out.end(`<meta name="v" content="${version}">`));
const chat = (version) => site((_, out) => out.end(`{"ok":true,"version":"${version}"}`));
const leadsTo = (url) =>
  site(({ url: path }, out) => out.writeHead(302, { Location: url + path }).end());

/** Does the deploy count as live? */
const live = (dashboards, chats) =>
  new Promise((done) => {
    const env = { ...process.env, LIMIT: "1", WAIT: "1" };
    const script = new URL("check-live.sh", import.meta.url).pathname;
    execFile("sh", [script, "new", dashboards, chats], { env }, (error) => done(!error));
  });

test("an address that leads to the main one counts, when the new version is there", async () => {
  const main = await dashboard("new");
  expect(await live(`${main} ${await leadsTo(main)}`, await chat("new"))).toBe(true);
});

test("a wrong version is noticed, also behind an address that leads to it", async () => {
  const [good, old] = [await dashboard("new"), await dashboard("old")];
  expect(await live(old, await chat("new"))).toBe(false);
  expect(await live(`${good} ${await leadsTo(old)}`, await chat("new"))).toBe(false);
  expect(await live(good, `${await chat("new")} ${await chat("old")}`)).toBe(false);
});

test("an address that leads to itself, or a chat that leads away, is not live", async () => {
  const main = await dashboard("new");
  const round = await site((_, out) => out.writeHead(302, { Location: "/" }).end());
  expect(await live(`${main} ${round}`, await chat("new"))).toBe(false);
  expect(await live(main, await leadsTo(await chat("new")))).toBe(false);
});

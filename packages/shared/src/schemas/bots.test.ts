import { expect, test } from "vitest";
import { createBotRequest, learnRequest } from "./bots";

const free =
  "PlugReply doesn't work with free Google Sites or Wix addresses yet. You need a web address of your own, like yourbusiness.in.";

test.each([
  "sites.google.com",
  " https://Sites.Google.com/view/priya-sarees ",
  "www.sites.google.com/view/priya",
  "priya.wixsite.com",
  "HTTP://WWW.Priya.WixSite.com/sarees?x=1",
])("%s can't work, in setup and in Change the address", (website) => {
  for (const schema of [createBotRequest, learnRequest]) {
    expect(schema.safeParse({ website }).error?.issues[0]?.message).toBe(free);
  }
});

test.each([
  ["priya.blogspot.com", "priya.blogspot.com"],
  ["https://priya.zohosites.in/shop", "priya.zohosites.in"],
  ["priya.netlify.app", "priya.netlify.app"],
  ["mywixsite.com", "mywixsite.com"],
  ["priyasites.google.com.in", "priyasites.google.com.in"],
])("%s has a name of its own", (website, host) => {
  expect(createBotRequest.parse({ website })).toEqual({ website: host });
});

test("something that isn't a website keeps its own words", () => {
  const { error } = createBotRequest.safeParse({ website: "my shop" });
  expect(error?.issues[0]?.message).toBe("Enter a website like yourbusiness.in");
  expect(learnRequest.parse({})).toEqual({});
});

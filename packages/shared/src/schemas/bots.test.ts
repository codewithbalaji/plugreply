import { expect, test } from "vitest";
import { noButton } from "../website";
import { createBotRequest, learnRequest } from "./bots";

test.each([
  ["sites.google.com", "google_site"],
  [" https://Sites.Google.com/view/priya-sarees ", "google_site"],
  ["www.sites.google.com/view/priya", "google_site"],
  ["priya.wixsite.com", "free_wix"],
  ["HTTP://WWW.Priya.WixSite.com/sarees?x=1", "free_wix"],
  ["priya.wixstudio.io/sarees", "free_wix"],
  ["priya.wixstudio.com", "free_wix"],
] as const)("%s can't have our button, in setup and in Change the address", (website, place) => {
  for (const schema of [createBotRequest, learnRequest]) {
    expect(schema.safeParse({ website }).error?.issues[0]?.message).toBe(noButton[place]);
  }
});

test.each([
  ["priya.blogspot.com", "priya.blogspot.com"],
  ["https://priya.zohosites.in/shop", "priya.zohosites.in"],
  ["priya.netlify.app", "priya.netlify.app"],
  ["mywixsite.com", "mywixsite.com"],
  ["priyasites.google.com.in", "priyasites.google.com.in"],
  ["sites.google.com.example.in", "sites.google.com.example.in"],
])("%s has a name of its own", (website, host) => {
  expect(createBotRequest.parse({ website })).toEqual({ website: host });
});

test("something that isn't a website keeps its own words", () => {
  const { error } = createBotRequest.safeParse({ website: "my shop" });
  expect(error?.issues[0]?.message).toBe("Enter a website like yourbusiness.in");
  expect(learnRequest.parse({})).toEqual({});
});

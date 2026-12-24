import { expect, test } from "vitest";
import { firstLetters } from "./letters";

test.each([
  ["Priya's Sarees", "PS"],
  ["priyasarees.in", "P"],
  ["  kaveri   crafts and more ", "KC"],
  ["Sri & Sons (Madurai)", "SS"],
  ["“Asha” Boutique", "AB"],
  ["99 Pancakes", "9P"],
  ["24x7", "2"],
  ["E\u0301clair cafe", "ÉC"], // É typed as two
  ["𝐁old Shop", "𝐁S"], // two halves in JavaScript
  ["🌸 Lotus Spa", "LS"],
  // Whole letters with their signs. One with signs stands alone.
  ["कमल भवन", "कभ"],
  ["कृष्णा मिठाई", "कृ"],
  ["श्री गणेश स्टोर", "श्री"],
  ["क्षमा", "क्ष"],
  ["स्त्री", "स्त्री"],
  ["हिंदी Books", "हिं"],
  ["கடை", "க"],
  ["கமல பவன்", "கப"],
  ["கோமளா மொபைல்ஸ்", "கோ"],
  ["ஸ்ரீ லக்ஷ்மி", "ஸ்ரீ"],
  ["ஸ்டார் மெடிக்கல்", "ஸ்"], // in Tamil this is a letter by itself
  ["க்ஷேமா", "க்ஷே"],
  ["శ్రీ సాయి", "శ్రీ"],
  ["ಶ್ರೀ", "ಶ್ರೀ"],
  // Only pictures: one whole picture.
  ["🌸🌸", "🌸"],
  ["👩🏽‍🍳", "👩🏽‍🍳"],
  ["❤️", "❤️"],
  ["🇮🇳", "🇮🇳"],
  ["1️⃣ Stop", "1️⃣"],
  // Nothing to show
  ["", ""],
  ["*** !!!", ""],
  ["\u200B", ""],
])("%s has %s in the round mark", (name, letters) => {
  expect(firstLetters(name)).toBe(letters);
});

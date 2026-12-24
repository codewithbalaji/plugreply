import { expect, test } from "vitest";
import { saysUnknown } from "./says-unknown";

test.each([
  "I'm sorry, I don't have information about that.",
  "I’m sorry, but I don’t have that information.",
  "Sorry, I don't know.",
  "I don't have any information on gold sarees.",
  "Unfortunately, we do not have details about that right now.",
  "I'm not sure about that.",
  "I am not sure if we deliver to Nepal.",
  "There is no information about parking.",
  "That information is not available here.",
  "I couldn't find any information about this!",
  "**I don't know that.**",
  "माफ़ कीजिए, मेरे पास इसके बारे में जानकारी नहीं है।",
  "क्षमा करें, मुझे इसके बारे में पता नहीं है।",
  "मुझे इसकी जानकारी नहीं है।",
  "Maaf kijiye, mujhe iske baare mein pata nahi hai.",
  "Sorry, mere paas iski jankari nahi hai.",
  "Iske bare mein information available nahi hai.",
  "மன்னிக்கவும், அதைப் பற்றிய தகவல் என்னிடம் இல்லை.",
  "எனக்கு அதைப் பற்றி தெரியாது.",
  "மன்னிக்கவும், அது பற்றிய தகவல் இல்லை.",
  "Mannikkavum, adhai patri enakku theriyathu.",
  "Sorry, adha pathi information illai.",
])("says only that it doesn't know: %s", (sentence) => {
  expect(saysUnknown(sentence)).toBe(true);
});

test.each([
  "I don't have the exact price, but delivery takes 3 days.",
  "I don't have information about that, but you can visit our shop.",
  "I don't have information about that but delivery is free.",
  "I don't have details for sarees above ₹5,000.",
  "We don't have red sarees.",
  "We don't have this in stock right now.",
  "Sorry, we don't deliver to Nepal.",
  "Sorry, we are closed on Sundays.",
  "We do not know any shop with a wider choice, says the owner.",
  "No, we don't.",
  "You don't have to give us any information.",
  "We don't share your information.",
  "Please send us the details, and we call you.",
  "नहीं, हम रविवार को बंद हैं।",
  "हमारे पास लाल साड़ी नहीं है।",
  "मुझे कीमत की जानकारी नहीं है, लेकिन डिलीवरी मुफ़्त है।",
  "हम रविवार को डिलीवरी नहीं करते।",
  "Hamare paas red saree nahi hai.",
  "Hum aapki information kisi ko nahi dete.",
  "Hamare paas exchange nahi hai.",
  "ஞாயிற்றுக்கிழமை கடை இல்லை.",
  "எங்களிடம் சிவப்பு புடவை இல்லை.",
  "எனக்கு விலை தெரியாது, ஆனால் டெலிவரி இலவசம்.",
  "Enga kitta red saree illai.",
  "NO_ANSWER",
])("is an answer, or something else: %s", (sentence) => {
  expect(saysUnknown(sentence)).toBe(false);
});

test("a long line is read quickly", () => {
  const start = performance.now();
  for (const word of ["mujhe ", "தகவல் ", "i don't know that ", "के बारे में "]) {
    saysUnknown(word.repeat(200).slice(0, 160));
  }
  expect(performance.now() - start).toBeLessThan(200);
});

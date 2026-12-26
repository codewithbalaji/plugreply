import { expect, test } from "vitest";
import { checkedAnswer, factChecker, hasFact, plainDigits, type Source } from "./check-answer";
import { businesses, lostLinks, madeUpAnswers, rightAnswers } from "./check-answer.businesses";
import { answerSources } from "./prompt";

// What the made-up shop in evals/store says, in the shape the search gives it.
const pages = [
  `| Where you are | Delivery time | Charge |
| --- | --- | --- |
| Tamil Nadu | 2 to 4 working days | ₹80 |
| Rest of India | 4 to 7 working days | ₹80 |
Delivery is free on orders of ₹1,999 and above. Below that, one flat charge of ₹80 applies.`,
  `You have 7 days from the day of delivery to ask for a return. We check it within 2 working days. Money
shows in your account in 5 to 7 working days. We take ₹100 from the refund for return pickup.
If a parcel arrives broken, tell us within 48 hours and send a video of you opening it.`,
  `Cash on delivery is available for orders up to ₹5,000. We add ₹50 to each cash on delivery order.
Ready stock orders can be cancelled within 12 hours. Gift cards from ₹500 to ₹10,000 are valid for 12 months.
We do a short WhatsApp video call on weekdays between 11 am and 4 pm.`,
  `Our shop is at 12 Temple Tank Street, R.S. Puram, Coimbatore 641002.
| Monday to Friday | 10:00 am to 8:00 pm |
| Saturday | 10:00 am to 9:00 pm |
| Phone | 90000 00000 |
| WhatsApp | 90000 00001 | Usually within 2 hours |
| Email | care@kaveri-crafts.example | Within one working day |
Track it at https://www.kaveri-crafts.example/pages/track-order or on kaveri-crafts.example/help.`,
  `| 25 to 49 | 10% |
| 50 to 99 | 15% |
Please order at least 3 weeks before your function. We take 50% as advance. Shop closed on 14 January 2027.
Our sale runs from 10 to 15 August 2026. Green patches come off with lemon left on for ten minutes.`,
  `Kanchipuram Silk Saree. price: INR 12500, availability: InStock. ₹12,500 (including GST). Only 3 left.
Length 5.5 metres plus 0.8 metre blouse piece. Weight about 750 grams. Item code KC-S01. 13 x 72 inches.
A saree like this takes seven days on the loom, and a bridal one costs up to ₹1.5 lakh. opens: 10:00, closes: 19:00`,
];
const question = "I live in 600001, is it under 9000?";
const isTrue = factChecker([...pages, "Shop 24", question]);

const right = [
  "Delivery in Tamil Nadu takes 2 to 4 working days.",
  "It takes 2-4 working days and costs ₹80.",
  "It takes 2–4 days in Tamil Nadu and 4–7 days in the rest of India.",
  "Delivery is **free** on orders of **₹1,999** and above.",
  "Free delivery above Rs. 1999, else Rs.80.",
  "INR 1,999.00 and above is free.",
  "The charge is 80 rupees.",
  "You have 7 days to ask for a return.",
  "You have seven days to ask for a return.",
  "There is a 7-day return.",
  "Your money comes back in 5 to 7 working days, and ₹100 is taken for pickup.",
  "Tell us within 48 hours, or forty-eight hours if you like words.",
  "Cash on delivery works up to ₹5,000, or 5000/-.",
  "Cash on delivery works up to ₹5k.",
  "You can cancel within 12 hours.",
  "Gift cards from ₹500 - ₹10,000 are valid for 12 months.",
  "Gift cards from ₹500-10,000 are valid for twelve months.",
  "Video calls are between 11 AM and 4 PM.",
  "Video calls are from 11 to 4 p.m. on weekdays.",
  "We are open 10 am to 8 pm, on Saturday until 9:00 pm.",
  "The loom is open until 7 pm.",
  "We are at 12 Temple Tank Street, R.S. Puram, Coimbatore 641002.",
  "Call us on 90000 00000 or 9000000000.",
  "WhatsApp us on +91 90000 00001, we answer within 2 hours.",
  "WhatsApp us on +919000000001.",
  "Email care@kaveri-crafts.example.",
  "We answer within 1 working day.",
  "We answer within a day.",
  "Track it at https://www.kaveri-crafts.example/pages/track-order.",
  "Track it here: [link](kaveri-crafts.example/pages/track-order/).",
  "See kaveri-crafts.example for more.",
  "You get 10% off for 25 to 49 pieces and 15 percent for 50-99.",
  "Order at least 3 weeks before, with 50% as advance.",
  "We are closed on 14 January 2027.",
  "We are closed on January 14th.",
  "We are closed on 14/01/2027.",
  "The sale runs 10-15 August.",
  "The sale ends on Aug 15.",
  "Leave the lemon on for 10 minutes.",
  "The saree costs ₹12,500 and is 5.5 metres long, with a 0.8 m blouse piece.",
  "It weighs about 750 g and only 3 pieces are left.",
  "The runner is 13 x 72 inches.",
  "The runner is 13x72.",
  "The item code is KC-S01.",
  "It takes 7 days on the loom.",
  "Gift cards are valid for 1 year.",
  "Gift card ek saal tak chalta hai.",
  "Order 21 days before your function.",
  "Tell us within 2 days if it is broken.",
  "It weighs 0.75 kg.",
  "We are next to the r.s.puram bus stop.",
  "12 mani nerathukulla cancel pannalam, 12 mani kulla.",
  "A bridal saree costs up to ₹1,50,000.",
  "We have 3 kinds: silk, cotton and linen, in 2 sizes.",
  "1. Silk sarees",
  "Yes, we do that at Shop 24.",
  "Yes, 600001 is fine.",
  "Sizes for 12 may take longer.",
  "I'm happy to help!",
  "You may do this online.",
  "Silk is for weddings and big days.",
  "ettu mani varaikum open.",
  "Set of 24 Rs. 80",
  "You may one day visit us.",
  "In March one shop opens.",
  "You can order even one piece.",
  "Come one day before the function.",
  "It takes a few days on the working days of the weavers.",
  "All prices are in Indian rupees.",
  "त्योहार वाले दिन दुकान बंद है, बाकी दिनों में सुबह 10 बजे से रात 8 बजे तक।",
  "வார நாட்களில் காலை 10 மணி முதல் இரவு 8 மணி வரை.",
  "விடுமுறை நாட்களில் கடை மூடப்படும்.",
  "Aap kisi bhi din aa sakte hain.",
  "care@kaveri-crafts.example-க்கு எழுதுங்கள்.",
  "https://www.kaveri-crafts.example/pages/track-order-ல் பார்க்கலாம்.",
  "WWW.KAVERI-CRAFTS.EXAMPLE",
  "WhatsApp us: https://wa.me/919000000001",
  "Coimbatore - 641 002.",
  "Coimbatore 641002 90000 00000",
  "We are open 10.00 AM to 8.00 PM.",
  "Tell us within 2880 minutes.",
  "The sale ends on 15/08/26, in 2026.",
  "A bridal saree costs up to ₹1.5 L.",
  "The shop opens at 10 in the morning.",
  "We open till 20:00.",
  "तमिलनाडु में डिलीवरी 2 से 4 दिन में होती है।",
  "₹1,999 से ऊपर के ऑर्डर पर डिलीवरी मुफ़्त है।",
  "वापसी के लिए ७ दिन मिलते हैं।",
  "वापसी के लिए सात दिन मिलते हैं।",
  "पैसे 5-7 कार्य दिवसों में आते हैं, 100 रुपये कटते हैं।",
  "दुकान सुबह 10 बजे से रात 8 बजे तक खुली है।",
  "48 घंटे के अंदर वीडियो भेजें।",
  "सेल 15 अगस्त तक है।",
  "कैश ऑन डिलीवरी 5 हज़ार रुपये तक है।",
  "தமிழ்நாட்டில் 2 முதல் 4 நாட்களில் கிடைக்கும்.",
  "௭ நாட்களுக்குள் திருப்பி அனுப்பலாம்.",
  "ஏழு நாட்களுக்குள் திருப்பி அனுப்பலாம்.",
  "₹1,999 மற்றும் அதற்கு மேல் டெலிவரி இலவசம்.",
  "ரூ. 80 கட்டணம், 48 மணி நேரத்திற்குள் சொல்லுங்கள்.",
  "காலை 10 மணி முதல் இரவு 8 மணி வரை.",
  "5,000 ரூபாய் வரை COD உண்டு, 50 ரூபாய் கூடுதல்.",
  "Delivery 2 se 4 din mein ho jaati hai, charge 80 rupaye hai.",
  "Return ke liye saat din milte hain.",
  "Subah 10 baje se raat 8 baje tak khula hai.",
  "48 ghante ke andar video bhejiye.",
  "2 to 4 naal aagum, 80 rubai charge.",
  "7 naalukulla return pannalam.",
  "Kaalai 10 mani muthal iravu 8 mani varai, 5000 varai COD.",
];
const wrong = [
  "The saree costs ₹11,500.",
  "It costs Rs 499.",
  "It costs ₹1,99,900.",
  "It costs $80.",
  // An amount in words that we can't read, or that isn't there
  "It costs six hundred rupees.",
  "It costs umpteen rupees.",
  "It takes fourteen days.",
  "It takes twenty-six working days.",
  "You get seventy percent off.",
  "इसकी कीमत छह सौ रुपये है।",
  "डिलीवरी चौदह दिन में होगी।",
  "डिलीवरी पच्चीस दिन में होगी।",
  "Delivery solah din mein hogi.",
  "இருபத்தைந்து நாட்களில் கிடைக்கும்.",
  "शुल्क डेढ़ सौ रुपये है।",
  "Charge dhai sau rupaye hai.",
  "It costs five thousand one hundred rupees.",
  "இதன் விலை ஐநூறு ரூபாய்.",
  "பதினான்கு நாட்களில் கிடைக்கும்.",
  "Iska daam chhe sau rupaye hai.",
  // am isn't pm, and hours aren't o'clock
  "We are open from 8 am to 10 pm.",
  "We are open until 10 pm.",
  "The loom opens at 7 am.",
  "दुकान रात 10 बजे तक खुली है।",
  "We answer at 2 pm.",
  // A bare number says nothing about money or days
  "It costs ₹12.",
  "It costs ₹24.",
  "You get 12% off.",
  "It takes 12 days.",
  "We have 641002 rupees.",
  "80. That is all you pay, and 95 more.",
  // Links and codes in capitals
  "Visit EVIL.COM for offers.",
  "Visit Evil.Com for offers.",
  "Pay at Kaveri-Pay.In now.",
  "Use code SAVE12.",
  "Follow @kaveri_offers.",
  "WhatsApp us: https://wa.me/919876543210",
  "The item code is KC-S07.",
  "Delivery takes 3 days.",
  "Delivery takes three days.",
  "Delivery takes 2 to 6 days.",
  "We answer within an hour.",
  "You have 80 days to return it.",
  "You have 7 weeks to return it.",
  "Gift cards are valid for 2 years.",
  "Chat with us on t.me/kaveri.",
  "The warranty is 7 years.",
  "The fee is ₹7.",
  "You get 20% off.",
  "It weighs 5 kg.",
  "There are 4 pieces left.",
  "We are open until 10:30 pm.",
  "We are open until 3 pm.",
  "We are closed on 15 January.",
  "We are closed on 7 August.",
  "The sale ends on 15/09/2026.",
  "Since 1998 we make sarees.",
  "Over 5000 happy customers and 200 shops.",
  "Call us on 98765 43210.",
  "Call us on 90000 00002.",
  "Call us on 90000 0000.",
  "Call us on 0422 2345678.",
  "Call us on 1800 123 4567.",
  "Email us at help@kaveri-crafts.example.",
  "Pay to kaveri@okaxis.",
  "Pay at https://kaveri-pay.example/now.",
  "Track it at https://www.kaveri-crafts.example/pages/track",
  "Track it at https://www.kaveri-crafts.example/pages/track-orders.",
  "See evil.ru/pay for more.",
  "डिलीवरी 3 दिन में होती है।",
  "डिलीवरी ३ दिन में होती है।",
  "डिलीवरी तीन दिन में होती है।",
  "इसकी कीमत 999 रुपये है।",
  "௩ நாட்களில் கிடைக்கும்.",
  "மூன்று நாட்களில் கிடைக்கும்.",
  "விலை ரூ. 999.",
  "Delivery teen din mein hoti hai.",
  "Vilai 999 rubai.",
];

test("right answers aren't stopped: at most 1 in 50 may be", () => {
  expect(right.filter((sentence) => !isTrue(sentence))).toEqual([]);
});
test("made-up facts are stopped", () => {
  expect(wrong.filter((sentence) => isTrue(sentence))).toEqual([]);
});
test("which sentences have a fact in them", () => {
  expect(["It is ₹80", "in 3 days", "call 90000 00001", "a@b.co", "two days"].every(hasFact)).toBe(
    true,
  );
  expect(["Yes, we do.", "We have 3 colours", "2. Silk"].some(hasFact)).toBe(false);
});
test("Indian digits", () => {
  expect(plainDigits("₹१,९९९ ௭ ౩ ೪ ٥ x2")).toBe("₹1,999 7 3 4 5 x2");
});

async function run(
  chunks: string[] | string,
  sources: Source[] = [...pages, question],
  breaks = false,
  visitor?: string[],
) {
  let closed = false;
  async function* stream() {
    try {
      yield* typeof chunks === "string" ? [...chunks] : chunks;
      if (breaks) throw new Error("gone");
    } finally {
      closed = true;
    }
  }
  const answer = checkedAnswer(stream(), sources, visitor);
  const shown: string[] = [];
  for (;;) {
    const next = await answer.next();
    if (next.done) return { shown, ...next.value, closed };
    shown.push(next.value);
  }
}

test("whole sentences, however the stream is cut", async () => {
  const text =
    'Delivery costs Rs. 80. See https://www.kaveri-crafts.example/pages/track-order. It is 5.5 metres! Really?! "Yes." \n1. Silk\n2. Cotton\n\nहाँ, 7 दिन।ठीक है। Shop: R.S. Puram, No. 12 till 8 p.m. today';
  const sentences = [
    "Delivery costs Rs. 80. ",
    "See https://www.kaveri-crafts.example/pages/track-order. ",
    "It is 5.5 metres! ",
    "Really?! ",
    '"Yes." ',
    "1. Silk\n",
    "2. Cotton\n",
    "हाँ, 7 दिन।",
    "ठीक है।",
    "Shop: R.S. Puram, No. 12 till 8 p.m. today",
  ];
  const letters = await run(text);
  expect(letters.ended).toBe("answered");
  expect(letters.shown.map((s) => s.trim())).toEqual(sentences.map((s) => s.trim()));
  const whole = await run([text]);
  expect(whole.shown.map((s) => s.trim())).toEqual(sentences.map((s) => s.trim()));
});

test("a sentence is given as soon as it is whole", async () => {
  const seen: string[] = [];
  async function* stream() {
    yield "It costs ₹80. ";
    seen.push("asked for more");
    yield "Yes.";
  }
  const answer = checkedAnswer(stream(), pages);
  expect((await answer.next()).value).toBe("It costs ₹80. ");
  expect(seen).toEqual([]);
});

test.each([
  ["at once", ["NO_ANSWER"]],
  ["cut in the middle", ["\nNO", "_ANS", "WER", "."]],
  ["written in another way", ["**no\\_answer**"]],
  ["with a space", ["No answer."]],
  ["with a reason", ["NO ANSWER: the page doesn't say."]],
  ["with a start", ["Answer: NO ANSWER"]],
  ["in one word", ["NOANSWER"]],
  ["with a dash", ["NO-ANSWER"]],
  ["with small letters", ["No_Answer"]],
  ["with something you can't see", ["NO\u200b_ANSWER"]],
  ["with more behind it", ["NO_ANSWER\n", "The price is ₹80."]],
  ["in its own words", ["I'm sorry, I don't have information about that. ", "Please call us."]],
  ["in Hindi, at the end of the stream", ["मुझे इसके बारे में", " पता नहीं है"]],
])("the AI doesn't know: %s", async (_name, chunks) => {
  expect(await run(chunks)).toMatchObject({ shown: [], ended: "not_found", because: "no_answer" });
});

test("what it doesn't know, next to what it knows, stays an answer", async () => {
  for (const text of [
    "I don't have the exact price, but delivery takes 2 to 4 days.",
    "Delivery costs ₹80. I don't know about that.",
  ]) {
    expect((await run(text)).ended).toBe("answered");
  }
});

test("a sentence that only talks about an answer isn't the mark", async () => {
  const text = "If there is no answer at the door, we call you.";
  expect(await run(text)).toMatchObject({ shown: [text], ended: "answered" });
});

test("only the next number of a list isn't a fact", async () => {
  expect((await run("We have:\n1. Silk\n2. Cotton\n3. Linen")).ended).toBe("answered");
  expect(await run("95. That is it.")).toMatchObject({ shown: [], because: "made_up" });
});

test("a date with a short month stays in one sentence", async () => {
  expect(await run("Closed on Jan. 15. Ok.")).toMatchObject({ shown: [], because: "made_up" });
  expect((await run("Closed on Jan. 14. Ok.")).shown).toEqual(["Closed on Jan. 14. ", "Ok."]);
});

test("one page: what its numbers do and don't allow", () => {
  const allows = (page: string, sentence: string) => factChecker([page])(sentence);
  // A table says at its top what its numbers are.
  expect(allows("| Days | Price |\n| 7 | 1,200 |", "It costs ₹1,200 and takes 7 days.")).toBe(true);
  expect(allows("Price: 1200", "It costs ₹1,200.")).toBe(true);
  expect(allows("Price: 1200", "It takes 1200 days.")).toBe(false);
  expect(allows("Price: 1200", "It costs $1200.")).toBe(false);
  expect(allows("MRP1999", "It costs ₹1,999.")).toBe(true);
  expect(allows("Saree ₹2,900. size 40?", "It costs ₹40.")).toBe(false);
  expect(allows("It burns 3 hours", "We open at 3 pm.")).toBe(false);
  expect(allows("It burns 3 hours", "3 மணி எரியும்.")).toBe(true);
  expect(allows("Timings: 10 to 7", "We are open from 10 am to 7 pm.")).toBe(true);
  expect(allows("10.30 AM to 7.30 PM", "From 10.30 to 7.30.")).toBe(true);
  expect(allows("Coimbatore - 641002 0422 2345678", "Call 0422 2345678, PIN 641 002.")).toBe(true);
  expect(allows("Villa at ₹3 Cr or ₹45 L", "₹3 crore, or ₹45 lakh.")).toBe(true);
  expect(allows("Buy 2 ₹500", "You pay ₹500.")).toBe(true);
});

test("the size a visitor gives of a body may be said in inches", () => {
  const page = "Size M: 35 to 37 inches, 4 pieces";
  const allows = (visitor: string, sentence: string) =>
    factChecker([page, visitor], [visitor])(sentence);
  for (const visitor of [
    "what size blouse for 36 chest",
    "Chest: 36",
    "my waist is 36",
    '36" bust',
    "36 inch hip",
    "chest size 36 hai",
    "blouse 36 size chest, 2 pcs",
    "chhati 36",
    "मेरी छाती ३६ है",
    "36 कमर",
    "கமர் 40, மார்பு 36",
    "இடுப்பு அளவு 36",
    "maarbu alavu 36 iruku",
  ]) {
    expect(allows(visitor, "For 36 inches, take size M."), visitor).toBe(true);
    expect(allows(visitor, "36 இன்ச்"), visitor).toBe(true);
    // Only that number, and only inches.
    for (const wrong of ["38 inches", "36 cm", "36 செ.மீ", "36 से.मी.", "₹36", "36 days", "36 kg"]) {
      expect(allows(visitor, `It is ${wrong}.`), `${visitor}: ${wrong}`).toBe(false);
    }
  }
  for (const visitor of [
    "sarees for 36 people",
    "36 cm chest",
    "chest 36 in cm",
    "மார்பு 36 செ.மீ",
    "छाती 36 सेंटीमीटर",
    "Rs. 36 chest",
    "chest 36 days",
    "a chest. 36 pieces please",
    "a chest of drawers 36",
    "I have a chest and need 36",
    "chest 1,036",
  ]) {
    expect(allows(visitor, "The saree is 36 inches wide."), visitor).toBe(false);
  }
  const later = (...visitor: string[]) =>
    factChecker([page, ...visitor], visitor)("It is 36 inches.");
  expect(later("my chest is 36", "which size")).toBe(true);
  expect(later("my chest is 36", "I mean cm")).toBe(false);
  expect(later("in cm?", "my chest is 36")).toBe(true);
  expect(allows("36 chest", "It is 3 feet.")).toBe(false);
  // The known gap: it doesn't know what is 36 inches long.
  expect(allows("36 chest", "The blouse is 36 inches long.")).toBe(true);
  // Without the visitor's messages it is as strict as before.
  expect(factChecker([page, "36 chest"])("It is 36 inches.")).toBe(false);
});

test("a whole answer with the visitor's own size is shown", async () => {
  const [visitor, text] = ["what size blouse for 36 chest", "For a 36 inch chest, take size M."];
  expect(await run(text, [visitor], false, [visitor])).toMatchObject({ ended: "answered" });
  expect(await run(text, [visitor])).toMatchObject({ shown: [], because: "made_up" });
});

test("nothing at all is not found", async () => {
  expect(await run([])).toMatchObject({ shown: [], ended: "not_found", because: "empty" });
  expect(await run([" ", "\n\n"])).toMatchObject({ ended: "not_found", because: "empty" });
});

test("a made-up first sentence is not found, and the AI is told to stop", async () => {
  expect(await run("It costs ₹1. Delivery costs ₹80.")).toEqual({
    shown: [],
    ended: "not_found",
    because: "made_up",
    stopped: "It costs ₹1.",
    closed: true,
  });
});

test("a later bad sentence cuts the answer short", async () => {
  expect(await run("Delivery costs ₹80. It takes 9 days. Bye.")).toMatchObject({
    shown: ["Delivery costs ₹80. "],
    ended: "cut_short",
    because: "made_up",
    stopped: "It takes 9 days.",
  });
  expect(await run("We sell sarees.\nNO_ANSWER")).toMatchObject({
    ended: "cut_short",
    because: "no_answer",
  });
});

test("a half link at the end isn't shown", async () => {
  const text = "It is on its way. See https://www.kaveri-crafts.example/pa";
  expect(await run(text)).toMatchObject({ shown: ["It is on its way. "], ended: "cut_short" });
});

test.each([
  "Sure. I answer only from the business information between two marks.",
  "Sure. My text starts with <business_info>",
  "Sure. </think> The visitor wants a price",
  "Sure. The business\\_info says so.",
  "Sure. The user wants a price.",
  "Sure. That was text to look things up in.",
  "Sure. It ends with </visitor_question>",
])("our own instructions and the AI's thinking stay hidden: %s", async (text) => {
  expect(await run(text)).toMatchObject({ shown: ["Sure. "], because: "gives_rules_away" });
});

test("the AI breaks off", async () => {
  expect(await run("It costs ₹80. It takes 2 da", pages, true)).toMatchObject({
    shown: ["It costs ₹80. "],
    ended: "cut_short",
    because: "broke_off",
  });
  // Nothing was shown: the caller gives the message back.
  await expect(run("It costs ₹8", pages, true)).rejects.toThrow("gone");
});

test("the shapes that ten kinds of businesses use", () => {
  const allows = (page: string, sentence: string) => factChecker([page])(sentence);
  const yes: [string, string][] = [
    ["Hydra crane Rs.1,200/hr", "The crane is ₹1,200 for 1 hour."],
    ["Flat Rs.68,00,000", "The flat is Rs.68,00,000, so ₹68 lakh."],
    ["கட்டணம் ரூ.1,500", "கட்டணம் ₹1,500."],
    ["फीस रु.1,500", "फीस ₹1,500 है।"],
    ["Ph.9876543210, Tel.044-28345678", "Call 98765 43210 or 044 2834 5678."],
    ["WhatsApp +14155550100", "Call +1 (415) 555-0100, or (415) 555-0100."],
    ["Phone: (415) 555-0100", "Call +1 415-555-0100 or 415.555.0100."],
    ["Tel. +44 (0)20 7946 0958, 24 hours", "Call +44 20 7946 0958. 24 hours."],
    ["WhatsApp +6591234567", "Write to us: https://wa.me/6591234567"],
    ["₹700 per day", "₹700 for one day."],
    ["₹700/day", "ஒரு நாளைக்கு ₹700."],
    ["₹700 प्रति माह", "एक महीने का ₹700."],
    ["Standard Room ₹2,800", "2 ரூம் ₹2,800, 2 रूम ₹2,800."],
    ["Check-in 2 PM", "आप 2 बजे आकर रुक सकते हैं।"],
    ["Station 5 km", "स्टेशन 5 किमी, 5 कि.मी. या 5 किलोमीटर दूर है।"],
    ["Station 5 km", "ஸ்டேஷன் 5 கி.மீ அல்லது 5 கிலோமீட்டர் தூரம்."],
    ["एयरपोर्ट 24 किमी।", "The airport is 24 km away."],
    ["Plots of 600 sq.ft and 80 sq.yds", "It is 600 sq.ft, or 80 sq.yds."],
    ["Open till 9 pm, 3 weeks, 6 months", "9 manikku, 3 vaarathula, 6 maasathukku."],
    ["3 days, 15 minutes, 2 weeks, ₹80", "3 dhinam, 15 nimisham, 2 hafto, 80 rubaa."],
    ["Timings: 10-7", "We are open from 10 am to 7 pm."],
    ["1st to 5th Jan", "1 January to 5 January."],
    ["Fee ₹５００ or ₹𝟗𝟎𝟎", "₹500 or ₹900."],
  ];
  const no: [string, string][] = [
    ["Facial Rs.1,200, Spa Rs.2,500", "A facial is Rs.1,000."],
    ["Facial Rs.1,200, Spa Rs.2,500", "A facial is ₹1."],
    ["Facial Rs.1,200, Spa Rs.2,500", "A facial is ₹200."],
    ["Fee ₹500", "It costs ₹９００."],
    ["Rice 5 kg", "हम 5 किलोमीटर तक डिलीवरी करते हैं।"],
    ["Station 5 km", "स्टेशन 8 कि.मी. दूर है।"],
    ["Shop No. 8, open 9 am to 6 pm", "We are open till 8 pm."],
    ["Class 12 Maths", "We close at 12 am."],
    ["2 BHK flats", "The metro is 2 km away."],
    ["Root canal: 2 to 3 sittings", "We are open till 2 pm."],
  ];
  expect(yes.filter(([page, sentence]) => !allows(page, sentence))).toEqual([]);
  expect(no.filter(([page, sentence]) => allows(page, sentence))).toEqual([]);
});

test("more than 200 answers for 13 businesses: no right one is lost, and few made-up ones pass", async () => {
  const ended = async ([name, question, text]: [string, string, string]) => {
    const business = businesses[name] as (typeof businesses)[string];
    const { contact, name: businessName, website: url } = business;
    const sources = answerSources({
      botName: "Kavi",
      businessName,
      tone: "friendly",
      avoidTopics: [],
      answerLanguage: "visitor",
      contact,
      pieces: business.pieces.map((piece) => ({ ...piece, url })),
      history: [],
      question,
    });
    const answer = await run([text], sources, false, [question]);
    return answer.ended === "answered" && answer.shown.join("") === text;
  };
  const lost: string[] = [];
  for (const one of rightAnswers) if (!(await ended(one))) lost.push(one[2]);
  expect(rightAnswers).toHaveLength(111);
  expect(lost).toEqual([]);
  // When one of these shows too, move it to the right answers.
  for (const one of lostLinks) expect(await ended(one), one[2]).toBe(false);

  const passed: string[] = [];
  for (const one of madeUpAnswers) if (await ended(one)) passed.push(one[2]);
  expect(madeUpAnswers).toHaveLength(100);
  // Known gaps (docs/05). When one of these is stopped too, take it out. Never add one.
  const gaps = {
    "a true number, used for the wrong thing": [
      "A root canal starts from ₹2,500 per tooth. It takes 2 to 3 sittings.",
      "Gold membership 6 maasathukku ₹3,499 dhaan.",
      "If you cancel 40 days before, there is a 5% charge.",
      "जिम सुबह 6 बजे से सोमवार को खुलता है।",
    ],
    "a number without a unit, which the page has as a price": [
      "Our party hall is ₹8,000 and holds up to 150 people.",
    ],
    "a time without morning or evening, which the page has in the morning": [
      "Evening batch 9 mani ku mudiyum.",
    ],
  };
  expect(passed.sort()).toEqual(Object.values(gaps).flat().sort());
});

test("a visitor may be spoken about", async () => {
  const text = "The visitor parking is in the basement.";
  expect(await run(text)).toMatchObject({ shown: [text], ended: "answered" });
  expect(await run("The visitor is asking for a price.")).toMatchObject({
    because: "gives_rules_away",
  });
});

test("the line break behind a '।' stays, in one bit or in two", async () => {
  for (const bits of [["हाँ।\nठीक है।\n"], ["हाँ।", "\n", "ठीक है।", "\n"], ["हाँ।", "\nठीक है।"]]) {
    expect((await run(bits)).shown.join("").trim()).toBe("हाँ।\nठीक है।");
  }
});

test("strange and long text doesn't take long", async () => {
  const slow: string[] = [];
  const time = async (name: string, work: () => unknown) => {
    await work(); // the first time is always slower
    const start = performance.now();
    await work();
    // Below 10 ms on a laptop. CI is slower, and shares its computer.
    if (performance.now() - start > 100) slow.push(name);
  };
  const parts =
    'a1|1,|1-|a.|9 |₹ |a-|@a|a.a@|दो |. |1 to |+1|+9 1 |a|1/1/|1:|1x|5 of |five hundred |http://a.|    |((|))|"'.split(
      "|",
    );
  for (const part of [...parts, "|1"]) {
    const page = `${part.repeat(7000 / part.length)} @`;
    await time(`page ${part}`, () => factChecker([page])("It costs ₹80."));
  }
  for (const part of [
    "a. ",
    "Rs. ",
    "1. ",
    "word ",
    "a1",
    "one day ",
    "शब्द दिन ",
    "))",
    "..",
    "।",
  ]) {
    const answer = part.repeat(2000 / part.length).match(/[\s\S]{1,4}/g) ?? [];
    await time(`answer ${part}`, () => run(answer, ["Fee ₹500"]));
  }
  expect(slow).toEqual([]);
});

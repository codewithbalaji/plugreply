import { expect, test } from "vitest";
import { checkedAnswer, factChecker, hasFact, plainDigits } from "./check-answer";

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

async function run(chunks: string[] | string, sources = [...pages, question], breaks = false) {
  let closed = false;
  async function* stream() {
    try {
      yield* typeof chunks === "string" ? [...chunks] : chunks;
      if (breaks) throw new Error("gone");
    } finally {
      closed = true;
    }
  }
  const answer = checkedAnswer(stream(), sources);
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
])("the AI doesn't know: %s", async (_name, chunks) => {
  expect(await run(chunks)).toMatchObject({ shown: [], ended: "not_found", because: "no_answer" });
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

test("strange and long text doesn't take long", async () => {
  const start = performance.now();
  for (const part of ["1,", "1-", "a.", "9 ", "₹ ", "a-", "@a", "दो ", ". ", "1 to ", "+1", "a"]) {
    const text = `${part.repeat(10_000)} @`;
    factChecker([text])("It costs ₹80.");
    await run([text], [text]);
  }
  expect(performance.now() - start).toBeLessThan(3000);
});

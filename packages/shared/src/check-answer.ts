import { noAnswer, promptMarks } from "./prompt";

/** How an answer ended. `because` may go in a log. `stopped` never: it is the bot's own text. */
export type AnswerEnd = {
  /** cut_short: something was shown, and what came next wasn't good enough. */
  ended: "answered" | "not_found" | "cut_short";
  because?: "no_answer" | "empty" | "made_up" | "gives_rules_away" | "broke_off";
  stopped?: string;
};

// ---- Reading the facts in a text ----

// Lists of words and small regexes: a big regex costs a new Worker several of its 10 ms.

/** Finds what a word means. "ghant*" is every word that starts so: Hindi and Tamil add endings. */
function dictionary(lists: Record<string, string>): (word: string) => string {
  const whole = new Map<string, string>();
  const starts: [string, string][] = [];
  for (const [meaning, words] of Object.entries(lists)) {
    for (const word of words.normalize("NFC").split(/\s+/)) {
      if (word.endsWith("*")) starts.push([word.slice(0, -1), meaning]);
      else whole.set(word, meaning);
    }
  }
  return (word) => whole.get(word) ?? starts.find(([start]) => word.startsWith(start))?.[1] ?? "";
}

const unitOf = dictionary({
  money: "/- rupee rupees rs inr rupay* rubai* रु* रू* ரூ*",
  percent: "% percent प्रतिशत* फीसदी சதவீத* சதவிகித*",
  hour: "hour hours hr hrs ghant* घंट* घण्ट*",
  clock: "am pm a.m p.m o'clock baje mani बजे மணி*",
  minute: "min mins minute minutes nimida* मिनट* நிமிட*",
  day: "day days din dino dinon naal* natk* naatk* दिन* दिवस* कार्यदिवस* நாள* நாட்க*",
  week: "week weeks hafte hafta hafton vaaram* varam* हफ्त* हफ़्त* सप्ताह* வார*",
  month: "month months mahin* maasam* masam* maadham* madham* महीन* माह மாத*",
  year: "year years yr yrs saal varusha* साल* वर्ष* ஆண்டு* வருட* வருஷ*",
  kg: "kg kgs kilo kilos kilogram kilograms किलो* கிலோ*",
  gram: "g gm gms gram grams ग्राम* கிராம*",
  ml: "ml",
  litre: "l litre litres liter liters लीटर* லிட்டர*",
  km: "km kms kilometre kilometres kilometer kilometers",
  cm: "cm cms centimetre centimetres centimeter centimeters सेमी செமீ*",
  mm: "mm",
  metre: "m mtr mtrs metre metres meter meters मीटर* மீட்டர*",
  inch: "inch inches इंच* இன்ச்* அங்குல*",
  foot: "ft foot feet फुट फीट அடி",
  piece: "pc pcs piece pieces left पीस",
});
/** "12 months" is "1 year", and "3 weeks" is "21 days". */
const sameAs: Record<string, [string, number]> = {
  day: ["hour", 24],
  week: ["hour", 168],
  year: ["month", 12],
  kg: ["gram", 1000],
  litre: ["ml", 1000],
  cm: ["mm", 10],
  metre: ["mm", 1000],
  foot: ["inch", 12],
};
const inSmallUnits = ({ value, kind }: Quantity) => {
  const [unit, times] = sameAs[kind] ?? [kind, 1];
  return `${Number((value * times).toFixed(4))} ${unit}`;
};
const monthNames = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
const monthOf = dictionary({
  jan: "jan january जनवरी ஜனவரி*",
  feb: "feb february फरवरी फ़रवरी பிப்ரவரி*",
  mar: "mar march मार्च மார்ச்*",
  apr: "apr april अप्रैल ஏப்ரல்*",
  may: "may मई மே",
  jun: "jun june जून ஜூன்*",
  jul: "jul july जुलाई ஜூலை*",
  aug: "aug august अगस्त ஆகஸ்ட*",
  sep: "sep sept september सितंबर सितम्बर செப்டம்பர*",
  oct: "oct october अक्टूबर अक्तूबर அக்டோபர*",
  nov: "nov november नवंबर नवम्बर நவம்பர*",
  dec: "dec december दिसंबर दिसम्बर டிசம்பர*",
});
const timesOf = dictionary({
  1000: "k thousand hazar hazaar aayiram हज़ार हजार ஆயிரம்",
  100000: "lakh lakhs lac lacs लाख லட்சம்",
  10000000: "crore crores करोड़ கோடி",
});
const isBetween = new Set(
  "of working business calendar full more velai कार्य कामकाजी वर्किंग வேலை"
    .normalize("NFC")
    .split(" "),
);
// Only before a unit: "two days" is a fact, "one of our sarees" isn't.
const numberOf = dictionary({
  1: "one ek oru एक ஒரு",
  2: "two do rendu irandu दो இரண்டு ரெண்டு",
  3: "three teen moonu moondru तीन மூன்று மூணு",
  4: "four chaar char naalu naangu चार நான்கு நாலு",
  5: "five paanch panch anju ainthu पांच पाँच ஐந்து அஞ்சு",
  6: "six chhe chhah aaru छह छः छे ஆறு",
  7: "seven saat ezhu सात ஏழு",
  8: "eight aath ettu आठ எட்டு",
  9: "nine nau ombadhu नौ ஒன்பது",
  10: "ten das pathu दस பத்து",
  11: "eleven gyarah ग्यारह",
  12: "twelve barah बारह பன்னிரண்டு",
  15: "fifteen pandrah पंद्रह पन्द्रह பதினைந்து",
  20: "twenty bees बीस இருபது",
  24: "twenty-four चौबीस",
  30: "thirty tees तीस முப்பது",
  40: "forty चालीस",
  45: "forty-five",
  48: "forty-eight अड़तालीस",
  50: "fifty पचास ஐம்பது",
  60: "sixty साठ",
  90: "ninety",
});
const wordMark = "\ue000"; // before a number that was a word
const anyWord = /(?:twenty|forty)-[a-z]+|[a-z]+|[\u0900-\u0d7f]+/g;
const aUnit =
  /(?<![a-z])((?:within|in|takes?|after|about) )an? (?=(?:working |business )?(?:hour|day|week|month|year)(?![a-z]))/g;

const aNumber = /\ue000?\d+(?::\d\d|\.\d+)?/g;
const currency = /(?:₹|(?<![a-z])(?:rs|inr)\.?|रु(?:पये|पए)?\.?|रू\.?|ரூ(?:பாய்)?\.?) *$/;
const foreign = /(?:[$€£]|(?<![a-z])usd) *$/;
const wordBefore = /([a-z]+|[\u0900-\u0d7f]+) *$/;
// "y": only at the place where the last one ended.
const wordBehind = /[ -]{0,3}([a-z]+(?:[.'][a-z]+)*|[\u0900-\u0d7f]+|%|\/-)/y;
/** "2 to 4 days", "36, 38 and 40 inches": the unit counts for all of them. */
const list = /^ *(?:-|to|and|or|&|x|by|\/|,|से|और|या|முதல்|மற்றும்|அல்லது|se|aur|ya|muthal|mudhal) *$/u;
const range = /^ *(?:-|to|से|முதல்|se|muthal|mudhal) *$/u;

const email = /[\w.+-]+@[\w-]+(?:\.[\w-]+)*/g;
// Not "in 7 days.In case", the "1.brass" of a list, or "r.s.puram". But "t.me/shop" is one.
const link =
  /(?:https?:\/\/|www\.)[^\s<>()[\]"'|]+|(?<![\w.@-])(?:[a-zA-Z0-9-]+\.)*(?=[0-9-]*[a-zA-Z])(?:[a-zA-Z0-9-]{2,}|[a-zA-Z](?=\.[a-z]+\/))\.[a-z]{2,}(?![\w@])(?:\/[^\s<>()[\]"'|]*)?/g;
const phones = [
  /(?<![\d.,₹]|₹ )(?:(?:\+|00)?91[ -]?|0)?[6-9]\d{2}(?:[ -]{0,2}\d){7}(?!\d)/g, // a mobile
  /(?<![\d.,])1[89]00[ -]?\d(?:[ -]?\d){5,6}(?!\d)/g, // free to call
  /(?<![\d.,])\(?0\d{2,4}[ )-]{1,2}\d(?:[ -]?\d){5,7}(?!\d)/g, // with an area code
  /\+\d(?:[ -]?\d){7,13}(?!\d)/g, // another country
];

const plainLink = (text: string) =>
  text
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/[.,!?;:।*_]+$/u, "")
    .replace(/\/$/, "");
const plainPhone = (text: string) => text.replace(/\D/g, "").replace(/^0+/, "").slice(-10);

/** The digits of every Indian script, and of Arabic, as 0 to 9. */
export function plainDigits(text: string): string {
  return text.replace(/[^\P{Nd}0-9]/gu, (digit) => {
    const code = digit.charCodeAt(0);
    // Each Indian script is 128 letters long, with its digits at the same place.
    return `${code >= 0x900 && code < 0xd80 ? (code & 0x7f) - 0x66 : code & 0xf}`;
  });
}

/** What a number counts, by the words behind it, and where those words end. */
function readBehind(text: string, start: number, isDay: boolean) {
  let end = start;
  let times = 1;
  const next = (from: number) => {
    wordBehind.lastIndex = from;
    return wordBehind.exec(text)?.[1] ?? "";
  };
  for (let word = next(end); word; word = next(end)) {
    const wordEnd = wordBehind.lastIndex;
    const by = Number(timesOf(word));
    if (by) times = by;
    else if (!isBetween.has(word) && !(end === start && /^(?:st|nd|rd|th)$/.test(word))) {
      let kind = (isDay && monthOf(word)) || unitOf(word);
      const after = kind === "may" || kind === "clock" ? next(wordEnd) : "";
      // "Sizes above 5 may take longer" has no date in it.
      if (kind === "may" && /^(?!(?:to|and|or|is|at|only|till|until)$)[a-z]/.test(after)) kind = "";
      if (/^(?:neram|nera|நேர)/.test(after)) kind = "hour"; // "மணி" is o'clock, "மணி நேரம்" hours
      return { kind, times, end: kind ? wordEnd : end };
    }
    end = wordEnd;
  }
  return { kind: "", times, end };
}

/** A number and what it counts: "" when the text doesn't say. */
type Quantity = { value: number; kind: string };
type FoundNumber = Quantity & { digits: string; fromWord: boolean; gap: string };
type Facts = { exact: string[]; hosts: string[]; quantities: Quantity[] };

function readFacts(original: string): Facts {
  const exact: string[] = [];
  const hosts: string[] = [];
  let text = plainDigits(original.normalize("NFC"))
    .replace(/[\u200b-\u200d\u2060\ufeff*`\ue000]/g, "")
    .replace(/[‐-―−]/g, "-")
    .replace(/[^\S\n]+/g, " ");

  if (text.includes("@")) {
    text = text.replace(email, (found) => {
      exact.push(found.toLowerCase());
      return " | ";
    });
  }
  text = text
    .replace(link, (found) => {
      const address = plainLink(found);
      exact.push(address);
      hosts.push(address.split("/", 1)[0] ?? "");
      return " | ";
    })
    .toLowerCase();
  if (!/\d/.test(text) && !text.match(anyWord)?.some(numberOf) && text.search(aUnit) < 0) {
    return { exact, hosts, quantities: [] };
  }

  const date = (all: string, day: string, month: string, year: string) => {
    const [d, m] = Number(month) > 12 ? [month, day] : [day, month];
    const name = monthNames[Number(m) - 1];
    return name ? `${d} ${name} ${year}` : all;
  };
  text = text
    .replace(/(?<!\d)(\d{4})-(\d\d?)-(\d\d?)(?!\d)/g, (all, y, m, d) => date(all, d, m, y))
    .replace(/(?<!\d)(\d\d?)([/.-])(\d\d?)\2(\d{4})(?!\d)/g, (all, d, _, m, y) =>
      date(all, d, m, y),
    );
  for (const phone of phones) {
    text = text.replace(phone, (found) => {
      exact.push(plainPhone(found));
      return " | ";
    });
  }
  text = text
    // 1,299 and 1,25,000
    .replace(/(?<![\d,.])\d{1,3}(?:,\d{2,3})*,\d{3}(?!\d)/g, (found) => found.replaceAll(",", ""))
    .replace(aUnit, "$1one ")
    .replace(anyWord, (word) => {
      const number = numberOf(word);
      return number ? `${wordMark}${number}` : word;
    });

  const found: FoundNumber[] = [];
  let end = 0;
  for (const { 0: number, index } of text.matchAll(aNumber)) {
    const gap = text.slice(end, index);
    const before = text.slice(Math.max(end, index - 12), index);
    const digits = number.replace(wordMark, "");
    const isDay = Number(digits) <= 31; // not the 2026 of "August 2026"
    const behind = readBehind(text, index + number.length, isDay);
    const value = Number(digits.replace(":", ".")) * behind.times;
    let kind = (isDay && monthOf(wordBefore.exec(before)?.[1] ?? "")) || behind.kind;
    end = behind.end;
    if (currency.test(before)) kind = "money";
    else if (foreign.test(before)) kind = "$";
    else if (digits.includes(":")) kind = "clock";
    // The 1 of "KC-S01" is no price. "13x72" is a size.
    else if (!kind && /[a-wyz]$|[a-z]x$/.test(before)) kind = "code";
    found.push({ value, kind, digits, fromWord: number !== digits, gap });
  }

  for (let i = found.length - 2; i >= 0; i--) {
    const [one, next] = [found[i], found[i + 1]];
    if (one && next && !one.kind && list.test(next.gap)) one.kind = next.kind;
  }
  for (let i = 1; i < found.length; i++) {
    const [one, next] = [found[i - 1], found[i]];
    if (!one || !next || next.kind || !range.test(next.gap)) continue;
    if (one.kind === "money" || one.kind === "$" || monthNames.includes(one.kind))
      next.kind = one.kind;
  }
  for (const one of found) {
    if (one.kind === "clock") {
      // "10.30 am" is half past ten, and 19:00 is 7 pm.
      const [hour, minute = 0] = one.digits.split(/[:.]/).map(Number);
      one.value = ((hour ?? 0) % 12) + minute / 60;
    }
    one.value = Number(one.value.toFixed(4));
  }
  return { exact, hosts, quantities: found.filter(({ kind, fromWord }) => kind || !fromWord) };
}

// ---- Checking a sentence ----

/** Small numbers that count nothing we know stay unchecked: "we have 3 colours: red, blue, green". */
const worthChecking = ({ value, kind }: Quantity) =>
  kind !== "" || value >= 10 || !Number.isInteger(value);
const withoutListNumber = (sentence: string) => sentence.replace(/^\s*\p{Nd}{1,2}[.)]\s/u, "");

/** Does this text name a price, a number with a unit, a date, a phone number, an email or a link? */
export function hasFact(text: string): boolean {
  const { exact, quantities } = readFacts(withoutListNumber(text));
  return exact.length > 0 || quantities.some(worthChecking);
}

/** Tells whether every fact in a sentence is in the sources. Reads the sources once, when needed. */
export function factChecker(sources: string[]): (sentence: string) => boolean {
  let known: ReturnType<typeof read> | undefined;

  function read() {
    const exact = new Set<string>();
    const kinds = new Map<number, Set<string>>();
    const amounts = new Set<string>();
    for (const source of sources) {
      const facts = readFacts(source);
      for (const text of facts.exact) exact.add(text);
      for (const host of facts.hosts) exact.add(host);
      for (const quantity of facts.quantities) {
        const { value, kind } = quantity;
        amounts.add(inSmallUnits(quantity));
        const all = kinds.get(value);
        if (all) all.add(kind);
        else kinds.set(value, new Set([kind]));
      }
    }
    return { exact, kinds, amounts };
  }

  return (sentence) => {
    const facts = readFacts(withoutListNumber(sentence));
    const quantities = facts.quantities.filter(worthChecking);
    if (facts.exact.length === 0 && quantities.length === 0) return true;
    known ??= read();
    const { exact, kinds, amounts } = known;
    return (
      facts.exact.every((text) => exact.has(text)) &&
      quantities.every((quantity) => {
        const { value, kind } = quantity;
        const there = kinds.get(value);
        if (kind === "") return there !== undefined;
        if (amounts.has(inSmallUnits(quantity))) return true;
        if (monthNames.includes(kind)) return false;
        // The page may keep the unit elsewhere, as in a table: "Days | 7". "7 kg" isn't 7 days.
        if (there?.has("")) return true;
        // "3 மணி" is 3 o'clock, and in everyday Tamil also 3 hours.
        return kind === "clock" && Boolean(there?.has("hour") || kinds.get(value + 12)?.has(""));
      })
    );
  };
}

// The first use of these regexes is slow, about 10 ms on a laptop. This way a new Worker pays for it
// while it starts, which has its own limit, and not in the first visitor's request.
factChecker(["Rs. 2,000 in two days, on 1 May. a@b.co b.co 90000 00001"])(
  "It costs ₹80 in 3 days.",
);

// ---- Cutting the stream into sentences ----

const sentenceEnd = /\n+|।+["'”’)\]*]*\s*|[.?!…]+["'”’)\]*]*\s+/g;
// "Rs. 500", "No. 12", "R.S. Puram", "7 p.m. today", "रु. 500", and the "1. " of a list.
const notAnEnd =
  /(?:^|[^a-z\u0900-\u0d7f])(?:rs|inr|nos?|dr|mrs?|ms|st|vs|approx|etc|ph|tel|mob|[a-z]|रु|रू|ரூ)$|^\s*(?:[-*•] *)?\d{1,3}$/i;

/** Where the first whole sentence ends, 0 when there is none yet. */
function firstSentence(text: string): number {
  for (const { 0: mark, index } of text.matchAll(sentenceEnd)) {
    if (/^\.(?!\.)/.test(mark) && notAnEnd.test(text.slice(0, index))) continue;
    return index + mark.length;
  }
  return 0;
}

/** Also "**NO\_ANSWER**" and "No answer.", but not "if there is no answer at the door". */
const saysNoAnswer = (lower: string) =>
  lower.replaceAll("\\", "").includes(noAnswer.toLowerCase()) || /^\W*no answer\W*$/.test(lower);

/**
 * The AI's text as whole sentences that may be shown, spaces included, and how it ended. Stops at
 * the first sentence that may not. When the AI fails before anything was shown, so does this.
 */
export async function* checkedAnswer(
  text: AsyncIterable<string>,
  sources: string[],
): AsyncGenerator<string, AnswerEnd, undefined> {
  const isTrue = factChecker(sources);
  let waiting = "";
  let shown = false;

  function problem(sentence: string): AnswerEnd["because"] {
    const lower = sentence.toLowerCase();
    if (saysNoAnswer(lower)) return "no_answer";
    // The marks some models put around their thinking.
    if (promptMarks.some((mark) => lower.includes(mark)) || /<\||\|>|<\/?think/.test(lower))
      return "gives_rules_away";
    return isTrue(sentence) ? undefined : "made_up";
  }
  const stop = (because: AnswerEnd["because"], stopped?: string): AnswerEnd => ({
    ended: shown ? "cut_short" : "not_found",
    because,
    ...(stopped !== undefined && { stopped: stopped.trim() }),
  });

  try {
    for await (const more of text) {
      waiting += more;
      if (!/[\s।]/.test(more)) continue;
      for (let end = firstSentence(waiting); end > 0; end = firstSentence(waiting)) {
        const sentence = waiting.slice(0, end);
        waiting = waiting.slice(end);
        if (!sentence.trim()) continue;
        const because = problem(sentence);
        if (because) return stop(because, sentence);
        shown = true;
        yield sentence;
      }
    }
  } catch (error) {
    if (!shown) throw error;
    return stop("broke_off");
  }
  if (waiting.trim()) {
    const because = problem(waiting);
    if (because) return stop(because, waiting);
    yield waiting;
  } else if (!shown) return stop("empty");
  return { ended: "answered" };
}

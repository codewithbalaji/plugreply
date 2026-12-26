import { readUrl, splitEnd } from "./links";
import { promptMarks } from "./prompt";
import { saysUnknown } from "./says-unknown";

/** How an answer ended. `because` may go in a log. `stopped` never: it is the bot's own text. */
export type AnswerEnd = {
  /** cut_short: something was shown, and what came next wasn't good enough. */
  ended: "answered" | "not_found" | "cut_short";
  because?: "no_answer" | "empty" | "made_up" | "gives_rules_away" | "broke_off";
  stopped?: string;
};

// ---- Reading the facts in a text ----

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
  return (word) => {
    const meaning = whole.get(word);
    if (meaning !== undefined || starts.length === 0) return meaning ?? "";
    return starts.find(([start]) => word.startsWith(start))?.[1] ?? "";
  };
}
const wordSet = (words: string) => new Set(words.normalize("NFC").split(/\s+/));

const unitOf = dictionary({
  money: "₹ rupee rupees rs inr mrp rupay* rupya ruba* रु रू रुप* रूप* ரூ ரூபா*",
  $: "$ € £ usd dollar dollars",
  percent: "% percent प्रतिशत* फीसदी சதவீத* சதவிகித*",
  hour: "hour hours hr hrs ghant* घंट* घण्ट*",
  am: "am a.m",
  pm: "pm p.m",
  oclock: "o'clock baje bje बजे",
  mani: "mani manik* மணி*",
  minute: "min mins minute minutes nimida* nimish* मिनट* நிமிட*",
  day: "day days din dino dinon dinam dhinam roz रोज़ naal* natk* naatk* दिन* दिवस* कार्यदिवस* நாள* நாட்க*",
  week: "week weeks hafte hafta hafto hafton vaaram* varam* vaarath* हफ्त* हफ़्त* सप्ताह* வார*",
  month: "month months mahin* maasam* masam* maasath* maadham* madham* maadhath* महीन* माह மாத*",
  year: "year years yr yrs saal saalon varusha* साल* वर्ष* ஆண்டு* வருட* வருஷ*",
  km: "km kms kilometre kilometres kilometer kilometers किमी कि.मी किलोमीटर* கிமீ கி.மீ கிலோமீட்ட*",
  kg: "kg kgs kilo kilos kilogram kilograms किलो* கிலோ*",
  gram: "g gm gms gram grams ग्राम* கிராம*",
  ml: "ml",
  litre: "l litre litres liter liters लीटर* லிட்டர*",
  cm: "cm cms centimetre centimetres centimeter centimeters सेमी से.मी सेंटीमीटर* सेंटिमीटर* செமீ* செ.மீ சென்டிமீட்ட*",
  mm: "mm",
  metre: "m mtr mtrs metre metres meter meters मीटर* மீட்டர*",
  inch: "inch inches इंच* இன்ச்* அங்குல*",
  foot: "ft foot feet फुट फीट அடி",
  piece: "pc pcs piece pieces left पीस",
});
/** "12 months" is "1 year", and "3 weeks" is "21 days". */
const sameAs: Record<string, [string, number]> = {
  hour: ["minute", 60],
  day: ["minute", 60 * 24],
  week: ["minute", 60 * 24 * 7],
  year: ["month", 12],
  kg: ["gram", 1000],
  litre: ["ml", 1000],
  cm: ["mm", 10],
  metre: ["mm", 1000],
  foot: ["inch", 12],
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
/** "10 in the morning" stays unknown: only the word right before the number counts. */
const partOfDay = dictionary({
  am: "morning subah सुबह kaalai காலை",
  pm: "afternoon evening night dopahar shaam raat दोपहर शाम रात maalai iravu மதியம் மாலை இரவு",
});
const timesOf = dictionary({
  1000: "k thousand hazar hazaar aayiram हज़ार हजार ஆயிரம்",
  100000: "lakh lakhs lac lacs लाख லட்சம்",
  10000000: "cr crore crores करोड़ கோடி",
});
/**
 * The number words people use most. The AI is told to write digits, so this is for the pages.
 * Only before a unit: "two days" is a fact, "one of our sarees" isn't.
 */
const numberWords = new Map<string, number>();
for (const [number, words] of Object.entries({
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
  11: "eleven",
  12: "twelve barah बारह பன்னிரண்டு",
  13: "thirteen",
  14: "fourteen",
  15: "fifteen pandrah पंद्रह पन्द्रह பதினைந்து",
  16: "sixteen",
  17: "seventeen",
  18: "eighteen",
  19: "nineteen",
  20: "twenty bees बीस இருபது",
  24: "चौबीस",
  30: "thirty tees तीस முப்பது",
  40: "forty चालीस நாற்பது",
  48: "अड़तालीस",
  50: "fifty pachaas पचास ஐம்பது",
  60: "sixty साठ அறுபது",
  70: "seventy",
  80: "eighty",
  90: "ninety",
  100: "hundred sau nooru सौ நூறு",
})) {
  for (const word of wordSet(words)) numberWords.set(word, Number(number));
}
const between = wordSet("of working business calendar full more velai कार्य कामकाजी वर्किंग வேலை");
/** Before "a day" and "an hour", these make it a promise. "Once a day" isn't one. */
const promises = wordSet("within in take takes after about");
const priceWords = wordSet(
  "price prices fee fees cost costs rate rates charge charges amount rent tariff offer starting कीमत दाम शुल्क விலை கட்டணம்",
);
const listWords = wordSet("- to and or & x by / , से और या முதல் மற்றும் அல்லது se aur ya muthal");
const rangeWords = wordSet("- to से முதல் se muthal");

// An amount in words that we can't read stops an answer. Before "rupees" and "percent" that is every
// word but these.
const noNumber = wordSet(
  `a the these few some many several all other not on in of per by for and or is are to what how
  indian extra only कुछ कई कितने सभी के में भारतीय और या kuch kai kitne ke mein bhartiya aur ya
  சில பல எத்தனை இந்திய மற்றும் அல்லது sila pala ethana indhiya`,
);
const isMoneyWord = /^(?:rupees|rupay.*|rupya|ruba.*|रुप.*|रूप.*|ரூபா.*|percent|प्रतिशत.*|சதவீத.*)$/;
// Before "days" it is only a word that looks like a number: "पन्द्रह", but not "रविवार के दिन".
const isDayWord = /^(?:din|dino|dinon|naal.*|natk.*|naatk.*|दिन.*|நாள.*|நாட்க.*)$/;
const likeNumber =
  /(?:रह|दह|लह|ीस|ईस|चास|वन|पन|सठ|त्तर|स्सी|ासी|ब्बे|नवे|सौ)$|(?:rah|dah|lah|nn?is|ikk?is|tt?is|lis|ees|chaas|sath|hattar|assi|asi|abbe|nave|sau)$|^(?:பதி|இருபத்|முப்பத்|நாற்பத்|ஐம்பத்|அறுபத்|எழுபத்|எண்பத்|தொண்ணூ)|நூறு$|நூற்று|^(?:pa(?:th|dh)i|irupath|muppath|naarpath|aimbath)|nooru$/;
const isEarlier = /^(?:before|ahead|earlier|pehle|munnadi|पहले|முன்.*)$/;
/** "ढाई सौ" is 250, not 100. */
const isFraction = /^(?:dedh|dhai|sadhe|saadhe|sava|savaa|डेढ़|ढाई|साढ़े|सवा|पौने|half|அரை)$/;
const email = /(?<![\w.+-])[\w.+-]*@[a-z][\w-]*(?:\.[\w-]+)*/gi;
/** [a name](an address), as in links.ts. */
const namedLink = /\[([^[\]\n]+)\]\(([^()\s]+)\)/g;
/** What starts like an address. It is cut where links.ts cuts it. */
const webAddress = /(?:https?:\/\/|(?<![\w.-])www\.)[!#-)+-;=?-~]*/gi;
/** What may stand right behind one. Anything else may be there to hide where it goes. */
const afterAddress = /^(?:$|[\s<>"*”’…–—\u0900-\u0d7f])/;
// Words that look like one: "yourshop.in/sale", but also "Node.js" and "B.Com/BBA". The window never makes
// links of them. "r.s.puram" is no such word.
const webName =
  /(?<![\w.@-])(?:[a-z0-9-]+\.)*(?:[a-z0-9-]{2,}|[a-z](?=\.[a-z]+\/))\.[a-z]{2,}(?![\w@]|\.\w)(?:\/[^\s<>()[\]"'|\u0080-\uffff]*)?/gi;
const date = /(?<!\d)(?:(\d{4})-(\d\d?)-(\d\d?)|(\d\d?)([/.-])(\d\d?)\5(\d{4}|[23]\d))(?!\d)/g;
// A mobile, a free number, one with an area code, one with a country code, and an American one without it.
const phone =
  /(?<![\d,₹]|\d\.|₹ )(?:(?:(?:\+|00)?91[ -]?|0)?[6-9](?:\d{9}|\d{4}[ -]{1,2}\d{5})|1[89]00[ -]?\d(?:[ -]?\d){5,6}|\(?0\d{2,4}[ )-]{1,2}\d(?:[ -]?\d){5,7}|\+\d(?:(?:[ .-]| ?\(|\)[ -]?)?\d){7,14}|(?:\([2-9]\d\d\) ?|[2-9]\d\d[.-])\d{3}[.-]\d{4})(?!\d)/g;
/** 1,299 and 1,25,000, also in "Rs.1,299". And the PIN code 641 002. */
const splitNumber =
  /(?<![\d,.₹]|[₹\d] )[1-9]\d\d \d{3}(?![\d,]| \d)|(?<![\d,]|\d\.)\d{1,3}(?:,\d{2,3})*,\d{3}(?!\d)/g;
const part =
  /\d+(?::\d\d|\.\d+)?|[ap]\.m(?![a-z])|o'clock|कि\.मी|கி\.மீ|से\.मी|செ\.மீ|[a-z]+|[\u0900-\u0963\u0966-\u0d7f]+| +|[\s\S]/g;

const plainLink = (text: string) =>
  text
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/[.,!?;:_-]+$/, "")
    .replace(/\/$/, "");
/** The number behind a link to a WhatsApp chat. */
const whatsappNumber = (link: string) =>
  /^(?:wa\.me\/\+?|api\.whatsapp\.com\/send\/?\?(?:.*&)?phone=(?:\+|%2b)?)(\d{8,15})(?!\d)/.exec(
    link,
  )?.[1];
/** Not "in 7 days.In case", nor the "1.brass" of a list. But "Kaveri-Pay.In" is one. */
function isWebName(found: string): boolean {
  const [end = "", name = ""] = (found.split("/", 1)[0] ?? "").split(".").reverse();
  if (/^(?:\d+|sq)$/i.test(name)) return false; // "600 sq.ft"
  return (
    !/^[A-Z][a-z]/.test(end) || (/^(?:Com|In|Org|Net|Shop)$/.test(end) && !/^[a-z]/.test(name))
  );
}

const indianDigits =
  /[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\u09e6-\u09ef\u0a66-\u0a6f\u0ae6-\u0aef\u0b66-\u0b6f\u0be6-\u0bef\u0c66-\u0c6f\u0ce6-\u0cef\u0d66-\u0d6f]/g;
/** The digits of every Indian script, and of Arabic, as 0 to 9. */
export function plainDigits(text: string): string {
  return text.replace(indianDigits, (digit) => {
    const code = digit.charCodeAt(0);
    // Each Indian script is 128 letters long, with its digits at the same place.
    return `${code >= 0x900 ? (code & 0x7f) - 0x66 : code & 0xf}`;
  });
}
/** "５００", "𝟓𝟎𝟎" and "₨". Only these: "5½" must not become 51/2. */
const fancyDigits = /[\uff10-\uff19₨]|\ud835[\udfce-\udfff]/g;
const plainText = (text: string) =>
  plainDigits(text.normalize("NFC").replace(fancyDigits, (one) => one.normalize("NFKC")))
    .replace(/[\u200b-\u200d\u2060\ufeff*`\\]/g, "")
    .replace(/[‐-―−]/g, "-")
    .replace(/[\t\u00a0\u2000-\u200a\u202f]/g, " ");

/**
 * A number and what it counts. "cell": it stands alone in a table, whose top may say what it is.
 * "": the text doesn't say. A time is in hours: "clock" of 24, "clock?" when it may be am or pm.
 */
type Quantity = {
  value: number;
  kind: string;
  written: number;
  mani?: boolean;
  /** "10 to 7" with nothing behind it: these may be the opening hours. */
  isRange?: boolean;
};
type FoundNumber = Quantity & { text: string; fromWord: boolean; start: number; end: number };
type Facts = {
  /** Emails, phone numbers and codes. */
  exact: string[];
  /** What starts with https://, http:// or www. */
  links: string[];
  /** Words like "yourshop.in" and "Node.js". */
  names: string[];
  quantities: Quantity[];
  /** "Umpteen rupees", an amount in words that we can't read, or an address that we can't. */
  unclear: boolean;
};

function readFacts(original: string, isAnswer = false): Facts {
  const exact: string[] = [];
  const links: string[] = [];
  const names: string[] = [];
  let isBroken = false;
  const take = (fact: string) => {
    exact.push(fact);
    return " ; ";
  };
  /** Before plainText: it takes out signs that change where an address goes. */
  function readAddress(found: string, behind: string): string {
    const [address] = splitEnd(found);
    const url = readUrl(/^www/i.test(address) ? `https://${address}` : address);
    if (!url || !afterAddress.test(behind)) {
      isBroken = true;
      return " ; ";
    }
    const link = plainLink(`${url.host}${url.pathname}${url.search}${url.hash}`);
    const whatsapp = whatsappNumber(link);
    if (whatsapp) return take(whatsapp.slice(-10));
    links.push(link);
    return " ; ";
  }
  let text = original;
  if (/https?:\/\/|www\./i.test(text)) {
    text = text
      .replace(namedLink, (all, name, address) => {
        if (!/^(?:https?:\/\/|www\.)/i.test(address)) return all;
        const [found = ""] = address.match(webAddress) ?? [];
        // The window makes a link only of a whole address.
        return `${name} ${readAddress(found, found === address ? "" : "?")}`;
      })
      .replace(webAddress, (found, at, all) => readAddress(found, all.charAt(at + found.length)));
  }
  text = plainText(text);
  if (text.includes("@")) {
    text = text.replace(email, (found) => take(found.toLowerCase().replace(/[.-]+$/, "")));
  }
  text = text
    .replace(webName, (found) => {
      const name = plainLink(found);
      const whatsapp = whatsappNumber(name);
      if (whatsapp) return take(whatsapp.slice(-10));
      const isName = isWebName(found);
      if (isName || !isAnswer) names.push(name);
      return isName ? " ; " : found;
    })
    .toLowerCase()
    .replace(date, (all, y1, m1, d1, d2, _, m2, y2) => {
      let [day, month] = [d1 ?? d2, m1 ?? m2];
      if (month > 12) [day, month] = [month, day];
      const name = monthNames[month - 1];
      return name ? `${day} ${name} ${(y1 ?? y2).padStart(4, "20")}` : all;
    })
    .replace(phone, (found) => take(found.replace(/\D/g, "").replace(/^0+/, "").slice(-10)))
    .replace(splitNumber, (found) => found.replace(/[ ,]/g, ""));

  const parts = text.match(part) ?? [];
  const at = (i: number) => parts[i] ?? "";
  /** The next part that isn't a space, in either direction. */
  const skip = (i: number, step: 1 | -1) => (at(i).startsWith(" ") ? i + step : i);
  const isNumber = (i: number) => {
    const code = parts[i]?.charCodeAt(0) ?? 0;
    return code >= 48 && code <= 57;
  };
  const isWord = (i: number) => /^[a-z\u0900-\u0d7f]/.test(at(i));

  const found: FoundNumber[] = [];
  const ones: Quantity[] = [];
  const hasTable = text.includes("|");
  let priceLine = false;
  let end = 0; // of the last number and its unit

  /** What the number counts, by the words behind it. */
  function behind(from: number, value: number, isMoney: boolean) {
    let i = from;
    let times = 1;
    let last = from;
    if (/^(?:st|nd|rd|th)$/.test(at(i))) last = ++i;
    for (;;) {
      while (/^(?: +|[-+])$/.test(at(i))) i++;
      const word = at(i);
      if (word === "/" && at(i + 1) === "-") return { kind: "money", times, end: i + 2 };
      const by = Number(timesOf(word)) || (word === "l" && isMoney ? 100_000 : 0);
      if (by) {
        times = by;
        last = i + 1;
      } else if (!between.has(word)) {
        const after = at(skip(i + 1, 1));
        let kind = (value <= 31 && monthOf(word)) || unitOf(word);
        // "Sizes above 5 may take longer" has no date in it.
        if (kind === "may" && /^(?!(?:to|and|or|is|at|only|till|until)$)[a-z]/.test(after))
          kind = "";
        if (kind === "mani" && /^(?:nera|நேர)/.test(after)) kind = "hour";
        // "One day before the function", and the "₹" of "Buy 2 ₹500" is the next number's.
        if (kind === "day" && value === 1 && isEarlier.test(after)) kind = "";
        const isNext = isNumber(skip(at(i + 1) === "." ? i + 2 : i + 1, 1));
        if (/^(?:[₹$€£]|rs|inr)$/.test(word) && isNext) kind = "";
        return { kind, times, end: kind ? i + 1 : last };
      }
      i++;
    }
  }

  function addNumber(start: number, next: number, value: number, fromWord: boolean) {
    let before = skip(start - 1, -1);
    if (at(before) === "." || at(before) === ":") before = skip(before - 1, -1);
    const word = before >= end ? at(before) : "";
    const isMoney = unitOf(word) === "money";
    const unit = behind(next, value, isMoney);
    const month = fromWord || value > 31 ? "" : monthOf(word);
    let kind = month || unit.kind;
    if (kind === "day" && fromWord && /^(?:may|might)$/.test(word)) kind = ""; // "you may one day"
    if (isMoney || unitOf(word) === "$") kind = unitOf(word);
    else if (at(start).includes(":")) kind ||= "oclock";
    if (!kind && !fromWord) kind = partOfDay(word);
    const one: FoundNumber = {
      value: value * unit.times,
      written: value,
      kind,
      text: fromWord ? `${value}` : at(start),
      fromWord,
      start,
      end: unit.end,
    };
    if (/^(?:am|pm|oclock|mani)$/.test(kind)) one.kind = "clock?";
    if (one.kind === "clock?") {
      one.mani = kind === "mani";
      const [hour = 0, minutes = 0] = one.text.split(/[:.]/).map(Number);
      const day = /^(?:am|pm)$/.test(kind) ? kind : partOfDay(word);
      // "रात 1 बजे" is after midnight.
      const isKnown = hour > 12 || kind === "am" || kind === "pm" || (day && hour > 3 && hour < 12);
      const isLate = hour <= 12 && day === "pm";
      if (isKnown) one.kind = "clock";
      one.value =
        (isKnown && hour > 12 ? hour : (hour % 12) + (isKnown && isLate ? 12 : 0)) + minutes / 60;
    }
    if (!one.kind && !fromWord) {
      // The 12 of "SAVE12". But "13x72" is a size.
      if (/^[a-z]+$/.test(at(start - 1)) && !(at(start - 1) === "x" && isNumber(start - 2))) {
        let [from, to] = [start - 1, start + 1];
        while (from > end && /^(?:[a-z\d.]+|-)$/.test(at(from - 1))) from--;
        while (/^(?:[a-z\d.]+|-)$/.test(at(to))) to++;
        exact.push(
          parts
            .slice(from, to)
            .join("")
            .replace(/[.-]+$/, ""),
        );
        one.kind = "code";
        one.end = to;
      } else if (priceLine) one.kind = "price?";
      else if (hasTable && isAlone(start)) one.kind = "cell";
    }
    found.push(one);
    end = one.end;
  }
  /** Is it all there is in a table's cell, or part of a range that is? */
  function isAlone(start: number): boolean {
    let [from, to] = [start - 1, start + 1];
    const isPart = (i: number) => isNumber(i) || /^(?: +|-|to|x)$/.test(at(i));
    while (start - from < 8 && isPart(from)) from--;
    while (to - start < 8 && isPart(to)) to++;
    return at(from) === "|" && at(to) === "|";
  }

  for (let i = 0; i < parts.length; i++) {
    const word = parts[i] ?? "";
    if (word === " ") continue; // most of them
    if (word === "\n") priceLine = false;
    else if (isNumber(i)) {
      addNumber(i, i + 1, Number(word.replace(":", ".")), false);
      i = Math.max(i, end - 1);
    } else if (priceWords.has(word)) priceLine = true;
    else if (word === "/" || word === "per" || word === "प्रति") {
      // "₹700 per day" is ₹700 for one day.
      const kind = unitOf(at(skip(i + 1, 1)));
      if (kind) ones.push({ value: 1, written: 1, kind });
    } else {
      const isOne = (word === "a" || word === "an") && promises.has(at(skip(i - 1, -1)));
      let value = isOne ? 1 : (numberWords.get(word) ?? 0);
      if (!value) continue;
      let next = i + 1;
      // "Twenty five", "forty-eight" and "five hundred". Longer ones we don't read.
      const second = /^[ -]+$/.test(at(next)) ? (numberWords.get(at(next + 1)) ?? 0) : 0;
      if (second && (second === 100 ? value < 10 : value >= 20 && value < 100 && second < 10)) {
        value = second === 100 ? value * 100 : value + second;
        next += 2;
      }
      addNumber(i, next, value, true);
      i = Math.max(next, end) - 1;
    }
  }

  // "2 to 4 days", "36, 38 and 40 inches": the unit counts for all. "₹500 - 700": the sign too.
  const gap = (one: FoundNumber, next: FoundNumber) =>
    parts.slice(one.end, next.start).join("").trim();
  const isOpen = ({ kind }: Quantity) => kind === "" || kind === "cell" || kind === "price?";
  for (let i = found.length - 2; i >= 0; i--) {
    const [one, next] = [found[i], found[i + 1]];
    if (!one || !next || !isOpen(one) || isOpen(next) || !listWords.has(gap(one, next))) continue;
    if (one.fromWord && gap(one, next) === ",") continue;
    one.kind = next.kind === "clock" ? "clock?" : next.kind;
    if (one.kind === "clock?") {
      const [hour = 0, minutes = 0] = one.text.split(/[:.]/).map(Number);
      one.value = (hour % 12) + minutes / 60;
    }
  }
  for (let i = 1; i < found.length; i++) {
    const [one, next] = [found[i - 1], found[i]];
    // "opens: 10:00, closes: 19:00" counts to 24, so 10:00 isn't 10 pm.
    if (one?.kind === "clock?" && one.text.includes(":") && next?.kind === "clock") {
      if (Number.parseInt(next.text, 10) > 12) one.kind = "clock";
    }
    if (!one || !next || !isOpen(next) || !rangeWords.has(gap(one, next))) continue;
    if (isOpen(one) && !isWord(skip(next.end, 1))) one.isRange = next.isRange = true;
    if (one.kind === "money" || one.kind === "$" || monthNames.includes(one.kind))
      next.kind = one.kind;
  }

  const covered = (i: number) => found.some((one) => i >= one.start - 3 && i < one.end);
  // "Five thousand three hundred" in words: we would read only its last part.
  const isLong = found.some((one, i) => {
    const next = found[i + 1];
    return one.fromWord && next?.fromWord && /^(?:and)?$/.test(gap(one, next));
  });
  const isPart = found.some((one) => one.fromWord && isFraction.test(at(skip(one.start - 1, -1))));
  const unclear =
    isAnswer &&
    (isBroken ||
      isLong ||
      isPart ||
      parts.some((word, i) => {
        const isMoney = isMoneyWord.test(word);
        if ((!isMoney && !isDayWord.test(word)) || covered(i)) return false;
        let before = i;
        do before = skip(before - 1, -1);
        while (between.has(at(before)) || at(before) === "-");
        return (
          isWord(before) && (isMoney ? !noNumber.has(at(before)) : likeNumber.test(at(before)))
        );
      }));
  const quantities: Quantity[] = found.filter((one) => !one.fromWord || !isOpen(one));
  return {
    exact,
    links,
    names,
    unclear,
    quantities: isAnswer ? quantities : quantities.concat(ones),
  };
}

// ---- Checking a sentence ----

/** Small numbers that count nothing we know stay unchecked: "we have 3 colours: red, blue, green". */
const worthChecking = ({ value, kind }: Quantity) =>
  kind === "" || kind === "cell" || kind === "price?"
    ? value >= 10 || !Number.isInteger(value)
    : kind !== "code" && !(kind === "piece" && value === 1);

/** Does this text name a price, a number with a unit, a date, a phone number, an email or a link? */
export function hasFact(text: string): boolean {
  const { exact, links, names, quantities } = readFacts(
    text.replace(/^\s*\d{1,2}[.)]\s/, ""),
    true,
  );
  return [...exact, ...links, ...names].length > 0 || quantities.some(worthChecking);
}

const key = (value: number, kind: string) => `${Math.round(value * 10_000)} ${kind}`;
const inSmallUnits = ({ value, kind }: Quantity): [number, string] => {
  const [unit, times] = sameAs[kind] ?? [kind, 1];
  return [value * times, unit];
};

/**
 * A text that an answer may take its facts from. A plain one is the owner's or the visitor's own. On a
 * page others can write too, in a review or a comment, so its links only count to the `websites` of the
 * business: a link is how a stranger would lead visitors away. Its words like "Amazon.in" and "Node.js" do
 * count, because nobody can tap them.
 */
export type Source = string | { page: string; websites: string[] };

/** Everything that the sources allow, each as a short text. */
function readSources(sources: Source[]): Set<string> {
  const known = new Set<string>();
  const websites = new Set<string>();
  let own = "";
  let pages = "";
  for (const source of sources) {
    if (typeof source === "string") own += `${source}\n`;
    else {
      pages += `${source.page}\n`;
      for (const website of source.websites) websites.add(website);
    }
  }
  const isOwn = (host: string) =>
    [...websites].some((website) => host === website || host.endsWith(`.${website}`));
  for (const website of websites) allowLink(known, website);
  addFacts(known, own, () => true);
  addFacts(known, pages, isOwn);
  return known;
}

/** An answer may write it with https:// and without. */
const allowLink = (known: Set<string>, link: string) =>
  known.add(`link ${link}`).add(`name ${link}`);

function addFacts(known: Set<string>, text: string, isWanted: (host: string) => boolean): void {
  const { exact, links, names, quantities } = readFacts(text);
  for (const fact of exact) known.add(fact);
  for (const name of names) known.add(`name ${name}`);
  for (const link of [...links, ...names]) {
    const host = link.split(/[/?#]/, 1)[0] ?? "";
    if (!isWanted(host)) continue;
    allowLink(known, link);
    // The website itself and the link without "?..." are fine too.
    allowLink(known, host);
    allowLink(known, plainLink(link.split("?", 1)[0] ?? ""));
  }
  for (const quantity of quantities) {
    const { value, kind, written } = quantity;
    known.add(key(...inSmallUnits(quantity)));
    known.add(key(value, "any")).add(key(written, "any"));
    if (kind === "clock" || kind === "clock?") known.add(key(value % 12, "half"));
    if (quantity.isRange) known.add(key(written, "range"));
    if (kind === "price?") known.add(key(value, "money")).add(key(value, ""));
  }
}

function isKnown(quantity: Quantity, known: Set<string>): boolean {
  const { value, kind, written, mani } = quantity;
  const has = (...keys: [number, string][]) => keys.some((one) => known.has(key(...one)));
  const timeOf = (hours: number) => Math.floor(hours) + (hours % 1) / 0.6; // 10.30 as hours
  switch (kind) {
    case "":
    case "cell":
    case "price?":
      // "From 10.30 to 7": 10.3 is a time too.
      return (
        has([value, "any"]) || (!Number.isInteger(value) && has([timeOf(written) % 12, "half"]))
      );
    case "clock":
    case "clock?": {
      const said: [number, string][] =
        kind === "clock"
          ? [
              [value, "clock"],
              [value % 12, "clock?"],
            ]
          : [[value % 12, "half"]];
      // In everyday Tamil "3 மணி" is also 3 hours.
      if (mani) said.push([written * 60, "minute"]);
      const bare = [written, written + 12, written - 12].flatMap((hour): [number, string][] => [
        [hour, "range"],
        [hour, "cell"],
      ]);
      return has(...said, ...bare);
    }
    default: {
      const [amount, unit] = inSmallUnits(quantity);
      if (has([amount, unit])) return true;
      if (kind === "$" || monthNames.includes(kind)) return false;
      // A page that has only the number, as in "Shop No. 8", doesn't say that it is 8 km.
      return has([value, "cell"]) || (kind === "piece" && has([value, ""]));
    }
  }
}

const isBody = wordSet(
  `chest bust waist hip hips chhati chhaati chati chaati seena seene kamar kulha kulhe
  marbu maarbu marbalavu maarbalavu iduppu idupu iduppalavu idupalavu
  छाती सीना सीने चेस्ट बस्ट कमर वेस्ट हिप हिप्स कूल्हा कूल्हे कूल्हों
  மார்பு மார்பளவு இடுப்பு இடுப்பளவு செஸ்ட் பஸ்ட் வெயிஸ்ட் ஹிப்`,
);
/** What may stand between a number and "chest". */
const besideSize = wordSet(
  `: = - " in is of my size sizes measurement measurements around about round
  mera meri mere ka ki ke hai naap nap en enga alavu suttralavu irukku iruku
  मेरा मेरी मेरे का की के है साइज साइज़ नाप माप என் அளவு சுற்றளவு சைஸ் இருக்கு`,
);
const isBetweenSize = (word: string) => besideSize.has(word) || unitOf(word) === "inch";
/**
 * The sizes a visitor gives of a body, in inches: the 36 of "36 chest", in India nobody writes the unit. Not
 * "36 cm chest", "₹36" or "36 people".
 */
function bodySizes(messages: string[]): Set<number> {
  const sizes = new Set<number>();
  for (const message of messages) {
    const text = plainText(message)
      .toLowerCase()
      .replace(/\bchest of drawers\b/g, ";")
      .replace(splitNumber, (found) => found.replace(/[ ,]/g, ""));
    const words = (text.match(part) ?? []).filter((word) => !word.startsWith(" "));
    // Also when it is said only now: "my chest is 36", and then "in cm".
    if (words.some((word) => /^(?:cm|mm)$/.test(unitOf(word)))) {
      sizes.clear();
      continue;
    }
    /** The first word that isn't only between, at most 4 away. */
    const beside = (from: number, step: 1 | -1) => {
      let i = from + step;
      while (Math.abs(i - from) < 4 && isBetweenSize(words[i] ?? "")) i += step;
      return words[i] ?? "";
    };
    words.forEach((word, i) => {
      const size = /^\d+(?:\.\d+)?$/.test(word) ? Number(word) : 0;
      if (size < 10 || size > 80) return;
      const [before, after] = [beside(i, -1), beside(i, 1)];
      // "₹36", "Rs. 36" and "chest 36 days" count something else.
      const isMoney = unitOf(before === "." ? (words[i - 2] ?? "") : before) !== "";
      if (isMoney || (!isBody.has(after) && unitOf(after) !== "")) return;
      if (isBody.has(before) || isBody.has(after)) sizes.add(size);
    });
  }
  return sizes;
}

/**
 * Tells whether every fact in a sentence is in the sources. Reads the sources once, when needed. `visitor`: the
 * visitor's own messages, whose "36 chest" allows "36 inches".
 */
export function factChecker(
  sources: Source[],
  visitor: string[] = [],
): (sentence: string) => boolean {
  let known: Set<string> | undefined;
  let sizes: Set<number> | undefined;
  const isOwnSize = ({ kind, value }: Quantity) => {
    if (kind !== "inch") return false;
    sizes ??= bodySizes(visitor);
    return sizes.has(value);
  };
  return (sentence) => {
    const { exact, links, names, quantities, unclear } = readFacts(sentence, true);
    if (unclear) return false;
    const facts = quantities.filter(worthChecking);
    const texts = [
      ...exact,
      ...links.map((link) => `link ${link}`),
      ...names.map((name) => `name ${name}`),
    ];
    if (texts.length === 0 && facts.length === 0) return true;
    known ??= readSources(sources);
    const all = known;
    return (
      texts.every((fact) => all.has(fact)) &&
      facts.every((fact) => isKnown(fact, all) || isOwnSize(fact))
    );
  };
}

// ---- Cutting the stream into sentences ----

const sentenceEnd = /\n+|।+["'”’)\]*]*\s*|[.?!…]+["'”’)\]*]*\s+/g;
// "Rs. 500", "No. 12", "Jan. 14", "R.S. Puram", "7 p.m. today", "रु. 500", and the "1. " of a list.
const endMarks = `.?!…।"'”’)]* \n\t`;
const abbreviation =
  /(?:^|[^a-z\u0900-\u0d7f])(?:rs|inr|nos?|dr|mrs?|ms|st|vs|approx|etc|ph|tel|mob|smt|jan|feb|mar|apr|aug|sept?|oct|nov|dec|mon|tues?|wed|thu|fri|sat|sun|[a-z]|रु|रू|ரூ)$/i;
const listNumber = /^\s*(?:[-*•] *)?\d{1,3}$/;

/** Where the first whole sentence ends, 0 when there is none yet. Looks from `from` on. */
function firstSentence(text: string, from = 0): number {
  sentenceEnd.lastIndex = from;
  for (let match = sentenceEnd.exec(text); match; match = sentenceEnd.exec(text)) {
    const { 0: mark, index } = match;
    const before = text.slice(Math.max(0, index - 12), index); // no abbreviation is longer
    const isEnd = !/^\.(?!\.)/.test(mark) || !abbreviation.test(before);
    if (isEnd && !(mark.startsWith(".") && index < 12 && listNumber.test(before))) {
      return index + mark.length;
    }
  }
  return 0;
}

/** However the AI writes our mark. But not "if there is no answer at the door". */
const saysNoAnswer = (text: string) =>
  /NO[\W_]*ANSWER/.test(text) ||
  /no[-_]*answer|^\W*(?:answer\W+)?no answer(?: available| found)?\W*(?:$|[:.,-])/i.test(text);
/** What a model says to itself: marks around its thinking, or talk about "the user". */
const isThinking =
  /<\||\|>|<\/?think|^\W*(?:(?:okay|ok|so|hmm|well|now)\W+)?the (?:user|visitor)(?:'s (?:question|message)| (?:is |has |just )*(?:ask|want|say|said|need|wrote|greet))/i;

/** Says why a sentence may not be shown, or nothing when it may. Give it an answer's sentences in order. */
function sentenceChecker(
  sources: Source[],
  visitor?: string[],
): (sentence: string) => AnswerEnd["because"] {
  const isTrue = factChecker(sources, visitor);
  let listed = 0;
  let isFirst = true;
  return (sentence) => {
    const text = sentence.replace(/[\u200b-\u200d\u2060\ufeff\\]/g, "");
    // Later in an answer, "I don't know about the price" is honest, and the rest of it helps.
    if (saysNoAnswer(text) || (isFirst && saysUnknown(text))) return "no_answer";
    isFirst = false;
    const lower = text.toLowerCase();
    if (promptMarks.some((mark) => lower.includes(mark)) || isThinking.test(text)) {
      return "gives_rules_away";
    }
    // The "2. " of a list isn't a fact, but only behind a "1. ".
    const [start = "", number] = /^\s*(\d{1,2})[.)]\s/.exec(sentence) ?? [];
    const isNext = Number(number) === listed + 1;
    if (isNext) listed++;
    return isTrue(isNext ? sentence.slice(start.length) : sentence) ? undefined : "made_up";
  };
}

// The first uses are slow, about 15 ms on a laptop. This way a new Worker pays for them while it
// starts, which has its own limit, and not in the first visitor's request.
const sample = `Silk saree ₹12,500, 5.5 metres. Open 10:00 am to 8:00 pm, closed on 14/01/2027. a@b.co https://b.co/c b.co/d
| Tamil Nadu | 2 to 4 working days | 36 | 10% | Price: 80 | 90000 00001 | 641 002 | KC-S01
तमिलनाडु में डिलीवरी 2 से 4 दिन, सुबह 10 बजे, सात दिन, ₹80। காலை 10 மணி முதல், ஏழு நாட்கள், ரூ. 80\n`;
for (let i = 0; i < 10; i++) {
  const problemWith = sentenceChecker([sample, { page: sample.repeat(3), websites: ["b.co"] }]);
  // It ends with a line break, so there is always a next sentence.
  for (let rest = sample; rest; rest = rest.slice(firstSentence(rest))) problemWith(rest);
}

/**
 * The AI's text as whole sentences that may be shown, spaces included, and how it ended. Stops at
 * the first sentence that may not. When the AI fails before anything was shown, so does this. `visitor`: what
 * the visitor wrote, this question too.
 */
export async function* checkedAnswer(
  text: AsyncIterable<string>,
  sources: Source[],
  visitor?: string[],
): AsyncGenerator<string, AnswerEnd, undefined> {
  const problemWith = sentenceChecker(sources, visitor);
  let waiting = "";
  let seen = 0; // no sentence ends before this place
  let space = "";
  let shown = false;

  const stop = (because: AnswerEnd["because"], stopped?: string): AnswerEnd => ({
    ended: shown ? "cut_short" : "not_found",
    because,
    ...(stopped !== undefined && { stopped: stopped.trim() }),
  });

  try {
    for await (const more of text) {
      waiting += more;
      if (!/[\s।]/.test(more)) continue;
      for (let end = firstSentence(waiting, seen); end > 0; end = firstSentence(waiting)) {
        const sentence = waiting.slice(0, end);
        waiting = waiting.slice(end);
        if (!sentence.trim()) {
          space += sentence; // the line break that came after the "।"
          continue;
        }
        const because = problemWith(sentence);
        if (because) return stop(because, sentence);
        yield shown ? space + sentence : sentence;
        shown = true;
        space = "";
      }
      // The rest may end in a "." whose space is still to come.
      seen = waiting.length;
      while (seen > 0 && endMarks.includes(waiting.charAt(seen - 1))) seen--;
    }
  } catch (error) {
    if (!shown) throw error;
    return stop("broke_off");
  }
  if (waiting.trim()) {
    const because = problemWith(waiting);
    if (because) return stop(because, waiting);
    yield shown ? space + waiting : waiting;
  } else if (!shown) return stop("empty");
  return { ended: "answered" };
}

const list = (words: string) =>
  words
    .normalize("NFC")
    .trim()
    .split(/\s*,\s*/);

const sorry = list(
  `i'm sorry, i am sorry, we're sorry, we are sorry, i'm so sorry, i'm really sorry, sorry, i'm afraid,
  i apologize, i apologise, my apologies, apologies, unfortunately,
  माफ़ कीजिए, माफ़ कीजिएगा, माफ़ करें, माफ कीजिए, माफ कीजिएगा, माफ करें, क्षमा करें, क्षमा कीजिए, सॉरी, खेद है कि, मुझे खेद है कि,
  maaf kijiye, maaf kijiyega, maaf karein, maaf kare, maaf karo, kshama karein, kshama kare,
  மன்னிக்கவும், மன்னிக்க வேண்டும், மன்னிக்கணும், சாரி, mannikkavum, mannikavum, mannikkanum, mannikanum`,
).sort((a, b) => b.length - a.length);

/** Behind one of these, or a comma or a number, comes an answer. */
const but = new Set(
  list(`but, however, though, although, except, लेकिन, मगर, परंतु, किंतु, lekin, magar, par,
  ஆனால், ஆனா, aanal, aanaal, aana`),
);
const answerSigns = /[,;:₹–—\d\u0966-\u096f\u0be6-\u0bef]/;

const news = "(?:information|info|details?|an answer|the answer|data)";
const about =
  "(?: (?:about|on|regarding|for|related|in|to|if|whether|what|when|where|how|who|which|that|this|right now|at the moment|here|available)(?: .*)?)?";
/**
 * For each way of writing: the words for "no", and what is said around them. In Hindi and Tamil the "no" stands
 * at the end, and everything before it is what isn't known. The first use of a pattern costs computing time, so
 * nearly every answer is spared by the words: it has no "no".
 */
const ways: { no: string[]; patterns: RegExp[] }[] = [
  {
    no: "don't, not, didn't, couldn't, can't, cannot, no, isn't",
    said: [
      `^(?:i|we) (?:currently |really |actually )?(?:don't|do not|didn't|couldn't|could not|can't|cannot) (?:currently |seem to )?(?:have|find|see|provide|give you) (?:(?:any|the|that|this|enough|specific|exact|more|further|such) )*${news}${about}$`,
      `^(?:i|we) (?:really |actually )?(?:don't|do not) know${about}$`,
      `^(?:i'm|i am|we're|we are) not (?:sure|certain)${about}$`,
      `^(?:there is|there's) no ${news}${about}$`,
      `^(?:the|that|this) ${news} (?:is not|isn't) (?:available|provided|mentioned|given)${about}$`,
    ],
  },
  {
    no: "नहीं, नही",
    said: [
      "(?:^| )(?:मुझे|हमें) (?:.* )?(?:पता|मालूम|जानकारी) (?:नहीं|नही)(?: है| हैं)?$",
      "(?:^| )(?:मेरे पास|हमारे पास|बारे में) (?:.* )?(?:जानकारी|सूचना) (?:उपलब्ध )?(?:नहीं|नही)(?: है| हैं| मिली)?$",
    ],
  },
  {
    no: "nahi, nahin, nhi",
    said: [
      "(?:^| )(?:mujhe|mujhko|hume|humein|hamein|hame) (?:.* )?(?:pata|maloom|malum|jankari|jaankari|information|info) (?:nahi|nahin|nhi)(?: hai| hain)?$",
      "(?:^| )(?:mere paas|mere pas|hamare paas|hamare pas|humare paas|baare mein|bare mein|baare me|bare me) (?:.* )?(?:jankari|jaankari|information|info|details) (?:available |uplabdh )?(?:nahi|nahin|nhi)(?: hai| hain| mili)?$",
    ],
  },
  {
    no: "இல்லை, இல்லைங்க, கிடைக்கவில்லை, தெரியாது, தெரியவில்லை, தெரியலை, தெரியல",
    said: [
      "(?:^| )(?:தகவல்|தகவல்கள்|விவரம்|விவரங்கள்) (?:.* )?(?:இல்லை|இல்லைங்க|கிடைக்கவில்லை)$",
      "(?:^| )(?:எனக்கு|எனக்குத்|எங்களுக்கு|எங்களுக்குத்) (?:.* )?(?:தெரியாது|தெரியவில்லை|தெரியலை|தெரியல)$",
    ],
  },
  {
    no: "illai, illa, ille, illainga, kidaikala, theriyathu, theriyadhu, theriyaathu, theriyavillai, theriyala",
    said: [
      "(?:^| )(?:thagaval|thakaval|tagaval|vivaram|vivarangal|information|info|details) (?:.* )?(?:illai|illa|ille|illainga|kidaikala)$",
      "(?:^| )(?:enakku|enaku|engalukku) (?:.* )?(?:theriyathu|theriyadhu|theriyaathu|theriyavillai|theriyala)$",
    ],
  },
].map(({ no, said }) => ({
  no: list(no),
  patterns: said.map((pattern) => new RegExp(pattern.normalize("NFC"))),
}));

/**
 * Does a sentence say only that the bot doesn't know? The AI has a mark for that (prompt.ts), and forgets it at
 * times. Then the visitor should get the buttons, and the owner's message back. It is strict: one word of an
 * answer in it, and it is an answer.
 */
export function saysUnknown(sentence: string): boolean {
  if (sentence.length > 160) return false;
  let text = sentence
    .normalize("NFC")
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[*_"“”]/g, "")
    .replace(/[\s.!।]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
  const start = sorry.find(
    (words) => text.startsWith(words) && /^[\s,.!]/.test(text.slice(words.length)),
  );
  if (start) text = text.slice(start.length).replace(/^[\s,.!]+(?:(?:but|that|lekin|लेकिन) )?/, "");
  const words = text.split(" ");
  const way = ways.find(({ no }) => words.some((word) => no.includes(word)));
  if (!way || answerSigns.test(text) || words.some((word) => but.has(word))) return false;
  return way.patterns.some((pattern) => pattern.test(text));
}

// "hiii" and "helloo" are "hi" and "helo" here, on both sides.
const simple = (text: string) =>
  text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\u200b-\u200d]/g, "")
    .replace(/([a-z])\1+/g, "$1");
const list = (words: string) => simple(words).split(/\s*,\s*/);

// Not "sari" for "ok" in Tamil: it is also what people in a shop ask for.
const greetings = list(
  `hi, hello, hey, hai, hiya, greetings, good morning, good afternoon, good evening, good day,
  good night, gm, gn, gud morning, good mrng, good morng, hlo, hy, thanx, thnx, thnks, tq, tqsm, thanks, thank you, thank u, thankyou, thanku, thx, tnx, tks, ty, no thanks,
  ok, okay, okey, okie, k, ok fine, ok done, awesome, bye, goodbye, super, great, nice, cool, perfect, got it,
  salaam, salam, assalamu alaikum, assalamualaikum,
  नमस्ते, नमस्कार, प्रणाम, हैलो, हेलो, हलो, हाय, सुप्रभात, शुभ प्रभात, राम राम, सलाम,
  धन्यवाद, शुक्रिया, थैंक्स, थैंक्यू, थैंक यू, ठीक है, ठीक, अच्छा, ओके,
  namaste, namasthe, namaskar, namaskaram, pranam, ram ram, suprabhat, dhanyavad, dhanyavaad,
  dhanyawad, dhanyawaad, shukriya, sukriya, theek hai, thik hai, tik hai, theek, thik, acha,
  வணக்கம், காலை வணக்கம், மாலை வணக்கம், ஹாய், ஹலோ, ஹெலோ, நன்றி, நன்றிங்க, வணக்கம்ங்க, சரிங்க, இனிய காலை வணக்கம், தேங்க்ஸ், தேங்க் யூ, சரி, ஓகே,
  vanakkam, vanakam, vanakkam nga, kaalai vanakkam, maalai vanakkam, nandri, nanri, nandringa,
  seri, seringa`,
);
const besides = list(
  `there, sir, madam, mam, maam, bro, brother, sister, anna, akka, bhai, bhaiya, didi, dear, friend,
  team, all, everyone, ji, so much, very much, a lot, for the help, for your help, for help,
  for the info, for the information, again, and,
  जी, सर, मैडम, भाई, भैया, दीदी, आपका, आपको, बहुत, और,
  aapka, apka, aapko, bahut, bahot, bohot,
  சார், மேடம், அண்ணா, அக்கா, மிக்க, மிகவும், ரொம்ப, மற்றும்,
  romba, mikka, migavum, saar`,
);

const longestFirst = (words: string[]) => [...words].sort((a, b) => b.length - a.length).join("|");
const onlyGreeting = new RegExp(
  `^ (?:(?:${longestFirst(besides)}) )*(?:${longestFirst(greetings)}) (?:(?:${longestFirst([...greetings, ...besides])}) )*$`,
);

/** A "₹" or a picture of a truck may be the question itself. */
const otherSigns = /[^\p{L}\p{M}\p{N}\s.,!?'"’~…।()\u200b-\u200d-]/u;
const kindSigns = /(?:👋|🙏|👍|😊|🙂|😀|😄|🌹|❤)[\u{1f3fb}-\u{1f3ff}]?\ufe0f?/gu;

/** Our answer to all of them, so it must fit "hi" as well as "thanks" and "bye". */
export const greetingReply = (businessName: string) =>
  `Happy to help! Ask me anything about ${businessName}.`;

/**
 * Is the whole message a greeting or thanks? Then we answer it ourselves: the search finds nothing
 * for "hi", and the AI would cost a message. One word more, and it is a question.
 */
export function isGreeting(message: string): boolean {
  const text = message.replace(kindSigns, "");
  if (message.length > 80 || otherSigns.test(text)) return false;
  const words = simple(text).match(/[\p{L}\p{M}\p{N}]+/gu);
  if (!words) return text !== message && !text.includes("?");
  return onlyGreeting.test(` ${words.join(" ")} `);
}

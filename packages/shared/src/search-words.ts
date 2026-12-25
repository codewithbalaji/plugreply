import { isGreeting } from "./greeting";
import type { PromptInput } from "./prompt";

/**
 * Words that say nothing about what is being asked. The word search wants every word of the
 * question on the page, so these would make it miss. Tuned with `pnpm evals`.
 */
const commonWords = new Set(
  `
  a an the this that these those it its is am are was were be been being do does did done doing
  have has had having will would shall should can could may might must
  i me my mine we us our ours you your yours he she they them their u ur r im
  what whats which who whom when where why how
  and or not no but if then so than as at by for from in into of off on onto to up with without
  about above after all any before below between over under per
  there here some just only also too very more most much many
  don t s ll re ve m d doesn didn isn won cant can
  hi hello hey please pls plz thanks thank ok okay yes sir madam
  tell know want wanna need like get got give let say show help ask

  है हैं हूँ हूं हो था थी थे होगा होगी होंगे का की के को से में पर और या भी ही तो ने तक लिए
  क्या कब कहाँ कहां कौन कौनसा कैसे कैसा कैसी कितना कितने कितनी क्यों किस
  मैं मुझे मेरा मेरी मेरे हम हमें आप आपका आपकी आपके यह ये वह वो इस उस एक नहीं
  कर करें करते करना करूँ करूं सकता सकती सकते रहा रही रहे चाहिए बताओ बताइए कृपया जी नमस्ते

  என்ன எப்போது எப்ப எங்கே எங்க எப்படி எவ்வளவு எத்தனை யார் ஏன் எந்த
  நான் எனக்கு என் நாங்கள் எங்கள் நீங்கள் உங்கள் உங்களுக்கு அது இது இந்த அந்த ஒரு
  உள்ளதா உண்டா இருக்கா இருக்கிறதா இருக்கு முடியுமா வேண்டும் வேணும் ஆகும் ஆகுமா ஆகிறது
  செய்ய செய்வது சொல்லுங்கள் தயவுசெய்து மற்றும் அல்லது வணக்கம்

  hai hain hoon hu ho tha thi hoga hogi ka ki ke ko se mein mai main par aur ya bhi hi toh ne tak liye
  kya kab kahan kaha kaun kaunsa kaise kaisa kaisi kitna kitne kitni kyu kyun kis
  mujhe mera meri mere hum aap aapka aapki aapke yeh ye woh wo ek nahi nahin
  kar kare karna karte karu sakta sakti sakte raha rahi rahe chahiye batao bataiye milega milegi milta

  enna eppo eppothu enga enge epdi eppadi evlo evvalavu ethana yaar yen entha
  naan enakku en naanga neenga unga ungal ungalukku athu ithu intha antha oru
  iruka irukka irukku iruku unda undu mudiyuma venum vendum aagum aaguma sollunga panna
  pannanum la da ah
  `
    .split(/\s+/)
    .filter(Boolean),
);

/**
 * "What is your email id" is how India asks for an email, and pages don't say "id". Then the word search missed the
 * contact page. Not "email id proof", and no other id. "gmail id" too, because the address needn't be at Gmail.
 */
const emailId =
  /(?<![\p{L}\p{N}])(?:e[\s-]?|g)?mail[\s_-]*ids?(?![\p{L}\p{M}\p{N}]|[\s-]+(?:proof|card)s?\b)/gu;

/**
 * The words of a question worth searching for, "" when none are left. Only letters and numbers
 * come out, and "or" is a common word, so nothing in it can be a command to Postgres.
 */
export function searchWords(question: string): string {
  // The two hidden joiners belong inside Hindi words.
  const words = question
    .normalize("NFC")
    .toLowerCase()
    .replace(emailId, "email")
    .match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}\u200c\u200d]*/gu);
  return [...new Set(words)].filter((word) => !commonWords.has(word)).join(" ");
}

/**
 * What to search for, by meaning and by words. The question before helps the meaning, or "and how much is
 * it?" finds nothing. A greeting before says nothing. Its words would only get in the way, because every word
 * must be on the page: they count only when the new question has none.
 */
export function searchFor(question: string, history: PromptInput["history"]) {
  const before = history.findLast(
    ({ from, text }) => from === "visitor" && !isGreeting(text),
  )?.text;
  const meaning = before ? `${before}\n${question}` : question;
  return { meaning, words: searchWords(question) || searchWords(meaning) };
}

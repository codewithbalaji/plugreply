/** Limits on what people type and how fast. The database checks some of the same ones. Plan limits live in the plans table. */
export const limits = {
  botName: 40,
  storeName: 60,
  question: 300,
  answer: 2000,
  pdfBytes: 10 * 1024 * 1024, // the bucket refuses more too
  pdfName: 200,
  // A logo, once the owner's browser has made it small. The bucket has the same size limit, and a test compares them
  logoFileBytes: 10 * 1024 * 1024, // what the owner picks. It never leaves the phone, and photos are 3 to 8 MB
  logoBytes: 100 * 1024,
  logoPixels: 128, // wide and high. It is shown at 34
  websites: 3, // where one bot's button may work. The bots table has the same number, and a test compares them

  // How the bot looks and answers
  welcome: 200,
  suggestions: 3,
  suggestion: 60,
  buttonText: 20,
  avoidTopics: 10,
  avoidTopic: 60,
  unknownReply: 300,

  // An owner's password
  passwordLetters: 10, // at least. Supabase refuses shorter ones too, and a test compares them
  passwordBytes: 72, // Supabase takes no longer one

  // So many days after deleting the account the owner can keep it. The database has the same number, and a test compares
  // them
  keepDays: 7,

  // A visitor's chat
  message: 500,
  chatQuestions: 30, // begin_message has the same number, and a test compares them
  pageUrl: 2000,

  // The form for a name and phone. save_lead has the same three numbers, and a test compares them
  leadName: 80, // the leads table refuses more too
  email: 254, // here too
  consentText: 200,
  leadTries: 5, // in one chat
  leadsPerBot: 100, // new ones in 24 hours
  leadEmails: 5, // for one bot, on one day in India

  // A piece less similar to the question than this doesn't answer it, unless all its words are in it (docs/03).
  // The chat worker and the evals both use it. Tuned with `pnpm evals search.eval`.
  similar: 0.5,

  // How often in one minute
  messagesPerChat: 20,
  requestsPerIp: 60, // for looks and logos that are not a saved answer
  windowsPerIp: 60, // on its own, so nobody's questions about looks close a neighbour's window
  messagesPerBot: 30, // the free AI gives all businesses about 360 answers a day
  newChatsPerIp: 30, // many phones in India share one address
};

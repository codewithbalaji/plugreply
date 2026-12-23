/** Limits on what owners type. The database checks the same ones. Plan limits live in the plans table. */
export const limits = {
  botName: 40,
  storeName: 60,
  question: 300,
  answer: 2000,
  pdfBytes: 10 * 1024 * 1024, // the bucket refuses more too
  pdfName: 200,
};

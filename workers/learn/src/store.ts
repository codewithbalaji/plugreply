import type { Db } from "@plugreply/db/client";
import * as functions from "@plugreply/db/functions";

type Input<F extends (db: Db, input: never) => unknown> = Parameters<F>[1];

/** The database functions this Worker uses. */
export const createStore = (db: Db) => ({
  getJob: (input: Input<typeof functions.getJob>) => functions.getJob(db, input),
  addSources: (input: Input<typeof functions.addSources>) => functions.addSources(db, input),
  failJob: (input: Input<typeof functions.failJob>) => functions.failJob(db, input),
  nameBusiness: (input: Input<typeof functions.nameBusiness>) => functions.nameBusiness(db, input),
  getRound: (input: Input<typeof functions.getRound>) => functions.getRound(db, input),
  pauseJob: (input: Input<typeof functions.pauseJob>) => functions.pauseJob(db, input),
  resumeJob: (input: Input<typeof functions.resumeJob>) => functions.resumeJob(db, input),
  getSource: (input: Input<typeof functions.getSource>) => functions.getSource(db, input),
  replaceSourceChunks: (input: Input<typeof functions.replaceSourceChunks>) =>
    functions.replaceSourceChunks(db, input),
  setSourceStatus: (input: Input<typeof functions.setSourceStatus>) =>
    functions.setSourceStatus(db, input),
  getFaq: (input: Input<typeof functions.getFaq>) => functions.getFaq(db, input),
  failFaq: (input: Input<typeof functions.failFaq>) => functions.failFaq(db, input),
  learnFaq: (input: Input<typeof functions.learnFaq>) => functions.learnFaq(db, input),
  getPdf: (input: Input<typeof functions.getPdf>) => functions.getPdf(db, input),
  failPdf: (input: Input<typeof functions.failPdf>) => functions.failPdf(db, input),
  learnPdf: (input: Input<typeof functions.learnPdf>) => functions.learnPdf(db, input),
  finishJobStep: (input: Input<typeof functions.finishJobStep>) =>
    functions.finishJobStep(db, input),
  alertsToQueue: () => functions.alertsToQueue(db),
  claimAlert: (input: Input<typeof functions.claimAlert>) => functions.claimAlert(db, input),
  finishAlert: (input: Input<typeof functions.finishAlert>) => functions.finishAlert(db, input),
});

export type Store = ReturnType<typeof createStore>;

import type { Db } from "@plugreply/db/client";
import {
  endExpiredPlans,
  forgetExpiredFiles,
  listExpiredFiles,
  purgeExpiredHistory,
} from "@plugreply/db/functions";
import type { Files } from "@plugreply/shared/files";

// On the free plan one run may ask other servers 50 times. 1 for the plans, 20 for chats, 7 x 3 for files,
// 3 for the morning email and 2 for the owners' emails (both in index.ts): 47 at most.
const maxChatCalls = 20; // 200 chats each
const maxFileRounds = 7; // 100 files each
const callMs = 10_000;

/** Its request may still arrive. That does no harm: every call here can run twice. */
class TooSlow extends Error {
  override name = "TooSlow";
}

export async function inTime<T>(work: Promise<T>): Promise<T> {
  let timer: number | null = null;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TooSlow()), callMs);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Each night: plans whose time is over, old chats, then the files that are left over. What doesn't fit or fails,
 * the next night does. Never throws, and may run twice, also at the same moment. Gives how many of the three failed.
 */
export async function cleanUp(db: Db, files: Pick<Files, "remove">): Promise<number> {
  const started = Date.now();
  const done = { ended: 0, overdue: 0, chats: 0, files: 0 };
  let step = "";
  let failed = 0;
  const call = <T>(name: string, work: Promise<T>) => {
    step = name;
    return inTime(work);
  };

  async function plans() {
    const { ended, overdue } = await call("end_plans", endExpiredPlans(db));
    Object.assign(done, { ended, overdue });
  }
  async function chats() {
    for (let i = 0; i < maxChatCalls; i++) {
      const deleted = await call("delete_chats", purgeExpiredHistory(db));
      if (deleted === 0) return;
      done.chats += deleted;
    }
  }
  async function leftOverFiles() {
    for (let i = 0; i < maxFileRounds; i++) {
      const keys = await call("list_files", listExpiredFiles(db));
      if (keys.length === 0) return;
      await call("delete_files", files.remove(keys));
      done.files += keys.length;
      await call("forget_files", forgetExpiredFiles(db, { keys })); // only now: they are really gone
    }
  }

  // When the plans fail, the chats may still go: each account has its old plan for one more night.
  for (const part of [plans, chats, leftOverFiles]) {
    try {
      await part();
    } catch (error) {
      failed++;
      // Codes only: the text of an error can hold a file's name.
      const { name, code } = error as { name?: unknown; code?: unknown };
      console.error({ event: "clean_up_failed", step, name, code });
    }
  }
  console.log({ event: "clean_up", ...done, ms: Date.now() - started });
  return failed;
}

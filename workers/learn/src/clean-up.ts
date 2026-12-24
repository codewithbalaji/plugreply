import type { Db } from "@plugreply/db/client";
import { forgetExpiredFiles, listExpiredFiles, purgeExpiredHistory } from "@plugreply/db/functions";
import type { Files } from "@plugreply/shared/files";

// On the free plan one run may ask other servers 50 times. These ask 20 and 9 x 3 times, so 47 at most.
const maxChatCalls = 20; // 200 chats each
const maxFileRounds = 9; // 100 files each
const callMs = 10_000;

/** Its request may still arrive. That does no harm: every call here can run twice. */
class TooSlow extends Error {
  override name = "TooSlow";
}

async function inTime<T>(work: Promise<T>): Promise<T> {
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
 * Each night: old chats, then the files that are left over. What doesn't fit or fails, the next night does.
 * Never throws, and may run twice, also at the same moment.
 */
export async function cleanUp(db: Db, files: Pick<Files, "remove">): Promise<void> {
  const started = Date.now();
  const done = { chats: 0, files: 0 };
  let step = "";
  const call = <T>(name: string, work: Promise<T>) => {
    step = name;
    return inTime(work);
  };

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

  for (const part of [chats, leftOverFiles]) {
    try {
      await part();
    } catch (error) {
      // Codes only: the text of an error can hold a file's name.
      const { name, code } = error as { name?: unknown; code?: unknown };
      console.error({ event: "clean_up_failed", step, name, code });
    }
  }
  console.log({ event: "clean_up", ...done, ms: Date.now() - started });
}

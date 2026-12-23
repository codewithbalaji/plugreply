import { limits } from "@plugreply/shared/limits";
import type { PdfResponse } from "@plugreply/shared/schemas/pdfs";
import { useState } from "react";
import { ask, send } from "../../../../../lib/send";
import { upload } from "../../../../../lib/upload";

export type Upload = {
  name: string;
  /** How much of the file has left this phone. */
  percent: number;
  /** The row it belongs to, once it has one. */
  sourceId?: string;
  error?: string;
  /** Starts again where that can help. */
  tryAgain?: () => void;
};

/** Sends one PDF at a time. It lives above the tabs, so an upload goes on while the owner looks at another one. */
export function useUpload(botId: string) {
  const [now, setNow] = useState<Upload>();

  async function start(file: File, old?: string) {
    const name = file.name;
    setNow({ name, percent: 0 });
    // Also when the first try couldn't take it away, because there was no internet.
    if (old) await send("DELETE", `/api/sources/${old}`);

    const body = { botId, name, size: file.size };
    const { data, error } = await ask<PdfResponse>("POST", "/api/uploads/pdf", body);
    if (error !== undefined) {
      setNow({ name, percent: 0, error, tryAgain: () => start(file) });
      return;
    }
    const { sourceId } = data;
    const isThere = await upload(data.uploadUrl, file, (percent) =>
      setNow({ name, percent, sourceId }),
    );
    if (isThere) return finish(name, sourceId);
    // It would hold a place in the plan for nothing.
    const isLeft = await send("DELETE", `/api/sources/${sourceId}`);
    setNow({
      name,
      percent: 0,
      error: "The upload didn't finish. Check your internet and try again.",
      tryAgain: () => start(file, isLeft && sourceId),
    });
  }

  /** The file is there: the bot may read it. */
  async function finish(name: string, sourceId: string) {
    setNow({ name, percent: 100, sourceId });
    const error = await send("POST", `/api/sources/${sourceId}/learn`);
    setNow(
      error
        ? { name, percent: 100, sourceId, error, tryAgain: () => finish(name, sourceId) }
        : undefined,
    );
  }

  return {
    now,
    isBusy: !!now && !now.error,
    start: (file: File) => {
      const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
      let error: string | undefined;
      if (!isPdf) error = "This file isn't a PDF. Choose another one.";
      if (file.size > limits.pdfBytes) error = "This PDF is too big. Choose one of 10 MB or less.";
      if (error) setNow({ name: file.name, percent: 0, error });
      else start(file);
    },
  };
}

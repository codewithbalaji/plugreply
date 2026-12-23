"use client";

import { limits } from "@plugreply/shared/limits";
import type { PdfResponse } from "@plugreply/shared/schemas/pdfs";
import { createContext, type ReactNode, useContext, useRef, useState } from "react";
import { ask, send } from "../lib/send";
import { supabase } from "../lib/supabase";
import { upload } from "../lib/upload";
import { useOwner } from "./Owner";

type Upload = {
  name: string;
  /** How much of the file has left this phone. */
  percent: number;
  /** The row it belongs to, once it may have one. */
  sourceId?: string;
  error?: string;
  /** Starts again where that can help. */
  tryAgain?: () => void;
};
type Uploads = { now?: Upload; isBusy: boolean; start: (file: File) => void };
const UploadContext = createContext<Uploads>({ isBusy: false, start: () => {} });

/** The PDF this phone is sending, on every screen with the menu. */
export const useUpload = () => useContext(UploadContext);

const lookMs = 10_000;
const removed = "This PDF was removed, so we stopped the upload.";

/** Removed on another screen. False when we can't tell. */
async function isGone(sourceId: string) {
  const { data, error } = await supabase()
    .from("sources")
    .select("id")
    .eq("id", sourceId)
    .maybeSingle();
  return !error && !data;
}

/** Sends one PDF at a time. It lives above the screens, so an upload goes on while the owner looks at another one. */
export function UploadProvider({ children }: { children: ReactNode }) {
  const botId = useOwner().bot?.id;
  const [now, setNow] = useState<Upload>();
  /** Uploads that stopped, but may still hold a place in the plan: there was no internet to give it back. */
  const left = useRef(new Set<string>());

  async function begin(file: File, sourceId = crypto.randomUUID() as string) {
    const { name, size } = file;
    setNow({ name, percent: 0 });
    for (const old of left.current) {
      if (old !== sourceId) await send("DELETE", `/api/sources/${old}`);
    }

    const body = { sourceId, botId, name, size };
    const { data, error } = await ask<PdfResponse>("POST", "/api/uploads/pdf", body);
    if (error !== undefined) {
      left.current.add(sourceId); // only the answer may be lost. The same id then finds the same row
      setNow({ name, percent: 0, sourceId, error, tryAgain: () => begin(file, sourceId) });
      return;
    }
    left.current.clear();

    const stop = new AbortController();
    const look = setInterval(async () => {
      if (await isGone(sourceId)) stop.abort();
    }, lookMs);
    const onPercent = (percent: number) => setNow({ name, percent, sourceId });
    const isThere = await upload(data.uploadUrl, file, onPercent, stop.signal);
    clearInterval(look);
    if (isThere) return finish(name, sourceId);
    if (stop.signal.aborted) return setNow({ name, percent: 0, error: removed });

    // It would hold a place in the plan for nothing.
    if (await send("DELETE", `/api/sources/${sourceId}`)) left.current.add(sourceId);
    setNow({
      name,
      percent: 0,
      error: "The upload didn't finish. Check your internet and try again.",
      tryAgain: () => begin(file),
    });
  }

  /** The file is there: the bot may read it. */
  async function finish(name: string, sourceId: string) {
    setNow({ name, percent: 100, sourceId });
    const error = await send("POST", `/api/sources/${sourceId}/learn`);
    if (!error) return setNow(undefined);
    if (await isGone(sourceId)) return setNow({ name, percent: 100, error: removed });
    setNow({ name, percent: 100, sourceId, error, tryAgain: () => finish(name, sourceId) });
  }

  function start(file: File) {
    const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
    let error: string | undefined;
    if (!isPdf) error = "This file isn't a PDF. Choose another one.";
    if (file.size > limits.pdfBytes) error = "This PDF is too big. Choose one of 10 MB or less.";
    if (error) setNow({ name: file.name, percent: 0, error });
    else begin(file);
  }

  return (
    <UploadContext value={{ now, isBusy: !!now && !now.error, start }}>{children}</UploadContext>
  );
}

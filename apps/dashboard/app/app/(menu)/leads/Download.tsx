import { Button } from "@plugreply/ui/button";
import { Download as Icon } from "lucide-react";
import { useEffect, useState } from "react";
import { supabase } from "../../../../lib/supabase";
import { type Enquiry, fileName, fileText } from "./file";

/**
 * Every enquiry of the bot, newest first. It goes on after the last id until nothing comes, so none is left out when
 * others come or go meanwhile, or when the database gives fewer at a time than we ask for.
 */
async function readAll(botId: string) {
  const all: Enquiry[] = [];
  for (let last = "00000000-0000-0000-0000-000000000000"; ; ) {
    const { data, error } = await supabase()
      .from("leads")
      .select("id, name, phone, email, consent_text, consent_at, created_at")
      .eq("bot_id", botId)
      .gt("id", last)
      .order("id")
      .limit(500)
      .abortSignal(AbortSignal.timeout(20_000));
    if (error) throw error;
    const end = data.at(-1);
    if (!end) break;
    all.push(...data);
    last = end.id;
  }
  return all.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}

const howMany = (count: number) => (count === 1 ? "1 enquiry" : `${count} enquiries`);

/** The button "Download". The file is made here in the browser, and goes nowhere else. */
export function Download({ botId, count }: { botId: string; count: number }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [file, setFile] = useState<{ href: string; download: string; count: number }>();

  // An iPhone asks first if it may save the file, so its address stays until there is a newer one.
  useEffect(() => () => URL.revokeObjectURL(file?.href ?? ""), [file]);

  async function make() {
    setBusy(true);
    setFailed(false);
    setFile(undefined);
    try {
      const all = await readAll(botId);
      const blob = new Blob([fileText(all)], { type: "text/csv;charset=utf-8" });
      const made = { href: URL.createObjectURL(blob), download: fileName() };
      Object.assign(document.createElement("a"), made).click();
      setFile({ ...made, count: all.length });
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-ink-muted">
          {howMany(count)}
        </p>
        <Button disabled={busy} onClick={make}>
          <Icon size={20} aria-hidden />
          {busy ? "One moment…" : "Download"}
        </Button>
      </div>
      <div role="status">
        {file && (
          <>
            <p className="mt-3">
              Your file is ready, with {howMany(file.count)}. You can open it in Excel or Google
              Sheets.
            </p>
            {/* Some phones save only what the owner taps. */}
            <a
              href={file.href}
              download={file.download}
              className="flex min-h-12 w-fit items-center rounded-sm font-bold text-action-text underline outline-none focus-visible:shadow-focus"
            >
              Save it again
            </a>
          </>
        )}
      </div>
      {failed && (
        <p role="alert" className="mt-3 font-semibold text-error">
          We couldn't make your file. Check your internet and try again.
        </p>
      )}
    </div>
  );
}

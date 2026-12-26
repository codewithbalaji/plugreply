import { limits } from "@bellreply/shared/limits";
import type { PdfReason } from "@bellreply/shared/schemas/learning";
import { Badge } from "@bellreply/ui/badge";
import { Button } from "@bellreply/ui/button";
import { Card } from "@bellreply/ui/card";
import { EmptyState } from "@bellreply/ui/empty-state";
import { Progress } from "@bellreply/ui/progress";
import { FileText, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useOwner } from "../../../../../components/Owner";
import { inPlan, PlanIsFull, SeePlans } from "../../../../../components/PlanNotice";
import { useUpload } from "../../../../../components/Upload";
import { send } from "../../../../../lib/send";
import { supabase } from "../../../../../lib/supabase";
import { LeftOutBox, LeftOutNotes, withNotes } from "./LeftOut";
import { ListView, pageSize, useList } from "./list";
import { RemoveBox } from "./RemoveBox";
import { lateMs, slowMs, useWatch } from "./watch";

// The database gives the place back after this, because the upload address stops working.
const uploadMs = 2 * 60 * 60_000;
// 10 MB takes about this long on a very slow phone.
const slowUploadMs = 15 * 60_000;

/** `onlyNotes`: only the PDFs where we left something out. */
async function read(botId: string, from: number, onlyNotes: boolean) {
  const db = supabase();
  const signal = AbortSignal.timeout(20_000);
  const listed = db
    .from("sources")
    .select("id, title, status, status_reason, updated_at, file_key, left_out", { count: "exact" })
    .eq("bot_id", botId)
    .eq("type", "pdf");
  const stillUploading = `created_at.gt."${new Date(Date.now() - uploadMs).toISOString()}"`;
  const [pdfs, used, account, notes] = await Promise.all([
    (onlyNotes ? listed.not("left_out", "eq", "{}") : listed)
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, from + pageSize - 1)
      .abortSignal(signal),
    // The plan counts the PDFs of all the owner's bots. Row-level security keeps it to theirs.
    db
      .from("sources")
      .select("id", { count: "exact", head: true })
      .eq("type", "pdf")
      .or(`status_reason.is.null,status_reason.neq.uploading,${stillUploading}`)
      .abortSignal(signal),
    db.from("accounts").select("plans(max_pdfs)").abortSignal(signal).single(),
    withNotes(botId, "pdf"),
  ]);
  // 416: past the end
  if (from > 0 && (pdfs.status === 416 || pdfs.data?.length === 0)) return;
  if (pdfs.error || used.error || account.error || notes.error) throw new Error("Couldn't load");
  return {
    from,
    rows: pdfs.data,
    total: pdfs.count ?? 0,
    used: used.count ?? 0,
    max: account.data.plans.max_pdfs,
    notes: notes.data,
  };
}
type Pdf = NonNullable<Awaited<ReturnType<typeof read>>>["rows"][number];

const textOnly = "Once your bot has learned a PDF, we delete the file and keep only its text.";

/** The PDFs the owner uploaded, and the one that is on its way. */
export function Pdfs({ addAnswer }: { addAnswer: () => void }) {
  const { bot } = useOwner();
  const botId = bot?.id ?? "";
  const upload = useUpload();
  const watch = useWatch<Pdf>();
  const mine = upload.now?.sourceId;
  const isUploading = (pdf: Pdf) => pdf.status_reason === "uploading";
  // A phone's wrong clock must not say that an upload has stopped while it is on its way.
  const waited = (pdf: Pdf) => (isUploading(pdf) ? watch.watched(pdf) : watch.waited(pdf));
  const [showing, setShowing] = useState(false);
  const pdfs = useList((from) => read(botId, from, showing), {
    again: `${showing}`,
    // An upload on another screen that takes this long has stopped, so there is nothing to wait for.
    poll: ({ rows }) =>
      watch.next(rows.filter((pdf) => !isUploading(pdf) || waited(pdf) < slowUploadMs)),
  });
  const [removing, setRemoving] = useState<Pdf>();
  const [fileLeft, setFileLeft] = useState(false);
  const { list } = pdfs;
  const show = (only: boolean) => {
    setShowing(only);
    pdfs.setFrom(0);
  };
  // The last one is removed.
  const isOver = showing && list?.notes.length === 0;
  useEffect(() => {
    if (isOver) setShowing(false);
  }, [isOver]);
  const isFull = !!list && list.used >= list.max;
  const picker = useRef<HTMLInputElement>(null);

  // It got its row, arrived or failed: the list looks different now.
  const step = upload.now && [mine, upload.now.error].join();
  const last = useRef({ step, mine });
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the upload takes a step
  useEffect(() => {
    if (last.current.step === step) return;
    if (last.current.mine) watch.sent(last.current.mine);
    last.current = { step, mine };
    pdfs.setFrom(0); // new ones come first
    pdfs.reload();
  }, [step]);

  const uploadButton = (
    <Button disabled={isFull || upload.isBusy} onClick={() => picker.current?.click()}>
      Upload a PDF
    </Button>
  );

  return (
    <section className="flex flex-col gap-3">
      <input
        ref={picker}
        type="file"
        accept="application/pdf,.pdf"
        aria-label="Choose a PDF"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = ""; // the same file can be chosen again
          if (file) upload.start(file);
        }}
      />
      {list && list.total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-small text-ink-muted">{inPlan(list.used, list.max, "PDFs")}</p>
          {uploadButton}
          <p className="w-full text-small text-ink-muted">{textOnly}</p>
        </div>
      )}
      {isFull && !upload.isBusy && (
        <div className="flex flex-col gap-3">
          <p>
            <PlanIsFull used={list.used} max={list.max} one="a PDF" many="PDFs" />
          </p>
          <SeePlans />
        </div>
      )}
      {fileLeft && (
        <p role="alert">
          Your bot forgot the PDF, but we couldn't delete its file yet. We'll try again the next
          time you add or remove a PDF.
        </p>
      )}
      {upload.now && <UploadCard now={upload.now} />}
      {list && list.notes.length > 0 && (
        <LeftOutBox
          botId={botId}
          what="PDF"
          rows={list.notes}
          showing={showing}
          setShowing={show}
        />
      )}
      <ListView
        of={pdfs}
        what="PDFs"
        empty={
          !upload.isBusy && (
            <EmptyState
              icon={<FileText size={32} aria-hidden />}
              title="No PDFs yet"
              action={uploadButton}
            >
              Upload a price list, a menu or a brochure of up to {limits.pdfBytes / 1024 ** 2} MB.{" "}
              {textOnly}
            </EmptyState>
          )
        }
      >
        {list?.rows.map((pdf) =>
          upload.own[pdf.id] === "here" ? null : (
            <PdfRow
              key={pdf.id}
              pdf={pdf}
              list={list}
              showNotes={showing}
              addAnswer={addAnswer}
              waited={waited(pdf)}
              own={isUploading(pdf) ? upload.own[pdf.id] : undefined}
              sent={() => {
                watch.sent(pdf.id);
                pdfs.reload();
              }}
              remove={() => setRemoving(pdf)}
            />
          ),
        )}
      </ListView>
      {removing && (
        <RemoveBox
          what="PDF"
          sourceId={removing.id}
          name={removing.title ?? ""}
          note={removing.file_key ? "We delete the file too." : undefined}
          close={(changed, isLeft = false) => {
            setRemoving(undefined);
            setFileLeft(isLeft);
            if (changed) pdfs.reload();
          }}
        />
      )}
    </section>
  );
}

function UploadCard({ now }: { now: NonNullable<ReturnType<typeof useUpload>["now"]> }) {
  if (now.error) {
    return (
      <Card className="flex flex-col items-start gap-3">
        <p className="w-full font-semibold break-words">{now.name}</p>
        <p role="alert" className="text-small font-semibold text-error">
          {now.error}
        </p>
        {now.tryAgain && <Button onClick={now.tryAgain}>Try again</Button>}
      </Card>
    );
  }
  return (
    <Card className="flex flex-col gap-3">
      <p className="w-full font-semibold break-words">{now.name}</p>
      <Progress label="Uploading your PDF" value={now.percent} max={100} />
      <p className="text-small text-ink-muted">
        {now.percent < 100
          ? `Uploading: ${now.percent}%. Keep BellReply open until it's done.`
          : "Almost done…"}
      </p>
    </Card>
  );
}

type State = { tone: "success" | "error" | "info"; badge: string; help?: string; again?: boolean };

const unfinished: State = {
  tone: "error",
  badge: "Not finished",
  help: "The upload didn't finish. Remove it and upload the PDF again.",
};
const reading: State = { tone: "info", badge: "Waiting", help: "Your bot is reading it." };
const failed = (help: string, again = false): State => ({
  tone: "error",
  badge: "Couldn't read",
  help,
  again,
});
const failures: Partial<Record<PdfReason, State>> = {
  not_uploaded: unfinished,
  not_a_pdf: failed("This file isn't a PDF. Remove it and choose another one."),
  locked: failed(
    "This PDF may have a password. If it does, save it without one and upload it again. If it holds only pictures, type the important parts as answers.",
    true,
  ),
  no_text: failed(
    "We couldn't read text in this PDF. It may hold only pictures. Type the important parts as answers.",
  ),
  unreadable: failed(
    "We couldn't open this PDF. Save it again as a new PDF and upload that.",
    true,
  ),
  daily_limit: failed("Your bot can't learn more today. Please try again tomorrow.", true),
};

/** What is going on with a PDF, and whether trying again can help. */
function stateOf({ status, status_reason: reason }: Pdf, waited: number): State {
  if (status === "learned") {
    return {
      tone: "success",
      badge: "Learned",
      help:
        reason === "cut_short"
          ? "This PDF is very long, so your bot learned only the first part. Upload the rest as a PDF of its own."
          : undefined,
    };
  }
  if (status === "pending" && reason === "uploading") {
    // The file may be there, when only the last step got lost. So trying again can help.
    if (waited >= slowUploadMs) return { ...unfinished, again: true };
    return {
      tone: "info",
      badge: "Uploading",
      help: "It's being uploaded on another screen. If you closed that one, remove this and upload the PDF again.",
    };
  }
  if (status === "pending") {
    if (waited < slowMs) return reading;
    if (waited < lateMs) return { ...reading, help: "This is taking a bit longer." };
    return { ...reading, help: "This is taking longer than it should.", again: true };
  }
  return (
    failures[reason as PdfReason] ??
    // Also when the queue refuses. It doesn't say if its free amount for the day is used up.
    failed(
      "Something went wrong. Please try again. If it still doesn't work, try a shorter PDF, or try again tomorrow.",
      true,
    )
  );
}

function PdfRow(props: {
  pdf: Pdf;
  /** Another one each time it has loaded. */
  list: object;
  showNotes: boolean;
  addAnswer: () => void;
  waited: number;
  /** This phone sent it, and the list doesn't know yet how that ended. */
  own?: string;
  sent: () => void;
  remove: () => void;
}) {
  const { pdf, own } = props;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  // Sent again: until the list has loaded, the row still says what it said before.
  const [sentIn, setSentIn] = useState<object>();
  let state = stateOf(pdf, props.waited);
  if (own === "stopped") state = { ...unfinished, again: true };
  if (own === "arrived" || sentIn === props.list) state = reading;
  const { tone, badge, help, again } = state;
  const title = pdf.title ?? "";

  async function tryAgain() {
    setBusy(true);
    const problem = await send("POST", `/api/sources/${pdf.id}/learn`);
    setError(problem);
    if (!problem) setSentIn(props.list);
    setBusy(false);
    props.sent();
  }

  return (
    <li className="flex items-start gap-3 rounded-lg border border-border bg-surface p-4">
      <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
        <p className="w-full font-semibold break-words">{title}</p>
        <Badge tone={tone}>{badge}</Badge>
        {help && <p className="text-small text-ink-muted">{help}</p>}
        {props.showNotes && pdf.left_out.length > 0 && (
          <LeftOutNotes what="PDF" notes={pdf.left_out} name={title} addAnswer={props.addAnswer} />
        )}
        {again && (
          <Button
            variant="secondary"
            aria-label={`Try again: ${title}`}
            disabled={busy}
            onClick={tryAgain}
          >
            {busy ? "One moment…" : "Try again"}
          </Button>
        )}
        {error && (
          <p role="alert" className="text-small font-semibold text-error">
            {error}
          </p>
        )}
      </div>
      <Button
        variant="ghost"
        className="px-3"
        aria-label={`Remove ${title}`}
        onClick={props.remove}
      >
        <Trash2 size={20} aria-hidden />
      </Button>
    </li>
  );
}

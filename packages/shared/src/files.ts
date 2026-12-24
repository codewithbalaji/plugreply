/**
 * The only server code that reaches files. They are in Supabase Storage. Another place would mean another
 * version of this file, and of apps/dashboard/lib/upload.ts, which sends a file from the browser.
 */
const bucket = "private-files";
const logoBucket = "logos";

type StoredError = { name: string; status?: number; statusCode?: string; code?: string };
type Reply<Data> = PromiseLike<{ data: Data | null; error: StoredError | null }>;
/** The part of the Supabase client we use. It needs the secret key: nobody else may open this bucket. */
export type FilesClient = {
  storage: {
    from(bucket: string): {
      createSignedUploadUrl(key: string): Reply<{ signedUrl: string }>;
      download(key: string): Reply<Blob>;
      remove(keys: string[]): Reply<unknown>;
      upload(key: string, bytes: Uint8Array, options: { contentType: string }): Reply<unknown>;
      list(
        folder: string,
        options: { sortBy: { column: string; order: string } },
      ): Reply<{ name: string }[]>;
    };
  };
};

/** Only the code: Supabase's own message can repeat the file's address. */
export class FileError extends Error {
  readonly code: string;
  constructor(action: string, { code, status, name }: StoredError) {
    const reason = String(code ?? status ?? name);
    super(`${action}: ${reason}`);
    this.name = "FileError";
    this.code = reason;
  }
}

const isMissing = ({ code, status, statusCode }: Partial<StoredError>) =>
  code === "NoSuchKey" || status === 404 || statusCode === "404";

/** A name nobody can guess, in the owner's own folder. */
export const newPdfKey = (accountId: string) => `pdf/${accountId}/${crypto.randomUUID()}.pdf`;

export const createFiles = ({ storage }: FilesClient) => ({
  /** An address that takes one file, once, for 2 hours. It never replaces a file. */
  async uploadAddress(key: string): Promise<string> {
    const { data, error } = await storage.from(bucket).createSignedUploadUrl(key);
    if (error || !data) throw new FileError("uploadAddress", error ?? { name: "no_answer" });
    return data.signedUrl;
  },
  /** Undefined when there is no such file. */
  async open(key: string): Promise<ArrayBuffer | undefined> {
    const { data, error } = await storage.from(bucket).download(key);
    if (data) return data.arrayBuffer();
    if (error && isMissing(error)) return;
    throw new FileError("open", error ?? { name: "no_answer" });
  },
  /** A file that isn't there counts as removed. */
  async remove(keys: string[]): Promise<void> {
    const { error } = await storage.from(bucket).remove(keys);
    if (error) throw new FileError("remove", error);
  },
});
export type Files = ReturnType<typeof createFiles>;

const logoKey = (path: string) => path.replace("/logo/", "");

/** Logos have a bucket of their own, closed too: visitors get them from the chat worker, which keeps copies. */
export const createLogos = ({ storage }: FilesClient) => ({
  /** Keeps a checked PNG under a name nobody can guess, in the bot's own folder. Gives its path (logo.ts). */
  async save(botId: string, png: Uint8Array): Promise<string> {
    const path = `/logo/${botId}/${crypto.randomUUID()}.png`;
    const { error } = await storage
      .from(logoBucket)
      .upload(logoKey(path), png, { contentType: "image/png" });
    if (error) throw new FileError("saveLogo", error);
    return path;
  },
  /** The paths of this bot's logos that came before `path`, at most 99. */
  async olderThan(botId: string, path: string): Promise<string[]> {
    const { data, error } = await storage
      .from(logoBucket)
      .list(botId, { sortBy: { column: "created_at", order: "desc" } });
    if (error || !data) throw new FileError("listLogos", error ?? { name: "no_answer" });
    const paths = data.map(({ name }) => `/logo/${botId}/${name}`);
    const place = paths.indexOf(path);
    return place < 0 ? [] : paths.slice(place + 1);
  },
  async remove(paths: string[]): Promise<void> {
    const { error } = await storage.from(logoBucket).remove(paths.map(logoKey));
    if (error) throw new FileError("removeLogos", error);
  },
});

/**
 * The logo at a path that logo.ts allows, or undefined when there is none, also while the bucket isn't made yet.
 * Plain HTTP, because Supabase's library would cost the chat worker computing time in every fresh one.
 */
export async function openLogo(
  url: string,
  secretKey: string,
  path: string,
): Promise<ArrayBuffer | undefined> {
  const response = await fetch(`${url}/storage/v1/object/${logoBucket}/${logoKey(path)}`, {
    headers: { apikey: secretKey },
    signal: AbortSignal.timeout(10_000),
  });
  if (response.ok) return response.arrayBuffer();
  const { status } = response;
  const error = (await response.json().catch(() => null)) as Partial<StoredError> | null;
  if (isMissing({ ...error, status })) return;
  throw new FileError("openLogo", { name: "no_answer", status, code: error?.code });
}

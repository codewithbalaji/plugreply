/**
 * The only server code that reaches files. They are in Supabase Storage. Another place would mean another
 * version of this file, and of apps/dashboard/lib/upload.ts, which sends a file from the browser.
 */
const bucket = "private-files";

type StorageError = { name: string; status?: number; statusCode?: string; code?: string };
type Reply<Data> = PromiseLike<{ data: Data | null; error: StorageError | null }>;
/** The part of the Supabase client we use. It needs the secret key: nobody else may open this bucket. */
export type FilesClient = {
  storage: {
    from(bucket: string): {
      createSignedUploadUrl(key: string): Reply<{ signedUrl: string }>;
      download(key: string): Reply<Blob>;
      remove(keys: string[]): Reply<unknown>;
    };
  };
};

/** Only the code: Supabase's own message can repeat the file's address. */
export class FileError extends Error {
  readonly code: string;
  constructor(action: string, { code, status, name }: StorageError) {
    const reason = String(code ?? status ?? name);
    super(`${action}: ${reason}`);
    this.name = "FileError";
    this.code = reason;
  }
}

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
    if (error?.code === "NoSuchKey" || error?.status === 404 || error?.statusCode === "404") return;
    throw new FileError("open", error ?? { name: "no_answer" });
  },
  /** A file that isn't there counts as removed. */
  async remove(keys: string[]): Promise<void> {
    const { error } = await storage.from(bucket).remove(keys);
    if (error) throw new FileError("remove", error);
  },
});
export type Files = ReturnType<typeof createFiles>;

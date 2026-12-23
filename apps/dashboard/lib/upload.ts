const stuckMs = 60_000;
// The phone hands the last part over long before it has arrived.
const lastPartMs = 3 * 60_000;

/**
 * Sends a PDF from this phone straight to where files are kept. False when it didn't get there. The older
 * XMLHttpRequest, because fetch can't say how far it is.
 */
export function upload(
  address: string,
  file: File,
  onPercent: (percent: number) => void,
  stop: AbortSignal,
): Promise<boolean> {
  return new Promise((done) => {
    const request = new XMLHttpRequest();
    let timer: ReturnType<typeof setTimeout>;
    const waitOn = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => request.abort(), ms);
    };
    const end = (isThere: boolean) => {
      clearTimeout(timer);
      done(isThere);
    };
    request.open("PUT", address);
    request.setRequestHeader("Content-Type", "application/pdf");
    request.upload.onprogress = ({ loaded, total }) => {
      waitOn(loaded < total ? stuckMs : lastPartMs);
      if (total > 0) onPercent(Math.floor((loaded / total) * 100));
    };
    request.onload = () => end(request.status >= 200 && request.status < 300);
    request.onerror = () => end(false);
    request.onabort = () => end(false);
    stop.addEventListener("abort", () => request.abort());
    waitOn(stuckMs);
    request.send(file);
  });
}

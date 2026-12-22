// Made by the build, so it doesn't exist when types are checked.
declare module "*/.open-next/worker.js" {
  const worker: {
    fetch(request: Request, env: unknown, ctx: ExecutionContext): Promise<Response>;
  };
  export default worker;
}

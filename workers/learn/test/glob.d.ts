// Vite's own types can't be found from here, so this is the one shape the tests use.
interface ImportMeta {
  glob(
    pattern: string,
    options: { eager: true; query: "?raw"; import: "default" },
  ): Record<string, string>;
}

declare module "*?raw" {
  const text: string;
  export default text;
}

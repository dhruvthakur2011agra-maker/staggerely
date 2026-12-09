// Small runtime checks for data that arrives untyped (provider replies, stored JSON, AI output).
export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Text of a string, number, boolean or bigint; the fallback for anything else. */
export const scalarText = (v: unknown, fallback = ""): string =>
  typeof v === "string"
    ? v
    : typeof v === "number" || typeof v === "boolean" || typeof v === "bigint"
      ? String(v)
      : fallback;

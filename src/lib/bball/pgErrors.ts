/** Postgres "undefined_column": the fight columns before /api/bball/setup has added them. */
export const isMissingColumn = (err: unknown): boolean =>
  typeof err === "object" && err !== null && (err as { code?: string }).code === "42703";

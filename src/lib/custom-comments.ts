export function validateCustomComments(
  type: string | null,
  comments: string[] | undefined,
  total: number,
) {
  if (/custom comments/i.test(type ?? "") && comments?.length !== total)
    throw new Error("Custom comments need exactly one reviewed comment per ordered comment");
}
export function commentsForRuns(
  type: string | null,
  comments: string[] | undefined,
  quantities: number[],
) {
  if (!/custom comments/i.test(type ?? "") || !comments) return quantities.map(() => null);
  let offset = 0;
  return quantities.map((quantity) => {
    const text = comments.slice(offset, offset + quantity).join("\n");
    offset += quantity;
    return text;
  });
}

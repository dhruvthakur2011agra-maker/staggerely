import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
export const generateReelComments = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        caption: z.string().trim().min(1).max(4000),
        count: z.number().int().min(20).max(50),
        language: z.enum(["Hinglish", "English"]),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { draftComments } = await import("./comments.server");
    try {
      return { comments: await draftComments(data.caption, data.count, data.language) };
    } catch {
      throw new Error(
        "Comments could not be generated. Your text is preserved; try again when AI is available.",
      );
    }
  });

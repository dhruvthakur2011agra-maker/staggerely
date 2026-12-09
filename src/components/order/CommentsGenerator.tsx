import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles } from "lucide-react";
import { generateReelComments } from "@/lib/comments.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
export function CommentsGenerator({
  caption,
  value,
  onChange,
}: {
  caption: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [manualCaption, setManualCaption] = useState(""),
    [count, setCount] = useState(20),
    [english, setEnglish] = useState(false);
  const generate = useServerFn(generateReelComments);
  const mutation = useMutation({
    mutationFn: () =>
      generate({
        data: {
          caption: caption || manualCaption,
          count,
          language: english ? "English" : "Hinglish",
        },
      }),
    onSuccess: (r) => onChange(r.comments.join("\n")),
    onError: (e) => toast.error(e.message),
  });
  return (
    <section className="rounded-3xl border bg-card p-5" aria-label="Custom comments">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <Sparkles className="size-4 text-primary" /> AI comments generator
      </h2>
      <p className="mt-2 text-xs text-muted-foreground">
        Suggestions only. Review and edit every line before placement. One line equals one custom
        comment.
      </p>
      {!caption && (
        <div className="mt-4 grid gap-2">
          <Label htmlFor="reel-caption">Reel caption or context</Label>
          <Textarea
            id="reel-caption"
            maxLength={4000}
            value={manualCaption}
            onChange={(e) => setManualCaption(e.target.value)}
          />
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div className="grid gap-2">
          <Label htmlFor="comment-count">Suggestions (20–50)</Label>
          <Input
            className="w-28"
            id="comment-count"
            type="number"
            min={20}
            max={50}
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
          />
        </div>
        <Button variant="outline" aria-pressed={english} onClick={() => setEnglish(!english)}>
          {english ? "English" : "Hinglish"}
        </Button>
        <Button
          disabled={
            mutation.isPending || !(caption || manualCaption).trim() || count < 20 || count > 50
          }
          onClick={() => mutation.mutate()}
        >
          {mutation.isPending ? "Generating suggestions…" : "Generate comments"}
        </Button>
      </div>
      <div className="mt-4 grid gap-2">
        <Label htmlFor="reviewed-comments">Reviewed comments</Label>
        <Textarea
          id="reviewed-comments"
          rows={7}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Write or generate comments, one per line"
        />
        <p className="text-xs text-muted-foreground">
          {value.split("\n").filter((s) => s.trim()).length} comments ready. Match the ordered
          quantity.
        </p>
      </div>
    </section>
  );
}

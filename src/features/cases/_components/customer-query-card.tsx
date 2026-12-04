"use client";

import { useState } from "react";
import { LoadingView } from "@/components/entity-components/loading-view";
import { ClipboardListIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Progress } from "@/components/ui/progress";
import { QUESTION_CATEGORIES } from "@/lib/constants";
import { getErrorMessage } from "@/lib/get-error-message";
import { CustomerQuestionsSheet, isAnswered } from "./customer-questions-sheet";
import { useGetActiveQuestions } from "@/features/questions/hooks/use-get-questions";

// What the agent typed for one question; sent with the outcome when the answer is not empty.
export type Answer = { response: string; remarks: string };
// Answers by question id; lives in the case page so the outcome panel can save them together with the outcome.
export type Answers = Record<string, Answer>;

/**
 * @component CustomerQueryCard
 * @description Customer query & response. The Questions tab holds a short summary (how many answered, with a progress bar) and one button that opens the questions in a side sheet,
 * so the long form no longer squeezes into the tab. The sheet lists Admin's active questions grouped by category, each with a box for the customer's answer. Agents can only answer
 * them, never add or change one. Answers live in the case page, so closing the sheet loses nothing; they are saved with the outcome from the panel on the right.
 * @param answers Answers typed so far, by question id (owned by the case page).
 * @param onChange Called with a question id and the changed part of its answer.
 */
export const CustomerQueryCard = ({ answers, onChange }: { answers: Answers; onChange: (questionId: string, patch: Partial<Answer>) => void }) => {
  const { data: questions, isPending, isError, error } = useGetActiveQuestions();
  const [open, setOpen] = useState(false);

  if (isPending) return <LoadingView message="Loading questions…" className="min-h-36" />;
  if (isError) return <p className="text-sm text-destructive">{getErrorMessage(error, "Couldn't load the questions.")}</p>;
  if (questions.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>No questions are set up</EmptyTitle>
          <EmptyDescription>An admin adds the questions to ask on the Questions page. You can still save the outcome.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const total = questions.length;
  const answered = questions.filter((q) => isAnswered(answers[q.id])).length;
  const percent = Math.round((answered / total) * 100);

  // Questions arrive ordered by category then display order; numbering runs on across the groups.
  let n = 0;
  const groups = QUESTION_CATEGORIES.map((category) => ({ category, items: questions.filter((q) => q.category === category).map((q) => ({ q, index: ++n })) })).filter((g) => g.items.length > 0);

  return (
    <>
      <div className="flex flex-col gap-4 rounded-[18px] border-none bg-card p-1">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
            <ClipboardListIcon className="size-5" />
          </span>
          <div className="min-w-0">
            <h3 className="font-heading text-lg leading-tight">Customer questions</h3>
            <p className="text-sm text-muted-foreground">Ask these on the call and note what the customer says. Skipped questions are not saved.</p>
          </div>
        </div>
        <Progress value={percent} aria-label="Questions answered" />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm tabular-nums">
            <span className="font-semibold">{answered}</span> of {total} answered
          </span>
          <Button type="button" variant={answered === 0 ? "default" : "outline"} onClick={() => setOpen(true)}>
            {answered === 0 ? "Start questions" : answered === total ? "Review answers" : "Continue"}
          </Button>
        </div>
      </div>

      <CustomerQuestionsSheet open={open} onOpenChange={setOpen} groups={groups} answers={answers} onChange={onChange} />
    </>
  );
};

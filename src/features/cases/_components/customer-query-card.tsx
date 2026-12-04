"use client";

import { useState } from "react";
import { LoadingView } from "@/components/entity-components/loading-view";
import { CheckIcon, ClipboardListIcon, MessageSquarePlusIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { QUESTION_CATEGORIES, QUESTION_CATEGORY_LABELS } from "@/lib/constants";
import { getErrorMessage } from "@/lib/get-error-message";
import { cn } from "@/lib/utils";
import { useGetActiveQuestions } from "@/features/questions/hooks/use-get-questions";
import type { ActiveQuestion } from "@/features/questions/types";

// What the agent typed for one question; sent with the outcome when the answer is not empty.
export type Answer = { response: string; remarks: string };
// Answers by question id; lives in the case page so the outcome panel can save them together with the outcome.
export type Answers = Record<string, Answer>;

const EMPTY_ANSWER: Answer = { response: "", remarks: "" };
// An answer counts once something other than spaces is typed (the same rule the outcome panel uses when saving).
const isAnswered = (a?: Answer) => !!a && a.response.trim() !== "";

// One question with its answer box and an optional remark (revealed on demand so the form stays short). A tick replaces the number once it is answered.
const QuestionRow = ({ index, question, answer, onChange }: { index: number; question: ActiveQuestion; answer: Answer; onChange: (patch: Partial<Answer>) => void }) => {
  const [showRemarks, setShowRemarks] = useState(!!answer.remarks);
  const done = isAnswered(answer);
  return (
    <Field className={cn("gap-3 rounded-[18px]  bg-card transition-colors", done && "border-primary/40")}>
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className={cn("mt-px flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums", done ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}
        >
          {done ? <CheckIcon className="size-3.5" /> : index}
        </span>
        <FieldLabel htmlFor={`answer-${question.id}`} className="text-[0.9375rem] leading-snug font-medium">
          {question.text}
        </FieldLabel>
      </div>
      <Textarea
        id={`answer-${question.id}`}
        rows={2}
        value={answer.response}
        onChange={(e) => onChange({ response: e.target.value })}
        placeholder="What the customer said. Leave empty if you didn't ask."
        maxLength={1000}
      />
      {showRemarks ? (
        <Input aria-label={`Remark for: ${question.text}`} value={answer.remarks} onChange={(e) => onChange({ remarks: e.target.value })} placeholder="Remark (optional)" maxLength={500} />
      ) : (
        <Button type="button" variant="ghost" size="sm" className="w-fit" onClick={() => setShowRemarks(true)}>
          <MessageSquarePlusIcon data-icon="inline-start" />
          Add remark
        </Button>
      )}
    </Field>
  );
};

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
      <div className="flex flex-col gap-4 rounded-[18px] border border-border bg-card p-4">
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

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-full gap-0 sm:max-w-xl">
          <SheetHeader className="gap-3 border-b border-border p-5">
            <div className="flex items-center justify-between gap-3 pr-8">
              <SheetTitle className="font-heading text-xl">Customer questions</SheetTitle>
              <Badge variant={answered === total ? "secondary" : "outline"} className="tabular-nums">
                {answered} of {total}
              </Badge>
            </div>
            <Progress value={percent} aria-label="Questions answered" />
          </SheetHeader>

          {/* The sheet only has a height, so the viewport must be a flex child (not size-full) for the scroll area to shrink to it and scroll. */}
          <ScrollArea className="flex min-h-0 flex-1 flex-col overflow-hidden [&_[data-slot=scroll-area-viewport]]:h-auto! [&_[data-slot=scroll-area-viewport]]:min-h-0 [&_[data-slot=scroll-area-viewport]]:flex-1 [&_[data-slot=scroll-area-viewport]]:overscroll-contain [&_[data-slot=scroll-area-viewport]>div]:min-w-0!">
            <div className="flex min-w-0 flex-col gap-7 px-5 py-5">
              {groups.map(({ category, items }) => (
                <section key={category} className="flex flex-col gap-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="kicker text-muted-foreground">{QUESTION_CATEGORY_LABELS[category]}</h3>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {items.filter(({ q }) => isAnswered(answers[q.id])).length}/{items.length}
                    </span>
                  </div>
                  {items.map(({ q, index }) => (
                    <QuestionRow key={q.id} index={index} question={q} answer={answers[q.id] ?? EMPTY_ANSWER} onChange={(patch) => onChange(q.id, patch)} />
                  ))}
                </section>
              ))}
            </div>
          </ScrollArea>

          <SheetFooter className="border-t border-border p-5">
            <Button type="button" size="lg" onClick={() => setOpen(false)}>
              Done
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  );
};

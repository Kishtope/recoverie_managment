"use client";

import { useState } from "react";
import { CheckIcon, MessageSquarePlusIcon } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { QUESTION_CATEGORY_LABELS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { ActiveQuestion } from "@/features/questions/types";
import type { Answer, Answers } from "./customer-query-card";

// A question with its running number across all categories.
export type NumberedQuestion = { q: ActiveQuestion; index: number };
// The questions of one category, in display order.
export type QuestionGroup = { category: ActiveQuestion["category"]; items: NumberedQuestion[] };

// Blank answer used until the agent types something for a question.
export const EMPTY_ANSWER: Answer = { response: "", remarks: "" };
// An answer counts once something other than spaces is typed (the same rule the outcome panel uses when saving).
export const isAnswered = (a?: Answer) => !!a && a.response.trim() !== "";

// One question with its answer box and an optional remark (revealed on demand so the form stays short). A tick replaces the number once it is answered.
const QuestionRow = ({ index, question, answer, onChange }: { index: number; question: ActiveQuestion; answer: Answer; onChange: (patch: Partial<Answer>) => void }) => {
  const [showRemarks, setShowRemarks] = useState(!!answer.remarks);
  const done = isAnswered(answer);
  return (
    <Field className={cn("gap-3 rounded-[18px] border border-border bg-card p-4 transition-colors", done && "border-primary/40")}>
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
 * @component CustomerQuestionsSheet
 * @description Side sheet with the customer questions, one collapsible accordion section per category. Each section header shows how many of its questions are answered
 * (a tick once all are), and the first section that still has open questions starts expanded. Answers are owned by the case page, so closing the sheet loses nothing.
 * @param groups Questions already grouped by category and numbered across the groups.
 * @param answers Answers typed so far, by question id.
 * @param onChange Called with a question id and the changed part of its answer.
 */
export const CustomerQuestionsSheet = ({
  open,
  onOpenChange,
  groups,
  answers,
  onChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: QuestionGroup[];
  answers: Answers;
  onChange: (questionId: string, patch: Partial<Answer>) => void;
}) => {
  const total = groups.reduce((sum, g) => sum + g.items.length, 0);
  const answered = groups.reduce((sum, g) => sum + g.items.filter(({ q }) => isAnswered(answers[q.id])).length, 0);
  const percent = total === 0 ? 0 : Math.round((answered / total) * 100);

  // Opened once per mount: the first category with an unanswered question (or the first one when all are done); the agent controls it after that.
  const [openCategories, setOpenCategories] = useState<string[]>(() => {
    const first = groups.find((g) => g.items.some(({ q }) => !isAnswered(answers[q.id]))) ?? groups[0];
    return first ? [first.category] : [];
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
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
          <Accordion multiple value={openCategories} onValueChange={setOpenCategories} className="min-w-0 gap-3 px-5 py-5">
            {groups.map(({ category, items }) => {
              const done = items.filter(({ q }) => isAnswered(answers[q.id])).length;
              const complete = done === items.length;
              return (
                <AccordionItem key={category} value={category} className="rounded-[18px] border border-border bg-card px-4 not-last:border-b">
                  <AccordionTrigger className="items-center hover:no-underline">
                    <span className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="kicker text-foreground">{QUESTION_CATEGORY_LABELS[category]}</span>
                      <Badge variant={complete ? "secondary" : "outline"} className="tabular-nums">
                        {complete && <CheckIcon data-icon="inline-start" />}
                        {done}/{items.length}
                      </Badge>
                    </span>
                  </AccordionTrigger>
                  <AccordionContent>
                    <div className="flex min-w-0 flex-col gap-3">
                      {items.map(({ q, index }) => (
                        <QuestionRow key={q.id} index={index} question={q} answer={answers[q.id] ?? EMPTY_ANSWER} onChange={(patch) => onChange(q.id, patch)} />
                      ))}
                    </div>
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>
        </ScrollArea>

        <SheetFooter className="border-t border-border p-5">
          <Button type="button" size="lg" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
};

"use client";

import { useState } from "react";
import { CheckIcon, CopyIcon } from "lucide-react";
import { FormDialog } from "@/components/form-dialog";
import { Button } from "@/components/ui/button";
import { todayIst } from "@/lib/dates";
import { closureLetterText, settlementLetterText, type LetterContext } from "@/lib/settlement-letter";
import type { SettlementItem } from "../types";

/**
 * @component SettlementLetterDialog
 * @description Shows the settlement letter (the offer terms) or the closure letter (after payment) for one settlement and lets the user copy it
 * as text to send to the customer. The wording is a draft that legal still has to confirm.
 * @param target The offer and which letter to show, or null to keep the dialog closed.
 * @param context Customer and loan details printed in the letter.
 */
export const SettlementLetterDialog = ({
  target,
  context,
  onClose,
}: {
  target: { item: SettlementItem; kind: "settlement" | "closure" } | null;
  context: LetterContext;
  onClose: () => void;
}) => {
  // Brief "copied" tick on the copy button.
  const [copied, setCopied] = useState(false);
  const text = target ? (target.kind === "closure" ? closureLetterText : settlementLetterText)(context, target.item, todayIst()) : "";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked: the letter is still on screen to read out.
    }
  };

  return (
    <FormDialog
      open={!!target}
      onOpenChange={(open) => !open && onClose()}
      title={target?.kind === "closure" ? "Settlement closure letter" : "Settlement letter"}
      description="Copy it and send it to the customer."
      className="sm:max-w-lg"
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose}>Close</Button>
          <Button type="button" onClick={copy}>
            {copied ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}
            {copied ? "Copied" : "Copy as text"}
          </Button>
        </>
      }
    >
      <div className="pb-4">
        <div className="rounded-[14px] border border-border p-4 text-sm leading-relaxed whitespace-pre-wrap">{text}</div>
      </div>
    </FormDialog>
  );
};

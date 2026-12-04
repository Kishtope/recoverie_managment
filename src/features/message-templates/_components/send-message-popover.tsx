"use client";

import { useState } from "react";
import { LoadingView } from "@/components/entity-components/loading-view";
import { MessageCircleIcon, SendIcon } from "lucide-react";
import { FormSelect } from "@/components/form-select";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { useSendMessage } from "../hooks/use-message-mutations";
import { useGetActiveMessageTemplates, usePreviewMessage } from "../hooks/use-message-templates";

/**
 * @component SendMessagePopover
 * @description "Message" button for the case page: the caller picks a template, reads it filled in for this case, and sends it. Sending logs the message on the case and opens
 * WhatsApp with the text ready for the customer's number (the link is built on the server, so the number is never in the page). If the browser blocks the new tab, a link stays in the popover.
 * @param loanId The case the message is about.
 * @param disabledReason When set, the button is disabled and this is shown instead of the picker (closed loan, do not call...).
 */
export const SendMessagePopover = ({ loanId, disabledReason, className }: { loanId: string; disabledReason?: string; className?: string }) => {
  const [open, setOpen] = useState(false);
  const [templateId, setTemplateId] = useState("");
  // The WhatsApp link from the last send, kept in case the browser blocked the automatic open.
  const [link, setLink] = useState<string | null>(null);

  const templates = useGetActiveMessageTemplates(open);
  const preview = usePreviewMessage(loanId, templateId || null);
  const { mutate, isPending } = useSendMessage();

  const onSend = () =>
    mutate(
      { loanId, templateId },
      {
        onSuccess: ({ url }) => {
          setLink(url);
          const tab = window.open(url, "_blank", "noopener,noreferrer");
          if (tab) setOpen(false);
        },
      },
    );

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setLink(null);
      }}
    >
      <PopoverTrigger render={<Button size="sm" variant="outline" className={className} disabled={!!disabledReason} />}>
        <MessageCircleIcon data-icon="inline-start" />
        Message
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Send a WhatsApp message</h3>
          {templates.isPending ? (
            <LoadingView message="Loading templates…" className="py-3" />
          ) : templates.isError || !templates.data?.length ? (
            <p className="text-sm text-muted-foreground">{templates.isError ? "Couldn't load templates." : "No templates yet. Ask an Admin to add one in Settings."}</p>
          ) : (
            <FormSelect
              value={templateId}
              onChange={(v) => {
                setTemplateId(v);
                setLink(null);
              }}
              placeholder="Choose a template"
              options={templates.data.map((t) => ({ value: t.id, label: t.name }))}
            />
          )}

          {templateId && (
            <div className={cn("rounded-[14px] border border-border bg-muted px-3 py-2 text-[13px] [overflow-wrap:anywhere] whitespace-pre-wrap", preview.isFetching && "opacity-60")}>
              {preview.isPending ? <span className="inline-flex items-center gap-2 text-muted-foreground"><Spinner />Preparing message…</span> : preview.isError ? <span className="text-destructive">Couldn&apos;t prepare this message.</span> : preview.data.text}
            </div>
          )}
          {preview.data?.problem && <p className="text-xs text-destructive">{preview.data.problem}</p>}

          <Button type="button" variant="accent" disabled={!templateId || isPending || !preview.data?.canSend} onClick={onSend}>
            {isPending ? <Spinner data-icon="inline-start" /> : <SendIcon data-icon="inline-start" />}
            {isPending ? "Sending…" : "Send on WhatsApp"}
          </Button>
          {link && (
            <a href={link} target="_blank" rel="noopener noreferrer" className="text-xs underline">
              WhatsApp didn&apos;t open? Tap here.
            </a>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};

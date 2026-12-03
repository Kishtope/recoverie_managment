"use client";

import { useState } from "react";
import { CheckIcon, CopyIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * @component CopyButton
 * @description Small icon button that copies a value and swaps to a tick for a moment so the click visibly did something.
 * @param value The text to copy.
 * @param label What is being copied, used for the accessible name ("loan ID").
 */
export const CopyButton = ({ value, label, className }: { value: string; label: string; className?: string }) => {
  // True for ~1.5s after a successful copy.
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      className={className}
      aria-label={copied ? `${label} copied` : `Copy ${label}`}
      onClick={() => {
        navigator.clipboard?.writeText(value).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        });
      }}
    >
      {copied ? <CheckIcon /> : <CopyIcon />}
    </Button>
  );
};

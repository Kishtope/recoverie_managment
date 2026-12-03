"use client";

import { useEffect, useRef } from "react";

// What each single-key shortcut on the case page does; a missing handler means that key does nothing.
type Handlers = { onCall?: () => void; onOutcome?: () => void; onPayment?: () => void };

// True when the key press belongs to something the user is typing into, or a dialog / menu is open, so shortcuts must stay out of the way.
const isBusyTarget = (target: EventTarget | null) => {
  const el = target as HTMLElement | null;
  if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))) return true;
  return !!document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]');
};

// Case page keyboard shortcuts: C calls the customer, O jumps to the outcome form, P opens Record payment. Esc is left to the dialogs themselves.
export const useCaseShortcuts = (handlers: Handlers) => {
  // Latest handlers, so the listener is attached once and never calls a stale closure.
  const ref = useRef(handlers);
  useEffect(() => {
    ref.current = handlers;
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || isBusyTarget(e.target)) return;
      const action = { c: ref.current.onCall, o: ref.current.onOutcome, p: ref.current.onPayment }[e.key.toLowerCase()];
      if (!action) return;
      e.preventDefault();
      action();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
};

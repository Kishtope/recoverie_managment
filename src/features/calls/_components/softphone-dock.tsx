"use client";

import { useEffect, useMemo, useState } from "react";
import { HeadsetIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useMe } from "@/features/auth/hooks/use-me";
import { useSoftphone } from "./softphone-provider";

const STORAGE_KEY = "deepcall.softphoneUrl";

// Forgets the remembered DeepCall login URL, so the next person on this computer doesn't inherit the session. Called on sign-out.
export const clearSoftphoneSession = () => {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage can be blocked (private mode); nothing to clear then.
  }
};

// True when `value` is a URL on the given origin (a stored or posted URL is never trusted blindly).
const isOnOrigin = (value: unknown, origin: string): value is string => {
  if (typeof value !== "string") return false;
  try {
    return new URL(value).origin === origin;
  } catch {
    return false;
  }
};

/**
 * @component SoftphoneDock
 * @description Bottom-right floating DeepCall phone for agents. The iframe stays mounted for the whole session (collapsing only hides it),
 * so navigating between pages never drops a live call. Remembers the logged-in plugin URL so the agent doesn't log in on every visit.
 */
export const SoftphoneDock = () => {
  const { data: me } = useMe();
  const softphone = me?.softphone;
  const { open, setOpen } = useSoftphone();
  // True after a logout inside the phone, so the iframe goes back to DeepCall's login page.
  const [loggedOut, setLoggedOut] = useState(false);
  // The page loaded in the iframe: the remembered logged-in URL (only if it is on DeepCall's own origin), or DeepCall's login page.
  // Memoised so a login message that updates storage never reloads the iframe under a live call.
  const restoredSrc = useMemo(() => {
    if (!softphone) return null;
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(STORAGE_KEY);
    } catch {
      saved = null;
    }
    return isOnOrigin(saved, softphone.origin) ? saved : softphone.url;
  }, [softphone]);
  const src = softphone && loggedOut ? softphone.url : restoredSrc;

  // Login/logout messages from the iframe; anything not from DeepCall's origin is ignored (the vendor's sample code skipped this check).
  useEffect(() => {
    if (!softphone) return;
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== softphone.origin) return;
      if (e.data?.action === "login" && isOnOrigin(e.data.url, softphone.origin)) {
        try {
          localStorage.setItem(STORAGE_KEY, e.data.url);
        } catch {
          // Not remembered; the agent just logs in again next visit.
        }
      } else if (e.data?.action === "logout") {
        clearSoftphoneSession();
        setLoggedOut(true);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [softphone]);

  if (!softphone || !src) return null;
  return (
    <div className="fixed right-4 bottom-20 z-50 flex flex-col items-end gap-2 md:bottom-4">
      {/* Panel: hidden with CSS, never unmounted, so a live call survives page changes. */}
      <Card className={cn("w-[calc(100vw-2rem)] overflow-hidden p-0 shadow-float sm:w-[360px]", !open && "hidden")}>
        <iframe
          title="DeepCall phone"
          src={src}
          allow="microphone"
          className="h-[560px] max-h-[70vh] w-full border-0"
          sandbox="allow-scripts allow-forms allow-same-origin allow-popups"
        />
      </Card>
      <Button
        variant={open ? "outline" : "default"}
        size="icon-lg"
        className="rounded-full"
        aria-expanded={open}
        aria-label={open ? "Hide phone" : "Show phone"}
        onClick={() => setOpen(!open)}
      >
        {open ? <XIcon /> : <HeadsetIcon />}
      </Button>
    </div>
  );
};

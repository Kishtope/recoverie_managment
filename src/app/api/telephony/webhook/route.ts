import { NextResponse } from "next/server";
import { hasValidQuerySecret, hasValidSecret } from "@/lib/secret";
import { handleCallEvent } from "@/lib/telephony/handle-call-event";
import { getTelephonyProvider } from "@/lib/telephony";

// Header secret (x-telephony-secret) or `?secret=` in the URL, for providers like DeepCall whose panel only takes a URL. Fail-closed.
const authorized = (req: Request) => {
  const expected = process.env.TELEPHONY_WEBHOOK_SECRET;
  return hasValidSecret(req, "x-telephony-secret", expected) || hasValidQuerySecret(req, "secret", expected);
};

// Some providers need an exact plain-text body to accept the URL; others (mock) get JSON.
const ack = (body: object) => {
  const text = getTelephonyProvider().webhookAck;
  return text ? new Response(text, { headers: { "content-type": "text/plain" } }) : NextResponse.json(body);
};

// URL verification ping (DeepCall checks the URL answers its ack text before activating it).
export const GET = async (req: Request) => {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return ack({ ok: true });
};

// The only unauthenticated route; protected by TELEPHONY_WEBHOOK_SECRET.
// The provider calls this with call events. It answers 200 quickly even if one event is bad, so the provider doesn't retry forever.
export const POST = async (req: Request) => {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const provider = getTelephonyProvider();
  let events;
  try {
    events = await provider.parseWebhook(req);
  } catch (error) {
    console.error("Telephony webhook: could not read the payload", error);
    return ack({ received: 0, error: "Unreadable payload" });
  }

  let processed = 0;
  for (const event of events) {
    try {
      await handleCallEvent(event, undefined, provider.name);
      processed += 1;
    } catch (error) {
      console.error("Telephony webhook: event failed", event.providerCallId, error);
    }
  }
  return ack({ received: events.length, processed });
};

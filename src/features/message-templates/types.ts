// One template in the Admin list.
export type MessageTemplateItem = {
  id: string;
  name: string;
  body: string;
  description: string | null;
  tags: string[];
  adminOnly: boolean; // hidden from callers; only usable in a Broadcast
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

// What a caller picks from: an active template's id and name.
export type ActiveMessageTemplate = { id: string; name: string };

// A message sent to a customer from a case (the text as it was sent), for the case timeline.
export type MessageItem = {
  id: string;
  text: string;
  channel: string;
  templateName: string | null;
  agent: { id: string; name: string } | null;
  createdAt: string;
};

// The filled-in message for one case and template; `missing` lists placeholders the case has no value for (sending is blocked until there are none).
export type MessagePreview = { text: string; missing: string[]; canSend: boolean; problem: string | null };

// Result of sending: the saved message and the WhatsApp link the browser opens.
export type SendMessageResponse = { message: MessageItem; url: string };

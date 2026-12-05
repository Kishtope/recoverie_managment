import { expect, test } from "bun:test";
import { deepcallReportToEvent, istToIso } from "./map-report";

test("a customer-answered report becomes the expected event (IST times)", () => {
  const event = deepcallReportToEvent({
    callId: "1234567",
    cType: "CTC",
    callStatus: 3,
    cNumber: "9812345678",
    firstAnswerTime: "2026-12-05 10:00:05",
    lastHangupTime: "2026-12-05 10:05:35",
    talkDuration: 330,
    recordings: [{ file: "2026/12/05/rec.mp3" }],
    somethingNew: "ignored",
  });
  expect(event).toEqual({
    providerCallId: "1234567",
    direction: "OUTBOUND",
    status: "CONNECTED",
    answeredAt: "2026-12-05T10:00:05+05:30",
    endedAt: "2026-12-05T10:05:35+05:30",
    durationSec: 330,
    recordingUrl: "2026/12/05/rec.mp3",
    customerNumber: "9812345678",
    failureReason: undefined,
  });
});

test("customer answer time wins over the first (agent) answer time", () => {
  const event = deepcallReportToEvent({ callId: 1, callStatus: 5, firstAnswerTime: "2026-12-05 10:00:00", custAnswerSTime: "2026-12-05 10:00:09" });
  expect(event?.answeredAt).toBe("2026-12-05T10:00:09+05:30");
});

test("IBD is INBOUND; a failed call carries a reason", () => {
  expect(deepcallReportToEvent({ callId: "9", cType: "IBD", callStatus: 6 })?.direction).toBe("INBOUND");
  expect(deepcallReportToEvent({ callId: "9", callStatus: 4 })?.failureReason).toBeTruthy();
});

test("an empty or non-report body gives no event", () => {
  expect(deepcallReportToEvent(null)).toBeNull();
  expect(deepcallReportToEvent({})).toBeNull();
});

test("zero or odd times are dropped", () => {
  expect(istToIso("0000-00-00 00:00:00")).toBeUndefined();
  expect(istToIso("garbage")).toBeUndefined();
  expect(istToIso(null)).toBeUndefined();
});

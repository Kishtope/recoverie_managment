import { expect, test } from "bun:test";
import { callScopeWhere, loanScopeWhere, userScopeWhere, type CurrentUser } from "./access";

const base: CurrentUser = { id: "u1", name: "U", email: null, role: "AGENT", agencyId: null, mustChangePassword: false, agency: null, access: [] };

test("admin sees everyone", () => {
  expect(userScopeWhere({ ...base, role: "ADMIN" })).toEqual({});
});

test("agent sees only themselves", () => {
  expect(userScopeWhere(base)).toEqual({ id: "u1" });
});

test("manager sees self, own team and own company/branch grants only", () => {
  const where = userScopeWhere({ ...base, role: "MANAGER", access: [{ company: "AF", branch: "Balaghat" }] });
  expect(where).toEqual({
    OR: [{ id: "u1" }, { reportsToId: "u1" }, { access: { some: { company: "AF", branch: "Balaghat" } } }],
  });
});

test("agency owner sees only their agency; without an agency only themselves", () => {
  expect(userScopeWhere({ ...base, role: "AGENCY_OWNER", agencyId: "a1" })).toEqual({ OR: [{ id: "u1" }, { agencyId: "a1" }] });
  expect(userScopeWhere({ ...base, role: "AGENCY_OWNER" })).toEqual({ id: "u1" });
});

test("loan scope follows the ACTIVE allocation only", () => {
  expect(loanScopeWhere({ ...base, role: "ADMIN" })).toEqual({});
  // Agent: only active allocations to themselves (so a case reassigned away drops out), plus cases where they are the backup agent.
  expect(loanScopeWhere(base)).toEqual({ OR: [{ allocations: { some: { active: true, agentId: "u1" } } }, { secondaryAgentId: "u1" }] });
});

test("loan scope for agency owner and manager", () => {
  expect(loanScopeWhere({ ...base, role: "AGENCY_OWNER", agencyId: "a1" })).toEqual({
    OR: [{ allocations: { some: { active: true, agencyId: "a1" } } }, { secondaryAgent: { agencyId: "a1" } }],
  });
  expect(loanScopeWhere({ ...base, role: "AGENCY_OWNER" })).toEqual({ OR: [{ allocations: { some: { active: true, agentId: "u1" } } }, { secondaryAgentId: "u1" }] });
  expect(loanScopeWhere({ ...base, role: "MANAGER", access: [{ company: "AF", branch: "Balaghat" }] })).toEqual({
    OR: [
      { allocations: { some: { active: true, agentId: "u1" } } },
      { allocations: { some: { active: true, agent: { reportsToId: "u1" } } } },
      { secondaryAgentId: "u1" },
      { secondaryAgent: { reportsToId: "u1" } },
      { company: "AF", branch: "Balaghat" },
    ],
  });
});

test("call scope: agent sees only their own calls, admin all, manager their users' or loans' calls", () => {
  expect(callScopeWhere(base)).toEqual({ agentId: "u1" });
  expect(callScopeWhere({ ...base, role: "ADMIN" })).toEqual({});
  const manager = { ...base, role: "MANAGER" as const };
  expect(callScopeWhere(manager)).toEqual({ OR: [{ agent: userScopeWhere(manager) }, { loan: loanScopeWhere(manager) }] });
});

test("own-case scope lets the backup agent act; primary scope (dashboard) stays with the holder", async () => {
  const { ownCaseWhere, primaryCaseWhere } = await import("./access");
  expect(primaryCaseWhere("u1")).toEqual({ allocations: { some: { active: true, agentId: "u1" } } });
  expect(ownCaseWhere("u1")).toEqual({ OR: [primaryCaseWhere("u1"), { secondaryAgentId: "u1" }] });
});

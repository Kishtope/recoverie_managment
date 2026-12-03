import { beforeEach, expect, mock, test } from "bun:test";

// Fakes: the signed-in user, what the DB holds, and a log of what the routes wrote.
let role = "ADMIN";
let existing: { id: string; status: string; ownerUserId: string | null; agreementStart: Date | null; agreementEnd: Date | null } | null;
let nameTakenBy: { id: string } | null;
let duplicateOwnerEmail = false;
let ownerCandidate: { role: string; status: string; ownedAgency: { id: string } | null } | null;
const writes: string[] = [];
const audited: unknown[][] = [];

const row = {
  id: "a1",
  name: "Ajay Agency",
  status: "ACTIVE",
  contactPerson: null,
  mobile: null,
  email: null,
  address: null,
  city: null,
  state: null,
  commissionPct: null,
  agreementStart: null,
  agreementEnd: null,
  maxActiveCases: null,
  createdAt: new Date("2026-12-01T00:00:00Z"),
  owner: null,
  access: [],
  _count: { members: 0, allocations: 0 },
};

mock.module("@/lib/auth", () => ({
  requireUser: async (roles?: string[]) => (roles && !roles.includes(role) ? { error: Response.json({ error: "no" }, { status: 403 }) } : { user: { id: "u1", role } }),
}));
mock.module("@/lib/audit", () => ({ logAudit: async (...args: unknown[]) => void audited.push(args) }));

const db = {
  agency: {
    // Looked up by name (duplicate check) or by id (the agency being edited).
    findUnique: async ({ where }: { where: Record<string, string> }) => ("name" in where ? nameTakenBy : existing),
    findUniqueOrThrow: async () => row,
    create: async ({ data }: { data: Record<string, unknown> }) => (writes.push(`create:${Object.keys(data).join(",")}`), { ...row, id: "a1" }),
    update: async ({ data }: { data: Record<string, unknown> }) => (writes.push(`update:${Object.keys(data).join(",")}`), { ...row, ...data }),
    findMany: async () => [row],
    count: async () => 1,
    groupBy: async () => [{ status: "ACTIVE", _count: { _all: 1 } }],
  },
  user: {
    findUnique: async () => ownerCandidate,
    create: async ({ data }: { data: Record<string, unknown> }) => {
      if (duplicateOwnerEmail) throw Object.assign(new Error("unique"), { code: "P2002" });
      writes.push(`user:create:${data.email}:${data.role}:${data.reportsToId}:${typeof data.passwordHash}`);
      return { id: "newOwner" };
    },
    update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => (writes.push(`user:${where.id}:${JSON.stringify(data)}`), {}),
  },
  agencyAccess: {
    deleteMany: async () => (writes.push("access:clear"), {}),
    createMany: async ({ data }: { data: unknown[] }) => (writes.push(`access:add:${data.length}`), {}),
  },
  $transaction: async (fn: (tx: unknown) => unknown) => fn(db),
};
mock.module("@/lib/prisma", () => ({ prisma: db }));

const list = await import("./route");
const one = await import("./[id]/route");

const json = (body: unknown, method = "POST") => new Request("http://x", { method, body: JSON.stringify(body) });
const ctx = { params: Promise.resolve({ id: "a1" }) };

beforeEach(() => {
  role = "ADMIN";
  existing = { id: "a1", status: "ACTIVE", ownerUserId: null, agreementStart: null, agreementEnd: null };
  nameTakenBy = null;
  duplicateOwnerEmail = false;
  ownerCandidate = { role: "AGENCY_OWNER", status: "ACTIVE", ownedAgency: null };
  writes.length = 0;
  audited.length = 0;
});

test("every agency route is Admin only", async () => {
  for (const r of ["MANAGER", "AGENCY_OWNER", "AGENT"]) {
    role = r;
    expect(((await list.GET(new Request("http://x"))) as Response).status).toBe(403);
    expect(((await list.POST(json({ name: "New agency" }))) as Response).status).toBe(403);
    expect(((await one.PATCH(json({ status: "INACTIVE" }, "PATCH"), ctx)) as Response).status).toBe(403);
  }
  expect(writes).toEqual([]);
});

test("creating: bad body is 400, duplicate name 409, success is 201 and audited as agency.create", async () => {
  expect(((await list.POST(json({ name: "A" }))) as Response).status).toBe(400);
  expect(((await list.POST(json({ name: "Ajay Agency", agreementStart: "2026-12-10", agreementEnd: "2026-12-01" }))) as Response).status).toBe(400);
  nameTakenBy = { id: "other" };
  expect(((await list.POST(json({ name: "Ajay Agency" }))) as Response).status).toBe(409);
  expect(writes).toEqual([]);
  nameTakenBy = null;
  const res = (await list.POST(json({ name: "Ajay Agency" }))) as Response;
  expect(res.status).toBe(201);
  expect(audited.at(-1)?.[1]).toBe("agency.create");
});

test("creating with an owner links the user to the agency; a user who already owns one is a 409", async () => {
  const res = (await list.POST(json({ name: "Ajay Agency", ownerUserId: "o1" }))) as Response;
  expect(res.status).toBe(201);
  expect(writes).toContain('user:o1:{"agencyId":"a1"}');

  writes.length = 0;
  ownerCandidate = { role: "AGENCY_OWNER", status: "ACTIVE", ownedAgency: { id: "other" } };
  expect(((await list.POST(json({ name: "Second agency", ownerUserId: "o1" }))) as Response).status).toBe(409);
  ownerCandidate = { role: "AGENT", status: "ACTIVE", ownedAgency: null };
  expect(((await list.POST(json({ name: "Second agency", ownerUserId: "o1" }))) as Response).status).toBe(400);
  expect(writes).toEqual([]);
});

test("editing: empty body is 400, unknown agency 404, a status change is audited as agency.status", async () => {
  expect(((await one.PATCH(json({}, "PATCH"), ctx)) as Response).status).toBe(400);
  existing = null;
  expect(((await one.PATCH(json({ name: "New name" }, "PATCH"), ctx)) as Response).status).toBe(404);
  existing = { id: "a1", status: "ACTIVE", ownerUserId: null, agreementStart: null, agreementEnd: null };
  const res = (await one.PATCH(json({ status: "INACTIVE" }, "PATCH"), ctx)) as Response;
  expect(res.status).toBe(200);
  expect(audited.at(-1)?.[1]).toBe("agency.status");
});

test("editing: moving the owner clears the old owner's link and sets the new one; moving only one date past the other is 400", async () => {
  existing = { id: "a1", status: "ACTIVE", ownerUserId: "old", agreementStart: new Date("2026-12-10T00:00:00Z"), agreementEnd: null };
  const res = (await one.PATCH(json({ ownerUserId: "new" }, "PATCH"), ctx)) as Response;
  expect(res.status).toBe(200);
  expect(writes).toContain('user:old:{"agencyId":null}');
  expect(writes).toContain('user:new:{"agencyId":"a1"}');

  writes.length = 0;
  expect(((await one.PATCH(json({ agreementEnd: "2026-12-01" }, "PATCH"), ctx)) as Response).status).toBe(400);
  expect(writes).toEqual([]);
});

test("editing: sending coverage replaces the whole list", async () => {
  const res = (await one.PATCH(json({ access: [{ company: "AF", branch: "Indore" }, { company: "AF", branch: "Indore" }] }, "PATCH"), ctx)) as Response;
  expect(res.status).toBe(200);
  expect(writes).toContain("access:clear");
  expect(writes).toContain("access:add:1");
});

const newOwner = { name: "Ravi Kumar", email: "ravi@example.com", mobile: "", password: "secret-123" };

test("creating with a new owner makes the owner login and the agency together, links them and audits both", async () => {
  const res = (await list.POST(json({ name: "Ajay Agency", newOwner }))) as Response;
  expect(res.status).toBe(201);
  // The owner reports to the creating Admin, gets a hashed password and is linked back to the new agency.
  expect(writes).toContain("user:create:ravi@example.com:AGENCY_OWNER:u1:string");
  expect(writes).toContain('user:newOwner:{"agencyId":"a1"}');
  expect(writes.find((w) => w.startsWith("create:"))).toContain("ownerUserId");
  expect(audited.map((a) => a[1])).toEqual(["user.create", "agency.create"]);
});

test("a duplicate owner email is a 409 and no agency audit is written; picking both an existing and a new owner is a 400", async () => {
  duplicateOwnerEmail = true;
  expect(((await list.POST(json({ name: "Ajay Agency", newOwner }))) as Response).status).toBe(409);
  expect(audited).toEqual([]);
  duplicateOwnerEmail = false;
  expect(((await list.POST(json({ name: "Ajay Agency", ownerUserId: "o1", newOwner }))) as Response).status).toBe(400);
});

test("an invalid new owner (short password) is a 400 before anything is written", async () => {
  expect(((await list.POST(json({ name: "Ajay Agency", newOwner: { ...newOwner, password: "short" } }))) as Response).status).toBe(400);
  expect(writes).toEqual([]);
});

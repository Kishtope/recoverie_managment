import type { Prisma } from "@/generated/prisma/client";

// Fields the Team list needs; never includes the password hash. (Not in route.ts: route files may only export handlers.)
export const userSelect = {
  id: true,
  name: true,
  email: true,
  mobile: true,
  deepcallAgentId: true,
  role: true,
  status: true,
  lastLoginAt: true,
  agency: { select: { id: true, name: true } },
  reportsTo: { select: { id: true, name: true } },
  access: { select: { company: true, branch: true } },
  dpdBuckets: true,
  products: { select: { id: true, code: true, name: true }, orderBy: { code: "asc" as const } },
} satisfies Prisma.UserSelect;

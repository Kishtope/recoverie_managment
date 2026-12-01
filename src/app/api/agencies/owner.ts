import { prisma } from "@/lib/prisma";

// Checks that a user can become the owner of an agency: an active Agency owner who does not already own a different agency.
// Returns an error message and HTTP status, or null when the user is fine. `agencyId` is the agency being edited (null when creating).
export const checkOwner = async (ownerUserId: string, agencyId: string | null) => {
  const user = await prisma.user.findUnique({ where: { id: ownerUserId }, select: { role: true, status: true, ownedAgency: { select: { id: true } } } });
  if (!user) return { error: "That owner was not found", status: 400 };
  if (user.role !== "AGENCY_OWNER") return { error: "The owner must have the Agency owner role", status: 400 };
  if (user.status !== "ACTIVE") return { error: "That owner is disabled", status: 400 };
  if (user.ownedAgency && user.ownedAgency.id !== agencyId) return { error: "That user already owns another agency", status: 409 };
  return null;
};

// True when a Prisma error is a unique-constraint clash (duplicate agency name or owner).
export const isUniqueError = (e: unknown) => typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";

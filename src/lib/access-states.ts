export const ACCESS_STATUSES = ["PENDING", "APPROVED", "REJECTED", "SUSPENDED", "REVOKED"] as const;

export type AccessStatus = (typeof ACCESS_STATUSES)[number];

export const OWNER_ACTIONS = ["approve", "reject", "suspend", "revoke", "restore"] as const;

export type OwnerAction = (typeof OWNER_ACTIONS)[number];

const TRANSITIONS: Record<OwnerAction, Partial<Record<AccessStatus, AccessStatus>>> = {
  approve: { PENDING: "APPROVED" },
  reject: { PENDING: "REJECTED" },
  suspend: { APPROVED: "SUSPENDED" },
  revoke: { APPROVED: "REVOKED", SUSPENDED: "REVOKED" },
  restore: { REJECTED: "APPROVED", SUSPENDED: "APPROVED", REVOKED: "APPROVED" },
};

export function isAccessStatus(value: unknown): value is AccessStatus {
  return typeof value === "string" && (ACCESS_STATUSES as readonly string[]).includes(value);
}

export function isOwnerAction(value: unknown): value is OwnerAction {
  return typeof value === "string" && (OWNER_ACTIONS as readonly string[]).includes(value);
}

export function nextAccessStatus(current: AccessStatus, action: OwnerAction): AccessStatus | null {
  return TRANSITIONS[action][current] ?? null;
}

export function requiresConfirmation(action: OwnerAction): boolean {
  return action === "suspend" || action === "revoke";
}

export function accessHomePath(status: AccessStatus | null): string {
  if (status === "APPROVED") return "/";
  if (status === "PENDING") return "/access/pending";
  if (status === "REJECTED") return "/access/rejected";
  if (status === "SUSPENDED" || status === "REVOKED") return "/access/restricted";
  return "/";
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function googleUserId(googleSub: string): string {
  return `google:${googleSub}`;
}

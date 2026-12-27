import { UserRole } from "@prisma/client";

export const PERMISSIONS = [
  "dashboard.view", "inventory.view", "inventory.manage", "inventory.master.manage", "inventory.receipt.create", "inventory.receipt.approve", "inventory.issue.create", "inventory.return.create", "inventory.adjust", "inventory.qc.inspect", "wip.view", "wip.manage",
  "products.view", "products.manage", "clients.view", "clients.manage",
  "users.view", "users.manage", "production.view", "production.manage", "production.genealogy.approve",
  "quality.view", "quality.manage", "quality.approve", "dispatch.view", "dispatch.manage"
] as const;
export type Permission = typeof PERMISSIONS[number];

const rolePermissions: Record<UserRole, Permission[]> = {
  ADMIN: [...PERMISSIONS],
  MANAGEMENT: ["dashboard.view","inventory.view","inventory.receipt.approve","wip.view","products.view","clients.view","production.view","production.genealogy.approve","quality.view","quality.approve","dispatch.view"],
  PRODUCTION: ["dashboard.view","inventory.view","wip.view","wip.manage","products.view","production.view","production.manage"],
  QUALITY: ["dashboard.view","inventory.view","inventory.qc.inspect","products.view","quality.view","quality.manage"],
  INVENTORY: ["dashboard.view","inventory.view","inventory.manage","inventory.master.manage","inventory.receipt.create","inventory.issue.create","inventory.return.create","products.view"],
  DISPATCH: ["dashboard.view","products.view","clients.view","dispatch.view","dispatch.manage"],
  // Client data filtering is not implemented yet: do not expose shared factory records.
  CLIENT: []
};
export function permissionsFor(role: UserRole): Permission[] { return rolePermissions[role] ?? []; }
export function can(role: UserRole, permission: Permission): boolean { return permissionsFor(role).includes(permission); }

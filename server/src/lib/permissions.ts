import { RoleCode } from "@prisma/client";
import { z } from "zod";

export const PERMISSIONS = {
  ADMIN_ACCESS: "admin:access",
  MENU_READ: "menu:read",
  MENU_WRITE: "menu:write",
  ORDERS_CREATE: "orders:create",
  ORDERS_READ_OWN: "orders:read_own",
  ORDERS_MANAGE: "orders:manage",
  INVENTORY_MANAGE: "inventory:manage",
  DELIVERY_MANAGE: "delivery:manage",
  USERS_MANAGE: "users:manage",
  REPORTS_VIEW: "reports:view",
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const permissionKeySchema = z.enum([
  PERMISSIONS.ADMIN_ACCESS,
  PERMISSIONS.MENU_READ,
  PERMISSIONS.MENU_WRITE,
  PERMISSIONS.ORDERS_CREATE,
  PERMISSIONS.ORDERS_READ_OWN,
  PERMISSIONS.ORDERS_MANAGE,
  PERMISSIONS.INVENTORY_MANAGE,
  PERMISSIONS.DELIVERY_MANAGE,
  PERMISSIONS.USERS_MANAGE,
  PERMISSIONS.REPORTS_VIEW,
]);

export const roleCodeSchema = z.nativeEnum(RoleCode);

export function hasAnyRole(userRole: RoleCode, allowedRoles: readonly RoleCode[]): boolean {
  return allowedRoles.includes(userRole);
}

export function hasAllPermissions(
  userPermissions: readonly string[],
  requiredPermissions: readonly string[]
): boolean {
  return requiredPermissions.every((perm) => userPermissions.includes(perm));
}

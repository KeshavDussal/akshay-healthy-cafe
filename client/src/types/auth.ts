export type RoleCode =
  | "CUSTOMER"
  | "ADMIN"
  | "KITCHEN_STAFF"
  | "DELIVERY_EXECUTIVE"
  | "BUSINESS_MANAGER"
  | "MARKETING_MANAGER";

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: RoleCode;
  permissions: string[];
}

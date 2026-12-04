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
  phone: string | null;
  role: RoleCode;
  permissions: string[];
}

export interface RegisterPayload {
  fullName: string;
  email: string;
  phone: string;
  password: string;
}

export interface LoginPayload {
  identifier: string;
  password: string;
}

export interface AuthSessionResponse {
  message: string;
  user: AuthUser;
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export interface ForgotPasswordResponse {
  message: string;
  devResetToken?: string;
  expiresInMinutes?: number;
}

export interface ResetPasswordPayload {
  token: string;
  newPassword: string;
}

export interface CustomerProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: RoleCode;
  roleName: string;
  createdAt: string;
}

export type RoleCode =
  | "CUSTOMER"
  | "ADMIN"
  | "KITCHEN_STAFF"
  | "DELIVERY_EXECUTIVE"
  | "BUSINESS_MANAGER"
  | "MARKETING_MANAGER";

export type DietPreference = "VEG" | "NON_VEG";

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
  referralCode?: string;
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
  dietPreference: DietPreference | null;
  deliveryInstructions: string | null;
  whatsappOptIn: boolean;
  addressCount: number;
  createdAt: string;
}

export interface UpdateProfilePayload {
  fullName?: string;
  email?: string;
  phone?: string;
  dietPreference?: DietPreference | null;
  deliveryInstructions?: string | null;
  whatsappOptIn?: boolean;
}

export interface CustomerAddress {
  id: string;
  userId: string;
  label: string;
  recipientName: string;
  contactPhone: string;
  addressLine1: string;
  addressLine2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
  deliveryNotes: string | null;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AddressPayload {
  label: string;
  recipientName: string;
  contactPhone: string;
  addressLine1: string;
  addressLine2?: string | null;
  landmark?: string | null;
  city: string;
  state: string;
  pincode: string;
  deliveryNotes?: string | null;
  isDefault?: boolean;
}

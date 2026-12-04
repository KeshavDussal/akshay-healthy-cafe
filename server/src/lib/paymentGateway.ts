import { PaymentMethod, PaymentStatus } from "@prisma/client";
import { AppError } from "../middleware/errorHandler.js";

export interface PaymentInitializationInput {
  method: PaymentMethod;
  amountInr: number;
  orderNumber: string;
  userId: string;
}

export interface PaymentInitializationResult {
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentProvider: string;
  gatewayOrderId: string | null;
  instructions: string;
}

export interface PaymentProviderAdapter {
  readonly providerKey: string;
  initialize(input: PaymentInitializationInput): Promise<PaymentInitializationResult>;
}

const cashOnDeliveryProvider: PaymentProviderAdapter = {
  providerKey: "PAY_ON_DELIVERY_CASH",
  async initialize(input) {
    return {
      paymentMethod: input.method,
      paymentStatus: PaymentStatus.PENDING,
      paymentProvider: "PAY_ON_DELIVERY_CASH",
      gatewayOrderId: null,
      instructions: `Pay ₹${input.amountInr} in cash upon delivery or pickup.`,
    };
  },
};

const upiOnDeliveryProvider: PaymentProviderAdapter = {
  providerKey: "PAY_ON_DELIVERY_UPI",
  async initialize(input) {
    return {
      paymentMethod: input.method,
      paymentStatus: PaymentStatus.PENDING,
      paymentProvider: "PAY_ON_DELIVERY_UPI",
      gatewayOrderId: null,
      instructions: `Scan the delivery partner's UPI QR to pay ₹${input.amountInr} upon arrival or pickup.`,
    };
  },
};

const razorpayFutureProvider: PaymentProviderAdapter = {
  providerKey: "RAZORPAY",
  async initialize() {
    throw new AppError(
      "Online Razorpay payments will be enabled in an upcoming update. Please choose Cash on Delivery or UPI on Delivery.",
      400
    );
  },
};

const PROVIDERS: Record<PaymentMethod, PaymentProviderAdapter> = {
  [PaymentMethod.CASH_ON_DELIVERY]: cashOnDeliveryProvider,
  [PaymentMethod.UPI_ON_DELIVERY]: upiOnDeliveryProvider,
  [PaymentMethod.ONLINE_RAZORPAY]: razorpayFutureProvider,
};

export async function initializeOrderPayment(
  input: PaymentInitializationInput
): Promise<PaymentInitializationResult> {
  const adapter = PROVIDERS[input.method];
  if (!adapter) {
    throw new AppError("Unsupported payment method selected.", 400);
  }
  return adapter.initialize(input);
}

export const SUPPORTED_PAYMENT_OPTIONS: Array<{
  method: PaymentMethod;
  label: string;
  description: string;
  enabled: boolean;
}> = [
  {
    method: PaymentMethod.CASH_ON_DELIVERY,
    label: "Cash on Delivery / Pickup",
    description: "Pay directly by cash when your freshly cooked meal arrives.",
    enabled: true,
  },
  {
    method: PaymentMethod.UPI_ON_DELIVERY,
    label: "UPI on Delivery / Pickup",
    description: "Pay via Google Pay, PhonePe, or Paytm QR at delivery or pickup.",
    enabled: true,
  },
  {
    method: PaymentMethod.ONLINE_RAZORPAY,
    label: "Online Payment (Razorpay)",
    description: "Cards, NetBanking & instant online UPI (Coming Soon).",
    enabled: false,
  },
];

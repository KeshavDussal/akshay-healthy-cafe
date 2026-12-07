import {
  PaymentMethod,
  PaymentStatus,
  RoleCode,
  SubscriptionDeliveryStatus,
  SubscriptionMandateStatus,
  SubscriptionStatus,
  SubscriptionType,
} from "@prisma/client";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAuthCookieName, signAuthToken } from "../src/lib/jwt.js";
import { PERMISSIONS } from "../src/lib/permissions.js";

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
  },
  address: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
  },
  deliveryConfig: {
    findUnique: vi.fn(),
  },
  subscriptionPackage: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  customerSubscription: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  subscriptionPayment: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  subscriptionDelivery: {
    findUnique: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    deleteMany: vi.fn(),
  },
  subscriptionReminderLog: {
    create: vi.fn(),
  },
  customerNotification: {
    create: vi.fn(),
  },
  revokedToken: {
    findUnique: vi.fn(),
  },
  $transaction: vi.fn(),
  $queryRaw: vi.fn(),
}));

vi.mock("../src/lib/prisma.js", () => ({
  prisma: mockPrisma,
  connectDatabase: vi.fn(),
  disconnectDatabase: vi.fn(),
  checkDatabaseHealth: vi.fn().mockResolvedValue({ connected: true, latencyMs: 1 }),
}));

import { createApp } from "../src/app.js";

const COOKIE_NAME = getAuthCookieName();

function cookieFor(userId: string, role: RoleCode) {
  const { token } = signAuthToken({ userId, role, tokenVersion: 0 });
  return `${COOKIE_NAME}=${token}`;
}

function makeAuthUser(
  id: string,
  role: RoleCode,
  permissions: string[] = role === RoleCode.ADMIN
    ? [PERMISSIONS.ADMIN_ACCESS, PERMISSIONS.ORDERS_MANAGE]
    : [PERMISSIONS.MENU_READ, PERMISSIONS.ORDERS_CREATE]
) {
  return {
    id,
    email: role === RoleCode.ADMIN ? "owner@akshavcafe.com" : "priya@example.com",
    fullName: role === RoleCode.ADMIN ? "Akshav Owner" : "Priya Nair",
    phone: "9876543210",
    passwordHash: "hashed",
    tokenVersion: 0,
    isBlocked: false,
    role: {
      id: `role_${role}`,
      code: role,
      name: role,
      isActive: true,
      permissions: permissions.map((key, idx) => ({
        permission: { id: `perm_${idx}`, key },
      })),
    },
  };
}

function makeDeliveryConfig() {
  return {
    id: "default",
    cafeName: "Akshav Healthy Cafe",
    tagline: "Zero-maida nourishment",
    isDeliveryEnabled: true,
    isPickupEnabled: true,
    pickupAddress: "Indiranagar Kitchen",
    serviceAreas: ["Indiranagar"],
    servicePincodes: ["560038"],
    minOrderAmount: 199,
    deliveryFee: 35,
    freeDeliveryThreshold: 499,
    operatingDays: ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"],
    operatingHours: "7:30 AM – 10:30 PM Daily",
    deliverySlots: [
      {
        id: "MORNING_08_10",
        label: "Morning Breakfast Slot",
        windowText: "08:00 AM – 10:00 AM",
        sameDayOnly: false,
        isActive: true,
      },
      {
        id: "EVENING_16_18",
        label: "Evening Refreshments Slot",
        windowText: "04:00 PM – 06:00 PM",
        sameDayOnly: false,
        isActive: true,
      },
    ],
    estimatedDeliveryMins: "30–40 mins",
    whatsappNumber: "+917972413759",
    isAcceptingOrders: true,
    closureReason: null,
    allowOrderCancellation: true,
    cancellableStatuses: ["PLACED", "ACCEPTED"],
  };
}

function makePackage(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "pkg_weekly_snack",
    name: "Weekly Snack Subscription",
    slug: "weekly-snack-subscription",
    type: SubscriptionType.WEEKLY_SNACK,
    badgeText: "3x/Week Crunch",
    description: "Healthy zero-maida snack jars delivered thrice weekly.",
    price: 599,
    compareAtPrice: 699,
    durationDays: 7,
    deliveriesPerCycle: 3,
    includedItems: ["Ghee Roasted Makhana", "Chana Coconut Crunch"],
    defaultDeliveryDays: ["MON", "WED", "FRI"],
    defaultDeliverySlot: "EVENING_16_18",
    imageUrl: "/images/cat-healthy-snacks.jpg",
    sortOrder: 1,
    isActive: true,
    _count: { subscriptions: 2 },
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeSubscription(overrides: Partial<Record<string, unknown>> = {}) {
  const pkg = makePackage();
  const start = new Date("2026-12-08T08:00:00+05:30");
  const renewal = new Date("2026-12-15T08:00:00+05:30");
  return {
    id: "sub_1",
    subscriptionNumber: "SUB-20261207-100001",
    userId: "cust_1",
    packageId: pkg.id,
    status: SubscriptionStatus.ACTIVE,
    fulfillmentType: "DELIVERY",
    addressId: "addr_1",
    addressSnapshot: {
      label: "Home",
      recipientName: "Priya Nair",
      contactPhone: "9876543210",
      addressLine1: "12 100ft Rd",
      city: "Bengaluru",
      pincode: "560038",
    },
    pickupAddressSnapshot: null,
    deliveryDays: ["MON", "WED", "FRI"],
    deliverySlot: "EVENING_16_18",
    deliverySlotLabel: "Evening Refreshments Slot (04:00 PM – 06:00 PM)",
    deliveryInstructions: null,
    pricePerCycle: 599,
    durationDays: 7,
    currentPeriodStart: start,
    nextRenewalDate: renewal,
    pausedAt: null,
    cancelledAt: null,
    cancellationReason: null,
    autoRenew: false,
    mandateStatus: SubscriptionMandateStatus.MANUAL_RENEWAL_ONLY,
    mandateAuthorized: false,
    preferredPaymentMethod: PaymentMethod.UPI_ON_DELIVERY,
    lastReminderSentAt: null,
    notes: null,
    package: pkg,
    user: {
      id: "cust_1",
      fullName: "Priya Nair",
      email: "priya@example.com",
      phone: "9876543210",
      isBlocked: false,
    },
    payments: [
      {
        id: "pay_1",
        subscriptionId: "sub_1",
        userId: "cust_1",
        cycleNumber: 1,
        amount: 599,
        paymentMethod: PaymentMethod.UPI_ON_DELIVERY,
        paymentStatus: PaymentStatus.PENDING,
        billingMode: "MANUAL_RENEWAL",
        mandateAuthorized: false,
        billingPeriodStart: start,
        billingPeriodEnd: renewal,
        dueDate: start,
        paidAt: null,
        referenceNote: "Initial cycle",
        createdAt: new Date(),
      },
    ],
    deliveries: [
      {
        id: "del_1",
        subscriptionId: "sub_1",
        scheduledDate: new Date("2026-12-09T08:00:00+05:30"),
        dayCode: "WED",
        slotId: "EVENING_16_18",
        slotLabel: "Evening Refreshments Slot (04:00 PM – 06:00 PM)",
        status: SubscriptionDeliveryStatus.SCHEDULED,
        note: null,
        deliveredAt: null,
      },
    ],
    reminders: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe("Recurring Food Subscription Management & Billing Guard", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.revokedToken.findUnique.mockResolvedValue(null);
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: typeof mockPrisma) => unknown) => callback(mockPrisma)
    );
  });

  it("lists public packages with explicit manual-renewal billing policy and protects customer/admin routes", async () => {
    mockPrisma.subscriptionPackage.findMany.mockResolvedValue([makePackage()]);
    mockPrisma.deliveryConfig.findUnique.mockResolvedValue(makeDeliveryConfig());

    const pubRes = await request(app).get("/api/subscriptions/packages");
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.packages).toHaveLength(1);
    expect(pubRes.body.billingPolicy.autoChargeEnabled).toBe(false);
    expect(pubRes.body.billingPolicy.mandateRequiredForAutoRenew).toBe(true);

    const unauthMy = await request(app).get("/api/subscriptions/my");
    expect(unauthMy.status).toBe(401);

    mockPrisma.user.findUnique.mockResolvedValue(makeAuthUser("cust_1", RoleCode.CUSTOMER));
    const custAdmin = await request(app)
      .get("/api/admin/subscriptions/overview")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER));
    expect(custAdmin.status).toBe(403);
  });

  it("enforces manual billing mandate guard and creates customer subscription safely", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(makeAuthUser("cust_1", RoleCode.CUSTOMER));

    // Reject autoRenew without authorized payment mandate
    const autoRenewRejected = await request(app)
      .post("/api/subscriptions")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER))
      .send({
        packageId: "pkg_weekly_snack",
        paymentMethod: "UPI_ON_DELIVERY",
        autoRenew: true,
      });
    expect(autoRenewRejected.status).toBe(400);
    expect(autoRenewRejected.body.error).toContain("authorized payment mandate");

    // Reject unimplemented Razorpay recurring debit
    const razorpayRejected = await request(app)
      .post("/api/subscriptions")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER))
      .send({
        packageId: "pkg_weekly_snack",
        paymentMethod: "ONLINE_RAZORPAY",
        autoRenew: false,
      });
    expect(razorpayRejected.status).toBe(400);

    // Create valid subscription with manual renewal confirmation
    mockPrisma.subscriptionPackage.findUnique.mockResolvedValue(makePackage());
    mockPrisma.deliveryConfig.findUnique.mockResolvedValue(makeDeliveryConfig());
    mockPrisma.address.findUnique.mockResolvedValue({
      id: "addr_1",
      userId: "cust_1",
      label: "Home",
      recipientName: "Priya Nair",
      contactPhone: "9876543210",
      addressLine1: "12 100ft Rd",
      addressLine2: null,
      landmark: null,
      city: "Bengaluru",
      state: "Karnataka",
      pincode: "560038",
    });

    const createdSub = makeSubscription();
    mockPrisma.customerSubscription.create.mockResolvedValue(createdSub);

    const createRes = await request(app)
      .post("/api/subscriptions")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER))
      .send({
        packageId: "pkg_weekly_snack",
        fulfillmentType: "DELIVERY",
        addressId: "addr_1",
        deliveryDays: ["MON", "WED", "FRI"],
        deliverySlot: "EVENING_16_18",
        startDate: "2026-12-08",
        paymentMethod: "UPI_ON_DELIVERY",
        autoRenew: false,
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.subscription.autoRenew).toBe(false);
    expect(createRes.body.subscription.mandateAuthorized).toBe(false);
    expect(createRes.body.subscription.mandateStatus).toBe("MANUAL_RENEWAL_ONLY");
    expect(createRes.body.subscription.payments[0].paymentStatus).toBe("PENDING");
  });

  it("supports customer pause, resume (extending renewal date), schedule edits, manual renewal, and cancel", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(makeAuthUser("cust_1", RoleCode.CUSTOMER));
    mockPrisma.deliveryConfig.findUnique.mockResolvedValue(makeDeliveryConfig());

    // Pause active subscription
    mockPrisma.customerSubscription.findUnique.mockResolvedValueOnce(makeSubscription());
    mockPrisma.subscriptionDelivery.updateMany.mockResolvedValueOnce({ count: 1 });
    mockPrisma.customerSubscription.update.mockResolvedValueOnce(
      makeSubscription({ status: SubscriptionStatus.PAUSED, pausedAt: new Date() })
    );

    const pauseRes = await request(app)
      .post("/api/subscriptions/sub_1/pause")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER));
    expect(pauseRes.status).toBe(200);
    expect(pauseRes.body.subscription.status).toBe("PAUSED");

    // Resume paused subscription (paused 2 days ago -> extends nextRenewalDate forward by 2 days)
    const twoDaysAgo = new Date(Date.now() - 2 * 86400000 - 1000);
    const futureRenewal = new Date(Date.now() + 5 * 86400000);
    mockPrisma.customerSubscription.findUnique.mockResolvedValueOnce(
      makeSubscription({
        status: SubscriptionStatus.PAUSED,
        pausedAt: twoDaysAgo,
        nextRenewalDate: futureRenewal,
      })
    );
    mockPrisma.subscriptionDelivery.deleteMany.mockResolvedValueOnce({ count: 1 });
    mockPrisma.customerSubscription.update.mockImplementationOnce(
      async (args: { data: { nextRenewalDate: Date } }) =>
        makeSubscription({
          status: SubscriptionStatus.ACTIVE,
          pausedAt: null,
          nextRenewalDate: args.data.nextRenewalDate,
        })
    );

    const resumeRes = await request(app)
      .post("/api/subscriptions/sub_1/resume")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER));
    expect(resumeRes.status).toBe(200);
    expect(resumeRes.body.subscription.status).toBe("ACTIVE");
    const resumedRenewalTime = new Date(resumeRes.body.subscription.nextRenewalDate).getTime();
    expect(resumedRenewalTime).toBeGreaterThanOrEqual(
      futureRenewal.getTime() + 2 * 86400000 - 1000
    );

    // Manual customer renewal creates Cycle #2 without automatic charging
    mockPrisma.customerSubscription.findUnique.mockResolvedValueOnce(makeSubscription());
    mockPrisma.subscriptionPayment.create.mockResolvedValueOnce({ id: "pay_2", cycleNumber: 2 });
    mockPrisma.customerSubscription.update.mockResolvedValueOnce(
      makeSubscription({
        payments: [
          {
            id: "pay_2",
            cycleNumber: 2,
            amount: 599,
            paymentMethod: PaymentMethod.UPI_ON_DELIVERY,
            paymentStatus: PaymentStatus.PENDING,
            billingMode: "MANUAL_RENEWAL",
            mandateAuthorized: false,
          },
        ],
      })
    );

    const renewRes = await request(app)
      .post("/api/subscriptions/sub_1/renew")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER))
      .send({ paymentMethod: "UPI_ON_DELIVERY", confirmManualRenewal: true });
    expect(renewRes.status).toBe(200);
    expect(mockPrisma.subscriptionPayment.create).toHaveBeenCalledTimes(1);

    // Cancel subscription
    mockPrisma.customerSubscription.findUnique.mockResolvedValueOnce(makeSubscription());
    mockPrisma.subscriptionDelivery.updateMany.mockResolvedValueOnce({ count: 1 });
    mockPrisma.customerSubscription.update.mockResolvedValueOnce(
      makeSubscription({ status: SubscriptionStatus.CANCELLED, cancelledAt: new Date() })
    );

    const cancelRes = await request(app)
      .post("/api/subscriptions/sub_1/cancel")
      .set("Cookie", cookieFor("cust_1", RoleCode.CUSTOMER))
      .send({ reason: "Travelling out of town" });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.subscription.status).toBe("CANCELLED");
  });

  it("provides admin overview, package creation, payment status updates, and sends renewal reminders", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(makeAuthUser("admin_1", RoleCode.ADMIN));
    mockPrisma.deliveryConfig.findUnique.mockResolvedValue(makeDeliveryConfig());

    const sub = makeSubscription();
    mockPrisma.subscriptionPackage.findMany.mockResolvedValue([makePackage()]);
    mockPrisma.customerSubscription.findMany.mockResolvedValue([sub]);
    mockPrisma.subscriptionPayment.findMany.mockResolvedValue([
      {
        ...sub.payments[0],
        paymentStatus: PaymentStatus.PAID,
        user: sub.user,
        subscription: {
          id: sub.id,
          subscriptionNumber: sub.subscriptionNumber,
          package: sub.package,
        },
      },
    ]);

    const overviewRes = await request(app)
      .get("/api/admin/subscriptions/overview")
      .set("Cookie", cookieFor("admin_1", RoleCode.ADMIN));
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.summary.activeSubscriptions).toBe(1);
    expect(overviewRes.body.summary.collectedRevenue).toBe(599);

    // Reject package where compareAtPrice <= price
    const badPkgRes = await request(app)
      .post("/api/admin/subscriptions/packages")
      .set("Cookie", cookieFor("admin_1", RoleCode.ADMIN))
      .send({
        name: "Weekly Breakfast Package",
        type: "WEEKLY_BREAKFAST",
        description: "Healthy zero-maida morning breakfast boxes.",
        price: 999,
        compareAtPrice: 800,
        durationDays: 7,
        deliveriesPerCycle: 5,
        includedItems: ["Avocado Toast"],
        defaultDeliveryDays: ["MON", "WED", "FRI"],
        defaultDeliverySlot: "MORNING_08_10",
      });
    expect(badPkgRes.status).toBe(400);

    // Create valid Weekly Breakfast package
    mockPrisma.subscriptionPackage.findUnique.mockResolvedValueOnce(null);
    mockPrisma.subscriptionPackage.create.mockResolvedValueOnce(
      makePackage({
        id: "pkg_breakfast",
        name: "Weekly Breakfast Package",
        slug: "weekly-breakfast-package",
        type: SubscriptionType.WEEKLY_BREAKFAST,
        price: 949,
      })
    );

    const createPkgRes = await request(app)
      .post("/api/admin/subscriptions/packages")
      .set("Cookie", cookieFor("admin_1", RoleCode.ADMIN))
      .send({
        name: "Weekly Breakfast Package",
        type: "WEEKLY_BREAKFAST",
        description: "Healthy zero-maida morning breakfast boxes.",
        price: 949,
        compareAtPrice: 1149,
        durationDays: 7,
        deliveriesPerCycle: 5,
        includedItems: ["Avocado Toast", "Banana Peanut Shake"],
        defaultDeliveryDays: ["MON", "TUE", "WED", "THU", "FRI"],
        defaultDeliverySlot: "MORNING_08_10",
      });
    expect(createPkgRes.status).toBe(201);
    expect(createPkgRes.body.package.type).toBe("WEEKLY_BREAKFAST");

    // Send renewal reminder creates CustomerNotification + SubscriptionReminderLog
    mockPrisma.customerSubscription.findUnique.mockResolvedValueOnce(sub);
    mockPrisma.customerNotification.create.mockResolvedValueOnce({ id: "notif_sub_1" });
    mockPrisma.subscriptionReminderLog.create.mockResolvedValueOnce({ id: "rem_1" });
    mockPrisma.customerSubscription.update.mockResolvedValueOnce(sub);

    const remindRes = await request(app)
      .post("/api/admin/subscriptions/sub_1/remind")
      .set("Cookie", cookieFor("admin_1", RoleCode.ADMIN))
      .send({ channel: "IN_APP" });
    expect(remindRes.status).toBe(201);
    expect(mockPrisma.customerNotification.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.subscriptionReminderLog.create).toHaveBeenCalledTimes(1);

    // Mark payment as PAID
    mockPrisma.subscriptionPayment.findUnique.mockResolvedValueOnce(sub.payments[0]);
    mockPrisma.subscriptionPayment.update.mockResolvedValueOnce({
      ...sub.payments[0],
      paymentStatus: PaymentStatus.PAID,
      paidAt: new Date(),
    });

    const markPaidRes = await request(app)
      .patch("/api/admin/subscriptions/payments/pay_1")
      .set("Cookie", cookieFor("admin_1", RoleCode.ADMIN))
      .send({ paymentStatus: "PAID", referenceNote: "Collected via UPI" });
    expect(markPaidRes.status).toBe(200);
    expect(markPaidRes.body.payment.paymentStatus).toBe("PAID");
  });
});

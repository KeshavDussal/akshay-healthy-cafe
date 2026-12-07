export type LoyaltyTransactionType =
  | "EARN_ORDER"
  | "REDEEM_CHECKOUT"
  | "REFERRAL_BONUS_REFERRER"
  | "REFERRAL_BONUS_REFEREE"
  | "REFUND_REVERSAL"
  | "ADMIN_ADJUSTMENT";

export type ReferralStatus = "PENDING" | "QUALIFIED_REWARDED" | "BLOCKED_FRAUD";

export interface LoyaltyConfig {
  id: string;
  isLoyaltyEnabled: boolean;
  isReferralsEnabled: boolean;
  pointsPerHundredInr: number;
  pointValueInr: number;
  minOrderForEarning: number;
  minPointsToRedeem: number;
  maxRedemptionPct: number;
  maxRedeemPointsPerOrder: number;
  referrerBonusPoints: number;
  refereeBonusPoints: number;
  minRefereeOrderAmount: number;
  maxReferralsPerUser: number;
}

export interface LoyaltyAccountSummary {
  id: string;
  pointsBalance: number;
  estimatedValueInr: number;
  lifetimeEarned: number;
  lifetimeRedeemed: number;
  referralCode: string;
}

export interface LoyaltyTransactionRecord {
  id: string;
  accountId: string;
  userId: string;
  type: LoyaltyTransactionType;
  pointsDelta: number;
  balanceAfter: number;
  orderId: string | null;
  orderNumber: string | null;
  referralId: string | null;
  description: string;
  createdByAdminId: string | null;
  createdAt: string;
  user?: {
    id: string;
    fullName: string;
    email: string;
  };
}

export interface CustomerReferralItem {
  id: string;
  referredName: string;
  joinedAt: string;
  status: ReferralStatus;
  qualifyingOrderNumber: string | null;
  referrerRewardPoints: number;
  qualifiedAt: string | null;
  fraudReason: string | null;
}

export interface LoyaltyDashboardResponse {
  account: LoyaltyAccountSummary;
  config: LoyaltyConfig;
  transactions: LoyaltyTransactionRecord[];
  referrals: {
    totalInvited: number;
    qualifiedCount: number;
    pendingCount: number;
    totalBonusEarned: number;
    referredBy: {
      referralCodeUsed: string;
      referrerName: string;
      status: ReferralStatus;
      refereeRewardPoints: number;
      qualifiedAt: string | null;
    } | null;
    items: CustomerReferralItem[];
  };
}

export interface AdminLoyaltyAccountRow {
  id: string;
  userId: string;
  pointsBalance: number;
  lifetimeEarned: number;
  lifetimeRedeemed: number;
  referralCode: string;
  updatedAt: string;
  user: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
    isBlocked: boolean;
  };
}

export interface AdminReferralRow {
  id: string;
  referrerUserId: string;
  referredUserId: string;
  referralCodeUsed: string;
  status: ReferralStatus;
  qualifyingOrderNumber: string | null;
  referrerRewardPoints: number;
  refereeRewardPoints: number;
  fraudReason: string | null;
  qualifiedAt: string | null;
  createdAt: string;
  referrer: {
    id: string;
    fullName: string;
    email: string;
  };
  referred: {
    id: string;
    fullName: string;
    email: string;
  };
}

export interface AdminLoyaltyOverviewResponse {
  config: LoyaltyConfig;
  summary: {
    totalAccounts: number;
    totalActivePoints: number;
    totalActiveValueInr: number;
    totalLifetimeEarned: number;
    totalLifetimeRedeemed: number;
    totalReferrals: number;
    pendingReferrals: number;
    rewardedReferrals: number;
    blockedFraudReferrals: number;
  };
  accounts: AdminLoyaltyAccountRow[];
  transactions: LoyaltyTransactionRecord[];
  referrals: AdminReferralRow[];
}

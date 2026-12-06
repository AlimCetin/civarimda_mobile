import api from './api';

export interface ReferralRewardItem {
  id: string;
  milestoneReached: number;
  rewardType: 'free_ad_credit' | 'cash_payout';
  status: 'granted' | 'pending_payout' | 'paid';
  adPurchaseId?: string | null;
  note?: string | null;
  createdAt: string;
}

export interface BusinessQrDashboard {
  code: string;
  businessName: string;
  city: string;
  shareUrl: string;
  posterUrl: string;
  qrPngDataUrl: string;
  qrSvg: string;
  stats: {
    scanCount: number;
    registeredUserCount: number;
    verifiedUserCount: number;
    flaggedFraudCount: number;
    rewardThreshold: number;
    rewardedMilestones: number;
    nextMilestone: number;
    remainingForNextReward: number;
    progressPercent: number;
  };
  rewards: ReferralRewardItem[];
}

export const referralService = {
  getMyQr: async (): Promise<BusinessQrDashboard> => {
    const { data } = await api.get<BusinessQrDashboard>('/referrals/my-qr');
    return data;
  },
};

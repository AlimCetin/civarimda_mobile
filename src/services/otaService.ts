import { Platform } from 'react-native';
import api from './api';
import { APP_VERSION } from '../constants/appVersion';
import { Storage } from '../utils/storage';

export interface OtaCheckResult {
  bundleId: string;
  status: 'UPDATE' | 'ROLLBACK';
  shouldForceUpdate: boolean;
  manifestUrl: string;
  manifestFileHash: string;
  archiveUrl: string;
  channel: string;
  meta?: {
    message?: string;
    fileHash?: string;
    signature?: string;
  };
}

const STORAGE_KEY_BUNDLE_ID = 'ota_current_bundle_id';

/**
 * Kendi NestJS sunucumuzdaki /api/ota/check ucundan RSA imzalı OTA güncelleme kontrolü yapar.
 */
export const otaService = {
  getCurrentBundleId: (): string | undefined => {
    return Storage.getString(STORAGE_KEY_BUNDLE_ID);
  },

  setCurrentBundleId: (bundleId: string): void => {
    Storage.setString(STORAGE_KEY_BUNDLE_ID, bundleId);
  },

  checkForOtaUpdate: async (channel: 'production' | 'staging' = 'production'): Promise<OtaCheckResult | null> => {
    try {
      const currentBundleId = Storage.getString(STORAGE_KEY_BUNDLE_ID);
      const { data } = await api.get<{ data: OtaCheckResult | null }>('/ota/check', {
        params: {
          platform: Platform.OS === 'ios' ? 'ios' : 'android',
          appVersion: APP_VERSION,
          channel,
          bundleId: currentBundleId,
        },
        timeout: 8000,
      });
      return data?.data || null;
    } catch {
      return null;
    }
  },
};


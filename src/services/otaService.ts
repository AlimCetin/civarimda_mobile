import { NativeModules, Platform, Alert } from 'react-native';
import api from './api';
import { APP_VERSION } from '../constants/appVersion';
import { getFullMediaUrl } from '../utils/media';
import { Storage } from '../utils/storage';
import { authService } from './authService';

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

interface NativeOtaModule {
  getState: () => Promise<{
    activeBundleId?: string | null;
    pendingBundleId?: string | null;
    previousBundleId?: string | null;
    hasActiveBundle: boolean;
  }>;
  markBundleReady: () => Promise<boolean>;
  clearOtaBundles: () => Promise<boolean>;
  downloadAndVerifyBundle: (
    bundleUrl: string,
    bundleId: string,
    expectedSha256: string,
    rsaSignature: string,
    publicKeyPem: string,
  ) => Promise<{ bundleId: string; bundlePath: string; sizeBytes: number }>;
  reloadApp: () => Promise<boolean>;
}

const NativeOta: NativeOtaModule | undefined = NativeModules.OtaBundleModule;
const STORAGE_KEY_BUNDLE_ID = 'ota_current_bundle_id';

/**
 * Kendi yazdığımız self-hosted OTA istemcisi:
 * - Sunucudan RSA imzalı JS bundle kontrolü yapar
 * - Native modül üzerinden SHA-256 + RSA-SHA256 doğrulayıp indirir
 * - Çökme durumunda otomatik rollback boot-guard'ını onaylar (markBundleReady)
 */
export const otaService = {
  getCurrentBundleId: (): string | undefined => {
    return Storage.getString(STORAGE_KEY_BUNDLE_ID);
  },

  setCurrentBundleId: (bundleId: string): void => {
    Storage.setString(STORAGE_KEY_BUNDLE_ID, bundleId);
  },

  /**
   * Uygulama başarıyla ayağa kalktığında çağrılır: pending OTA bundle'ı kararlı (active) olarak onaylar.
   */
  markBundleReady: async (): Promise<void> => {
    try {
      if (!NativeOta) return;
      const state = await NativeOta.getState();
      if (state.pendingBundleId) {
        await NativeOta.markBundleReady();
        Storage.setString(STORAGE_KEY_BUNDLE_ID, state.pendingBundleId);
      } else if (state.activeBundleId) {
        Storage.setString(STORAGE_KEY_BUNDLE_ID, state.activeBundleId);
      }
    } catch {
      // Sessiz geç
    }
  },

  checkForOtaUpdate: async (
    channel: 'production' | 'staging' = 'production',
  ): Promise<OtaCheckResult | null> => {
    try {
      let currentBundleId = Storage.getString(STORAGE_KEY_BUNDLE_ID);
      if (NativeOta) {
        const state = await NativeOta.getState().catch(() => null);
        if (state?.activeBundleId) {
          currentBundleId = state.activeBundleId;
        }
      }
      const clientId = authService.getOrCreateDeviceFingerprint();
      const { data } = await api.get<{ data: OtaCheckResult | null }>('/ota/check', {
        params: {
          platform: Platform.OS === 'ios' ? 'ios' : 'android',
          appVersion: APP_VERSION,
          channel,
          bundleId: currentBundleId,
          clientId,
        },
        timeout: 8000,
      });
      return data?.data || null;
    } catch {
      return null;
    }
  },

  /**
   * Yeni OTA güncellemesi varsa indirir, SHA-256 & RSA imzasını native olarak doğrular,
   * forceUpdate ise hemen yeniden başlatır; değilse kullanıcıya uygula / sonra seçeneği sunar.
   */
  checkAndApplyOtaUpdate: async (
    channel: 'production' | 'staging' = 'production',
  ): Promise<{ applied: boolean; bundleId?: string }> => {
    if (__DEV__ || !NativeOta) {
      return { applied: false };
    }

    try {
      const update = await otaService.checkForOtaUpdate(channel);
      if (!update || !update.archiveUrl || !update.meta?.fileHash) {
        return { applied: false };
      }

      const { data: keyRes } = await api.get<{ publicKey: string }>('/ota/public-key', {
        timeout: 8000,
      });
      if (!keyRes?.publicKey) {
        return { applied: false };
      }

      const resolvedUrl = getFullMediaUrl(update.archiveUrl) || update.archiveUrl;
      const signature = update.meta.signature || update.manifestFileHash || '';

      await NativeOta.downloadAndVerifyBundle(
        resolvedUrl,
        update.bundleId,
        update.meta.fileHash,
        signature,
        keyRes.publicKey,
      );

      // Sunucuda gerçek indirme sayacını onayla
      api.post(`/ota/${update.bundleId}/confirm-download`, {}).catch(() => {});

      if (update.shouldForceUpdate) {
        Alert.alert(
          'Hızlı Güncelleme Hazır',
          update.meta.message ||
            'Uygulama güncellendi. Yeni sürümün aktif olması için yeniden başlatılıyor.',
          [
            {
              text: 'Şimdi Yeniden Başlat',
              onPress: () => {
                NativeOta.reloadApp().catch(() => {});
              },
            },
          ],
          { cancelable: false },
        );
      } else {
        Alert.alert(
          'Yeni Güncelleme İndirildi',
          `${update.meta.message || 'İyileştirmeler ve hata düzeltmeleri hazır.'}\n\nMağaza güncellemesine gerek kalmadan hemen uygulamak ister misiniz?`,
          [
            { text: 'Sonraki Açılışta', style: 'cancel' },
            {
              text: 'Şimdi Uygula',
              onPress: () => {
                NativeOta.reloadApp().catch(() => {});
              },
            },
          ],
        );
      }

      return { applied: true, bundleId: update.bundleId };
    } catch (error) {
      if (__DEV__) {
        console.warn('[OTA] Güncelleme atlandı:', error);
      }
      return { applied: false };
    }
  },
};

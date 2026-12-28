import axios from 'axios';
import {
  GoogleSignin,
  isCancelledResponse,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { Storage } from '../utils/storage';
import { API_BASE_URL, GOOGLE_WEB_CLIENT_ID, getApiBaseUrl } from '../constants/config';
import api from './api';
import { initPushNotifications, unregisterDevicePushToken } from './pushNotificationService';

const refreshApi = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 10000,
});

refreshApi.interceptors.request.use((config) => {
  config.baseURL = getApiBaseUrl();
  return config;
});

// Eşzamanlı HTTP ve WebSocket token yenileme yarışını önlemek için tekil kilit
let activeRefreshPromise: Promise<boolean> | null = null;
let googleConfigured = false;

function ensureGoogleConfigured() {
  if (googleConfigured) {
    return;
  }
  GoogleSignin.configure({
    webClientId: GOOGLE_WEB_CLIENT_ID,
    offlineAccess: false,
  });
  googleConfigured = true;
}

function persistAuthSession(data: { accessToken?: string; refreshToken?: string; user?: unknown }) {
  if (data.accessToken) {
    Storage.setString('token', data.accessToken);
  }
  if (data.refreshToken) {
    Storage.setString('refreshToken', data.refreshToken);
  }
  if (data.user) {
    Storage.setObject('user', data.user);
  }
  if (data.accessToken) {
    initPushNotifications().catch(() => {});
  }
}

export const authService = {
  login: async (email: string, password: string) => {
    const { data } = await api.post('/auth/login', { email, password });
    persistAuthSession(data);
    return data;
  },

  getOrCreateDeviceFingerprint: (): string => {
    let fp = Storage.getString('device_fingerprint');
    if (!fp) {
      const rand = () => Math.random().toString(36).slice(2, 10);
      fp = `dev-${Date.now().toString(36)}-${rand()}-${rand()}`;
      Storage.setString('device_fingerprint', fp);
    }
    return fp;
  },

  register: async (
    email: string,
    password: string,
    fullName: string,
    options?: { referralCode?: string; deviceId?: string },
  ) => {
    const payload: Record<string, string> = { email, password, fullName };
    const cleanRef = options?.referralCode?.trim().toUpperCase();
    if (cleanRef) {
      payload.referralCode = cleanRef;
    }
    payload.deviceId = options?.deviceId || authService.getOrCreateDeviceFingerprint();

    const { data } = await api.post('/auth/register', payload);
    persistAuthSession(data);
    return data;
  },

  googleLogin: async (options?: { referralCode?: string; deviceId?: string }) => {
    ensureGoogleConfigured();
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

    try {
      const response = await GoogleSignin.signIn();
      if (isCancelledResponse(response)) {
        return null;
      }
      if (!isSuccessResponse(response) || !response.data?.idToken) {
        throw new Error('Google kimlik doğrulama bilgisi alınamadı.');
      }

      const payload: Record<string, string> = {
        idToken: response.data.idToken,
        deviceId: options?.deviceId || authService.getOrCreateDeviceFingerprint(),
      };
      const cleanRef = options?.referralCode?.trim().toUpperCase();
      if (cleanRef) {
        payload.referralCode = cleanRef;
      }

      const { data } = await api.post('/auth/google', payload);
      persistAuthSession(data);
      return data;
    } catch (error: any) {
      if (error?.code === statusCodes.SIGN_IN_CANCELLED) {
        return null;
      }
      if (error?.code === statusCodes.IN_PROGRESS) {
        throw new Error('Google giriş işlemi zaten devam ediyor.');
      }
      if (error?.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new Error('Google Play Hizmetleri bu cihazda kullanılamıyor veya güncel değil.');
      }
      throw error;
    }
  },

  refreshToken: async (): Promise<boolean> => {
    if (activeRefreshPromise) {
      return activeRefreshPromise;
    }

    activeRefreshPromise = (async () => {
      try {
        const refreshToken = Storage.getString('refreshToken');
        if (!refreshToken) {
          if (__DEV__) {
            console.log('❌ Refresh token bulunamadı');
          }
          return false;
        }

        const { data } = await refreshApi.post('/auth/refresh', { refreshToken });

        if (data.accessToken && data.refreshToken) {
          Storage.setString('token', data.accessToken);
          Storage.setString('refreshToken', data.refreshToken);
          if (__DEV__) {
            console.log('✅ Token başarıyla yenilendi');
          }
          return true;
        }

        return false;
      } catch (error: unknown) {
        if (__DEV__) {
          console.error('❌ Refresh token failed:', error instanceof Error ? error.message : String(error));
        }
        return false;
      } finally {
        activeRefreshPromise = null;
      }
    })();

    return activeRefreshPromise;
  },

  logout: () => {
    const token = Storage.getString('token');
    if (token) {
      unregisterDevicePushToken().catch(() => {});
      // Sunucu tarafında refresh token ve aktif access token sürümünü anında iptal et
      refreshApi
        .post('/auth/logout', {}, { headers: { Authorization: `Bearer ${token}` } })
        .catch(() => {});
    }
    Storage.delete('token');
    Storage.delete('refreshToken');
    Storage.delete('user');
    if (googleConfigured) {
      GoogleSignin.signOut().catch(() => {});
    }
    if (__DEV__) {
      console.log('🚪 Logout yapıldı, oturum iptal edildi');
    }
  },

  getCurrentUser: () => {
    return Storage.getObject('user');
  },

  setCurrentUser: (user: any) => {
    Storage.setObject('user', user);
  },

  getToken: () => {
    return Storage.getString('token');
  },
};

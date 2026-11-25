import axios from 'axios';
import { Storage } from '../utils/storage';
import { API_BASE_URL, getApiBaseUrl } from '../constants/config';
import api from './api';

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
}

export const authService = {
  login: async (email: string, password: string) => {
    const { data } = await api.post('/auth/login', { email, password });
    persistAuthSession(data);
    return data;
  },

  register: async (email: string, password: string, fullName: string) => {
    const { data } = await api.post('/auth/register', { email, password, fullName });
    persistAuthSession(data);
    return data;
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
    Storage.delete('token');
    Storage.delete('refreshToken');
    Storage.delete('user');
    console.log('🚪 Logout yapıldı, storage temizlendi');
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

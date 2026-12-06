import axios, { AxiosRequestConfig } from 'axios';
import { Storage } from '../utils/storage';
import { API_BASE_URL, getApiBaseUrl } from '../constants/config';
import { reset } from '../navigation/navigationRef';
import { authService } from './authService';
import { DeviceEventEmitter } from 'react-native';

// Extended AxiosRequestConfig to include _retry flag
interface ExtendedAxiosRequestConfig extends AxiosRequestConfig {
  _retry?: boolean;
}

// API base URL'ini yalnızca geliştirme modunda console'da göster
if (__DEV__) {
  console.log('🌐 Axios API Base URL:', API_BASE_URL);
}

const SENSITIVE_KEYS = new Set(['password', 'currentPassword', 'newPassword', 'accessToken', 'refreshToken', 'token']);

function redactSensitiveData(data: unknown): unknown {
  if (!data || typeof data !== 'object') return data;
  if (Array.isArray(data)) return data.map(redactSensitiveData);
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    sanitized[key] = SENSITIVE_KEYS.has(key) ? '[REDACTED]' : redactSensitiveData(value);
  }
  return sanitized;
}

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000, // 30 saniye timeout (Render cold start için)
});

// Request interceptor - dinamik baseURL ve token ekleme
api.interceptors.request.use(
  (config) => {
    config.baseURL = getApiBaseUrl();
    const token = Storage.getString('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Request log (yalnızca __DEV__ ve hassas alanlar maskelenmiş)
    if (__DEV__) {
      const fullUrl = `${config.baseURL}${config.url}`;
      console.log('📤 REQUEST:', {
        Method: config.method?.toUpperCase(),
        URL: fullUrl,
        Data: redactSensitiveData(config.data) || null,
      });
    }

    return config;
  },
  (error) => {
    if (__DEV__) {
      console.error('❌ REQUEST ERROR:', error);
    }
    return Promise.reject(error);
  }
);

// Response interceptor - hata yakalama ve loglama
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (value?: any) => void;
  reject: (error?: any) => void;
}> = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach(prom => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });

  failedQueue = [];
};

api.interceptors.response.use(
  (response) => {
    if (__DEV__) {
      const fullUrl = `${response.config.baseURL}${response.config.url}`;
      console.log('✅ RESPONSE:', {
        Method: response.config.method?.toUpperCase(),
        URL: fullUrl,
        Status: response.status,
      });
    }

    return response;
  },
  async (error: any) => {
    const originalRequest: ExtendedAxiosRequestConfig = error.config;

    if (error.response) {
      // Sunucudan hata yanıtı geldi
      const status = error.response.status;

      if (__DEV__) {
        const fullUrl = `${error.config?.baseURL}${error.config?.url}`;
        console.error('❌ RESPONSE ERROR:', {
          Method: error.config?.method?.toUpperCase(),
          URL: fullUrl,
          Status: status,
          Error: error.response.data,
        });
      }

      // 401 Unauthorized hatası - token geçersiz veya süresi dolmuş
      if (status === 401 && originalRequest && !originalRequest._retry) {
        const reqUrl = originalRequest.url || '';
        // Login / Register uçlarında 401 gerçek kimlik doğrulama hatasıdır; refresh/logout döngüsüne sokma
        if (reqUrl.includes('/auth/login') || reqUrl.includes('/auth/register')) {
          return Promise.reject(error);
        }

        // Refresh token endpoint'ine yapılan isteklerde döngü oluşmasını engelle
        if (reqUrl.includes('/auth/refresh')) {
          console.log('🔒 Refresh token geçersiz, logout yapılıyor...');
          authService.logout();
          reset(0, [{ name: 'Login' }]);
          return Promise.reject(error);
        }

        if (isRefreshing) {
          // Zaten refresh işlemi devam ediyor, kuyruğa ekle
          return new Promise((resolve, reject) => {
            failedQueue.push({ resolve, reject });
          })
            .then(token => {
              if (originalRequest.headers) {
                originalRequest.headers.Authorization = `Bearer ${token}`;
              }
              return api(originalRequest);
            })
            .catch(err => {
              return Promise.reject(err);
            });
        }

        originalRequest._retry = true;
        isRefreshing = true;

        try {
          console.log('🔄 Access token yenileniyor...');
          const refreshed = await authService.refreshToken();

          if (refreshed) {
            const newToken = Storage.getString('token');
            if (!newToken) {
              throw new Error('Yenilenen token bulunamadı');
            }
            processQueue(null, newToken);
            if (originalRequest.headers) {
              originalRequest.headers.Authorization = `Bearer ${newToken}`;
            }
            isRefreshing = false;

            // WebSocket gibi diğer kısımların token'ın yenilendiğini anlaması için event fırlat
            DeviceEventEmitter.emit('token-refreshed', { token: newToken });

            return api(originalRequest);
          } else {
            throw new Error('Token refresh failed');
          }
        } catch (refreshError) {
          processQueue(refreshError, null);
          isRefreshing = false;
          console.log('🔒 Token yenilenemedi, logout yapılıyor...');
          authService.logout();
          reset(0, [{ name: 'Login' }]);
          return Promise.reject(refreshError);
        }
      }
    } else if (error.request) {
      // İstek gönderildi ama yanıt alınamadı (network hatası / timeout)
      const fullUrl = `${error.config?.baseURL}${error.config?.url}`;
      console.warn('⚠️ NETWORK ERROR:', {
        Method: error.config?.method?.toUpperCase(),
        URL: fullUrl,
        Status: 'No Response',
        Error: error.message,
      });
    } else {
      // İstek hazırlanırken hata oluştu
      console.error('❌ REQUEST ERROR:', error.message);
    }
    return Promise.reject(error);
  }
);

export default api;

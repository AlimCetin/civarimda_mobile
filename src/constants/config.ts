// Android emülatör için localhost yerine 10.0.2.2 kullanılmalı
// iOS simülatör ve gerçek cihazlar için localhost çalışır
import { Platform } from 'react-native';
import { Storage } from '../utils/storage';

// Development modunu kontrol et
// NOT: Production build'lerde sadece release build'lerde production URL kullanılır
export const USE_PRODUCTION_API = true;

// Varsayılan (fallback) production adresleri
export const DEFAULT_PRODUCTION_API_URL = 'https://civarimda.com.tr/api';
export const DEFAULT_PRODUCTION_SOCKET_URL = 'https://civarimda.com.tr';

// Harici Remote Config JSON adresi (Render'dan bağımsız: GitHub Raw / Cloudflare / Firebase)
// İleride API sunucusu değiştiğinde bu JSON dosyasını güncellemek yeterli olur.
export const REMOTE_CONFIG_URL = '';

// Google OAuth Web Client ID (backend idToken doğrulaması ve Android/iOS Google Sign-In için)
export const GOOGLE_WEB_CLIENT_ID =
  '746206314000-rd28r54havblp7hb0em34p277rttj6qr.apps.googleusercontent.com';

const REMOTE_API_URL_STORAGE_KEY = 'remote_api_base_url';
const REMOTE_SOCKET_URL_STORAGE_KEY = 'remote_socket_url';

/**
 * Uzaktan gelen URL değerinin güvenli ve geçerli bir HTTPS adresi olduğunu doğrular.
 */
export function isValidRemoteHttpsUrl(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false;
  }
  const trimmed = value.trim();
  if (!trimmed.startsWith('https://')) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

const normalizeUrl = (url: string): string => url.trim().replace(/\/+$/, '');

let cachedRemoteApiUrl: string | null = (() => {
  const saved = Storage.getString(REMOTE_API_URL_STORAGE_KEY);
  return isValidRemoteHttpsUrl(saved) && !saved.includes('civarimda.onrender.com')
    ? normalizeUrl(saved)
    : null;
})();

let cachedRemoteSocketUrl: string | null = (() => {
  const saved = Storage.getString(REMOTE_SOCKET_URL_STORAGE_KEY);
  return isValidRemoteHttpsUrl(saved) && !saved.includes('civarimda.onrender.com')
    ? normalizeUrl(saved)
    : null;
})();

/**
 * Uzaktan çekilen yeni API ve Socket adreslerini doğrular, belleğe ve MMKV'ye kaydeder.
 */
export function setRemoteConfigEndpoints(apiBaseUrl?: string, socketUrl?: string): boolean {
  let updated = false;

  if (isValidRemoteHttpsUrl(apiBaseUrl)) {
    const normalizedApi = normalizeUrl(apiBaseUrl);
    if (cachedRemoteApiUrl !== normalizedApi) {
      cachedRemoteApiUrl = normalizedApi;
      Storage.setString(REMOTE_API_URL_STORAGE_KEY, normalizedApi);
      updated = true;
    }
  }

  if (isValidRemoteHttpsUrl(socketUrl)) {
    const normalizedSocket = normalizeUrl(socketUrl);
    if (cachedRemoteSocketUrl !== normalizedSocket) {
      cachedRemoteSocketUrl = normalizedSocket;
      Storage.setString(REMOTE_SOCKET_URL_STORAGE_KEY, normalizedSocket);
      updated = true;
    }
  }

  return updated;
}

/**
 * Aktif HTTP API taban adresini döndürür (önce remote config önbelleği, yoksa varsayılan).
 */
export const getApiBaseUrl = (): string => {
  if (USE_PRODUCTION_API) {
    return cachedRemoteApiUrl ?? DEFAULT_PRODUCTION_API_URL;
  }

  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:3000/api';
  }

  return 'http://localhost:3000/api';
};

/**
 * Aktif WebSocket / medya kök adresini döndürür.
 */
export const getSocketUrl = (): string => {
  if (USE_PRODUCTION_API) {
    return cachedRemoteSocketUrl ?? DEFAULT_PRODUCTION_SOCKET_URL;
  }

  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:3000';
  }

  return 'http://localhost:3000';
};

// Geriye dönük uyumluluk için ilk yükleme değerleri
export const API_BASE_URL = getApiBaseUrl();
export const SOCKET_URL = getSocketUrl();

if (__DEV__) {
  console.log('📡 API Base URL:', API_BASE_URL);
  console.log('📡 Socket URL:', SOCKET_URL);
  console.log('🔍 __DEV__:', __DEV__);
  console.log('🔍 USE_PRODUCTION_API:', USE_PRODUCTION_API);
}

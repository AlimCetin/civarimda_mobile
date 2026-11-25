import {
  REMOTE_CONFIG_URL,
  USE_PRODUCTION_API,
  getApiBaseUrl,
  setRemoteConfigEndpoints,
} from '../constants/config';

interface RemoteConfigPayload {
  apiBaseUrl?: string | null;
  socketUrl?: string | null;
}

async function fetchConfigFromUrl(url: string, timeoutMs: number): Promise<boolean> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Cache-Control': 'no-cache',
        Pragma: 'no-cache',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      return false;
    }

    const payload = (await response.json()) as RemoteConfigPayload;
    if (!payload || typeof payload !== 'object') {
      return false;
    }

    return setRemoteConfigEndpoints(
      payload.apiBaseUrl ?? undefined,
      payload.socketUrl ?? undefined,
    );
  } catch (error: unknown) {
    if (__DEV__) {
      const message = error instanceof Error ? error.message : 'Bilinmeyen hata';
      console.log(`ℹ️ Remote config (${url}) alınamadı:`, message);
    }
    return false;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Önce harici Remote Config JSON adresini (tanımlıysa), ardından backend üzerindeki
 * `/api/app/config` endpoint'ini kısa zaman aşımıyla kontrol eder.
 * Geçerli HTTPS adresleri dönerse uygulama içi API / Socket adreslerini canlı olarak günceller.
 */
export async function fetchAndApplyRemoteConfig(timeoutMs = 2000): Promise<boolean> {
  if (!USE_PRODUCTION_API) {
    return false;
  }

  const externalUrl = REMOTE_CONFIG_URL.trim();
  if (externalUrl) {
    const updatedFromExternal = await fetchConfigFromUrl(externalUrl, timeoutMs);
    if (updatedFromExternal) {
      return true;
    }
  }

  const backendConfigUrl = `${getApiBaseUrl()}/app/config`;
  return fetchConfigFromUrl(backendConfigUrl, timeoutMs);
}

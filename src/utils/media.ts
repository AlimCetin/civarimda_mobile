import { getSocketUrl } from '../constants/config';

/**
 * Göreli medya yollarını sunucu kök adresiyle birleştirerek tam URL döndürür.
 * Yerel (file/content/data) veya tam (http/https) URL'leri olduğu gibi korur.
 */
export function getFullMediaUrl(url?: string | null): string {
  if (!url) return '';
  if (
    url.startsWith('http') ||
    url.startsWith('file:') ||
    url.startsWith('content:') ||
    url.startsWith('data:')
  ) {
    return url;
  }
  return `${getSocketUrl()}${url.startsWith('/') ? '' : '/'}${url}`;
}


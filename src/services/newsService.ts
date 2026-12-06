import api from './api';

export type NewsCategory = 'news' | 'announcement' | 'emergency';
export type NewsScope = 'regional' | 'national';

export interface RegionalNewsItem {
  id: string;
  title: string;
  summary: string;
  content: string;
  category: NewsCategory;
  scope: NewsScope;
  city: string | null;
  imageUrl: string | null;
  sourceUrl?: string | null;
  sourceName?: string | null;
  isAutoFetched?: boolean;
  publishedAt?: string | null;
  isPinned: boolean;
  isActive: boolean;
  expiresAt: string | null;
  createdAt: string;
}

export const newsService = {
  getNews: async (params: {
    city?: string;
    scope?: NewsScope;
    category?: NewsCategory;
    page?: number;
    limit?: number;
  } = {}) => {
    const { data } = await api.get<{
      items: RegionalNewsItem[];
      pagination: { page: number; limit: number; total: number; hasMore: boolean };
    }>('/news', { params });
    return data;
  },

  getNewsById: async (id: string) => {
    const { data } = await api.get<RegionalNewsItem>(`/news/${id}`);
    return data;
  },
};


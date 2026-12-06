import api from './api';
import { Confession, ConfessionComment } from '../types';

export interface ConfessionRulesResponse {
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
  minLength: number;
  maxLength: number;
  autoHideReportThreshold: number;
  rules: string[];
}

export interface CreateConfessionPayload {
  text: string;
  city?: string;
  latitude?: number;
  longitude?: number;
}

export const confessionService = {
  getRules: async (): Promise<ConfessionRulesResponse> => {
    const { data } = await api.get<ConfessionRulesResponse>('/confessions/rules');
    return data;
  },

  getConfessions: async (
    page = 1,
    limit = 20,
    options?: { city?: string; lat?: number; lng?: number; radius?: number },
  ): Promise<Confession[]> => {
    const params: Record<string, any> = { page, limit };
    if (options?.city) params.city = options.city;
    if (options?.lat !== undefined) params.lat = options.lat;
    if (options?.lng !== undefined) params.lng = options.lng;
    if (options?.radius !== undefined) params.radius = options.radius;
    const { data } = await api.get<Confession[]>('/confessions', { params });
    return data;
  },

  getMyConfessions: async (page = 1, limit = 20): Promise<Confession[]> => {
    const { data } = await api.get<Confession[]>('/confessions/me', {
      params: { page, limit },
    });
    return data;
  },

  createConfession: async (payload: CreateConfessionPayload | string): Promise<Confession> => {
    const body = typeof payload === 'string' ? { text: payload } : payload;
    const { data } = await api.post<Confession>('/confessions', body);
    return data;
  },

  likeConfession: async (id: string): Promise<{ liked: boolean; likeCount: number }> => {
    const { data } = await api.post(`/confessions/${id}/like`, {});
    return data;
  },

  getComments: async (id: string, page = 1, limit = 20): Promise<ConfessionComment[]> => {
    const { data } = await api.get<ConfessionComment[]>(`/confessions/${id}/comments`, {
      params: { page, limit },
    });
    return data;
  },

  addComment: async (id: string, text: string): Promise<ConfessionComment> => {
    const { data } = await api.post<ConfessionComment>(`/confessions/${id}/comments`, { text });
    return data;
  },

  reportConfession: async (
    id: string,
    reason: string,
  ): Promise<{ success: boolean; autoHidden?: boolean; reportCount?: number }> => {
    const { data } = await api.post(`/confessions/${id}/report`, { reason });
    return data;
  },

  blockAuthor: async (id: string): Promise<{ success: boolean }> => {
    const { data } = await api.post(`/confessions/${id}/block-author`, {});
    return data;
  },

  getConfessionById: async (id: string): Promise<Confession> => {
    const { data } = await api.get<Confession>(`/confessions/${id}`);
    return data;
  },

  deleteConfession: async (id: string): Promise<{ success: boolean }> => {
    const { data } = await api.delete(`/confessions/${id}`);
    return data;
  },
};

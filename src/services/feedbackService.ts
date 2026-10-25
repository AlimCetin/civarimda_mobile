import api from './api';
import { Platform } from 'react-native';
import { APP_VERSION } from '../constants/appVersion';

export interface FeedbackPayload {
  rating?: number;
  type?: 'rating' | 'suggestion' | 'bug' | 'other';
  title?: string;
  message: string;
  userName?: string;
  userEmail?: string;
}

export const feedbackService = {
  async submitFeedback(data: FeedbackPayload) {
    const deviceInfo = `${Platform.OS.toUpperCase()} ${Platform.Version} - v${APP_VERSION}`;
    const response = await api.post('/feedback', {
      ...data,
      deviceInfo,
    });
    return response.data;
  },
};

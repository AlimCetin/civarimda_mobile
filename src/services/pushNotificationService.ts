import { PermissionsAndroid, Platform } from 'react-native';
import {
  AuthorizationStatus,
  getMessaging,
  getToken,
  onMessage,
  onTokenRefresh,
  requestPermission,
  setBackgroundMessageHandler,
} from '@react-native-firebase/messaging';
import notifee, { AndroidImportance, EventType } from '@notifee/react-native';

type RemoteMessage = Parameters<Parameters<typeof onMessage>[1]>[0];
import api from './api';
import { Storage } from '../utils/storage';

const DEFAULT_CHANNEL_ID = 'civarimda_default';

async function ensureNotificationChannel(): Promise<string> {
  if (Platform.OS !== 'android') {
    return DEFAULT_CHANNEL_ID;
  }
  return notifee.createChannel({
    id: DEFAULT_CHANNEL_ID,
    name: 'Civarımda Bildirimleri',
    importance: AndroidImportance.HIGH,
    sound: 'default',
  });
}

async function requestPushPermission(): Promise<boolean> {
  try {
    if (Platform.OS === 'android' && Platform.Version >= 33) {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
      );
      if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
        return false;
      }
    }

    const messagingInstance = getMessaging();
    const authStatus = await requestPermission(messagingInstance);
    return (
      authStatus === AuthorizationStatus.AUTHORIZED ||
      authStatus === AuthorizationStatus.PROVISIONAL
    );
  } catch {
    return false;
  }
}

async function displayLocalNotification(remoteMessage: RemoteMessage) {
  const title =
    remoteMessage.notification?.title ||
    (typeof remoteMessage.data?.title === 'string' ? remoteMessage.data.title : undefined);
  const body =
    remoteMessage.notification?.body ||
    (typeof remoteMessage.data?.body === 'string' ? remoteMessage.data.body : undefined);
  if (!title && !body) {
    return;
  }

  const channelId = await ensureNotificationChannel();
  const dataPayload: Record<string, string> = {};
  if (remoteMessage.data) {
    for (const [k, v] of Object.entries(remoteMessage.data)) {
      if (v !== undefined && v !== null) {
        dataPayload[k] = typeof v === 'string' ? v : JSON.stringify(v);
      }
    }
  }

  await notifee.displayNotification({
    title: title || 'Civarımda',
    body: body || '',
    data: dataPayload,
    android: {
      channelId,
      smallIcon: 'ic_notification',
      color: '#0095F6',
      pressAction: { id: 'default' },
      importance: AndroidImportance.HIGH,
    },
  });
}

async function syncTokenWithBackend(fcmToken: string): Promise<void> {
  const authToken = Storage.getString('token');
  if (!authToken || !fcmToken) {
    return;
  }
  const deviceId = Storage.getString('device_fingerprint') || undefined;
  await api.post('/notifications/device-token', {
    token: fcmToken,
    platform: Platform.OS,
    deviceId,
  });
}

export function registerBackgroundMessageHandler(): void {
  const messagingInstance = getMessaging();
  setBackgroundMessageHandler(messagingInstance, async (remoteMessage) => {
    // FCM notification payload'u varsa Android kendisi gösterir; sadece data-only gelirse Notifee ile göster
    if (!remoteMessage.notification && remoteMessage.data) {
      await displayLocalNotification(remoteMessage);
    }
  });

  notifee.onBackgroundEvent(async ({ type }) => {
    if (type === EventType.PRESS) {
      // Bildirime tıklandığında uygulama açılır; ilk açılışta AppNavigator ana sekmelere yönlendirir
    }
  });
}

export async function initPushNotifications(): Promise<() => void> {
  const cleanups: Array<() => void> = [];

  try {
    await ensureNotificationChannel();
    const hasPermission = await requestPushPermission();
    if (!hasPermission) {
      return () => {};
    }

    const messagingInstance = getMessaging();
    const token = await getToken(messagingInstance);
    if (token) {
      await syncTokenWithBackend(token).catch(() => {});
    }

    const unsubRefresh = onTokenRefresh(messagingInstance, (newToken) => {
      syncTokenWithBackend(newToken).catch(() => {});
    });
    cleanups.push(unsubRefresh);

    const unsubMessage = onMessage(messagingInstance, async (remoteMessage) => {
      await displayLocalNotification(remoteMessage);
    });
    cleanups.push(unsubMessage);
  } catch (error) {
    if (__DEV__) {
      console.warn('Push bildirimleri başlatılamadı:', error);
    }
  }

  return () => {
    cleanups.forEach((fn) => fn());
  };
}

export async function unregisterDevicePushToken(): Promise<void> {
  try {
    const messagingInstance = getMessaging();
    const fcmToken = await getToken(messagingInstance);
    await api.delete('/notifications/device-token', {
      data: fcmToken ? { token: fcmToken } : undefined,
    });
  } catch {
    // Çıkış akışını engelleme
  }
}

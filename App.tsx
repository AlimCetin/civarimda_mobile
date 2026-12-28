/**
 * Civarımda App
 * @format
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  StatusBar,
  useColorScheme,
  ActivityIndicator,
  View,
  AppState,
  Image,
  Text,
  StyleSheet,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import NetInfo from '@react-native-community/netinfo';
import { AppNavigator } from './src/navigation/AppNavigator';
import { Storage } from './src/utils/storage';
import { LanguageProvider } from './src/context/LanguageContext';
import { ToastProvider, useToast } from './src/context/ToastContext';
import { NotificationsProvider } from './src/context/NotificationsContext';
import api from './src/services/api';
import { updateService, UpdateInfo } from './src/services/updateService';
import { otaService } from './src/services/otaService';
import { fetchAndApplyRemoteConfig } from './src/services/remoteConfigService';
import { initPushNotifications } from './src/services/pushNotificationService';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { UpdateModal } from './src/components/UpdateModal';

/**
 * AppContent: ToastProvider içinde yer alarak useToast ile kullanıcı dostu
 * bildirimler sunar ve arka plan bağlantı/güncelleme kontrollerini sessizce yürütür.
 */
function AppContent({
  isAuthenticated,
  onRecheckAuth,
}: {
  isAuthenticated: boolean;
  onRecheckAuth: () => void;
}) {
  const { showToast } = useToast();
  const wasOffline = useRef(false);
  const appState = useRef(AppState.currentState);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [updateModalVisible, setUpdateModalVisible] = useState(false);

  useEffect(() => {
    // 1. Arka planda sunucu uyandırma ve güncelleme kontrolü (Sessiz mod, kullanıcıyı asla engellemez)
    const silentWarmUpAndCheckUpdates = async () => {
      try {
        console.log('📡 [Civarımda] Arka plan sunucu kontrolü başlatıldı...');
        let isHealthy = false;

        try {
          const res = await api.get('/health', { timeout: 25000 });
          if (res.status >= 200 && res.status < 400) {
            isHealthy = true;
          }
        } catch {
          // Render eski sürümdeyse /app/version-check ile doğrula
          const res = await api.get('/app/version-check', { timeout: 25000 });
          if (res.status >= 200 && res.status < 400) {
            isHealthy = true;
          }
        }

        if (isHealthy) {
          console.log('✅ [Civarımda] Sunucu aktif ve yanıt veriyor');
          // 1) Self-hosted OTA güncellemesi varsa mağazaya gitmeden indir ve doğrula
          setTimeout(async () => {
            const otaRes = await otaService.checkAndApplyOtaUpdate();
            if (otaRes.applied) return;

            // 2) OTA yoksa zorunlu/mağaza sürüm kontrolünü yap
            const info = await updateService.checkForUpdate();
            if (info?.updateRequired && (info.forceUpdate || updateService.shouldCheckUpdate())) {
              setUpdateInfo(info);
              setUpdateModalVisible(true);
            }
          }, 1500);
        }
      } catch (err: any) {
        console.log('ℹ️ [Civarımda] Arka plan sunucu kontrolü sessizce tamamlandı:', err.message);
      }
    };

    silentWarmUpAndCheckUpdates();

    // 2. Ağ bağlantısı durumunu dinle (Kullanıcıyı engellemeyen hafif Toast mesajları)
    const unsubscribeNetInfo = NetInfo.addEventListener((state) => {
      if (state.isConnected === false) {
        wasOffline.current = true;
        showToast('İnternet bağlantınız kesildi', 'warning');
      } else if (state.isConnected === true && wasOffline.current) {
        wasOffline.current = false;
        showToast('İnternet bağlantısı sağlandı', 'success');
        silentWarmUpAndCheckUpdates();
      }
    });

    // 3. Uygulama arka plandan ön plana geldiğinde oturum kontrolü
    const appStateSubscription = AppState.addEventListener('change', (nextAppState) => {
      if (
        appState.current.match(/inactive|background/) &&
        nextAppState === 'active'
      ) {
        onRecheckAuth();
      }
      appState.current = nextAppState;
    });

    return () => {
      unsubscribeNetInfo();
      appStateSubscription.remove();
    };
  }, [onRecheckAuth, showToast]);

  useEffect(() => {
    if (!isAuthenticated) {
      return;
    }

    let cleanupPush: (() => void) | undefined;
    let cancelled = false;

    initPushNotifications().then((cleanup) => {
      if (cancelled) {
        cleanup();
      } else {
        cleanupPush = cleanup;
      }
    });

    return () => {
      cancelled = true;
      cleanupPush?.();
    };
  }, [isAuthenticated]);

  return (
    <>
      <AppNavigator initialRouteName={isAuthenticated ? 'MainTabs' : 'Login'} />
      <UpdateModal
        visible={updateModalVisible}
        updateInfo={updateInfo}
        onUpdate={() => {
          if (updateInfo) updateService.openStoreUrl(updateInfo);
        }}
        onLater={() => {
          updateService.markChecked();
          setUpdateModalVisible(false);
        }}
      />
    </>
  );
}

function App() {
  const isDarkMode = useColorScheme() === 'dark';
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  const checkAuth = () => {
    try {
      const token = Storage.getString('token');
      setIsAuthenticated(!!token);
    } catch (error) {
      console.error('Auth kontrolü hatası:', error);
      setIsAuthenticated(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    // Yeni OTA bundle başarıyla ayağa kalktıysa Boot-Guard onayını ver (çökme rollback korumasını sıfırla)
    otaService.markBundleReady();
    checkAuth();

    // Splash sırasında (en fazla 2 sn) uzak API yapılandırmasını kontrol et, en az 600ms splash göster
    const minSplashDelay = new Promise<void>((resolve) => {
      setTimeout(resolve, 600);
    });

    Promise.all([fetchAndApplyRemoteConfig(2000), minSplashDelay]).finally(() => {
      if (isMounted) {
        setIsLoading(false);
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  if (isLoading) {
    return (
      <View style={styles.splashContainer}>
        <StatusBar barStyle="light-content" backgroundColor="#0b1b32" />
        <View style={styles.logoCard}>
          <Image
            source={require('./assets/logo.png')}
            style={styles.logoImage}
            resizeMode="contain"
          />
        </View>
        <Text style={styles.appTitle}>Civarımda</Text>
        <Text style={styles.appTagline}>Şehrinizdeki gelişmelerden haberdar olun</Text>
        <ActivityIndicator size="small" color="#0095f6" style={styles.loader} />
      </View>
    );
  }

  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />
        <LanguageProvider>
          <ToastProvider>
            <NotificationsProvider>
              <AppContent
                isAuthenticated={isAuthenticated}
                onRecheckAuth={checkAuth}
              />
            </NotificationsProvider>
          </ToastProvider>
        </LanguageProvider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  splashContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0b1b32',
  },
  logoCard: {
    width: 104,
    height: 104,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#0f2442',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    marginBottom: 20,
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  appTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#ffffff',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  appTagline: {
    fontSize: 13,
    color: '#94a3b8',
    marginBottom: 28,
  },
  loader: {
    marginTop: 8,
  },
});

export default App;

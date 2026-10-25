/**
 * Civarımda App
 * @format
 */

import React, { useState, useEffect, useRef } from 'react';
import { StatusBar, useColorScheme, ActivityIndicator, View, Alert, BackHandler, Platform, AppState, AppStateStatus, DeviceEventEmitter, Image, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import NetInfo from '@react-native-community/netinfo';
import { AppNavigator } from './src/navigation/AppNavigator';
import { Storage } from './src/utils/storage';
import { ToastProvider } from './src/context/ToastContext';
import { NotificationsProvider } from './src/context/NotificationsContext';
import { API_BASE_URL } from './src/constants/config';
import api from './src/services/api';
import { updateService } from './src/services/updateService';

function App() {
  const isDarkMode = useColorScheme() === 'dark';
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const isCheckingConnection = useRef(false);
  const appState = useRef(AppState.currentState);

  useEffect(() => {
    checkAuth();
    const cleanup = setupConnectionMonitoring();

    // Uygulama açıldığında güncelleme kontrolü yap (backend bağlantısı kurulduktan sonra)
    const checkUpdateAfterConnection = async () => {
      const isConnected = await checkBackendConnection();
      if (isConnected) {
        // Backend bağlantısı başarılı ise güncelleme kontrolü yap
        // Küçük bir gecikme ekle ki auth kontrolü tamamlansın
        setTimeout(() => {
          updateService.checkAndShowUpdate();
        }, 2000);
      }
    };

    // İlk kontrol - backend bağlantısı kurulduktan sonra
    checkUpdateAfterConnection();

    const appStateSubscription = AppState.addEventListener('change', nextAppState => {
      if (
        appState.current.match(/inactive|background/) &&
        nextAppState === 'active'
      ) {
        // App has come to the foreground!
        checkAuth();
      }
      appState.current = nextAppState;
    });

    return () => {
      if (cleanup) {
        cleanup();
      }
      if (cleanup) {
        cleanup();
      }
      appStateSubscription.remove();
    };
  }, []);

  const checkAuth = async () => {
    try {
      const token = Storage.getString('token');
      setIsAuthenticated(!!token);
    } catch (error) {
      console.error('Auth kontrolü hatası:', error);
      setIsAuthenticated(false);
    } finally {
      setIsLoading(false);
    }
  };

  const checkBackendConnection = async (retries = 2): Promise<boolean> => {
    if (isCheckingConnection.current) {
      return true; // Zaten kontrol ediliyor, tekrar kontrol etme
    }

    try {
      isCheckingConnection.current = true;

      // Network durumunu kontrol et
      const netInfo = await NetInfo.fetch();
      if (!netInfo.isConnected) {
        console.log('❌ İnternet bağlantısı yok');
        return false;
      }

      // Backend'e ping at (health check endpoint) - Render uyku modundan uyanırken gecikme olabilir
      for (let attempt = 1; attempt <= retries; attempt++) {
        try {
          console.log(`📡 Backend bağlantı kontrolü (Deneme ${attempt}/${retries})...`);
          const response = await api.get('/health', { timeout: 15000 });
          if (response.status === 200) {
            console.log('✅ Backend bağlantısı aktif');
            return true;
          }
        } catch (apiError: any) {
          console.log(`⚠️ Deneme ${attempt} başarısız:`, apiError.message);
          if (attempt < retries) {
            await new Promise((res) => setTimeout(res, 2000));
          }
        }
      }

      return false;
    } catch (error) {
      console.error('❌ Backend bağlantı kontrolü hatası:', error);
      return false;
    } finally {
      isCheckingConnection.current = false;
    }
  };

  const handleConnectionLoss = () => {
    Alert.alert(
      'Bağlantı Hatası',
      'Sunucuya ulaşılamıyor. Sunucu uyku modundan uyanıyor olabilir veya internet bağlantınızda sorun olabilir.',
      [
        {
          text: 'Tekrar Dene',
          onPress: () => {
            checkBackendConnection(3).then((isConnected) => {
              if (!isConnected) {
                handleConnectionLoss();
              }
            });
          },
        },
        {
          text: 'Kapat',
          style: 'destructive',
          onPress: () => {
            if (Platform.OS === 'android') {
              BackHandler.exitApp();
            } else {
              console.log('iOS: Uygulama kapatılamaz, kullanıcı manuel olarak kapatmalı');
            }
          },
        },
      ],
      { cancelable: false }
    );
  };

  const setupConnectionMonitoring = () => {
    // İlk kontrol
    checkBackendConnection(2).then((isConnected) => {
      if (!isConnected) {
        handleConnectionLoss();
      }
    });

    // Network durumu değişikliklerini dinle
    const unsubscribeNetInfo = NetInfo.addEventListener((state) => {
      if (!state.isConnected) {
        console.log('❌ İnternet bağlantısı kesildi');
        handleConnectionLoss();
      } else {
        // İnternet bağlantısı geri geldi, backend'i kontrol et
        checkBackendConnection(2).then((isConnected) => {
          if (!isConnected) {
            handleConnectionLoss();
          }
        });
      }
    });

    // Sunucudan veya API'den bağlantı hatası alındığında çalışacak event listener
    const unsubscribeApiError = DeviceEventEmitter.addListener('backend-connection-lost', () => {
      console.log('⚠️ API isteğinde bağlantı hatası alındı, bağlantı kontrol ediliyor');
      checkBackendConnection(1).then((isConnected) => {
        if (!isConnected) {
          handleConnectionLoss();
        }
      });
    });

    return () => {
      unsubscribeNetInfo();
      unsubscribeApiError.remove();
    };
  };

  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0b1b32' }}>
        <StatusBar barStyle="light-content" backgroundColor="#0b1b32" />
        <View
          style={{
            width: 100,
            height: 100,
            borderRadius: 22,
            overflow: 'hidden',
            backgroundColor: '#0f2442',
            elevation: 8,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 8,
            marginBottom: 20,
          }}>
          <Image
            source={require('./assets/logo.png')}
            style={{ width: '100%', height: '100%' }}
            resizeMode="contain"
          />
        </View>
        <Text style={{ fontSize: 26, fontWeight: '800', color: '#ffffff', letterSpacing: 0.5, marginBottom: 6 }}>
          Civarımda
        </Text>
        <Text style={{ fontSize: 13, color: '#94a3b8', marginBottom: 28 }}>
          Şehrinizdeki gelişmelerden haberdar olun
        </Text>
        <ActivityIndicator size="small" color="#0095f6" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar barStyle={isDarkMode ? 'light-content' : 'dark-content'} />
      <ToastProvider>
        <NotificationsProvider>
          <AppNavigator initialRouteName={isAuthenticated ? 'MainTabs' : 'Login'} />
        </NotificationsProvider>
      </ToastProvider>
    </SafeAreaProvider>
  );
}

export default App;

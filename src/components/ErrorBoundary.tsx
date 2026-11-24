import React from 'react';
import { Platform, View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import api from '../services/api';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Mobil uygulamada beklenmedik render çökmelerini yakalayan global hata sınırı.
 */
export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Beklenmedik bir hata oluştu.',
    };
  }

  componentDidCatch(error: Error) {
    if (__DEV__) {
      console.error('Mobil ErrorBoundary yakaladı:', error);
    }
    api
      .post('/errors/report', {
        source: 'mobile',
        severity: 'fatal',
        message: (error.message || 'Mobil uygulama çökmesi').slice(0, 1000),
        stack: error.stack ? error.stack.slice(0, 4000) : undefined,
        deviceInfo: `${Platform.OS} ${String(Platform.Version)}`,
      })
      .catch((reportErr) => {
        if (__DEV__) {
          console.warn('Hata raporu gönderilemedi:', reportErr);
        }
      });
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <Text style={styles.title}>Bir şeyler ters gitti</Text>
          <Text style={styles.subtitle}>
            Uygulama beklenmedik bir hata ile karşılaştı. Lütfen tekrar deneyin.
          </Text>
          <TouchableOpacity style={styles.button} onPress={this.handleReset}>
            <Text style={styles.buttonText}>Yeniden Dene</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#fafafa',
  },
  title: { fontSize: 18, fontWeight: '700', color: '#111827', marginBottom: 8 },
  subtitle: { fontSize: 14, color: '#6b7280', textAlign: 'center', marginBottom: 20 },
  button: {
    backgroundColor: '#0095f6',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
  },
  buttonText: { color: '#fff', fontWeight: '700', fontSize: 14 },
});


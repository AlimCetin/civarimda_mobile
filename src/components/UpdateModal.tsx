import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { UpdateInfo } from '../services/updateService';

interface UpdateModalProps {
  visible: boolean;
  updateInfo: UpdateInfo | null;
  onUpdate: () => void;
  onLater: () => void;
}

/**
 * Uygulama sürüm bilgilendirme ve zorunlu/opsiyonel güncelleme modalı.
 */
export const UpdateModal: React.FC<UpdateModalProps> = ({
  visible,
  updateInfo,
  onUpdate,
  onLater,
}) => {
  if (!updateInfo) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={updateInfo.forceUpdate ? undefined : onLater}
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.iconBox}>
            <Icon name="rocket-outline" size={30} color="#0095f6" />
          </View>

          <View style={styles.versionPill}>
            <Text style={styles.versionPillText}>
              v{updateInfo.currentVersion} → v{updateInfo.latestVersion}
            </Text>
          </View>

          <Text style={styles.title}>{updateInfo.title || 'Yeni Güncelleme Mevcut'}</Text>
          <Text style={styles.subtitle}>
            {updateInfo.updateMessage || 'Daha iyi bir deneyim için uygulamanızı güncelleyin.'}
          </Text>

          {!!updateInfo.releaseNotes && (
            <ScrollView style={styles.notesBox}>
              <Text style={styles.notesHeader}>Bu Sürümdeki Yenilikler</Text>
              <Text style={styles.notesText}>{updateInfo.releaseNotes}</Text>
            </ScrollView>
          )}

          <TouchableOpacity style={styles.updateBtn} onPress={onUpdate}>
            <Text style={styles.updateBtnText}>Şimdi Güncelle</Text>
          </TouchableOpacity>

          {!updateInfo.forceUpdate && (
            <TouchableOpacity style={styles.laterBtn} onPress={onLater}>
              <Text style={styles.laterBtnText}>Daha Sonra</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
  },
  iconBox: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#e0f2fe',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  versionPill: {
    backgroundColor: '#f3f4f6',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 8,
  },
  versionPillText: { fontSize: 12, fontWeight: '700', color: '#374151' },
  title: { fontSize: 18, fontWeight: '800', color: '#111827', textAlign: 'center' },
  subtitle: { fontSize: 13, color: '#6b7280', textAlign: 'center', marginTop: 6, lineHeight: 19 },
  notesBox: {
    width: '100%',
    maxHeight: 150,
    backgroundColor: '#f9fafb',
    borderRadius: 10,
    padding: 12,
    marginTop: 14,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  notesHeader: { fontSize: 12, fontWeight: '700', color: '#111827', marginBottom: 4 },
  notesText: { fontSize: 13, color: '#374151', lineHeight: 19 },
  updateBtn: {
    width: '100%',
    backgroundColor: '#0095f6',
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 18,
  },
  updateBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  laterBtn: { paddingVertical: 10, marginTop: 6 },
  laterBtnText: { color: '#6b7280', fontSize: 13, fontWeight: '600' },
});


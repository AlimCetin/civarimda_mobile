import React, { useState } from 'react';
import {
  View,
  FlatList,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  Modal,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import { notificationService } from '../services/notificationService';
import { Notification } from '../types';
import { getFullMediaUrl } from '../utils/media';

export const NotificationsScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [selectedAdminNotif, setSelectedAdminNotif] = useState<Notification | null>(null);

  // Ekrana girildiğinde bildirimleri yeniden yükle
  useFocusEffect(
    React.useCallback(() => {
      loadNotifications();
    }, [])
  );

  const loadNotifications = async () => {
    try {
      const response = await notificationService.getNotifications();
      const notificationsData = response.notifications || response; // Backward compatibility
      
      console.log('📥 Yüklenen bildirimler:', notificationsData.length);
      console.log('📥 İlk 3 bildirim:', JSON.stringify(notificationsData.slice(0, 3), null, 2));
      
      setNotifications(Array.isArray(notificationsData) ? notificationsData : []);
    } catch (error) {
      console.error('Bildirimler yüklenemedi:', error);
    }
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'like':
        return 'heart';
      case 'comment':
        return 'chatbubbles';
      case 'follow':
        return 'person-add-outline';
      case 'message':
        return 'mail-outline';
      case 'appointment':
        return 'calendar-outline';
      case 'admin_message':
        return 'megaphone-outline';
      default:
        return 'notifications-outline';
    }
  };

  const handleNotificationPress = async (notification: Notification) => {
    console.log('📱 Bildirime tıklandı:', JSON.stringify(notification, null, 2));
    console.log('🔍 PostId tipi:', typeof notification.postId, 'Değer:', notification.postId);

    // Bildirimi okundu işaretle (sadece tıklanan bildirim)
    if (!notification.read) {
      try {
        await notificationService.markAsRead(notification.id);
        // Local state'i güncelle
        setNotifications(prevNotifications =>
          prevNotifications.map(item =>
            item.id === notification.id ? { ...item, read: true } : item
          )
        );
      } catch (error) {
        console.error('Bildirim okundu işaretlenemedi:', error);
      }
    }

    switch (notification.type) {
      case 'like':
      case 'comment':
        // Post beğeni veya yorum -> Post detayına git
        if (notification.postId) {
          let postId: string;
          
          // Güvenli string dönüşümü
          if (typeof notification.postId === 'string') {
            postId = notification.postId;
            console.log('✅ PostId zaten string:', postId);
          } else if (typeof notification.postId === 'object' && notification.postId !== null) {
            const postObj = notification.postId as any;
            postId = postObj?.id || postObj?.toString() || '';
            console.warn('⚠️ PostId obje idi, dönüştürüldü:', postId);
            console.warn('⚠️ Obje içeriği:', JSON.stringify(postObj));
          } else {
            postId = String(notification.postId);
            console.warn('⚠️ PostId beklenmeyen tipte:', typeof notification.postId);
          }
          
          // Final validation
          if (postId && postId !== '[object Object]' && postId !== 'undefined' && postId !== 'null' && postId.length > 0) {
            console.log('✅ Navigate to PostDetail with postId:', postId);
            navigation.navigate('PostDetail', { postId: postId });
          } else {
            console.error('❌ HATA: Geçersiz PostId!');
            console.error('❌ PostId değeri:', postId);
            console.error('❌ Notification:', JSON.stringify(notification));
          }
        } else {
          console.error('❌ PostId yok veya null!');
          console.error('❌ Notification:', JSON.stringify(notification));
        }
        break;

      case 'follow':
        // Takip bildirimi -> Kullanıcı profiline git
        if (notification.fromUser?.id) {
          navigation.navigate('Profile', { userId: notification.fromUser.id });
        }
        break;

      case 'message':
        // Mesaj bildirimi -> Direkt chat ekranına git
        if (notification.fromUser?.id) {
          console.log('💬 Mesaj göndericisine gidiliyor:', notification.fromUser.id);
          navigation.navigate('Chat', { 
            receiverId: notification.fromUser.id,
            receiverName: notification.fromUser.username || notification.fromUser.fullName,
            receiverAvatar: notification.fromUser.avatar
          });
        }
        break;

      case 'appointment':
        navigation.navigate('Appointments');
        break;

      case 'admin_message':
        setSelectedAdminNotif(notification);
        break;

      default:
        console.log('⚠️ Bilinmeyen bildirim tipi:', notification.type);
    }
  };

  const renderItem = ({ item }: { item: Notification }) => {
    const fromUser = item.fromUser || { 
      id: '', 
      username: 'Unknown', 
      fullName: 'Unknown', 
      avatar: null 
    };
    
    return (
      <TouchableOpacity 
        style={[styles.item, !item.read && styles.unreadItem]}
        onPress={() => handleNotificationPress(item)}
        activeOpacity={0.7}>
        <Image
          source={{
            uri: getFullMediaUrl(fromUser.avatar || '') || 'https://via.placeholder.com/50',
          }}
          style={styles.avatar}
        />
        <View style={styles.content}>
          <Text style={styles.text}>
            {item.isFollowerNotification ? (
              // Takipçi bildirimi - Takip ettiği kişinin postuna yapılan işlem
              <>
                <Text style={styles.username}>
                  {item.postOwnerName || 'Birinin'}
                </Text>
                {' paylaşımı '}
                {item.type === 'like' && 'beğenildi'}
                {item.type === 'comment' && 'yorumlandı'}
              </>
            ) : (
              // Normal bildirim - Kullanıcının kendi postuna/profiline yapılan işlem
              <>
                <Text style={styles.username}>
                  {item.type === 'admin_message'
                    ? 'Civarımda Yönetim'
                    : fromUser.username || fromUser.fullName || 'Unknown'}
                </Text>{' '}
                {item.type === 'like' && 'gönderini beğendi'}
                {item.type === 'comment' && 'gönderine yorum yaptı'}
                {item.type === 'follow' && 'seni takip etmeye başladı'}
                {item.type === 'message' && 'sana mesaj gönderdi'}
                {item.type === 'appointment' && 'randevu işlemi gerçekleştirdi'}
                {item.type === 'admin_message' && (item.postOwnerName || 'Yeni yönetim mesajı')}
              </>
            )}
          </Text>
          <Text style={styles.time}>{item.createdAt}</Text>
        </View>
        <Icon
          name={getIcon(item.type)}
          size={24}
          color={item.read ? '#8e8e8e' : '#0095f6'}
        />
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <FlatList
        data={notifications}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListEmptyComponent={
          <Text style={styles.emptyText}>Bildirim yok</Text>
        }
      />

      <Modal
        visible={Boolean(selectedAdminNotif)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedAdminNotif(null)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Icon name="megaphone-outline" size={22} color="#0095f6" />
              <Text style={styles.modalTitle}>Civarımda Yönetim</Text>
            </View>
            <Text style={styles.modalBody}>
              {selectedAdminNotif?.postOwnerName || 'Yeni bir yönetim mesajınız var.'}
            </Text>
            <TouchableOpacity
              style={styles.modalCloseBtn}
              onPress={() => setSelectedAdminNotif(null)}>
              <Text style={styles.modalCloseText}>Tamam</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
    backgroundColor: '#fff',
  },
  unreadItem: {
    backgroundColor: '#f0f8ff',
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    marginRight: 12,
  },
  content: {
    flex: 1,
  },
  text: {
    fontSize: 14,
  },
  username: {
    fontWeight: '600',
  },
  time: {
    fontSize: 12,
    color: '#8e8e8e',
    marginTop: 4,
  },
  emptyText: {
    textAlign: 'center',
    marginTop: 50,
    color: '#8e8e8e',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 20,
    elevation: 6,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0f172a',
  },
  modalBody: {
    fontSize: 15,
    lineHeight: 22,
    color: '#334155',
    marginBottom: 18,
  },
  modalCloseBtn: {
    backgroundColor: '#0095f6',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  modalCloseText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
});

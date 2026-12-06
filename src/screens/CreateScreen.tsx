import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  StyleSheet,
  ScrollView,
  SafeAreaView,
  ActivityIndicator,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useToast } from '../context/ToastContext';
import ImagePicker from 'react-native-image-crop-picker';
import Video from 'react-native-video';
import Icon from 'react-native-vector-icons/Ionicons';
import { postService } from '../services/postService';
import { MediaPickerModal } from '../components/MediaPickerModal';
import { PostVisibility } from '../types';

const MAX_VIDEO_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB
const MAX_VIDEO_DURATION_MS = 30 * 1000; // 30 saniye

const VISIBILITY_OPTIONS: Array<{
  key: PostVisibility;
  label: string;
  desc: string;
  icon: string;
}> = [
  { key: 'public', label: 'Herkes', desc: 'Tüm kullanıcılar görebilir', icon: 'earth-outline' },
  { key: 'followers', label: 'Takipçilerim', desc: 'Sadece takipçilerin görebilir', icon: 'people-outline' },
  {
    key: 'selected_users',
    label: 'Seçtiğim Kişiler',
    desc: 'Yalnızca seçtiğin kişiler görebilir',
    icon: 'person-add-outline',
  },
  {
    key: 'excluded_followers',
    label: 'Bazı Takipçilerden Gizle',
    desc: 'Seçtiklerin hariç tüm takipçilerin görür',
    icon: 'eye-off-outline',
  },
];

export const CreateScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const { showToast } = useToast();
  const route = useRoute<any>();
  const [image, setImage] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState<string>('image/jpeg');
  const [video, setVideo] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [visibility, setVisibility] = useState<PostVisibility>('public');
  const [allowedUsers, setAllowedUsers] = useState<string[]>([]);
  const [hiddenFromFollowers, setHiddenFromFollowers] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [modalType, setModalType] = useState<'image' | 'video'>('image');

  // SelectHiddenFollowers ekranından dönen seçimleri state'i silmeden al
  useEffect(() => {
    const params = route?.params;
    if (!params) return;

    let consumed = false;
    if (params.visibility) {
      setVisibility(params.visibility);
      consumed = true;
    }
    if (Array.isArray(params.allowedUsers)) {
      setAllowedUsers(params.allowedUsers);
      consumed = true;
    }
    if (Array.isArray(params.hiddenFromFollowers)) {
      setHiddenFromFollowers(params.hiddenFromFollowers);
      consumed = true;
    }
    if (consumed) {
      navigation.setParams({
        visibility: undefined,
        allowedUsers: undefined,
        hiddenFromFollowers: undefined,
      });
    }
  }, [route?.params?.visibility, route?.params?.allowedUsers, route?.params?.hiddenFromFollowers, navigation]);

  const resetForm = () => {
    setImage(null);
    setImageMime('image/jpeg');
    setVideo(null);
    setCaption('');
    setVisibility('public');
    setAllowedUsers([]);
    setHiddenFromFollowers([]);
  };

  const pickImageFromCamera = () => {
    setVideo(null);
    ImagePicker.openCamera({
      width: 1080,
      height: 1080,
      compressImageMaxWidth: 1080,
      compressImageMaxHeight: 1080,
      cropping: true,
      compressImageQuality: 0.8,
      includeBase64: false,
      cropperStatusBarColor: '#000000',
      cropperToolbarColor: '#000000',
      cropperToolbarWidgetColor: '#ffffff',
      cropperToolbarTitle: 'Resmi Düzenle',
      enableRotationGesture: true,
      freeStyleCropEnabled: false,
      hideBottomControls: false,
    })
      .then((picked) => {
        const img = picked as any;
        if (img?.path) {
          setImage(img.path);
          setImageMime(img.mime || 'image/jpeg');
        }
      })
      .catch((error) => {
        if (error.message !== 'User cancelled image selection' && error.message !== 'User cancelled') {
          console.error('Kamera hatası:', error);
          showToast('Resim çekilemedi', 'error');
        }
      });
  };

  const pickImageFromGallery = () => {
    setVideo(null);
    ImagePicker.openPicker({
      width: 1080,
      height: 1080,
      compressImageMaxWidth: 1080,
      compressImageMaxHeight: 1080,
      cropping: true,
      compressImageQuality: 0.8,
      includeBase64: false,
      cropperStatusBarColor: '#000000',
      cropperToolbarColor: '#000000',
      cropperToolbarWidgetColor: '#ffffff',
      cropperToolbarTitle: 'Resmi Düzenle',
      enableRotationGesture: true,
      freeStyleCropEnabled: false,
      hideBottomControls: false,
    })
      .then((picked) => {
        const img = picked as any;
        if (img?.path) {
          setImage(img.path);
          setImageMime(img.mime || 'image/jpeg');
        }
      })
      .catch((error) => {
        if (error.message !== 'User cancelled image selection') {
          console.error('Resim seçme hatası:', error);
          showToast('Resim seçilemedi', 'error');
        }
      });
  };

  const validateSelectedVideo = (picked: { path?: string; size?: number; duration?: number | null }) => {
    if (!picked.path) return;
    if (picked.size && picked.size > MAX_VIDEO_SIZE_BYTES) {
      showToast('Video boyutu en fazla 20 MB olabilir.', 'warning');
      return;
    }
    if (picked.duration && picked.duration > MAX_VIDEO_DURATION_MS) {
      showToast('Video süresi en fazla 30 saniye olabilir.', 'warning');
      return;
    }
    setVideo(picked.path);
  };

  const pickVideoFromCamera = () => {
    setImage(null);
    ImagePicker.openCamera({
      mediaType: 'video',
      videoQuality: 'medium',
      compressVideoPreset: 'MediumQuality',
    })
      .then((picked) => {
        validateSelectedVideo(picked as { path?: string; size?: number; duration?: number | null });
      })
      .catch((error) => {
        if (error.message !== 'User cancelled image selection' && error.message !== 'User cancelled') {
          console.error('Kamera video hatası:', error);
          showToast('Video çekilemedi', 'error');
        }
      });
  };

  const pickVideoFromGallery = () => {
    setImage(null);
    ImagePicker.openPicker({
      mediaType: 'video',
      compressVideoPreset: 'MediumQuality',
    })
      .then((picked) => {
        validateSelectedVideo(picked as { path?: string; size?: number; duration?: number | null });
      })
      .catch((error) => {
        if (error.message !== 'User cancelled image selection') {
          console.error('Video seçme hatası:', error);
          showToast('Video seçilemedi', 'error');
        }
      });
  };

  const handleSelectVisibility = (next: PostVisibility) => {
    setVisibility(next);
    if (next === 'public' || next === 'followers') {
      setAllowedUsers([]);
      setHiddenFromFollowers([]);
    }
  };

  const openAudiencePicker = (modeType: 'selected_users' | 'excluded_followers') => {
    navigation.navigate('SelectHiddenFollowers', {
      initialVisibility: modeType,
      initialAllowed: allowedUsers,
      initialHidden: hiddenFromFollowers,
      initialIsPrivate: true,
      mode: 'create_post',
    });
  };

  const handlePost = async () => {
    if (!image && !video) {
      showToast('Lütfen fotoğraf veya video seçin', 'warning');
      return;
    }

    if (visibility === 'selected_users' && allowedUsers.length === 0) {
      showToast('Lütfen gönderiyi görebilecek en az bir kişi seçin', 'warning');
      return;
    }

    try {
      setLoading(true);
      await postService.createPost(
        image || undefined,
        caption,
        visibility !== 'public',
        visibility === 'excluded_followers' ? hiddenFromFollowers : [],
        video || undefined,
        visibility,
        visibility === 'selected_users' ? allowedUsers : [],
        imageMime,
      );

      resetForm();
      showToast('Gönderi paylaşıldı', 'success');
      navigation.goBack();
    } catch (error: any) {
      console.error('Gönderi paylaşma hatası:', error);
      const msg = error?.response?.data?.message || 'Gönderi paylaşılamadı';
      showToast(Array.isArray(msg) ? msg[0] : msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => {
            resetForm();
            navigation.goBack();
          }}>
          <Text style={styles.cancel}>İptal</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Yeni Gönderi</Text>
        <TouchableOpacity onPress={handlePost} disabled={loading}>
          {loading ? (
            <ActivityIndicator size="small" color="#0095f6" />
          ) : (
            <Text style={styles.share}>Paylaş</Text>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={{ paddingBottom: 32 }}>
        {image || video ? (
          <View>
            {image ? (
              <Image source={{ uri: image }} style={styles.preview} />
            ) : (
              <Video source={{ uri: video! }} style={styles.preview} resizeMode="contain" controls />
            )}
            <TouchableOpacity
              style={styles.changeMediaButton}
              onPress={() => {
                setImage(null);
                setVideo(null);
              }}>
              <Icon name="close-circle-outline" size={26} color="#fff" />
              <Text style={styles.changeMediaText}>Medyayı Değiştir</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.uploadArea}>
            <Icon name="cloud-upload-outline" size={68} color="#9C27B0" />
            <Text style={styles.uploadTitle}>Fotoğraf veya Kısa Video Seç</Text>
            <View style={styles.buttonRow}>
              <TouchableOpacity
                style={styles.mediaButton}
                onPress={() => {
                  setModalType('image');
                  setModalVisible(true);
                }}>
                <Icon name="images-outline" size={36} color="#9C27B0" />
                <Text style={styles.mediaButtonText}>Fotoğraf</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.mediaButton}
                onPress={() => {
                  setModalType('video');
                  setModalVisible(true);
                }}>
                <Icon name="play-circle-outline" size={36} color="#9C27B0" />
                <Text style={styles.mediaButtonText}>Kısa Video</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        <TextInput
          style={styles.captionInput}
          placeholder="Açıklama yaz..."
          value={caption}
          onChangeText={setCaption}
          multiline
          maxLength={2200}
        />

        <View style={styles.privacySection}>
          <Text style={styles.sectionHeading}>Kimler Görebilir?</Text>
          {VISIBILITY_OPTIONS.map((opt) => {
            const active = visibility === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                style={[styles.visibilityOption, active && styles.visibilityOptionActive]}
                onPress={() => handleSelectVisibility(opt.key)}>
                <Icon
                  name={opt.icon}
                  size={22}
                  color={active ? '#0095f6' : '#555'}
                />
                <View style={styles.privacyTextContainer}>
                  <Text style={[styles.privacyTitle, active && { color: '#0095f6' }]}>
                    {opt.label}
                  </Text>
                  <Text style={styles.privacyDescription}>{opt.desc}</Text>
                </View>
                <Icon
                  name={active ? 'radio-button-on' : 'radio-button-off'}
                  size={20}
                  color={active ? '#0095f6' : '#bbb'}
                />
              </TouchableOpacity>
            );
          })}

          {visibility === 'selected_users' && (
            <TouchableOpacity
              style={styles.manageButton}
              onPress={() => openAudiencePicker('selected_users')}>
              <Icon name="people-circle-outline" size={22} color="#0095f6" />
              <Text style={styles.manageButtonText}>
                Görebilecek Kişileri Seç {allowedUsers.length > 0 ? `(${allowedUsers.length} kişi)` : ''}
              </Text>
              <Icon name="chevron-forward-outline" size={22} color="#757575" />
            </TouchableOpacity>
          )}

          {visibility === 'excluded_followers' && (
            <TouchableOpacity
              style={styles.manageButton}
              onPress={() => openAudiencePicker('excluded_followers')}>
              <Icon name="eye-off-outline" size={22} color="#9C27B0" />
              <Text style={styles.manageButtonText}>
                Gizlenecek Takipçileri Seç{' '}
                {hiddenFromFollowers.length > 0 ? `(${hiddenFromFollowers.length} kişi)` : ''}
              </Text>
              <Icon name="chevron-forward-outline" size={22} color="#757575" />
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>

      <MediaPickerModal
        isVisible={modalVisible}
        onClose={() => setModalVisible(false)}
        title={modalType === 'image' ? 'Fotoğraf Seç' : 'Kısa Video Seç (Maks. 30 sn)'}
        onSelectCamera={modalType === 'image' ? pickImageFromCamera : pickVideoFromCamera}
        onSelectGallery={modalType === 'image' ? pickImageFromGallery : pickVideoFromGallery}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#dbdbdb',
  },
  cancel: { fontSize: 16, color: '#000' },
  title: { fontSize: 16, fontWeight: '600' },
  share: { fontSize: 16, color: '#0095f6', fontWeight: '600' },
  content: { flex: 1, padding: 12 },
  uploadArea: {
    height: 300,
    borderWidth: 2,
    borderColor: '#dbdbdb',
    borderStyle: 'dashed',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
    backgroundColor: '#fafafa',
  },
  uploadTitle: { fontSize: 18, fontWeight: '600', color: '#262626', marginTop: 14, marginBottom: 20 },
  buttonRow: { flexDirection: 'row', gap: 16, marginTop: 8 },
  mediaButton: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    paddingVertical: 16,
    paddingHorizontal: 22,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#0095f6',
    minWidth: 125,
  },
  mediaButtonText: { fontSize: 14, fontWeight: '600', color: '#0095f6', marginTop: 8 },
  preview: { width: '100%', height: 300, borderRadius: 8, marginBottom: 12 },
  changeMediaButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
  },
  changeMediaText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  captionInput: {
    fontSize: 16,
    minHeight: 90,
    textAlignVertical: 'top',
    borderWidth: 1,
    borderColor: '#dbdbdb',
    borderRadius: 6,
    padding: 12,
    marginBottom: 12,
  },
  privacySection: {
    marginTop: 8,
    padding: 12,
    backgroundColor: '#fafafa',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#efefef',
  },
  sectionHeading: { fontSize: 15, fontWeight: '700', color: '#111', marginBottom: 10 },
  visibilityOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: '#fff',
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#eaeaea',
  },
  visibilityOptionActive: {
    borderColor: '#0095f6',
    backgroundColor: '#f0f8ff',
  },
  privacyTextContainer: { marginLeft: 10, flex: 1 },
  privacyTitle: { fontSize: 14, fontWeight: '600', color: '#222' },
  privacyDescription: { fontSize: 12, color: '#777', marginTop: 1 },
  manageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    padding: 12,
    backgroundColor: '#fff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#0095f6',
  },
  manageButtonText: { flex: 1, marginLeft: 8, fontSize: 14, fontWeight: '600', color: '#111' },
});

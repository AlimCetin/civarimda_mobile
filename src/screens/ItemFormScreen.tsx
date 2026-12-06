import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  ActivityIndicator,
  Switch,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import ImagePicker from 'react-native-image-crop-picker';
import { campaignService } from '../services/campaignService';
import { placeService } from '../services/placeService';
import { postService } from '../services/postService';
import { locationService } from '../services/locationService';
import { getFullMediaUrl } from '../utils/media';
import Icon from 'react-native-vector-icons/Ionicons';

const ItemFormScreen = () => {
  const navigation = useNavigation();
  const route = useRoute<any>();
  const { item, type: rawType } = route.params || {};
  const type = rawType?.endsWith('s') ? rawType.slice(0, -1) : rawType; // 'campaigns' -> 'campaign'
  const isEdit = !!item;

  const [loading, setLoading] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [formData, setFormData] = useState({
    title: item?.title || item?.name || '',
    description: item?.description || '',
    imageUrl: item?.imageUrl || '',
    city: item?.city || '',
    businessName: item?.businessName || '',
    // Place specific
    category: item?.category || '',
    address: item?.address || '',
    phone: item?.phone || '',
    workingHours: item?.workingHours || '',
    entryFee: item?.entryFee || 'Ücretsiz',
    // Campaign specific
    discountRate: item?.discountRate || '',
    maxClaims: item?.maxClaims?.toString() || '',
    startDate: item?.startDate ? new Date(item.startDate).toISOString().split('T')[0] : '',
    endDate: item?.endDate ? new Date(item.endDate).toISOString().split('T')[0] : '',
    hasCode: (item as any)?.hasCode ?? true,
    // Coords
    latitude: item?.latitude ?? null,
    longitude: item?.longitude ?? null,
  });

  const [detectingLocation, setDetectingLocation] = useState(false);

  useEffect(() => {
    if (!isEdit || !formData.latitude) {
      detectLocation();
    }
  }, []);

  const detectLocation = async () => {
    try {
      setDetectingLocation(true);
      const locationData = await locationService.getLocationData();
      if (locationData) {
        setFormData((prev) => ({
          ...prev,
          city: locationData.city || prev.city,
          latitude: locationData.latitude || prev.latitude,
          longitude: locationData.longitude || prev.longitude,
        }));
      }
    } catch (error) {
      console.error('Location detection error:', error);
    } finally {
      setDetectingLocation(false);
    }
  };

  const handlePickImage = async () => {
    try {
      const picked: any = await ImagePicker.openPicker({
        width: 1200,
        height: 800,
        cropping: true,
        compressImageQuality: 0.8,
        includeBase64: false,
      });
      if (!picked?.path) return;

      setUploadingImage(true);
      const fd = new FormData();
      const mime = picked.mime || 'image/jpeg';
      const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
      fd.append('file', {
        uri: picked.path,
        type: mime,
        name: `item.${ext}`,
      } as any);

      const uploaded = await postService.uploadMedia(fd);
      if (uploaded?.url) {
        setFormData((prev) => ({ ...prev, imageUrl: uploaded.url }));
      }
    } catch (error: any) {
      if (error?.message !== 'User cancelled image selection') {
        Alert.alert('Hata', 'Görsel yüklenemedi.');
      }
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSave = async () => {
    if (!formData.title.trim() || !formData.description.trim()) {
      Alert.alert('Hata', 'Lütfen başlık ve açıklama alanlarını doldurun.');
      return;
    }

    try {
      setLoading(true);
      if (type === 'campaign') {
        // Yalnızca CreateCampaignDto/UpdateCampaignDto izinli alanlarını gönder (forbidNonWhitelisted uyumu)
        const campaignPayload: Record<string, any> = {
          title: formData.title.trim(),
          description: formData.description.trim(),
          city: formData.city.trim(),
          businessName: formData.businessName.trim(),
          discountRate: formData.discountRate.trim(),
          hasCode: Boolean(formData.hasCode),
        };
        if (formData.imageUrl) campaignPayload.imageUrl = formData.imageUrl;
        if (formData.latitude !== null) campaignPayload.latitude = Number(formData.latitude);
        if (formData.longitude !== null) campaignPayload.longitude = Number(formData.longitude);
        if (formData.maxClaims) {
          const parsed = parseInt(formData.maxClaims, 10);
          if (!Number.isNaN(parsed) && parsed > 0) campaignPayload.maxClaims = parsed;
        }
        if (formData.startDate) campaignPayload.startDate = formData.startDate;
        if (formData.endDate) campaignPayload.endDate = formData.endDate;

        if (isEdit) {
          await campaignService.updateCampaign(item.id, campaignPayload);
        } else {
          await campaignService.createCampaign(campaignPayload);
        }
      } else {
        // Yalnızca CreatePlaceDto/UpdatePlaceDto izinli alanlarını gönder
        const placePayload: Record<string, any> = {
          name: formData.title.trim(),
          title: formData.title.trim(),
          description: formData.description.trim(),
          city: formData.city.trim(),
          businessName: formData.businessName.trim(),
          category: formData.category.trim(),
          address: formData.address.trim(),
          phone: formData.phone.trim(),
          workingHours: formData.workingHours.trim(),
          entryFee: formData.entryFee.trim() || 'Ücretsiz',
        };
        if (formData.imageUrl) placePayload.imageUrl = formData.imageUrl;
        if (formData.latitude !== null) placePayload.latitude = Number(formData.latitude);
        if (formData.longitude !== null) placePayload.longitude = Number(formData.longitude);

        if (isEdit) {
          await placeService.updatePlace(item.id, placePayload);
        } else {
          await placeService.createPlace(placePayload);
        }
      }
      Alert.alert('Başarılı', `${isEdit ? 'Güncellendi' : 'Oluşturuldu'}.`);
      navigation.goBack();
    } catch (error: any) {
      console.error('Error saving item:', error);
      const msg = error?.response?.data?.message || 'Kaydetme işlemi başarısız oldu.';
      Alert.alert('Hata', Array.isArray(msg) ? msg.join('\n') : msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.form}>
        <Text style={styles.subtitle}>
          {type === 'campaign' ? 'KAMPANYA / İNDİRİM' : 'YER / İŞLETME'}
        </Text>

        <TouchableOpacity style={styles.imagePickerBox} onPress={handlePickImage} disabled={uploadingImage}>
          {uploadingImage ? (
            <ActivityIndicator color="#3897f0" />
          ) : formData.imageUrl ? (
            <Image source={{ uri: getFullMediaUrl(formData.imageUrl) }} style={styles.previewImage} />
          ) : (
            <View style={{ alignItems: 'center' }}>
              <Icon name="camera-outline" size={32} color="#3897f0" />
              <Text style={{ color: '#3897f0', marginTop: 6, fontWeight: '600' }}>Kapak Fotoğrafı Yükle</Text>
            </View>
          )}
        </TouchableOpacity>

        <Text style={styles.label}>Başlık</Text>
        <TextInput
          style={styles.input}
          value={formData.title}
          onChangeText={(val) => setFormData({ ...formData, title: val })}
          placeholder={type === 'campaign' ? "Örn: Kafe'de %30 İndirim" : 'Örn: Tarihi Kale / Gizli Koy'}
        />

        <Text style={styles.label}>İşletme / Mekan Adı</Text>
        <TextInput
          style={styles.input}
          value={formData.businessName}
          onChangeText={(val) => setFormData({ ...formData, businessName: val })}
          placeholder="Örn: Lezzet Durağı"
        />

        <Text style={styles.label}>Açıklama</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          value={formData.description}
          onChangeText={(val) => setFormData({ ...formData, description: val })}
          placeholder="Detaylı bilgi yazın..."
          multiline
          numberOfLines={4}
        />

        <Text style={styles.label}>Şehir (Otomatik Alınır)</Text>
        <View
          style={[
            styles.input,
            {
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              backgroundColor: '#f0f0f0',
            },
          ]}>
          <Text style={{ fontSize: 16, color: '#262626' }}>
            {formData.city || 'Konum alınıyor...'}
          </Text>
          {detectingLocation ? (
            <ActivityIndicator size="small" color="#3897f0" />
          ) : (
            <TouchableOpacity onPress={detectLocation}>
              <Icon name="refresh" size={20} color="#3897f0" />
            </TouchableOpacity>
          )}
        </View>
        {formData.latitude && formData.longitude ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: -12, marginBottom: 14 }}>
            <Icon name="navigate-circle" size={15} color="#10B981" />
            <Text style={{ fontSize: 12, color: '#059669', marginLeft: 4, fontWeight: '600' }}>
              GPS Konumu Doğrulandı (Civarımda km aramalarında öne çıkar)
            </Text>
          </View>
        ) : null}

        {type === 'campaign' && (
          <>
            <Text style={styles.label}>İndirim Oranı (%)</Text>
            <TextInput
              style={styles.input}
              value={formData.discountRate}
              onChangeText={(val) => setFormData({ ...formData, discountRate: val })}
              placeholder="Örn: 30"
              keyboardType="numeric"
            />

            <Text style={styles.label}>Maksimum Kişi Sayısı (Opsiyonel)</Text>
            <TextInput
              style={styles.input}
              value={formData.maxClaims}
              onChangeText={(val) => setFormData({ ...formData, maxClaims: val })}
              placeholder="Örn: 100"
              keyboardType="numeric"
            />

            <View style={styles.row}>
              <View style={{ flex: 1, marginRight: 10 }}>
                <Text style={styles.label}>Başlangıç (YYYY-AA-GG)</Text>
                <TextInput
                  style={styles.input}
                  value={formData.startDate}
                  onChangeText={(val) => setFormData({ ...formData, startDate: val })}
                  placeholder="2026-12-01"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Bitiş (YYYY-AA-GG)</Text>
                <TextInput
                  style={styles.input}
                  value={formData.endDate}
                  onChangeText={(val) => setFormData({ ...formData, endDate: val })}
                  placeholder="2026-12-31"
                />
              </View>
            </View>

            <View style={styles.switchRow}>
              <Text style={styles.label}>İndirim Kodu Verilsin mi?</Text>
              <Switch
                value={formData.hasCode}
                onValueChange={(val) => setFormData({ ...formData, hasCode: val })}
              />
            </View>
          </>
        )}

        {type === 'place' && (
          <>
            <Text style={styles.label}>Kategori</Text>
            <TextInput
              style={styles.input}
              value={formData.category}
              onChangeText={(val) => setFormData({ ...formData, category: val })}
              placeholder="Örn: Tarihi Yer, Doğa, Restoran, Müze"
            />
            <Text style={styles.label}>Giriş Ücreti / Bütçe</Text>
            <TextInput
              style={styles.input}
              value={formData.entryFee}
              onChangeText={(val) => setFormData({ ...formData, entryFee: val })}
              placeholder="Örn: Ücretsiz veya 50 TL"
            />
            <Text style={styles.label}>Çalışma Saatleri</Text>
            <TextInput
              style={styles.input}
              value={formData.workingHours}
              onChangeText={(val) => setFormData({ ...formData, workingHours: val })}
              placeholder="Örn: 09:00 - 21:00"
            />
            <Text style={styles.label}>Telefon</Text>
            <TextInput
              style={styles.input}
              value={formData.phone}
              onChangeText={(val) => setFormData({ ...formData, phone: val })}
              placeholder="05XX XXX XX XX"
              keyboardType="phone-pad"
            />
            <Text style={styles.label}>Adres</Text>
            <TextInput
              style={styles.input}
              value={formData.address}
              onChangeText={(val) => setFormData({ ...formData, address: val })}
              placeholder="Açık adres..."
            />
          </>
        )}

        <TouchableOpacity style={styles.saveButton} onPress={handleSave} disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.saveButtonText}>Kaydet</Text>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  subtitle: {
    fontSize: 12,
    color: '#3897f0',
    fontWeight: 'bold',
    marginBottom: 15,
    letterSpacing: 1,
  },
  form: { padding: 20 },
  imagePickerBox: {
    height: 170,
    borderRadius: 10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 18,
    overflow: 'hidden',
  },
  previewImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  label: { fontSize: 14, fontWeight: '600', color: '#262626', marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: '#dbdbdb',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    marginBottom: 18,
    backgroundColor: '#fafafa',
  },
  textArea: { height: 100, textAlignVertical: 'top' },
  row: { flexDirection: 'row' },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  saveButton: {
    backgroundColor: '#3897f0',
    padding: 15,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 10,
  },
  saveButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
});

export default ItemFormScreen;

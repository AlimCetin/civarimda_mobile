import { Platform, PermissionsAndroid } from 'react-native';
import Geolocation from '@react-native-community/geolocation';
import { MMKV } from 'react-native-mmkv';
import axios from 'axios';

const storage = new MMKV();
const CITY_CACHE_KEY = 'user_detected_city';
const LAT_CACHE_KEY = 'user_detected_lat';
const LNG_CACHE_KEY = 'user_detected_lng';
const RADIUS_CACHE_KEY = 'user_selected_radius_km';

export interface LocationCoords {
    latitude: number;
    longitude: number;
}

export interface LocationDetails {
    latitude: number;
    longitude: number;
    city: string;
}

export const locationService = {
    async requestPermission() {
        if (Platform.OS === 'ios') {
            return new Promise<boolean>((resolve) => {
                Geolocation.requestAuthorization(
                    () => resolve(true),
                    () => resolve(false)
                );
            });
        }

        if (Platform.OS === 'android') {
            const granted = await PermissionsAndroid.request(
                PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
                {
                    title: 'Konum İzni',
                    message: 'Size özel yerel içerikleri ve yakınınızdaki fırsatları göstermek için konumunuza ihtiyacımız var.',
                    buttonNeutral: 'Sonra Sor',
                    buttonNegative: 'İptal',
                    buttonPositive: 'Tamam',
                },
            );
            return granted === PermissionsAndroid.RESULTS.GRANTED;
        }

        return false;
    },

    /**
     * Kullanıcının anlık GPS koordinatlarını döner.
     * İzin yoksa veya hata alınırsa son bilinen önbellekteki koordinatlara döner.
     */
    async getCurrentCoords(): Promise<LocationCoords | null> {
        const hasPermission = await this.requestPermission();
        if (!hasPermission) {
            const cachedLat = storage.getNumber(LAT_CACHE_KEY);
            const cachedLng = storage.getNumber(LNG_CACHE_KEY);
            if (cachedLat && cachedLng) {
                return { latitude: cachedLat, longitude: cachedLng };
            }
            return null;
        }

        return new Promise((resolve) => {
            Geolocation.getCurrentPosition(
                (position) => {
                    const { latitude, longitude } = position.coords;
                    storage.set(LAT_CACHE_KEY, latitude);
                    storage.set(LNG_CACHE_KEY, longitude);
                    resolve({ latitude, longitude });
                },
                (error) => {
                    console.warn('Geolocation coords error:', error);
                    const cachedLat = storage.getNumber(LAT_CACHE_KEY);
                    const cachedLng = storage.getNumber(LNG_CACHE_KEY);
                    if (cachedLat && cachedLng) {
                        resolve({ latitude: cachedLat, longitude: cachedLng });
                    } else {
                        resolve(null);
                    }
                },
                { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
            );
        });
    },

    /**
     * Kullanıcının hem koordinatlarını hem de il-ilçe bilgisini birlikte döner.
     */
    async getLocationData(): Promise<LocationDetails | null> {
        const coords = await this.getCurrentCoords();
        if (!coords) {
            const city = storage.getString(CITY_CACHE_KEY) || '';
            return city ? { latitude: 0, longitude: 0, city } : null;
        }

        try {
            const response = await axios.get(
                `https://nominatim.openstreetmap.org/reverse?format=json&lat=${coords.latitude}&lon=${coords.longitude}&zoom=10&addressdetails=1`,
                { headers: { 'User-Agent': 'CivarimdaApp' } }
            );

            const il = response.data.address.province || '';
            const ilce =
                response.data.address.town ||
                response.data.address.city ||
                response.data.address.county ||
                '';

            const fullLocation = il && ilce ? `${il} - ${ilce}` : il || ilce;
            if (fullLocation) {
                storage.set(CITY_CACHE_KEY, fullLocation);
            }
            return {
                latitude: coords.latitude,
                longitude: coords.longitude,
                city: fullLocation || storage.getString(CITY_CACHE_KEY) || '',
            };
        } catch (error) {
            return {
                latitude: coords.latitude,
                longitude: coords.longitude,
                city: storage.getString(CITY_CACHE_KEY) || '',
            };
        }
    },

    async getCurrentCity(): Promise<string> {
        // Cache kullanma - her açılışta GPS'ten taze konum al
        const hasPermission = await this.requestPermission();
        if (!hasPermission) {
            return storage.getString(CITY_CACHE_KEY) || '';
        }

        return new Promise((resolve) => {
            Geolocation.getCurrentPosition(
                async (position) => {
                    try {
                        const { latitude, longitude } = position.coords;
                        storage.set(LAT_CACHE_KEY, latitude);
                        storage.set(LNG_CACHE_KEY, longitude);

                        const response = await axios.get(
                            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=10&addressdetails=1`,
                            { headers: { 'User-Agent': 'CivarimdaApp' } }
                        );

                        const il = response.data.address.province || '';
                        const ilce =
                            response.data.address.town ||
                            response.data.address.city ||
                            response.data.address.county ||
                            '';

                        const fullLocation = il && ilce ? `${il} - ${ilce}` : il || ilce;
                        if (fullLocation) {
                            storage.set(CITY_CACHE_KEY, fullLocation);
                        }
                        resolve(fullLocation);
                    } catch (error) {
                        console.error('City detection error:', error);
                        resolve(storage.getString(CITY_CACHE_KEY) || '');
                    }
                },
                (error) => {
                    console.error('Geolocation error:', error);
                    resolve(storage.getString(CITY_CACHE_KEY) || '');
                },
                { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
            );
        });
    },

    /**
     * Kilometre cinsinden gelen mesafeyi kullanıcı dostu formata dönüştürür.
     * Örn: 0.35 -> "350 m", 1.2 -> "1.2 km", 15.0 -> "15 km"
     */
    formatDistance(distanceKm?: number | null): string {
        if (distanceKm === undefined || distanceKm === null || isNaN(Number(distanceKm))) {
            return '';
        }

        const km = Number(distanceKm);
        if (km < 1) {
            const meters = Math.round(km * 1000);
            return `${meters} m`;
        }

        if (km < 10) {
            return `${km.toFixed(1)} km`;
        }

        return `${Math.round(km)} km`;
    },

    /**
     * Tercih edilen yarıçapı MMKV'den çeker. (Varsayılan null = Tüm Şehir)
     */
    getSelectedRadius(): number | null {
        const val = storage.getString(RADIUS_CACHE_KEY);
        if (!val || val === 'all') return null;
        const num = parseFloat(val);
        return isNaN(num) ? null : num;
    },

    /**
     * Tercih edilen yarıçapı kaydeder.
     */
    setSelectedRadius(radius: number | null) {
        if (radius === null) {
            storage.set(RADIUS_CACHE_KEY, 'all');
        } else {
            storage.set(RADIUS_CACHE_KEY, radius.toString());
        }
    },

    clearCache() {
        storage.delete(CITY_CACHE_KEY);
        storage.delete(LAT_CACHE_KEY);
        storage.delete(LNG_CACHE_KEY);
        storage.delete(RADIUS_CACHE_KEY);
    }
};

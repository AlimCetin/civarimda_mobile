import api from './api';

export type PlacePriceLevel = 'free' | 'budget' | 'moderate' | 'expensive' | 'affordable';

export interface PlaceFilterParams {
  city?: string;
  category?: string;
  lat?: number;
  lng?: number;
  radius?: number | null;
  priceLevel?: PlacePriceLevel;
  hiddenGemOnly?: boolean;
  minRating?: number;
  sortBy?: 'distance' | 'rating' | 'newest';
}

export const placeService = {
  async getPlaces(paramsOrCity?: PlaceFilterParams | string, category?: string) {
    const params: Record<string, any> = {};
    if (typeof paramsOrCity === 'string') {
      params.city = paramsOrCity;
      if (category) params.category = category;
    } else if (paramsOrCity && typeof paramsOrCity === 'object') {
      if (paramsOrCity.city) params.city = paramsOrCity.city;
      if (paramsOrCity.category) params.category = paramsOrCity.category;
      if (paramsOrCity.lat !== undefined && paramsOrCity.lat !== null) params.lat = paramsOrCity.lat;
      if (paramsOrCity.lng !== undefined && paramsOrCity.lng !== null) params.lng = paramsOrCity.lng;
      if (paramsOrCity.radius !== undefined && paramsOrCity.radius !== null)
        params.radius = paramsOrCity.radius;
      if (paramsOrCity.priceLevel) params.priceLevel = paramsOrCity.priceLevel;
      if (paramsOrCity.hiddenGemOnly) params.hiddenGemOnly = 'true';
      if (paramsOrCity.minRating) params.minRating = paramsOrCity.minRating;
      if (paramsOrCity.sortBy) params.sortBy = paramsOrCity.sortBy;
    }

    const response = await api.get('/places', { params });
    return response.data;
  },

  async getPlace(id: string) {
    const response = await api.get(`/places/${id}`);
    return response.data;
  },

  async getMyPlaces() {
    const response = await api.get('/places/me');
    return response.data;
  },

  async createPlace(data: any) {
    const response = await api.post('/places', data);
    return response.data;
  },

  async updatePlace(id: string, data: any) {
    const response = await api.patch(`/places/${id}`, data);
    return response.data;
  },

  async deletePlace(id: string) {
    const response = await api.delete(`/places/${id}`);
    return response.data;
  },

  async ratePlace(
    id: string,
    rating: number,
  ): Promise<{ averageRating: number; ratingCount: number; userRating: number }> {
    const response = await api.post(`/places/${id}/rate`, { rating });
    return response.data;
  },
};

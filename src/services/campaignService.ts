import api from './api';

export interface CampaignFilterParams {
    city?: string;
    lat?: number;
    lng?: number;
    radius?: number | null;
}

export const campaignService = {
    async getCampaigns(paramsOrCity?: CampaignFilterParams | string) {
        const params: Record<string, any> = {};
        if (typeof paramsOrCity === 'string') {
            params.city = paramsOrCity;
        } else if (paramsOrCity && typeof paramsOrCity === 'object') {
            if (paramsOrCity.city) params.city = paramsOrCity.city;
            if (paramsOrCity.lat !== undefined && paramsOrCity.lat !== null) params.lat = paramsOrCity.lat;
            if (paramsOrCity.lng !== undefined && paramsOrCity.lng !== null) params.lng = paramsOrCity.lng;
            if (paramsOrCity.radius !== undefined && paramsOrCity.radius !== null) params.radius = paramsOrCity.radius;
        }

        const response = await api.get('/campaigns', { params });
        return response.data;
    },

    async getCampaign(id: string) {
        const response = await api.get(`/campaigns/${id}`);
        return response.data;
    },

    async claimCode(id: string) {
        const response = await api.post(`/campaigns/${id}/claim`);
        return response.data;
    },

    async getMyCodes() {
        const response = await api.get('/campaigns/my-codes');
        return response.data;
    },

    async redeemCode(code: string) {
        const response = await api.post('/campaigns/redeem', { code });
        return response.data;
    },

    async getCampaignCodes(campaignId: string) {
        const response = await api.get(`/campaigns/${campaignId}/codes`);
        return response.data;
    },

    async getMyCampaigns() {
        const response = await api.get('/campaigns/me');
        return response.data;
    },

    async createCampaign(data: any) {
        const response = await api.post('/campaigns', data);
        return response.data;
    },

    async updateCampaign(id: string, data: any) {
        const response = await api.patch(`/campaigns/${id}`, data);
        return response.data;
    },

    async deleteCampaign(id: string) {
        const response = await api.delete(`/campaigns/${id}`);
        return response.data;
    }
};

import api from './api';

export interface SalonBusiness {
  id: string;
  businessName: string;
  businessCategory: string | null;
  businessCity: string | null;
  businessPhone: string | null;
  businessAddress: string | null;
  businessVerified: boolean;
  avatar: string | null;
  activeServiceCount: number;
}

export interface SalonService {
  id: string;
  businessUserId: string;
  name: string;
  description: string;
  durationMinutes: number;
  price: number;
  currency: string;
  isActive: boolean;
}

export interface BusinessScheduleDay {
  dayOfWeek: number;
  isOpen: boolean;
  openTime: string;
  closeTime: string;
  breakStart?: string | null;
  breakEnd?: string | null;
  slotIntervalMinutes?: number;
}

export type AppointmentStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no_show';

export interface AppointmentRecord {
  id: string;
  businessUserId: string;
  customerId: string;
  serviceId: string;
  serviceName: string;
  durationMinutes: number;
  price: number;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  status: AppointmentStatus;
  requestedTreatment?: string;
  customerNote: string;
  businessNote: string;
  business?: {
    id: string;
    businessName: string;
    businessCity?: string | null;
    businessPhone?: string | null;
  } | null;
  customer?: {
    id: string;
    fullName: string;
  } | null;
}

export const appointmentService = {
  listBusinesses: async (city?: string, category?: string) => {
    const { data } = await api.get<SalonBusiness[]>('/appointments/businesses', {
      params: { city, category },
    });
    return data;
  },

  getBusinessServices: async (businessId: string) => {
    const { data } = await api.get<SalonService[]>(`/appointments/businesses/${businessId}/services`);
    return data;
  },

  getAvailableSlots: async (businessId: string, date: string, serviceId: string) => {
    const { data } = await api.get<{ date: string; isOpen: boolean; slots: string[] }>(
      `/appointments/businesses/${businessId}/slots`,
      { params: { date, serviceId } },
    );
    return data;
  },

  createAppointment: async (payload: {
    businessUserId: string;
    serviceId: string;
    appointmentDate: string;
    startTime: string;
    requestedTreatment?: string;
    customerNote?: string;
  }) => {
    const { data } = await api.post<AppointmentRecord>('/appointments', payload);
    return data;
  },

  getMyAppointments: async () => {
    const { data } = await api.get<AppointmentRecord[]>('/appointments/my');
    return data;
  },

  getBusinessAppointments: async () => {
    const { data } = await api.get<AppointmentRecord[]>('/appointments/business');
    return data;
  },

  getMyServices: async () => {
    const { data } = await api.get<SalonService[]>('/appointments/my-services');
    return data;
  },

  createService: async (payload: {
    name: string;
    description?: string;
    durationMinutes: number;
    price: number;
  }) => {
    const { data } = await api.post<SalonService>('/appointments/services', payload);
    return data;
  },

  updateService: async (
    serviceId: string,
    payload: Partial<{
      name: string;
      description: string;
      durationMinutes: number;
      price: number;
      isActive: boolean;
    }>,
  ) => {
    const { data } = await api.patch<SalonService>(`/appointments/services/${serviceId}`, payload);
    return data;
  },

  deleteService: async (serviceId: string) => {
    const { data } = await api.delete(`/appointments/services/${serviceId}`);
    return data;
  },

  getBusinessSchedule: async (businessId: string) => {
    const { data } = await api.get<BusinessScheduleDay[]>(
      `/appointments/businesses/${businessId}/schedule`,
    );
    return data;
  },

  upsertSchedule: async (days: BusinessScheduleDay[]) => {
    const { data } = await api.put<BusinessScheduleDay[]>('/appointments/schedule', { days });
    return data;
  },

  updateStatus: async (
    appointmentId: string,
    status: AppointmentStatus,
    cancelReason?: string,
  ) => {
    const { data } = await api.patch<AppointmentRecord>(`/appointments/${appointmentId}/status`, {
      status,
      cancelReason,
    });
    return data;
  },

  getMyBusinessAnalytics: async (month?: string) => {
    const { data } = await api.get<{
      monthlySummary: {
        month: string;
        totalAppointments: number;
        uniqueCustomers: number;
        completedCount: number;
        cancelledCount: number;
        noShowCount: number;
        totalRevenue: number;
        repeatCustomerCount: number;
      };
      customers: Array<{
        customerId: string;
        fullName: string;
        totalBookings: number;
        completedVisits: number;
        cancelledCount: number;
        noShowCount: number;
        totalSpent: number;
        lastVisitDate: string;
      }>;
    }>('/appointments/analytics/business', {
      params: month ? { month } : undefined,
    });
    return data;
  },
};


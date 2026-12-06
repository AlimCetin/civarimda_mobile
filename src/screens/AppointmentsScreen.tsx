import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  Switch,
} from 'react-native';
import { useRoute } from '@react-navigation/native';
import Icon from 'react-native-vector-icons/Ionicons';
import {
  appointmentService,
  AppointmentRecord,
  AppointmentStatus,
  BusinessScheduleDay,
  SalonBusiness,
  SalonService,
} from '../services/appointmentService';
import { authService } from '../services/authService';
import { useToast } from '../context/ToastContext';

type TabMode = 'book' | 'my' | 'manage';

const DAY_NAMES = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const AppointmentsScreen: React.FC = () => {
  const route = useRoute<any>();
  const preselectedBusinessId: string | undefined = route.params?.businessId;
  const { showToast } = useToast();
  const currentUser = authService.getCurrentUser() as { id?: string; isBusiness?: boolean } | null;
  const isBusiness = !!currentUser?.isBusiness;

  const [tab, setTab] = useState<TabMode>('book');
  const [loading, setLoading] = useState(false);

  // 7 günlük hızlı tarih seçenekleri
  const quickDates = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() + i);
      const iso = formatLocalDate(d);
      const label =
        i === 0
          ? 'Bugün'
          : i === 1
            ? 'Yarın'
            : `${d.getDate()}/${d.getMonth() + 1} ${DAY_NAMES[d.getDay()].slice(0, 3)}`;
      return { iso, label };
    });
  }, []);

  // Randevu Al state
  const [businesses, setBusinesses] = useState<SalonBusiness[]>([]);
  const [selectedBiz, setSelectedBiz] = useState<SalonBusiness | null>(null);
  const [services, setServices] = useState<SalonService[]>([]);
  const [selectedService, setSelectedService] = useState<SalonService | null>(null);
  const [dateStr, setDateStr] = useState(() => formatLocalDate(new Date()));
  const [slots, setSlots] = useState<string[]>([]);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [requestedTreatment, setRequestedTreatment] = useState('');
  const [customerNote, setCustomerNote] = useState('');
  const [priceListOpen, setPriceListOpen] = useState(false);

  // Listeler
  const [myAppointments, setMyAppointments] = useState<AppointmentRecord[]>([]);
  const [bizAppointments, setBizAppointments] = useState<AppointmentRecord[]>([]);
  const [myServices, setMyServices] = useState<SalonService[]>([]);
  const [schedule, setSchedule] = useState<BusinessScheduleDay[]>([]);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [bizAnalytics, setBizAnalytics] = useState<{
    monthlySummary: {
      month: string;
      uniqueCustomers: number;
      completedCount: number;
      cancelledCount: number;
      totalRevenue: number;
      repeatCustomerCount: number;
    };
    customers: Array<{
      customerId: string;
      fullName: string;
      totalBookings: number;
      completedVisits: number;
      cancelledCount: number;
    }>;
  } | null>(null);

  // Yeni / Düzenlenecek hizmet formu (kuaför sahibi için)
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [newSvcName, setNewSvcName] = useState('');
  const [newSvcDuration, setNewSvcDuration] = useState('30');
  const [newSvcPrice, setNewSvcPrice] = useState('');

  const handleSelectBusiness = useCallback(
    async (biz: SalonBusiness) => {
      setSelectedBiz(biz);
      setSelectedService(null);
      setSlots([]);
      setSelectedSlot('');
      try {
        const list = await appointmentService.getBusinessServices(biz.id);
        setServices(list);
      } catch {
        showToast('Hizmetler alınamadı.', 'error');
      }
    },
    [showToast],
  );

  const loadBusinesses = useCallback(async () => {
    setLoading(true);
    try {
      const list = await appointmentService.listBusinesses();
      setBusinesses(list);
      if (preselectedBusinessId) {
        const matched = list.find((b) => b.id === preselectedBusinessId);
        if (matched) {
          handleSelectBusiness(matched);
        }
      }
    } catch {
      showToast('İşletmeler yüklenemedi.', 'error');
    } finally {
      setLoading(false);
    }
  }, [preselectedBusinessId, handleSelectBusiness, showToast]);

  const loadMyAppointments = useCallback(async () => {
    setLoading(true);
    try {
      const list = await appointmentService.getMyAppointments();
      setMyAppointments(list);
    } catch {
      showToast('Randevular yüklenemedi.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const loadManageData = useCallback(async () => {
    if (!isBusiness) return;
    setLoading(true);
    try {
      const [appts, svcs, analyticsRes, schedRes] = await Promise.all([
        appointmentService.getBusinessAppointments(),
        appointmentService.getMyServices(),
        appointmentService.getMyBusinessAnalytics().catch(() => null),
        currentUser?.id
          ? appointmentService.getBusinessSchedule(currentUser.id).catch(() => [])
          : Promise.resolve([]),
      ]);
      setBizAppointments(appts);
      setMyServices(svcs);
      setBizAnalytics(analyticsRes);
      if (Array.isArray(schedRes) && schedRes.length > 0) {
        setSchedule(schedRes);
      }
    } catch {
      showToast('İşletme randevuları yüklenemedi.', 'error');
    } finally {
      setLoading(false);
    }
  }, [isBusiness, currentUser?.id, showToast]);

  useEffect(() => {
    if (tab === 'book') loadBusinesses();
    else if (tab === 'my') loadMyAppointments();
    else if (tab === 'manage') loadManageData();
  }, [tab, loadBusinesses, loadMyAppointments, loadManageData]);

  const handleCheckSlots = useCallback(
    async (svc: SalonService, customDate?: string) => {
      if (!selectedBiz) return;
      const targetDate = customDate || dateStr;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) return;
      setSelectedService(svc);
      setSelectedSlot('');
      try {
        const res = await appointmentService.getAvailableSlots(selectedBiz.id, targetDate, svc.id);
        setSlots(res.slots || []);
        if (!res.isOpen) {
          showToast('İşletme seçilen tarihte kapalı.', 'info');
        }
      } catch {
        showToast('Müsait saatler alınamadı.', 'error');
      }
    },
    [selectedBiz, dateStr, showToast],
  );

  // Tarih değiştiğinde seçili hizmetin müsait saatlerini otomatik yenile
  const handleDateChange = (nextDate: string) => {
    setDateStr(nextDate);
    if (selectedService && /^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
      handleCheckSlots(selectedService, nextDate);
    }
  };

  const handleBook = async () => {
    if (!selectedBiz || !selectedService || !selectedSlot) {
      showToast('Lütfen kuaför, hizmet ve saat seçin.', 'warning');
      return;
    }
    try {
      await appointmentService.createAppointment({
        businessUserId: selectedBiz.id,
        serviceId: selectedService.id,
        appointmentDate: dateStr,
        startTime: selectedSlot,
        requestedTreatment: requestedTreatment.trim() || undefined,
        customerNote: customerNote.trim() || undefined,
      });
      showToast('Randevunuz oluşturuldu!', 'success');
      setSelectedSlot('');
      setRequestedTreatment('');
      setCustomerNote('');
      setTab('my');
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Randevu oluşturulamadı.';
      showToast(Array.isArray(msg) ? msg[0] : msg, 'error');
    }
  };

  const handleUpdateStatus = async (id: string, status: AppointmentStatus) => {
    try {
      await appointmentService.updateStatus(id, status);
      showToast('Randevu durumu güncellendi.', 'success');
      if (tab === 'my') loadMyAppointments();
      else loadManageData();
    } catch {
      showToast('İşlem başarısız.', 'error');
    }
  };

  const handleSaveService = async () => {
    const duration = Number(newSvcDuration);
    const price = Number(newSvcPrice);
    if (!newSvcName.trim() || !Number.isFinite(duration) || duration < 10 || !Number.isFinite(price)) {
      showToast('Hizmet adı, süre (dk) ve fiyat bilgilerini kontrol edin.', 'warning');
      return;
    }
    try {
      if (editingServiceId) {
        await appointmentService.updateService(editingServiceId, {
          name: newSvcName.trim(),
          durationMinutes: duration,
          price,
        });
        showToast('Hizmet güncellendi.', 'success');
      } else {
        await appointmentService.createService({
          name: newSvcName.trim(),
          durationMinutes: duration,
          price,
        });
        showToast('Hizmet eklendi.', 'success');
      }
      setEditingServiceId(null);
      setNewSvcName('');
      setNewSvcDuration('30');
      setNewSvcPrice('');
      loadManageData();
    } catch {
      showToast('Hizmet kaydedilemedi.', 'error');
    }
  };

  const handleEditService = (svc: SalonService) => {
    setEditingServiceId(svc.id);
    setNewSvcName(svc.name);
    setNewSvcDuration(String(svc.durationMinutes));
    setNewSvcPrice(String(svc.price));
  };

  const updateScheduleDay = (dayOfWeek: number, patch: Partial<BusinessScheduleDay>) => {
    setSchedule((prev) =>
      prev.map((d) => (d.dayOfWeek === dayOfWeek ? { ...d, ...patch } : d)),
    );
  };

  const handleSaveSchedule = async () => {
    setSavingSchedule(true);
    try {
      const cleaned = schedule.map((d) => ({
        dayOfWeek: d.dayOfWeek,
        isOpen: d.isOpen,
        openTime: d.openTime || '09:00',
        closeTime: d.closeTime || '20:00',
        breakStart: d.breakStart?.trim() ? d.breakStart.trim() : null,
        breakEnd: d.breakEnd?.trim() ? d.breakEnd.trim() : null,
        slotIntervalMinutes: d.slotIntervalMinutes || 30,
      }));
      const saved = await appointmentService.upsertSchedule(cleaned);
      setSchedule(saved);
      showToast('Çalışma saatleriniz kaydedildi.', 'success');
    } catch (err: any) {
      const msg = err?.response?.data?.message || 'Çalışma saatleri kaydedilemedi.';
      showToast(Array.isArray(msg) ? msg[0] : msg, 'error');
    } finally {
      setSavingSchedule(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Üst Sekmeler */}
      <View style={styles.tabs}>
        <TouchableOpacity
          style={[styles.tabBtn, tab === 'book' && styles.tabActive]}
          onPress={() => setTab('book')}
        >
          <Text style={tab === 'book' ? styles.tabTextActive : styles.tabText}>Randevu Al</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, tab === 'my' && styles.tabActive]}
          onPress={() => setTab('my')}
        >
          <Text style={tab === 'my' ? styles.tabTextActive : styles.tabText}>Randevularım</Text>
        </TouchableOpacity>
        {isBusiness && (
          <TouchableOpacity
            style={[styles.tabBtn, tab === 'manage' && styles.tabActive]}
            onPress={() => setTab('manage')}
          >
            <Text style={tab === 'manage' ? styles.tabTextActive : styles.tabText}>Kuaför Paneli</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading && <ActivityIndicator size="large" color="#0095f6" style={{ marginTop: 24 }} />}

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {tab === 'book' && (
          <>
            <Text style={styles.sectionTitle}>1. İşletme / Kuaför Seçin</Text>
            {businesses.map((biz) => (
              <TouchableOpacity
                key={biz.id}
                style={[styles.card, selectedBiz?.id === biz.id && styles.selectedCard]}
                onPress={() => handleSelectBusiness(biz)}
              >
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{biz.businessName}</Text>
                  <Text style={styles.badgeText}>{biz.activeServiceCount} Hizmet</Text>
                </View>
                <Text style={styles.muted}>
                  {biz.businessCategory || 'Kuaför'} • {biz.businessCity || '-'}
                </Text>
              </TouchableOpacity>
            ))}

            {selectedBiz && (
              <>
                <View style={styles.rowBetween}>
                  <Text style={styles.sectionTitle}>2. Fiyat Listesi, Tarih & Hizmet</Text>
                  <TouchableOpacity onPress={() => setPriceListOpen((prev) => !prev)}>
                    <Text style={{ color: '#0095f6', fontWeight: '700', fontSize: 13 }}>
                      {priceListOpen ? 'Listeyi Gizle' : 'Fiyat Listesini Gör'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {priceListOpen && (
                  <View style={styles.card}>
                    <Text style={[styles.cardTitle, { marginBottom: 6 }]}>
                      {selectedBiz.businessName} — Fiyat Listesi
                    </Text>
                    {services.length === 0 ? (
                      <Text style={styles.muted}>Henüz fiyat eklenmemiş.</Text>
                    ) : (
                      services.map((svc) => (
                        <View
                          key={`pl-${svc.id}`}
                          style={[styles.rowBetween, { paddingVertical: 4 }]}
                        >
                          <Text style={{ fontSize: 13, color: '#374151' }}>
                            {svc.name} ({svc.durationMinutes} dk)
                          </Text>
                          <Text style={styles.priceText}>{Number(svc.price)} TRY</Text>
                        </View>
                      ))
                    )}
                  </View>
                )}

                {/* Hızlı 7 Günlük Tarih Seçici */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ marginBottom: 8 }}
                  contentContainerStyle={{ gap: 8 }}
                >
                  {quickDates.map((d) => (
                    <TouchableOpacity
                      key={d.iso}
                      style={[styles.dateChip, dateStr === d.iso && styles.dateChipActive]}
                      onPress={() => handleDateChange(d.iso)}
                    >
                      <Text
                        style={dateStr === d.iso ? styles.dateChipTextActive : styles.dateChipText}
                      >
                        {d.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                <TextInput
                  style={styles.input}
                  value={dateStr}
                  onChangeText={handleDateChange}
                  placeholder="YYYY-AA-GG"
                />
                {services.map((svc) => (
                  <TouchableOpacity
                    key={svc.id}
                    style={[styles.card, selectedService?.id === svc.id && styles.selectedCard]}
                    onPress={() => handleCheckSlots(svc)}
                  >
                    <View style={styles.rowBetween}>
                      <Text style={styles.cardTitle}>{svc.name}</Text>
                      <Text style={styles.priceText}>{Number(svc.price)} TRY</Text>
                    </View>
                    <Text style={styles.muted}>{svc.durationMinutes} dakika</Text>
                  </TouchableOpacity>
                ))}
              </>
            )}

            {selectedService && (
              <>
                <Text style={styles.sectionTitle}>3. Müsait Saat Seçin ({dateStr})</Text>
                <View style={styles.slotGrid}>
                  {slots.length === 0 ? (
                    <Text style={styles.muted}>Seçili tarih için müsait saat kalmadı.</Text>
                  ) : (
                    slots.map((slot) => (
                      <TouchableOpacity
                        key={slot}
                        style={[styles.slotBtn, selectedSlot === slot && styles.slotBtnActive]}
                        onPress={() => setSelectedSlot(slot)}
                      >
                        <Text
                          style={selectedSlot === slot ? styles.slotTextActive : styles.slotText}
                        >
                          {slot}
                        </Text>
                      </TouchableOpacity>
                    ))
                  )}
                </View>

                <TextInput
                  style={styles.input}
                  placeholder="Ne yaptırmak istiyorsunuz? (örn: Ense tıraşı + keratin bakım)"
                  value={requestedTreatment}
                  onChangeText={setRequestedTreatment}
                />
                <TextInput
                  style={styles.input}
                  placeholder="Kuaföre ek notunuz (opsiyonel)"
                  value={customerNote}
                  onChangeText={setCustomerNote}
                />
                <TouchableOpacity style={styles.primaryBtn} onPress={handleBook}>
                  <Text style={styles.primaryBtnText}>Randevuyu Onayla</Text>
                </TouchableOpacity>
              </>
            )}
          </>
        )}

        {tab === 'my' && (
          <>
            {myAppointments.length === 0 && !loading && (
              <Text style={styles.muted}>Henüz randevunuz bulunmuyor.</Text>
            )}
            {myAppointments.map((appt) => (
              <View key={appt.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{appt.business?.businessName || 'Kuaför'}</Text>
                  <Text style={styles.badgeText}>{appt.status.toUpperCase()}</Text>
                </View>
                <Text style={styles.muted}>
                  {appt.serviceName} • {appt.price} TRY
                </Text>
                {!!appt.requestedTreatment && (
                  <Text style={styles.muted}>İstek: {appt.requestedTreatment}</Text>
                )}
                {!!appt.customerNote && (
                  <Text style={styles.muted}>Notunuz: {appt.customerNote}</Text>
                )}
                <Text style={styles.timeText}>
                  {appt.appointmentDate} | {appt.startTime} - {appt.endTime}
                </Text>
                {(appt.status === 'pending' || appt.status === 'confirmed') && (
                  <TouchableOpacity
                    style={styles.dangerBtn}
                    onPress={() => handleUpdateStatus(appt.id, 'cancelled')}
                  >
                    <Text style={styles.dangerBtnText}>Randevuyu İptal Et</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </>
        )}

        {tab === 'manage' && isBusiness && (
          <>
            {bizAnalytics && (
              <>
                <Text style={styles.sectionTitle}>
                  Aylık Müşteri Analitiği ({bizAnalytics.monthlySummary.month})
                </Text>
                <View style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.muted}>
                      Aylık Tekil Müşteri:{' '}
                      <Text style={styles.cardTitle}>
                        {bizAnalytics.monthlySummary.uniqueCustomers}
                      </Text>
                    </Text>
                    <Text style={styles.muted}>
                      Sadık (2+):{' '}
                      <Text style={styles.cardTitle}>
                        {bizAnalytics.monthlySummary.repeatCustomerCount}
                      </Text>
                    </Text>
                  </View>
                  <View style={[styles.rowBetween, { marginTop: 6 }]}>
                    <Text style={styles.muted}>
                      Gelen:{' '}
                      <Text style={styles.priceText}>
                        {bizAnalytics.monthlySummary.completedCount}
                      </Text>
                    </Text>
                    <Text style={styles.muted}>
                      İptal:{' '}
                      <Text style={{ color: '#ef4444', fontWeight: '700' }}>
                        {bizAnalytics.monthlySummary.cancelledCount}
                      </Text>
                    </Text>
                    <Text style={styles.muted}>
                      Ciro:{' '}
                      <Text style={styles.priceText}>
                        {bizAnalytics.monthlySummary.totalRevenue} TRY
                      </Text>
                    </Text>
                  </View>
                  {bizAnalytics.customers.slice(0, 5).map((c) => (
                    <View
                      key={c.customerId}
                      style={[
                        styles.rowBetween,
                        { marginTop: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#f3f4f6' },
                      ]}
                    >
                      <Text style={{ fontSize: 13, fontWeight: '600', color: '#111827' }}>
                        {c.fullName}
                      </Text>
                      <Text style={{ fontSize: 12, color: '#6b7280' }}>
                        {c.completedVisits} kez geldi • {c.cancelledCount} iptal
                      </Text>
                    </View>
                  ))}
                </View>
              </>
            )}

            {/* Çalışma Saatleri Yönetimi */}
            <TouchableOpacity
              style={[styles.card, styles.rowBetween]}
              onPress={() => setScheduleOpen((v) => !v)}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Icon name="time-outline" size={20} color="#0095f6" />
                <Text style={styles.cardTitle}>Çalışma Saatlerim & Mola Ayarları</Text>
              </View>
              <Icon
                name={scheduleOpen ? 'chevron-up' : 'chevron-down'}
                size={18}
                color="#6b7280"
              />
            </TouchableOpacity>

            {scheduleOpen && (
              <View style={styles.card}>
                {schedule.map((day) => (
                  <View key={day.dayOfWeek} style={styles.scheduleRow}>
                    <View style={styles.rowBetween}>
                      <Text style={{ fontWeight: '700', color: '#111827', fontSize: 13 }}>
                        {DAY_NAMES[day.dayOfWeek]}
                      </Text>
                      <Switch
                        value={day.isOpen}
                        onValueChange={(val) => updateScheduleDay(day.dayOfWeek, { isOpen: val })}
                      />
                    </View>
                    {day.isOpen && (
                      <View style={{ flexDirection: 'row', gap: 6, marginTop: 6 }}>
                        <TextInput
                          style={[styles.miniInput, { flex: 1 }]}
                          value={day.openTime}
                          onChangeText={(v) => updateScheduleDay(day.dayOfWeek, { openTime: v })}
                          placeholder="Açılış 09:00"
                        />
                        <TextInput
                          style={[styles.miniInput, { flex: 1 }]}
                          value={day.closeTime}
                          onChangeText={(v) => updateScheduleDay(day.dayOfWeek, { closeTime: v })}
                          placeholder="Kapanış 20:00"
                        />
                        <TextInput
                          style={[styles.miniInput, { flex: 1 }]}
                          value={day.breakStart || ''}
                          onChangeText={(v) => updateScheduleDay(day.dayOfWeek, { breakStart: v })}
                          placeholder="Mola 12:30"
                        />
                        <TextInput
                          style={[styles.miniInput, { flex: 1 }]}
                          value={day.breakEnd || ''}
                          onChangeText={(v) => updateScheduleDay(day.dayOfWeek, { breakEnd: v })}
                          placeholder="Bitiş 13:30"
                        />
                      </View>
                    )}
                  </View>
                ))}
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={handleSaveSchedule}
                  disabled={savingSchedule}
                >
                  <Text style={styles.primaryBtnText}>
                    {savingSchedule ? 'Kaydediliyor...' : 'Çalışma Saatlerini Kaydet'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            <Text style={styles.sectionTitle}>
              {editingServiceId ? 'Hizmeti Düzenle' : 'Hizmet Ekle'}
            </Text>
            <View style={styles.card}>
              <TextInput
                style={styles.input}
                placeholder="Hizmet Adı (örn: Saç Kesimi)"
                value={newSvcName}
                onChangeText={setNewSvcName}
              />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Süre (dk)"
                  keyboardType="numeric"
                  value={newSvcDuration}
                  onChangeText={setNewSvcDuration}
                />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Fiyat (TRY)"
                  keyboardType="numeric"
                  value={newSvcPrice}
                  onChangeText={setNewSvcPrice}
                />
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {editingServiceId && (
                  <TouchableOpacity
                    style={[styles.dangerBtn, { flex: 1, marginTop: 6 }]}
                    onPress={() => {
                      setEditingServiceId(null);
                      setNewSvcName('');
                      setNewSvcDuration('30');
                      setNewSvcPrice('');
                    }}
                  >
                    <Text style={styles.dangerBtnText}>Vazgeç</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity style={[styles.primaryBtn, { flex: 2 }]} onPress={handleSaveService}>
                  <Text style={styles.primaryBtnText}>
                    {editingServiceId ? 'Değişiklikleri Kaydet' : 'Hizmeti Kaydet'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <Text style={styles.sectionTitle}>Hizmetlerim ({myServices.length})</Text>
            {myServices.map((svc) => (
              <View key={svc.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>
                    {svc.name} ({svc.durationMinutes} dk)
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    <TouchableOpacity onPress={() => handleEditService(svc)}>
                      <Icon name="create-outline" size={19} color="#0095f6" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => appointmentService.deleteService(svc.id).then(loadManageData)}
                    >
                      <Icon name="trash-outline" size={18} color="#ef4444" />
                    </TouchableOpacity>
                  </View>
                </View>
                <Text style={styles.priceText}>{Number(svc.price)} TRY</Text>
              </View>
            ))}

            <Text style={styles.sectionTitle}>Gelen Randevular ({bizAppointments.length})</Text>
            {bizAppointments.map((appt) => (
              <View key={appt.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{appt.customer?.fullName || 'Müşteri'}</Text>
                  <Text style={styles.badgeText}>{appt.status.toUpperCase()}</Text>
                </View>
                <Text style={styles.muted}>
                  {appt.serviceName} • {appt.appointmentDate} ({appt.startTime})
                </Text>
                {!!appt.requestedTreatment && (
                  <Text style={styles.muted}>Yapılacak İşlem: {appt.requestedTreatment}</Text>
                )}
                {!!appt.customerNote && (
                  <Text style={styles.muted}>Müşteri Notu: {appt.customerNote}</Text>
                )}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                  {appt.status === 'pending' && (
                    <TouchableOpacity
                      style={[styles.smallBtn, { backgroundColor: '#10b981' }]}
                      onPress={() => handleUpdateStatus(appt.id, 'confirmed')}
                    >
                      <Text style={styles.smallBtnText}>Onayla</Text>
                    </TouchableOpacity>
                  )}
                  {(appt.status === 'pending' || appt.status === 'confirmed') && (
                    <>
                      <TouchableOpacity
                        style={[styles.smallBtn, { backgroundColor: '#0095f6' }]}
                        onPress={() => handleUpdateStatus(appt.id, 'completed')}
                      >
                        <Text style={styles.smallBtnText}>Tamamlandı</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.smallBtn, { backgroundColor: '#6b7280' }]}
                        onPress={() => handleUpdateStatus(appt.id, 'no_show')}
                      >
                        <Text style={styles.smallBtnText}>Gelmedi</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.smallBtn, { backgroundColor: '#ef4444' }]}
                        onPress={() => handleUpdateStatus(appt.id, 'cancelled')}
                      >
                        <Text style={styles.smallBtnText}>İptal</Text>
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f9fafb' },
  tabs: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  tabBtn: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  tabActive: { borderBottomWidth: 2, borderBottomColor: '#0095f6' },
  tabText: { fontSize: 13, fontWeight: '600', color: '#6b7280' },
  tabTextActive: { fontSize: 13, fontWeight: '700', color: '#0095f6' },
  scrollContent: { padding: 14, paddingBottom: 40 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#111827', marginTop: 12, marginBottom: 8 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: 10,
  },
  selectedCard: { borderColor: '#0095f6', borderWidth: 2 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '700', color: '#111827' },
  muted: { fontSize: 12, color: '#6b7280', marginTop: 4 },
  priceText: { fontSize: 14, fontWeight: '700', color: '#10b981' },
  badgeText: { fontSize: 11, fontWeight: '700', color: '#0095f6' },
  timeText: { fontSize: 13, fontWeight: '600', color: '#111827', marginTop: 4 },
  dateChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: '#d1d5db',
    backgroundColor: '#fff',
  },
  dateChipActive: { backgroundColor: '#0095f6', borderColor: '#0095f6' },
  dateChipText: { fontSize: 12, fontWeight: '600', color: '#374151' },
  dateChipTextActive: { fontSize: 12, fontWeight: '700', color: '#fff' },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
    fontSize: 14,
  },
  miniInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 4,
    fontSize: 11,
    color: '#111827',
  },
  scheduleRow: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  slotBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#d1d5db',
    backgroundColor: '#fff',
  },
  slotBtnActive: { backgroundColor: '#0095f6', borderColor: '#0095f6' },
  slotText: { fontSize: 13, fontWeight: '600', color: '#374151' },
  slotTextActive: { fontSize: 13, fontWeight: '700', color: '#fff' },
  primaryBtn: {
    backgroundColor: '#0095f6',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 6,
  },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  dangerBtn: {
    marginTop: 8,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ef4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerBtnText: { color: '#ef4444', fontWeight: '600', fontSize: 12 },
  smallBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6 },
  smallBtnText: { color: '#fff', fontWeight: '700', fontSize: 12 },
});

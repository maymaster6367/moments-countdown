
import { useAppTheme } from '../constants/theme-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  Pressable,
  StatusBar,
  Alert,
  Modal,
  Platform,
} from 'react-native';

const CATEGORIES = [
  { icon: '❤️', label: 'Amor' },
  { icon: '✈️', label: 'Viagens' },
  { icon: '🎂', label: 'Datas' },
  { icon: '✨', label: 'Sonhos' },
] as const;

type Category = (typeof CATEGORIES)[number]['label'];
type CategoryFilter = 'Todas' | Category;

type ReminderSettings = {
  sevenDays: boolean;
  oneDay: boolean;
  atEvent: boolean;
};

const DEFAULT_REMINDERS: ReminderSettings = {
  sevenDays: true,
  oneDay: true,
  atEvent: true,
};

type Moment = {
  id: string;
  name: string;
  date: Date;
  category: Category;
  reminders: ReminderSettings;
};

const STORAGE_KEY = '@moments:events';
const LOCAL_OWNER_KEY = '@moments:local-owner';
const NOTIFICATION_TAG = 'moments';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export default function HomeScreen() {
  const { theme, colors } = useAppTheme();
  const styles = createStyles(colors, theme);

  const [moments, setMoments] = useState<Moment[]>([]);
  const [storageReady, setStorageReady] = useState(false);

  const [reminders, setReminders] =
    useState<ReminderSettings>({ ...DEFAULT_REMINDERS });

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedMoment, setSelectedMoment] = useState<Moment | null>(null);

  const [name, setName] = useState('');
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedTime, setSelectedTime] = useState(new Date());
  const [pickerType, setPickerType] = useState<'date' | 'time' | null>(null);
  const [tempPickerValue, setTempPickerValue] = useState(new Date());

  const [selectedCategory, setSelectedCategory] =
    useState<Category>('Datas');

  const [filterCategory, setFilterCategory] =
    useState<CategoryFilter>('Todas');

  const [now, setNow] = useState(Date.now());

  const filteredMoments = moments
    .filter((moment) =>
      filterCategory === 'Todas'
        ? true
        : moment.category === filterCategory
    )
    .sort((a, b) => {
      const dateA = new Date(a.date).getTime();
      const dateB = new Date(b.date).getTime();

      const finishedA = dateA <= now;
      const finishedB = dateB <= now;

      if (finishedA && !finishedB) return 1;
      if (!finishedA && finishedB) return -1;

      return dateA - dateB;
    });

  function obterCategoria(category: Category) {
    return CATEGORIES.find((item) => item.label === category)
      ?? CATEGORIES[2];
  }

  async function verificarPermissao() {
    const settings = await Notifications.getPermissionsAsync();

    const jaAutorizado =
      settings.granted ||
      settings.ios?.status ===
        Notifications.IosAuthorizationStatus.PROVISIONAL;

    if (jaAutorizado) return true;

    const permission = await Notifications.requestPermissionsAsync();

    return (
      permission.granted ||
      permission.ios?.status ===
        Notifications.IosAuthorizationStatus.PROVISIONAL
    );
  }

  async function cancelarNotificacoesDoMomento(momentId: string) {
    const scheduled =
      await Notifications.getAllScheduledNotificationsAsync();

    const notificationsToCancel = scheduled.filter((notification) => {
      const data = notification.content.data as {
        app?: string;
        momentId?: string;
      };

      return (
        data.app === NOTIFICATION_TAG &&
        data.momentId === momentId
      );
    });

    await Promise.all(
      notificationsToCancel.map((notification) =>
        Notifications.cancelScheduledNotificationAsync(
          notification.identifier
        )
      )
    );
  }

  async function agendarLembretes(moment: Moment) {
    const reminderList = [
      {
        enabled: moment.reminders.sevenDays,
        label: 'Falta apenas uma semana!',
        offset: 7 * 24 * 60 * 60 * 1000,
      },
      {
        enabled: moment.reminders.oneDay,
        label: 'Falta apenas um dia!',
        offset: 24 * 60 * 60 * 1000,
      },
      {
        enabled: moment.reminders.atEvent,
        label: 'É hoje!',
        offset: 0,
      },
    ];

    for (const reminder of reminderList) {
      if (!reminder.enabled) continue;

      const notificationDate = new Date(
        moment.date.getTime() - reminder.offset
      );

      if (notificationDate.getTime() <= Date.now()) continue;

      await Notifications.scheduleNotificationAsync({
        content: {
          title: `${reminder.label} ✨`,
          body: `Seu momento "${moment.name}" está chegando.`,
          sound: true,
          data: {
            app: NOTIFICATION_TAG,
            momentId: moment.id,
          },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: notificationDate,
        },
      });
    }
  }

  async function sincronizarNotificacoes(savedMoments: Moment[]) {
    const scheduled =
      await Notifications.getAllScheduledNotificationsAsync();

    const momentsNotifications = scheduled.filter((notification) => {
      const data = notification.content.data as { app?: string };
      return data.app === NOTIFICATION_TAG;
    });

    await Promise.all(
      momentsNotifications.map((notification) =>
        Notifications.cancelScheduledNotificationAsync(
          notification.identifier
        )
      )
    );

    for (const moment of savedMoments) {
      await agendarLembretes(moment);
    }
  }

  useEffect(() => {
    async function carregarMomentos() {
      let localMoments: Moment[] = [];
      let podeUsarDadosLocais = true;

      try {
        const savedMoments = await AsyncStorage.getItem(STORAGE_KEY);

        if (savedMoments) {
          const parsedMoments = JSON.parse(savedMoments);

          localMoments = parsedMoments.map(
            (moment: {
              id: string;
              name: string;
              date: string;
              category?: Category;
              reminders?: Partial<ReminderSettings>;
            }) => ({
              ...moment,
              date: new Date(moment.date),
              category: CATEGORIES.some(
                (item) => item.label === moment.category
              )
                ? moment.category!
                : 'Datas',
              reminders: {
                sevenDays: moment.reminders?.sevenDays ?? true,
                oneDay: moment.reminders?.oneDay ?? true,
                atEvent: moment.reminders?.atEvent ?? true,
              },
            })
          );
        }

        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (userError || !user) {
          throw new Error('Não foi possível identificar sua conta.');
        }

        const localOwner = await AsyncStorage.getItem(LOCAL_OWNER_KEY);

        if (localOwner && localOwner !== user.id) {
          localMoments = [];
          podeUsarDadosLocais = false;
        }

        if (!localOwner && localMoments.length > 0) {
          const momentsToMigrate = localMoments.map((moment) => ({
            user_id: user.id,
            local_id: moment.id,
            name: moment.name,
            date: moment.date.toISOString(),
            category: moment.category,
            reminders: moment.reminders,
          }));

          const { error: migrationError } = await supabase
            .from('moments')
            .upsert(momentsToMigrate, {
              onConflict: 'user_id,local_id',
            });

          if (migrationError) {
            throw migrationError;
          }
        }

        const { data, error: fetchError } = await supabase
          .from('moments')
          .select('id, name, date, category, reminders')
          .eq('user_id', user.id)
          .order('date', { ascending: true });

        if (fetchError) {
          throw fetchError;
        }

        const cloudMoments: Moment[] = (data ?? []).map((row) => ({
          id: row.id,
          name: row.name,
          date: new Date(row.date),
          category: CATEGORIES.some(
            (item) => item.label === row.category
          )
            ? (row.category as Category)
            : 'Datas',
          reminders: {
            sevenDays:
              (row.reminders as Partial<ReminderSettings> | null)
                ?.sevenDays ?? true,
            oneDay:
              (row.reminders as Partial<ReminderSettings> | null)
                ?.oneDay ?? true,
            atEvent:
              (row.reminders as Partial<ReminderSettings> | null)
                ?.atEvent ?? true,
          },
        }));

        await AsyncStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(cloudMoments)
        );

        await AsyncStorage.setItem(LOCAL_OWNER_KEY, user.id);

        setMoments(cloudMoments);

        try {
          const settings = await Notifications.getPermissionsAsync();

          const canNotify =
            settings.granted ||
            settings.ios?.status ===
              Notifications.IosAuthorizationStatus.PROVISIONAL;

          if (canNotify) {
            await sincronizarNotificacoes(cloudMoments);
          }
        } catch (notificationError) {
          console.log(
            'Não foi possível recuperar os lembretes:',
            notificationError
          );
        }

        setStorageReady(true);
      } catch (error) {
        console.log('Erro ao carregar ou migrar momentos:', error);

        setMoments(podeUsarDadosLocais ? localMoments : []);

        setStorageReady(true);

        Alert.alert(
          'Erro de sincronização',
          'Não foi possível carregar seus momentos da nuvem. Seus dados locais foram preservados. Verifique sua conexão e tente novamente.'
        );
      }
    }

    carregarMomentos();
  }, []);

  useEffect(() => {
    if (!storageReady) return;

    async function salvarMomentos() {
      try {
        await AsyncStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(moments)
        );
      } catch (error) {
        Alert.alert(
          'Erro',
          'Não foi possível salvar seus momentos.'
        );
      }
    }

    salvarMomentos();
  }, [moments, storageReady]);

  useEffect(() => {
    const interval = setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  function abrirSeletor(type: 'date' | 'time') {
    setTempPickerValue(
      type === 'date' ? selectedDate : selectedTime
    );
    setPickerType(type);
  }

  function cancelarSeletor() {
    setPickerType(null);
  }

  function confirmarSeletor() {
    if (pickerType === 'date') {
      setSelectedDate(tempPickerValue);
    }

    if (pickerType === 'time') {
      setSelectedTime(tempPickerValue);
    }

    setPickerType(null);
  }

  function abrirFormularioNovo() {
    setEditingId(null);
    setPickerType(null);
    setName('');
    setSelectedDate(new Date());
    setSelectedTime(new Date());
    setSelectedCategory('Datas');
    setReminders({ ...DEFAULT_REMINDERS });
    setShowForm(true);
  }

  function editarMomento(moment: Moment) {
    setPickerType(null);
    setEditingId(moment.id);
    setName(moment.name);
    setSelectedDate(new Date(moment.date));
    setSelectedTime(new Date(moment.date));
    setSelectedCategory(moment.category);
    setReminders({ ...moment.reminders });
    setShowForm(true);
  }

  function abrirDetalhes(moment: Moment) {
    setSelectedMoment(moment);
    setShowForm(false);
    setEditingId(null);
  }

  function alternarTodosLembretes(ativar: boolean) {
    setReminders({
      sevenDays: ativar,
      oneDay: ativar,
      atEvent: ativar,
    });
  }

  function renderReminderControls() {
    const allEnabled = Object.values(reminders).every(Boolean);

    const reminderOptions: {
      key: keyof ReminderSettings;
      label: string;
    }[] = [
      { key: 'sevenDays', label: '7 dias antes' },
      { key: 'oneDay', label: '1 dia antes' },
      { key: 'atEvent', label: 'No dia do momento' },
    ];

    return (
      <View style={{ marginTop: 22 }}>
        <Text style={styles.label}>LEMBRETES</Text>

        <Pressable
          onPress={() => alternarTodosLembretes(!allEnabled)}
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingVertical: 12,
            marginBottom: 5,
          }}
        >
          <Text
            style={{
              color: colors.accent,
              fontSize: 14,
              fontWeight: '700',
            }}
          >
            Todos os lembretes
          </Text>

          <Text style={{ color: colors.accent, fontSize: 13 }}>
            {allEnabled ? 'Desativar todos' : 'Ativar todos'}
          </Text>
        </Pressable>

        {reminderOptions.map((item) => (
          <Pressable
            key={item.key}
            onPress={() =>
              setReminders((previous) => ({
                ...previous,
                [item.key]: !previous[item.key],
              }))
            }
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingVertical: 12,
              borderBottomWidth: 1,
              borderBottomColor: colors.border,
            }}
          >
            <Text style={{ color: colors.text, fontSize: 14 }}>
              {item.label}
            </Text>

            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 7,
                borderWidth: 1,
                borderColor: reminders[item.key]
                  ? colors.accentStrong
                  : colors.textMuted,
                backgroundColor: reminders[item.key]
                  ? colors.accentStrong
                  : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {reminders[item.key] && (
                <Text
                  style={{
                    color: theme === 'dark' ? '#0D1220' : '#FFFFFF',
                    fontWeight: '800',
                  }}
                >
                  ✓
                </Text>
              )}
            </View>
          </Pressable>
        ))}
      </View>
    );
  }

  function renderDateTimeFields() {
    return (
      <>
        <Text style={styles.inputLabel}>Data</Text>

        <Pressable
          style={styles.dateTimeField}
          onPress={() => abrirSeletor('date')}
        >
          <Text style={styles.dateTimeText}>
            {formatarData(selectedDate)}
          </Text>

          <Text style={styles.dateTimeIcon}>▦</Text>
        </Pressable>

        <Text style={styles.inputLabel}>Horário</Text>

        <Pressable
          style={styles.dateTimeField}
          onPress={() => abrirSeletor('time')}
        >
          <Text style={styles.dateTimeText}>
            {formatarHorario(selectedTime)}
          </Text>

          <Text style={styles.dateTimeIcon}>◷</Text>
        </Pressable>
      </>
    );
  }

  function cancelarFormulario() {
    setPickerType(null);
    setShowForm(false);
    setEditingId(null);
    setName('');
    setSelectedDate(new Date());
    setSelectedTime(new Date());
    setSelectedCategory('Datas');
    setReminders({ ...DEFAULT_REMINDERS });
  }

  async function salvarMomento() {
    if (!name.trim()) {
      Alert.alert('Campo obrigatório', 'Digite o nome do momento.');
      return;
    }

    const eventDate = new Date(selectedDate);

    eventDate.setHours(
      selectedTime.getHours(),
      selectedTime.getMinutes(),
      0,
      0
    );

    if (eventDate.getTime() <= Date.now()) {
      Alert.alert(
        'Data no passado',
        'Escolha uma data e horário futuros.'
      );
      return;
    }

    const wasEditing = Boolean(editingId);

    let momentToSave: Moment = {
      id: editingId ?? Date.now().toString(),
      name: name.trim(),
      date: eventDate,
      category: selectedCategory,
      reminders: { ...reminders },
    };

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        throw new Error('Usuário não autenticado.');
      }

      if (editingId) {
        await cancelarNotificacoesDoMomento(editingId);

        const { error: updateError } = await supabase
          .from('moments')
          .update({
            name: momentToSave.name,
            date: momentToSave.date.toISOString(),
            category: momentToSave.category,
            reminders: momentToSave.reminders,
          })
          .eq('id', editingId)
          .eq('user_id', user.id);

        if (updateError) {
          throw updateError;
        }
      } else {
        const localId = momentToSave.id;

        const { data: insertedMoment, error: insertError } =
          await supabase
            .from('moments')
            .insert({
              user_id: user.id,
              local_id: localId,
              name: momentToSave.name,
              date: momentToSave.date.toISOString(),
              category: momentToSave.category,
              reminders: momentToSave.reminders,
            })
            .select('id')
            .single();

        if (insertError) {
          throw insertError;
        }

        momentToSave.id = insertedMoment.id;
      }

      setMoments((previous) =>
        [
          ...previous.filter((moment) => moment.id !== momentToSave.id),
          momentToSave,
        ].sort((a, b) => a.date.getTime() - b.date.getTime())
      );

      cancelarFormulario();
      setFilterCategory('Todas');

      const hasAnyReminder = Object.values(momentToSave.reminders).some(Boolean);

      if (!hasAnyReminder) {
        Alert.alert(
          wasEditing ? 'Momento atualizado!' : 'Momento salvo!',
          'O momento foi salvo sem lembretes ativados.'
        );
        return;
      }

      try {
        const permissionGranted = await verificarPermissao();

        if (!permissionGranted) {
          Alert.alert(
            wasEditing ? 'Momento atualizado!' : 'Momento salvo!',
            'As notificações estão desativadas. Você pode ativá-las nos ajustes do iPhone.'
          );
          return;
        }

        await agendarLembretes(momentToSave);

        Alert.alert(
          wasEditing ? 'Momento atualizado!' : 'Momento salvo!',
          'Seus lembretes foram programados conforme suas escolhas.'
        );
      } catch (notificationError) {
        console.log(
          'Erro ao agendar notificações:',
          notificationError
        );

        Alert.alert(
          wasEditing ? 'Momento atualizado!' : 'Momento salvo!',
          'Os dados foram salvos, mas não foi possível programar todos os lembretes.'
        );
      }
    } catch (error) {
      console.log('Erro ao salvar momento:', error);

      const mensagem =
        error instanceof Error
          ? error.message
          : JSON.stringify(error);

      Alert.alert(
        'Erro ao salvar momento',
        mensagem
      );
    }
  }

  function calcularTempo(targetDate: Date) {
    const difference = targetDate.getTime() - now;

    if (difference <= 0) return null;

    const days = Math.floor(difference / (1000 * 60 * 60 * 24));
    const hours = Math.floor(
      (difference / (1000 * 60 * 60)) % 24
    );
    const minutes = Math.floor(
      (difference / (1000 * 60)) % 60
    );
    const seconds = Math.floor((difference / 1000) % 60);

    return { days, hours, minutes, seconds };
  }

  function calcularTempoDecorrido(targetDate: Date) {
    const difference = now - targetDate.getTime();

    if (difference <= 0) return null;

    const days = Math.floor(
      difference / (1000 * 60 * 60 * 24)
    );

    const hours = Math.floor(
      (difference / (1000 * 60 * 60)) % 24
    );

    const minutes = Math.floor(
      (difference / (1000 * 60)) % 60
    );

    if (days > 0) {
      return `Aconteceu há ${days} ${days === 1 ? 'dia' : 'dias'}`;
    }

    if (hours > 0) {
      return `Aconteceu há ${hours} ${hours === 1 ? 'hora' : 'horas'}`;
    }

    return `Aconteceu há ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`;
  }

  function formatarData(date: Date) {
    return date.toLocaleDateString('pt-BR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    });
  }

  function formatarHorario(date: Date) {
    return date.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function removerMomento(id: string) {
    Alert.alert(
      'Excluir momento?',
      'Tem certeza que deseja excluir este momento? Essa ação não poderá ser desfeita.',
      [
        {
          text: 'Cancelar',
          style: 'cancel',
        },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            try {
              const {
                data: { user },
                error: userError,
              } = await supabase.auth.getUser();

              if (userError || !user) {
                throw new Error('Usuário não autenticado.');
              }

              const { error: deleteError } = await supabase
                .from('moments')
                .delete()
                .eq('id', id)
                .eq('user_id', user.id);

              if (deleteError) {
                throw deleteError;
              }

              await cancelarNotificacoesDoMomento(id);

              setMoments((previous) =>
                previous.filter((moment) => moment.id !== id)
              );
            } catch (error) {
              console.log('Erro ao cancelar lembretes:', error);

              Alert.alert(
                'Erro',
                'Não foi possível cancelar os lembretes deste momento.'
              );
            }
          },
        },
      ]
    );
  }

  function renderPickerContent() {
    if (pickerType === null) return null;

    return (
      <View style={styles.pickerModal}>
        <View style={styles.pickerModalHeader}>
          <Text style={styles.pickerModalTitle}>
            {pickerType === 'date'
              ? 'Escolher data'
              : 'Escolher horário'}
          </Text>

          <Pressable onPress={cancelarSeletor} hitSlop={10}>
            <Text style={styles.pickerClose}>✕</Text>
          </Pressable>
        </View>

        
{Platform.OS === 'web' ? (
  <View style={{ gap: 12 }}>
    {pickerType === 'date' ? (
      <input
        type="date"
        value={`${tempPickerValue.getFullYear()}-${String(
          tempPickerValue.getMonth() + 1
        ).padStart(2, '0')}-${String(
          tempPickerValue.getDate()
        ).padStart(2, '0')}`}
        min={new Date().toISOString().split('T')[0]}
        onChange={(event) => {
          if (!event.target.value) return;

          const [year, month, day] = event.target.value
            .split('-')
            .map(Number);

          const updated = new Date(tempPickerValue);
          updated.setFullYear(year, month - 1, day);
          setTempPickerValue(updated);
        }}
        style={{
          padding: 12,
          fontSize: 16,
          borderRadius: 8,
          border: '1px solid #888',
        }}
      />
    ) : (
      <input
        type="time"
        value={`${String(tempPickerValue.getHours()).padStart(
          2,
          '0'
        )}:${String(tempPickerValue.getMinutes()).padStart(
          2,
          '0'
        )}`}
        onChange={(event) => {
          if (!event.target.value) return;

          const [hours, minutes] = event.target.value
            .split(':')
            .map(Number);

          const updated = new Date(tempPickerValue);
          updated.setHours(hours, minutes, 0, 0);
          setTempPickerValue(updated);
        }}
        style={{
          padding: 12,
          fontSize: 16,
          borderRadius: 8,
          border: '1px solid #888',
        }}
      />
    )}
  </View>
) : (
  <DateTimePicker
    value={tempPickerValue}
    mode={pickerType}
    display="spinner"
    minimumDate={
      pickerType === 'date' ? new Date() : undefined
    }
    themeVariant={theme}
    onChange={(_, value) => {
      if (value) setTempPickerValue(value);
    }}
    style={{ height: 180 }}
  />
)}

        <View style={styles.pickerModalActions}>
          <Pressable
            onPress={cancelarSeletor}
            style={styles.pickerCancelButton}
          >
            <Text style={styles.pickerCancelText}>Cancelar</Text>
          </Pressable>

          <Pressable
            onPress={confirmarSeletor}
            style={styles.pickerConfirmButton}
          >
            <Text style={styles.pickerConfirmText}>Confirmar</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle={colors.statusBar} />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.logo}>moments.</Text>
            <Text style={styles.subtitle}>
              O tempo até o que importa.
            </Text>
          </View>

          <View style={styles.profile}>
            <Text style={styles.profileText}>M</Text>
          </View>
        </View>

        <View style={styles.intro}>
          <Text style={styles.label}>SEUS MOMENTOS</Text>

          <Text style={styles.title}>
            Algo especial{'\n'}está por vir.
          </Text>

          <Text style={styles.description}>
            Guarde a expectativa. Cada segundo te aproxima
            de algo importante.
          </Text>
        </View>

        {selectedMoment ? (
          <View style={styles.card}>
            <Pressable onPress={() => setSelectedMoment(null)}>
              <Text style={styles.editText}>← Voltar aos momentos</Text>
            </Pressable>

            <Text style={[styles.label, { marginTop: 30 }]}>
              DETALHES DO MOMENTO
            </Text>

            <Text style={styles.momentTitle}>
              {selectedMoment.name}
            </Text>

            <Text style={styles.momentDate}>
              {formatarData(selectedMoment.date)} · {formatarHorario(selectedMoment.date)}
            </Text>

            <View style={styles.categoryBadge}>
              <Text style={styles.categoryBadgeIcon}>
                {obterCategoria(selectedMoment.category).icon}
              </Text>
              <Text style={styles.categoryBadgeText}>
                {selectedMoment.category}
              </Text>
            </View>

            {calcularTempo(selectedMoment.date) ? (
              <View style={styles.countdown}>
                {[
                  { value: calcularTempo(selectedMoment.date)!.days, label: 'DIAS' },
                  { value: calcularTempo(selectedMoment.date)!.hours, label: 'HORAS' },
                  { value: calcularTempo(selectedMoment.date)!.minutes, label: 'MIN' },
                  { value: calcularTempo(selectedMoment.date)!.seconds, label: 'SEG' },
                ].map((item) => (
                  <View key={item.label} style={styles.timeUnit}>
                    <Text style={styles.timeNumber}>
                      {String(item.value).padStart(2, '0')}
                    </Text>
                    <Text style={styles.timeLabel}>{item.label}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.finished}>Chegou o momento! ✨</Text>
            )}

            <View style={{ marginTop: 30 }}>
              <Text style={styles.label}>LEMBRETES CONFIGURADOS</Text>

              {[
                { key: 'sevenDays', label: '7 dias antes' },
                { key: 'oneDay', label: '1 dia antes' },
                { key: 'atEvent', label: 'No dia do momento' },
              ].map((item) => {
                const enabled = selectedMoment.reminders[
                  item.key as keyof ReminderSettings
                ];

                return (
                  <View
                    key={item.key}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      paddingVertical: 13,
                      borderBottomWidth: 1,
                      borderBottomColor: colors.border,
                    }}
                  >
                    <Text style={{ color: colors.text, fontSize: 14 }}>
                      {item.label}
                    </Text>

                    <Text
                      style={{
                        color: enabled ? colors.accent : colors.textSecondary,
                        fontWeight: '700',
                        fontSize: 12,
                      }}
                    >
                      {enabled ? 'Ativado' : 'Desativado'}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        ) : (
          <>
            {filteredMoments.length > 0 ? (
              <View style={styles.momentsList}>
                {filteredMoments.map((moment, index) => {
                  const countdown = calcularTempo(moment.date);
                  const category = obterCategoria(moment.category);

                  return (
                    <View key={moment.id} style={styles.card}>
                      <View style={styles.cardTop}>
                        <Text style={styles.cardLabel}>
                          CONTAGEM REGRESSIVA
                        </Text>

                        <View style={styles.cardActions}>
                          <Pressable
                            onPress={() => editarMomento(moment)}
                            hitSlop={8}
                          >
                            <Text style={styles.editText}>Editar</Text>
                          </Pressable>

                          <Pressable
                            onPress={() => removerMomento(moment.id)}
                            hitSlop={8}
                          >
                            <Text style={styles.removeText}>Remover</Text>
                          </Pressable>
                        </View>
                      </View>

                      {index === 0 && countdown && (
                        <View
                          style={{
                            alignSelf: 'flex-start',
                            backgroundColor: colors.accentSurface,
                            borderWidth: 1,
                            borderColor: colors.accentBorder,
                            borderRadius: 20,
                            paddingHorizontal: 12,
                            paddingVertical: 6,
                            marginTop: 12,
                            marginBottom: 10,
                          }}
                        >
                          <Text
                            style={{
                              color: colors.accent,
                              fontSize: 10,
                              fontWeight: '700',
                              letterSpacing: 1,
                            }}
                          >
                            ✦ PRÓXIMO MOMENTO
                          </Text>
                        </View>
                      )}

                      <Text style={styles.momentTitle}>
                        {moment.name}
                      </Text>

                      <Text style={styles.momentDate}>
                        {formatarData(moment.date)} · {formatarHorario(moment.date)}
                      </Text>

                      <View style={styles.categoryBadge}>
                        <Text style={styles.categoryBadgeIcon}>
                          {category.icon}
                        </Text>
                        <Text style={styles.categoryBadgeText}>
                          {category.label}
                        </Text>
                      </View>

                      {countdown ? (
                        <View style={styles.countdown}>
                          {[
                            { value: countdown.days, label: 'DIAS' },
                            { value: countdown.hours, label: 'HORAS' },
                            { value: countdown.minutes, label: 'MIN' },
                            { value: countdown.seconds, label: 'SEG' },
                          ].map((item) => (
                            <View
                              key={item.label}
                              style={styles.timeUnit}
                            >
                              <Text style={styles.timeNumber}>
                                {String(item.value).padStart(2, '0')}
                              </Text>
                              <Text style={styles.timeLabel}>
                                {item.label}
                              </Text>
                            </View>
                          ))}
                        </View>
                      ) : (
                        <View style={{ marginTop: 15 }}>
                          <Text style={styles.finished}>
                            Chegou o momento! ✨
                          </Text>

                          <Text
                            style={{
                              color: colors.textSecondary,
                              fontSize: 13,
                              marginTop: 8,
                            }}
                          >
                            {calcularTempoDecorrido(moment.date)}
                          </Text>
                        </View>
                      )}

                      {editingId === moment.id && showForm && (
                        <View style={styles.inlineEditForm}>
                          <Text style={styles.formTitle}>
                            Editar momento
                          </Text>

                          <Text style={styles.inputLabel}>
                            Nome do momento
                          </Text>

                          <TextInput
                            style={styles.input}
                            placeholder="Nome do momento"
                            placeholderTextColor={colors.textMuted}
                            value={name}
                            onChangeText={setName}
                          />

                          <Text style={styles.inputLabel}>Categoria</Text>

                          <View style={styles.categories}>
                            {CATEGORIES.map((item) => {
                              const selected = selectedCategory === item.label;

                              return (
                                <Pressable
                                  key={item.label}
                                  style={[
                                    styles.category,
                                    selected && styles.categorySelected,
                                  ]}
                                  onPress={() => setSelectedCategory(item.label)}
                                >
                                  <Text style={styles.categoryIcon}>
                                    {item.icon}
                                  </Text>
                                  <Text
                                    style={[
                                      styles.categoryText,
                                      selected && styles.categoryTextSelected,
                                    ]}
                                  >
                                    {item.label}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>

                          {renderDateTimeFields()}

                          {renderReminderControls()}

                          <Pressable
                            style={styles.button}
                            onPress={salvarMomento}
                          >
                            <Text style={styles.buttonText}>
                              Salvar alterações
                            </Text>
                          </Pressable>

                          <Pressable
                            style={styles.cancelButton}
                            onPress={cancelarFormulario}
                          >
                            <Text style={styles.cancelText}>Cancelar</Text>
                          </Pressable>
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            ) : moments.length > 0 ? (
              <View style={styles.card}>
                <View style={styles.emptyIcon}>
                  <Text style={styles.emptyIconText}>⌛</Text>
                </View>

                <Text style={styles.cardTitle}>
                  Nenhum momento nesta categoria.
                </Text>

                <Text style={styles.cardDescription}>
                  Escolha outra categoria para visualizar seus momentos.
                </Text>
              </View>
            ) : (
              <View style={styles.card}>
                <View style={styles.cardTop}>
                  <Text style={styles.cardLabel}>
                    SUA PRÓXIMA CONTAGEM
                  </Text>
                  <Text style={styles.star}>✦</Text>
                </View>

                <View style={styles.emptyIcon}>
                  <Text style={styles.emptyIconText}>⌛</Text>
                </View>

                <Text style={styles.cardTitle}>
                  Ainda não há momentos.
                </Text>

                <Text style={styles.cardDescription}>
                  Crie sua primeira contagem e acompanhe o
                  tempo até uma data especial.
                </Text>
              </View>
            )}

            {!showForm && (
              <Pressable
                style={styles.button}
                onPress={abrirFormularioNovo}
              >
                <Text style={styles.buttonText}>
                  +  Adicionar momento
                </Text>
              </Pressable>
            )}

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>
                O que você está esperando?
              </Text>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterList}
              >
                <Pressable
                  style={[
                    styles.filterChip,
                    filterCategory === 'Todas' && styles.filterChipSelected,
                  ]}
                  onPress={() => setFilterCategory('Todas')}
                >
                  <Text
                    style={[
                      styles.filterText,
                      filterCategory === 'Todas' && styles.filterTextSelected,
                    ]}
                  >
                    Todas
                  </Text>
                </Pressable>

                {CATEGORIES.map((category) => {
                  const selected =
                    filterCategory === category.label;

                  return (
                    <Pressable
                      key={category.label}
                      style={[
                        styles.filterChip,
                        selected && styles.filterChipSelected,
                      ]}
                      onPress={() =>
                        setFilterCategory(category.label)
                      }
                    >
                      <Text style={styles.filterIcon}>
                        {category.icon}
                      </Text>
                      <Text
                        style={[
                          styles.filterText,
                          selected && styles.filterTextSelected,
                        ]}
                      >
                        {category.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>

            <Text style={styles.footer}>
              FEITO PARA OS MOMENTOS QUE IMPORTAM.
            </Text>
          </>
        )}
      </ScrollView>

      <Modal
        visible={showForm && !editingId}
        transparent
        animationType="fade"
        presentationStyle="overFullScreen"
        onRequestClose={cancelarFormulario}
      >
        <View style={styles.createModalOverlay}>
          <View style={styles.createModalContent}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.createModalScroll}
            >
              <View style={styles.createModalHeader}>
                <Text style={styles.formTitle}>Novo momento</Text>

                <Pressable onPress={cancelarFormulario} hitSlop={10}>
                  <Text style={styles.pickerClose}>✕</Text>
                </Pressable>
              </View>

              <Text style={styles.inputLabel}>
                Nome do momento
              </Text>

              <TextInput
                style={styles.input}
                placeholder="Ex: Próxima viagem"
                placeholderTextColor={colors.textMuted}
                value={name}
                onChangeText={setName}
              />

              <Text style={styles.inputLabel}>Categoria</Text>

              <View style={styles.categories}>
                {CATEGORIES.map((category) => {
                  const selected =
                    selectedCategory === category.label;

                  return (
                    <Pressable
                      key={category.label}
                      style={[
                        styles.category,
                        selected && styles.categorySelected,
                      ]}
                      onPress={() =>
                        setSelectedCategory(category.label)
                      }
                    >
                      <Text style={styles.categoryIcon}>
                        {category.icon}
                      </Text>

                      <Text
                        style={[
                          styles.categoryText,
                          selected && styles.categoryTextSelected,
                        ]}
                      >
                        {category.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {renderDateTimeFields()}

              {renderReminderControls()}

              <Pressable
                style={styles.button}
                onPress={salvarMomento}
              >
                <Text style={styles.buttonText}>
                  Salvar momento
                </Text>
              </Pressable>

              <Pressable
                style={styles.cancelButton}
                onPress={cancelarFormulario}
              >
                <Text style={styles.cancelText}>Cancelar</Text>
              </Pressable>
            </ScrollView>
          </View>

          {pickerType !== null && !editingId && (
            <View style={styles.createPickerOverlay}>
              {renderPickerContent()}
            </View>
          )}
        </View>
      </Modal>

      <Modal
        visible={pickerType !== null && Boolean(editingId)}
        transparent
        animationType="slide"
        onRequestClose={cancelarSeletor}
      >
        <View style={styles.pickerOverlay}>
          {renderPickerContent()}
        </View>
      </Modal>
    </View>
  );
}

function createStyles(
  colors: ReturnType<typeof useAppTheme>['colors'],
  theme: 'dark' | 'light'
) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      paddingHorizontal: 24,
      paddingTop: 65,
      paddingBottom: 40,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    logo: {
      color: colors.text,
      fontSize: 27,
      fontWeight: '800',
      letterSpacing: -1,
    },
    subtitle: {
      color: colors.textSecondary,
      fontSize: 12,
      marginTop: 4,
    },
    profile: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: colors.surfaceAlt,
      justifyContent: 'center',
      alignItems: 'center',
    },
    profileText: {
      color: colors.accent,
      fontWeight: '700',
      fontSize: 16,
    },
    intro: {
      marginTop: 55,
      marginBottom: 28,
    },
    label: {
      color: colors.accentStrong,
      fontSize: 10,
      fontWeight: '800',
      letterSpacing: 2,
      marginBottom: 15,
    },
    title: {
      color: colors.text,
      fontSize: 36,
      fontWeight: '800',
      lineHeight: 43,
      letterSpacing: -1.2,
    },
    description: {
      color: colors.textSecondary,
      fontSize: 14,
      lineHeight: 22,
      marginTop: 13,
      maxWidth: 290,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 24,
      padding: 22,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 18,
    },
    cardTop: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    cardLabel: {
      color: colors.textSecondary,
      fontSize: 10,
      fontWeight: '700',
      letterSpacing: 1.3,
    },
    cardActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 25,
    },
    editText: {
      color: colors.accent,
      fontSize: 11,
      fontWeight: '700',
    },
    star: {
      color: colors.accent,
      fontSize: 23,
    },
    emptyIcon: {
      width: 75,
      height: 75,
      borderRadius: 25,
      backgroundColor: colors.surfaceSelected,
      justifyContent: 'center',
      alignItems: 'center',
      marginTop: 32,
      alignSelf: 'center',
    },
    emptyIconText: {
      fontSize: 34,
    },
    cardTitle: {
      color: colors.text,
      fontSize: 19,
      fontWeight: '700',
      marginTop: 22,
      textAlign: 'center',
    },
    cardDescription: {
      color: colors.textSecondary,
      fontSize: 13,
      lineHeight: 20,
      textAlign: 'center',
      marginTop: 10,
      marginBottom: 8,
    },
    momentsList: {
      marginBottom: 4,
    },
    momentTitle: {
      color: colors.text,
      fontSize: 23,
      fontWeight: '800',
      marginTop: 25,
    },
    momentDate: {
      color: colors.textSecondary,
      fontSize: 12,
      marginTop: 7,
    },
    categoryBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      backgroundColor: colors.surfaceAlt,
      borderRadius: 20,
      paddingHorizontal: 11,
      paddingVertical: 6,
      marginTop: 13,
    },
    categoryBadgeIcon: {
      fontSize: 12,
      marginRight: 6,
    },
    categoryBadgeText: {
      color: colors.accent,
      fontSize: 11,
      fontWeight: '700',
    },
    countdown: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: 28,
    },
    timeUnit: {
      backgroundColor: colors.surfaceAlt,
      borderRadius: 14,
      paddingVertical: 14,
      flex: 1,
      alignItems: 'center',
      marginHorizontal: 3,
    },
    timeNumber: {
      color: colors.accent,
      fontSize: 22,
      fontWeight: '800',
    },
    timeLabel: {
      color: colors.textSecondary,
      fontSize: 9,
      fontWeight: '700',
      marginTop: 5,
    },
    finished: {
      color: colors.accent,
      fontSize: 17,
      fontWeight: '700',
      marginTop: 25,
    },
    removeText: {
      color: '#E59A9A',
      fontSize: 11,
    },
    form: {
      backgroundColor: colors.surface,
      borderRadius: 24,
      padding: 22,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 18,
    },
    formTitle: {
      color: colors.text,
      fontSize: 21,
      fontWeight: '800',
      marginBottom: 22,
    },
    inputLabel: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: '700',
      marginBottom: 8,
      marginTop: 12,
    },
    input: {
      backgroundColor: colors.input,
      color: colors.inputText,
      padding: 15,
      borderRadius: 12,
      fontSize: 14,
    },
    pickerContainer: {
      backgroundColor: colors.surfaceAlt,
      borderRadius: 12,
      overflow: 'hidden',
      alignItems: 'center',
      paddingVertical: 5,
    },
    button: {
      backgroundColor: colors.accentStrong,
      paddingVertical: 17,
      borderRadius: 14,
      alignItems: 'center',
      marginTop: 18,
      marginBottom: 18,
    },
    buttonText: {
      color: theme === 'dark' ? '#171329' : '#FFFFFF',
      fontSize: 14,
      fontWeight: '800',
    },
    cancelButton: {
      alignItems: 'center',
      padding: 10,
    },
    cancelText: {
      color: colors.textSecondary,
      fontSize: 13,
    },
    section: {
      marginTop: 25,
    },
    sectionTitle: {
      color: colors.text,
      fontSize: 17,
      fontWeight: '700',
      marginBottom: 18,
    },
    categories: {
      flexDirection: 'row',
      justifyContent: 'space-between',
    },
    category: {
      width: '23%',
      backgroundColor: colors.surfaceAlt,
      borderRadius: 16,
      paddingVertical: 14,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: 'transparent',
    },
    categorySelected: {
      borderColor: colors.accentStrong,
      backgroundColor: colors.surfaceSelected,
    },
    categoryIcon: {
      fontSize: 20,
    },
    categoryText: {
      color: colors.textSecondary,
      fontSize: 10,
      marginTop: 8,
    },
    categoryTextSelected: {
      color: colors.accent,
      fontWeight: '800',
    },
    filterList: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingBottom: 4,
      paddingRight: 8,
    },
    filterChip: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 14,
      paddingVertical: 10,
      marginRight: 8,
    },
    filterChipSelected: {
      backgroundColor: colors.surfaceSelected,
      borderColor: colors.accentStrong,
    },
    filterIcon: {
      fontSize: 12,
      marginRight: 6,
    },
    filterText: {
      color: colors.textSecondary,
      fontSize: 11,
      fontWeight: '600',
    },
    filterTextSelected: {
      color: colors.accent,
      fontWeight: '800',
    },
    footer: {
      color: colors.textMuted,
      fontSize: 9,
      fontWeight: '700',
      letterSpacing: 1.5,
      textAlign: 'center',
      marginTop: 45,
    },
    inlineEditForm: {
      marginTop: 25,
      paddingTop: 20,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    dateTimeField: {
      backgroundColor: colors.surfaceAlt,
      borderRadius: 12,
      padding: 15,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    dateTimeText: {
      color: colors.text,
      fontSize: 14,
    },
    dateTimeIcon: {
      color: colors.accent,
      fontSize: 20,
    },
    pickerOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.65)',
      justifyContent: 'flex-end',
    },
    pickerModal: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: 22,
      paddingBottom: 35,
      borderWidth: 1,
      borderColor: colors.border,
    },
    pickerModalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 15,
    },
    pickerModalTitle: {
      color: colors.text,
      fontSize: 18,
      fontWeight: '700',
    },
    pickerClose: {
      color: colors.textSecondary,
      fontSize: 20,
      padding: 5,
    },
    pickerModalActions: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      alignItems: 'center',
      gap: 20,
      marginTop: 15,
    },
    pickerCancelButton: {
      padding: 12,
    },
    pickerCancelText: {
      color: colors.textSecondary,
      fontSize: 14,
    },
    pickerConfirmButton: {
      backgroundColor: colors.accentStrong,
      borderRadius: 12,
      paddingHorizontal: 20,
      paddingVertical: 12,
    },
    pickerConfirmText: {
      color: theme === 'dark' ? '#171329' : '#FFFFFF',
      fontSize: 14,
      fontWeight: '800',
    },
    createModalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.75)',
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingVertical: 35,
    },
    createModalContent: {
      width: '100%',
      maxHeight: '90%',
      backgroundColor: colors.surface,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    createModalScroll: {
      padding: 22,
      paddingBottom: 15,
    },
    createModalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    createPickerOverlay: {
      ...StyleSheet.absoluteFill,
      backgroundColor: 'rgba(0,0,0,0.75)',
      justifyContent: 'flex-end',
      zIndex: 10,
      elevation: 10,
    },
  });
}

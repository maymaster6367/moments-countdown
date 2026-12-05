
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SymbolView } from 'expo-symbols';

import { ThemedText } from '@/components/themed-text';
import { useAppTheme, ThemeMode } from '../constants/theme-context';

import { supabase } from '../lib/supabase';

const STORAGE_KEY = '@moments:events';
const LOCAL_OWNER_KEY = '@moments:local-owner';
const NOTIFICATION_TAG = 'moments';

export default function TabTwoScreen() {
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [email, setEmail] = useState('Carregando...');

  const { theme, colors, setTheme } = useAppTheme();

  const styles = createStyles(colors);

  useEffect(() => {
    let mounted = true;

    async function carregarEmail() {
      const { data, error } = await supabase.auth.getUser();

      if (!mounted) return;

      if (error || !data.user?.email) {
        setEmail('E-mail indisponível');
        return;
      }

      setEmail(data.user.email);
    }

    carregarEmail();

    return () => {
      mounted = false;
    };
  }, []);

  async function sairDaConta() {
    setLoading(true);

    const { error } = await supabase.auth.signOut();

    setLoading(false);

    if (error) {
      Alert.alert('Erro', 'Não foi possível sair da conta.');
    }
  }

  function confirmarSaida() {
    Alert.alert(
      'Sair da conta',
      'Tem certeza de que deseja encerrar sua sessão?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sair',
          style: 'destructive',
          onPress: sairDaConta,
        },
      ]
    );
  }

  async function excluirConta() {
  setDeleting(true);

  try {
    const { error } = await supabase.functions.invoke('swift-worker');

if (error) {
  throw error;
}

// Cancelar notificações do Moments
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

// Limpar dados locais da conta
await AsyncStorage.multiRemove([
  STORAGE_KEY,
  LOCAL_OWNER_KEY,
]);

    const { error: signOutError } = await supabase.auth.signOut({
      scope: 'local',
    });

    if (signOutError) {
      throw signOutError;
    }
  } catch (error: any) {
  console.error('Erro ao excluir conta:', error);

  if (error.context) {
    console.error('STATUS HTTP:', error.context.status);
    console.error(
      'RESPOSTA DO SUPABASE:',
      await error.context.clone().text()
    );
  }

  setDeleting(false);

    Alert.alert(
      'Erro',
      'Não foi possível excluir sua conta. Tente novamente.'
    );
  }
}

function confirmarExclusao() {
  Alert.alert(
    'Excluir conta permanentemente?',
    'Essa ação é irreversível. Sua conta e seus momentos salvos na nuvem serão excluídos.',
    [
      {
        text: 'Cancelar',
        style: 'cancel',
      },
      {
        text: 'Excluir conta',
        style: 'destructive',
        onPress: excluirConta,
      },
    ]
  );
}

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
    >
      <View style={styles.header}>
        <View style={styles.headerText}>
          <ThemedText style={styles.title}>Conta</ThemedText>
          <ThemedText style={styles.subtitle}>
            SEU ESPAÇO NO MOMENTS
          </ThemedText>
        </View>

        <View style={styles.headerIcon}>
          <SymbolView
            name="person.crop.circle"
            tintColor={colors.accent}
            size={27}
          />
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.accountIcon}>
          <SymbolView
            name="person.fill"
            tintColor={colors.accent}
            size={21}
          />
        </View>

        <View style={styles.cardText}>
          <ThemedText style={styles.cardTitle}>
            Minha conta
          </ThemedText>
          <ThemedText style={styles.cardDescription}>
            Sessão conectada
          </ThemedText>
          <ThemedText style={styles.emailText}>
            {email}
          </ThemedText>
        </View>

        <View style={styles.status}>
          <View style={styles.statusDot} />
          <ThemedText style={styles.statusText}>
            Ativa
          </ThemedText>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.infoRow}>
          <SymbolView
            name="lock.shield"
            tintColor={colors.accent}
            size={21}
          />
          <ThemedText style={styles.cardTitle}>
            Privacidade e segurança
          </ThemedText>
        </View>

        <ThemedText style={styles.cardDescription}>
          Seus momentos são privados e vinculados à sua conta.
        </ThemedText>

        <View style={styles.separator} />

        <View style={styles.infoRow}>
          <SymbolView
            name="cloud"
            tintColor={colors.accent}
            size={21}
          />
          <ThemedText style={styles.cardTitle}>
            Sincronização
          </ThemedText>
        </View>

        <ThemedText style={styles.cardDescription}>
          Seus dados ficam salvos na nuvem.
        </ThemedText>
      </View>

      <View style={styles.card}>
        <View style={styles.infoRow}>
          <SymbolView
            name="paintbrush"
            tintColor={colors.accent}
            size={21}
          />
          <ThemedText style={styles.cardTitle}>
            Aparência
          </ThemedText>
        </View>

        <ThemedText style={styles.cardDescription}>
          Escolha o tema do seu Moments.
        </ThemedText>

        <View style={styles.themeOptions}>
          <Pressable
            onPress={() => setTheme('dark')}
            style={[
              styles.themeButton,
              theme === 'dark' && styles.themeButtonSelected,
            ]}
          >
            <SymbolView
              name="moon.fill"
              tintColor={theme === 'dark' ? colors.accent : colors.textSecondary}
              size={19}
            />
            <ThemedText style={styles.themeButtonText}>
              Escuro
            </ThemedText>
            {theme === 'dark' && (
              <SymbolView
                name="checkmark.circle.fill"
                tintColor={colors.accent}
                size={17}
              />
            )}
          </Pressable>

          <Pressable
            onPress={() => setTheme('light')}
            style={[
              styles.themeButton,
              theme === 'light' && styles.themeButtonSelected,
            ]}
          >
            <SymbolView
              name="sun.max.fill"
              tintColor={theme === 'light' ? colors.accent : colors.textSecondary}
              size={19}
            />
            <ThemedText style={styles.themeButtonText}>
              Claro
            </ThemedText>
            {theme === 'light' && (
              <SymbolView
                name="checkmark.circle.fill"
                tintColor={colors.accent}
                size={17}
              />
            )}
          </Pressable>
        </View>
      </View>

      <Pressable
        onPress={confirmarSaida}
        disabled={loading}
        style={({ pressed }) => [
          styles.logoutButton,
          { opacity: pressed || loading ? 0.6 : 1 },
        ]}
      >
        <SymbolView
          name="rectangle.portrait.and.arrow.right"
          tintColor="#FF8A8A"
          size={20}
        />

        <ThemedText style={styles.logoutText}>
          {loading ? 'Saindo...' : 'Sair da conta'}
        </ThemedText>

        <View style={styles.logoutSpacer} />

        <SymbolView
          name="chevron.right"
          tintColor="#FF8A8A"
          size={15}
        />
      </Pressable>

      <Pressable
  onPress={confirmarExclusao}
  disabled={deleting}
  style={({ pressed }) => [
    styles.deleteButton,
    { opacity: pressed || deleting ? 0.6 : 1 },
  ]}
>
  <SymbolView
    name="trash"
    tintColor="#FF6B6B"
    size={20}
  />

  <ThemedText style={styles.deleteText}>
    {deleting ? 'Excluindo conta...' : 'Excluir minha conta'}
  </ThemedText>

  <View style={styles.logoutSpacer} />

  <SymbolView
    name="chevron.right"
    tintColor="#FF6B6B"
    size={15}
  />
</Pressable>

      <ThemedText style={styles.footer}>
        MOMENTS · O tempo até o que importa.
      </ThemedText>
    </ScrollView>
  );
}

function createStyles(colors: ReturnType<typeof useAppTheme>['colors']) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      flexGrow: 1,
      padding: 24,
      paddingTop: 35,
      gap: 18,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: 12,
      marginBottom: 12,
    },
    headerText: {
      flex: 1,
      flexShrink: 1,
    },
    title: {
      color: colors.text,
      fontSize: 29,
      fontWeight: '700',
      lineHeight: 38,
      flexShrink: 1,
    },
    subtitle: {
      color: colors.textSecondary,
      fontSize: 10,
      letterSpacing: 2,
      marginTop: 7,
    },
    headerIcon: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 20,
      gap: 13,
    },
    accountIcon: {
      width: 46,
      height: 46,
      borderRadius: 23,
      backgroundColor: colors.accentSurface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cardText: {
      flex: 1,
      gap: 4,
      minWidth: 0,
    },
    cardTitle: {
      color: colors.text,
      fontSize: 15,
      fontWeight: '600',
      flexShrink: 1,
    },
    cardDescription: {
      color: colors.textSecondary,
      fontSize: 12,
      lineHeight: 19,
    },
    emailText: {
      color: colors.accent,
      fontSize: 12,
      marginTop: 3,
      flexShrink: 1,
    },
    status: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: '#20382F',
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 20,
    },
    statusDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: '#6ED6A0',
    },
    statusText: {
      color: '#8BE0B1',
      fontSize: 11,
      fontWeight: '600',
    },
    infoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
    },
    separator: {
      height: 1,
      backgroundColor: colors.separator,
      marginVertical: 3,
    },
    themeOptions: {
      gap: 10,
      marginTop: 4,
    },
    themeButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 15,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceAlt,
    },
    themeButtonSelected: {
      borderColor: colors.accentBorder,
      backgroundColor: colors.accentSurface,
    },
    themeButtonText: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '600',
      flex: 1,
    },
    logoutButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      borderWidth: 1,
      borderColor: '#A45B6B',
      borderRadius: 18,
      padding: 19,
      marginTop: 2,
    },
    deleteButton: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 12,
  borderWidth: 1,
  borderColor: '#A45B6B',
  borderRadius: 18,
  padding: 19,
  marginTop: 2,
},
deleteText: {
  color: '#FF6B6B',
  fontSize: 14,
  fontWeight: '600',
},
    logoutText: {
      color: '#FF8A8A',
      fontSize: 14,
      fontWeight: '600',
    },
    logoutSpacer: {
      flex: 1,
    },
    footer: {
      color: colors.textMuted,
      fontSize: 10,
      textAlign: 'center',
      marginTop: 'auto',
      paddingTop: 25,
      paddingBottom: 15,
    },
  });
}

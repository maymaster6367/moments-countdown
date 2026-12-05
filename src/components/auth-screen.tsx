
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { supabase } from '../lib/supabase';

type AuthScreenProps = {
  recoveryMode?: boolean;
};

export default function AuthScreen({
  recoveryMode = false,
}: AuthScreenProps) {
  const [isLogin, setIsLogin] = useState(true);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  async function handleAuth() {
    if (recoveryMode) {
      if (newPassword.length < 6) {
        Alert.alert(
          'Atenção',
          'A nova senha precisa ter pelo menos 6 caracteres.'
        );
        return;
      }

      if (newPassword !== confirmNewPassword) {
        Alert.alert('Atenção', 'As senhas não são iguais.');
        return;
      }

      setLoading(true);

      try {
        const { error } = await supabase.auth.updateUser({
          password: newPassword,
        });

        if (error) throw error;

        Alert.alert(
          'Senha atualizada',
          'Sua senha foi alterada com sucesso.'
        );
      } catch (error: any) {
        Alert.alert('Não foi possível atualizar a senha', error.message);
      } finally {
        setLoading(false);
      }

      return;
    }

    if (!email.trim() || !password.trim()) {
      Alert.alert('Atenção', 'Preencha seu e-mail e sua senha.');
      return;
    }

    if (password.length < 6) {
      Alert.alert('Atenção', 'A senha precisa ter pelo menos 6 caracteres.');
      return;
    }

    setLoading(true);
    setMessage('');

    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
        });

        if (error) throw error;

        if (!data.session) {
          setMessage(
            'Conta criada! Confira seu e-mail para confirmar o cadastro antes de entrar.'
          );
        }
      }
    } catch (error: any) {
      Alert.alert('Não foi possível continuar', error.message);
    } finally {
      setLoading(false);
    }
  }

  const title = recoveryMode
    ? 'Nova senha.'
    : isLogin
      ? 'Bem-vindo de volta.'
      : 'Crie sua conta.';

  const description = recoveryMode
    ? 'Escolha uma nova senha para acessar seus momentos.'
    : isLogin
      ? 'Entre para continuar acompanhando seus momentos.'
      : 'Guarde seus momentos e acompanhe o tempo até eles.';

  const buttonText = recoveryMode
    ? 'Atualizar senha'
    : isLogin
      ? 'Entrar'
      : 'Criar conta';

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={styles.keyboard}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.content}>
          <View style={styles.logoContainer}>
            <Text style={styles.logo}>moments.</Text>
            <Text style={styles.subtitle}>
              O tempo até o que importa.
            </Text>
          </View>

          <View style={styles.form}>
            <Text style={styles.heading}>{title}</Text>

            <Text style={styles.description}>{description}</Text>

            {!recoveryMode && (
              <View style={styles.field}>
                <Text style={styles.label}>E-MAIL</Text>
                <TextInput
                  style={styles.input}
                  placeholder="seu@email.com"
                  placeholderTextColor="#68738B"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
            )}

            {recoveryMode ? (
              <>
                <View style={styles.field}>
                  <Text style={styles.label}>NOVA SENHA</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Mínimo de 6 caracteres"
                    placeholderTextColor="#68738B"
                    value={newPassword}
                    onChangeText={setNewPassword}
                    secureTextEntry
                    autoCapitalize="none"
                  />
                </View>

                <View style={styles.field}>
                  <Text style={styles.label}>CONFIRMAR NOVA SENHA</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Digite a senha novamente"
                    placeholderTextColor="#68738B"
                    value={confirmNewPassword}
                    onChangeText={setConfirmNewPassword}
                    secureTextEntry
                    autoCapitalize="none"
                  />
                </View>
              </>
            ) : (
              <View style={styles.field}>
                <Text style={styles.label}>SENHA</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Mínimo de 6 caracteres"
                  placeholderTextColor="#68738B"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  autoCapitalize="none"
                />
              </View>
            )}

            {message ? (
              <Text style={styles.message}>{message}</Text>
            ) : null}

            <Pressable
              style={({ pressed }) => [
                styles.button,
                pressed && styles.buttonPressed,
                loading && styles.buttonDisabled,
              ]}
              onPress={handleAuth}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#0D1220" />
              ) : (
                <Text style={styles.buttonText}>{buttonText}</Text>
              )}
            </Pressable>

            {!recoveryMode && (
              <Pressable
                style={styles.switchButton}
                onPress={() => {
                  setIsLogin(!isLogin);
                  setMessage('');
                }}
              >
                <Text style={styles.switchText}>
                  {isLogin
                    ? 'Não tem uma conta? '
                    : 'Já tem uma conta? '}

                  <Text style={styles.switchHighlight}>
                    {isLogin ? 'Cadastre-se' : 'Entrar'}
                  </Text>
                </Text>
              </Pressable>
            )}
          </View>

          <Text style={styles.footer}>
            FEITO PARA OS MOMENTOS QUE IMPORTAM.
          </Text>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0D1220',
  },
  keyboard: {
    flex: 1,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 64,
  },
  logo: {
    color: '#FFFFFF',
    fontSize: 38,
    fontWeight: '700',
    letterSpacing: -1.5,
  },
  subtitle: {
    color: '#8993A8',
    fontSize: 14,
    marginTop: 8,
  },
  form: {
    width: '100%',
  },
  heading: {
    color: '#FFFFFF',
    fontSize: 27,
    fontWeight: '700',
    letterSpacing: -0.7,
  },
  description: {
    color: '#8993A8',
    fontSize: 14,
    lineHeight: 21,
    marginTop: 10,
    marginBottom: 32,
  },
  field: {
    marginBottom: 20,
  },
  label: {
    color: '#AAB3C5',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    marginBottom: 10,
  },
  input: {
    height: 56,
    borderRadius: 14,
    backgroundColor: '#1B2234',
    borderWidth: 1,
    borderColor: '#303950',
    paddingHorizontal: 17,
    color: '#FFFFFF',
    fontSize: 15,
  },
  button: {
    height: 56,
    backgroundColor: '#A78BFA',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  buttonPressed: {
    opacity: 0.85,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#0D1220',
    fontSize: 16,
    fontWeight: '700',
  },
  switchButton: {
    alignItems: 'center',
    marginTop: 25,
  },
  switchText: {
    color: '#8993A8',
    fontSize: 14,
  },
  switchHighlight: {
    color: '#B9A5FF',
    fontWeight: '700',
  },
  message: {
    color: '#B9A5FF',
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 12,
  },
  footer: {
    position: 'absolute',
    bottom: 25,
    alignSelf: 'center',
    color: '#58637A',
    fontSize: 9,
    letterSpacing: 1.5,
  },
});

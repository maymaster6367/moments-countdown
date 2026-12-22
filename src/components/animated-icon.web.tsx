
import { useEffect } from 'react';
import * as SplashScreen from 'expo-splash-screen';

export function AnimatedSplashOverlay() {
  useEffect(() => {
    SplashScreen.hideAsync().catch((error) => {
      console.warn('Não foi possível ocultar a splash screen:', error);
    });
  }, []);

  return null;
}

export function AnimatedIcon() {
  return null;
}

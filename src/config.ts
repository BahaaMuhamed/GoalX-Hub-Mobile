import Constants from 'expo-constants';
import { Platform } from 'react-native';

const API_PORT = 8080;
const PRODUCTION_API_BASE_URL = 'https://api.goalxhub.com/api/v1';

type AppExtra = {
  apiTarget?: 'local' | 'production';
  apiBaseUrl?: string | null;
};

function extraConfig(): AppExtra {
  return (Constants.expoConfig?.extra ?? {}) as AppExtra;
}

function usesProductionApi(): boolean {
  const envTarget = process.env.EXPO_PUBLIC_API_TARGET?.trim();
  if (envTarget === 'production' || envTarget === 'local') {
    return envTarget === 'production';
  }
  return extraConfig().apiTarget === 'production';
}

/**
 * Backend base URL.
 * The development branch talks to the local Spring Boot API on port 8080.
 * The main branch talks to the production API.
 * Override with EXPO_PUBLIC_API_BASE_URL when a phone cannot see the dev machine.
 */
export function apiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
  if (configured) {
    return configured.replace(/\/$/, '');
  }

  if (usesProductionApi()) {
    const extraUrl = extraConfig().apiBaseUrl?.trim();
    return (extraUrl || PRODUCTION_API_BASE_URL).replace(/\/$/, '');
  }

  const hostUri = Constants.expoConfig?.hostUri;
  const host = hostUri?.split(':')[0];
  if (host && host !== 'localhost' && host !== '127.0.0.1') {
    return `http://${host}:${API_PORT}/api/v1`;
  }

  const fallback = Platform.OS === 'android' ? '10.0.2.2' : 'localhost';
  return `http://${fallback}:${API_PORT}/api/v1`;
}

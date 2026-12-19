// Guarda el pase de sesión del comprador (30 días) en el llavero del móvil.
// En la vista web de prueba no hay llavero: se usa localStorage.
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const CLAVE = 'mia_comprador';
const web = Platform.OS === 'web';

export async function leer() {
  if (web) return globalThis.localStorage?.getItem(CLAVE) || null;
  return SecureStore.getItemAsync(CLAVE);
}
export async function guardar(token) {
  if (web) { globalThis.localStorage?.setItem(CLAVE, token); return; }
  await SecureStore.setItemAsync(CLAVE, token);
}
export async function borrar() {
  if (web) { globalThis.localStorage?.removeItem(CLAVE); return; }
  await SecureStore.deleteItemAsync(CLAVE);
}

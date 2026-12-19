// App «Busco casa» de Mobia (iOS y Android, con Expo).
// Usa la misma puerta pública que la web (/api/compradores/*); no guarda nada más que el pase de sesión.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { api } from './src/api';
import * as sesion from './src/sesion';
import { TELEFONO } from './src/config';
import Entrar from './src/Entrar';
import Perfil from './src/Perfil';
import Pisos from './src/Pisos';
import { Aviso, C, e } from './src/ui';

function Cabecera() {
  return (
    <View style={{ backgroundColor: C.carbon, paddingHorizontal: 16, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <View>
        <Image source={require('./assets/mobia-logo-blanco.png')} style={{ width: 110, height: 28 }} resizeMode="contain" accessibilityLabel="Mobia" />
      </View>
      <Pressable onPress={() => Linking.openURL('tel:' + TELEFONO)} accessibilityRole="link"><Text style={{ color: C.blanco, fontWeight: '600' }}>960 660 660</Text></Pressable>
    </View>
  );
}

export default function App() {
  const [comprador, setComprador] = useState(undefined); // undefined = comprobando, null = sin sesión
  const [pestana, setPestana] = useState('pisos');
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    sesion.leer().then((t) => (t ? api('yo').then((j) => setComprador(j.comprador)) : setComprador(null))).catch(() => setComprador(null));
  }, []);

  const salir = useCallback(async (mensaje) => {
    try { await api('salir', 'POST', {}); } catch (_) { /* sin red: se borra igual */ }
    await sesion.borrar();
    setComprador(null); setPestana('pisos'); setAviso(typeof mensaje === 'string' ? mensaje : '');
  }, []);
  const caducada = useCallback(() => { setComprador(null); setAviso('Tu sesión ha caducado. Entra otra vez.'); }, []);

  let cuerpo;
  if (comprador === undefined) cuerpo = <ActivityIndicator style={{ marginTop: 60 }} color={C.carbon} />;
  else if (!comprador) {
    cuerpo = (
      <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
        <Text style={e.sub}>Busco casa · València</Text>
        <Text style={[e.titulo, { fontSize: 28, lineHeight: 34 }]}>Dinos qué casa buscas y te enseñamos las que tenemos para ti.</Text>
        <Text style={[e.texto, { marginBottom: 18 }]}>Crea tu cuenta gratis, cuéntanos zona, precio y tamaño, y te enseñamos las viviendas de nuestra cartera que encajen contigo.</Text>
        <Aviso texto={aviso} bien />
        <View style={e.tarjeta}>
          <Entrar alEntrar={(c, nuevo) => { setAviso(''); setComprador(c); setPestana(nuevo ? 'perfil' : 'pisos'); }} />
        </View>
      </ScrollView>
    );
  } else {
    cuerpo = (
      <View style={{ flex: 1 }}>
        <View style={{ flex: 1 }}>
          {pestana === 'pisos'
            ? <Pisos alCaducar={caducada} cabecera={<Text style={[e.titulo, { marginBottom: 12 }]}>Hola, {comprador.nombre.split(' ')[0]}</Text>} />
            : <Perfil comprador={comprador} alGuardar={(c) => { setComprador(c); setPestana('pisos'); }} alSalir={salir} />}
        </View>
        <View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: '#d6e2ea', backgroundColor: C.blanco }}>
          {[['pisos', 'Pisos para ti'], ['perfil', 'Lo que buscas']].map(([k, t]) => (
            <Pressable key={k} onPress={() => setPestana(k)} accessibilityRole="tab" accessibilityState={{ selected: pestana === k }} style={{ flex: 1, paddingVertical: 14, alignItems: 'center' }}>
              <Text style={{ color: pestana === k ? C.carbon : C.tenue, fontWeight: pestana === k ? '700' : '500' }}>{t}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.carbon }} edges={['top']}>
        <StatusBar style="light" />
        <Cabecera />
        <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.fondo }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {cuerpo}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

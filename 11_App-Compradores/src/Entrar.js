// Crear cuenta o entrar. Mismos campos y consentimiento que la web.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { api } from './api';
import { Aviso, Boton, C, Campo, Casilla, e } from './ui';

const PRIVACIDAD = 'Responsable: GARPE GESTIÓN S.L.U. (Mobia), Gran Vía Marqués del Turia 46, 46005 València. Para qué: gestionar tu cuenta, guardar lo que buscas y enseñarte viviendas de nuestra cartera que encajen; solo si lo marcas, avisarte cuando entre una nueva. Legitimación: tu consentimiento. Destinatarios: no se ceden a terceros. Derechos: acceso, rectificación, supresión y los demás que te reconoce la ley, escribiendo a info@casasdelmediterraneo.com. Puedes borrar tu cuenta tú mismo desde la app.';

export default function Entrar({ alEntrar }) {
  const [modo, setModo] = useState('alta');
  const [f, setF] = useState({ nombre: '', email: '', telefono: '', password: '', acepta: false, avisos: false });
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const [verPriv, setVerPriv] = useState(false);
  const pon = (k) => (v) => setF((x) => ({ ...x, [k]: v }));

  async function enviar() {
    setError(''); setCargando(true);
    try {
      const j = modo === 'alta'
        ? await api('alta', 'POST', { ...f, email: f.email.trim() })
        : await api('entrar', 'POST', { email: f.email.trim(), password: f.password });
      alEntrar(j.comprador, modo === 'alta');
    } catch (err) { setError(err.message); } finally { setCargando(false); }
  }

  return (
    <View>
      <View style={{ flexDirection: 'row', marginBottom: 16, borderBottomWidth: 1, borderColor: '#d6e2ea' }}>
        {[['alta', 'Crear cuenta'], ['entrar', 'Ya tengo cuenta']].map(([k, t]) => (
          <Pressable key={k} onPress={() => { setModo(k); setError(''); }} style={{ paddingVertical: 10, marginRight: 22, borderBottomWidth: 2, borderColor: modo === k ? C.carbon : 'transparent' }}>
            <Text style={{ color: modo === k ? C.carbon : C.ocre, fontWeight: '600' }}>{t}</Text>
          </Pressable>
        ))}
      </View>
      {modo === 'alta' && <Campo etiqueta="Nombre" value={f.nombre} onChangeText={pon('nombre')} placeholder="Tu nombre" autoComplete="name" />}
      <Campo etiqueta="Email" value={f.email} onChangeText={pon('email')} placeholder="tu@email.com" autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      {modo === 'alta' && <Campo etiqueta="Teléfono (opcional)" value={f.telefono} onChangeText={pon('telefono')} placeholder="+34 6…" keyboardType="phone-pad" autoComplete="tel" />}
      <Campo etiqueta="Contraseña" value={f.password} onChangeText={pon('password')} placeholder={modo === 'alta' ? 'Al menos 8 caracteres' : ''} secureTextEntry autoComplete={modo === 'alta' ? 'new-password' : 'current-password'} />
      {modo === 'alta' && (
        <>
          <Casilla marcada={f.acepta} onCambio={pon('acepta')} texto="He leído y acepto la información sobre privacidad." />
          <Casilla marcada={f.avisos} onCambio={pon('avisos')} texto="Quiero que me avisen por email o teléfono cuando entre una vivienda que encaje (opcional)." />
        </>
      )}
      <Boton texto={modo === 'alta' ? 'Crear mi cuenta' : 'Entrar'} onPress={enviar} cargando={cargando} />
      <Aviso texto={error} />
      {modo === 'alta' && (
        <Pressable onPress={() => setVerPriv(!verPriv)} style={{ marginTop: 16 }}>
          <Text style={[e.tenue, { textDecorationLine: 'underline' }]}>Información sobre privacidad</Text>
          {verPriv && <Text style={[e.tenue, { marginTop: 8 }]}>{PRIVACIDAD}</Text>}
        </Pressable>
      )}
    </View>
  );
}

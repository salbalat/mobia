// «Lo que buscas»: el perfil de búsqueda, salir y borrar la cuenta.
import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { api } from './api';
import { Aviso, Boton, C, Campo, Casilla, Fichas, e } from './ui';

const sinAcentos = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Zonas libres: escribe una ciudad, barrio, pueblo o comarca; debajo salen ideas y coincidencias. */
function Zonas({ elegidas, onCambio, sugeridas, max }) {
  const [texto, setTexto] = useState('');
  const [encontradas, setEncontradas] = useState([]);
  useEffect(() => {
    const q = texto.trim();
    if (q.length < 2) { setEncontradas([]); return undefined; }
    const t = setTimeout(() => api('zonas?q=' + encodeURIComponent(q)).then((j) => setEncontradas(j.data)).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [texto]);
  const anadir = (z) => {
    z = String(z || '').trim();
    if (z.length >= 2 && elegidas.length < max && !elegidas.some((x) => sinAcentos(x) === sinAcentos(z))) onCambio([...elegidas, z]);
    setTexto('');
  };
  const ideas = encontradas.length ? encontradas.map((x) => ({ nombre: x.nombre, tipo: x.tipo })) : sugeridas.map((n) => ({ nombre: n }));
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={e.etiqueta}>Zonas (ninguna = cualquiera)</Text>
      <View style={e.fichas}>
        {elegidas.map((z) => (
          <Pressable key={z} onPress={() => onCambio(elegidas.filter((x) => x !== z))} accessibilityLabel={'Quitar ' + z} style={[e.ficha, e.fichaSi]}>
            <Text style={{ color: C.blanco }}>{z} ✕</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
        <TextInput value={texto} onChangeText={setTexto} onSubmitEditing={() => anadir(texto)} returnKeyType="done" maxLength={60}
          placeholder="Xàbia, Marina Alta, Madrid, Russafa…" placeholderTextColor={C.tenue} style={[e.input, { flex: 1 }]} />
        <Pressable onPress={() => anadir(texto)} style={[e.boton, { marginTop: 0, paddingHorizontal: 16 }]}><Text style={e.botonTxt}>Añadir</Text></Pressable>
      </View>
      <View style={[e.fichas, { gap: 6 }]}>
        {ideas.filter((x) => !elegidas.includes(x.nombre)).slice(0, 12).map((x) => (
          <Pressable key={x.nombre + (x.tipo || '')} onPress={() => anadir(x.nombre)} style={[e.ficha, { borderStyle: 'dashed', paddingVertical: 5 }]}>
            <Text style={{ color: C.carbon, fontSize: 13 }}>+ {x.nombre}{x.tipo ? <Text style={{ color: C.tenue }}> · {x.tipo}</Text> : null}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const num = (s) => { const n = Number(String(s).replace(/[^\d]/g, '')); return n > 0 ? n : null; };

export default function Perfil({ comprador, alGuardar, alSalir }) {
  const p = comprador.perfil || {};
  const [op, setOp] = useState(null);
  const [f, setF] = useState({
    operacion: p.operacion || 'Comprar', tipos: p.tipos || [], zonas: (p.zonas?.length ? p.zonas : p.barrios) || [],
    precio: p.precio_max ? String(p.precio_max) : '', m2: p.m2_min ? String(p.m2_min) : '', hab: p.hab_min ? String(p.hab_min) : '',
    notas: p.notas || '', avisos: !!comprador.avisos,
  });
  const [aviso, setAviso] = useState({ texto: '', bien: false });
  const [cargando, setCargando] = useState(false);
  const [clave, setClave] = useState('');
  const [borrando, setBorrando] = useState(false);
  const pon = (k) => (v) => setF((x) => ({ ...x, [k]: v }));

  useEffect(() => { api('opciones').then((j) => setOp(j.data)).catch((err) => setAviso({ texto: err.message })); }, []);

  async function guardar() {
    setCargando(true); setAviso({ texto: '' });
    try {
      const perfil = { operacion: f.operacion, tipos: f.tipos, zonas: f.zonas, precio_max: num(f.precio), m2_min: num(f.m2), hab_min: num(f.hab), notas: f.notas };
      const j = await api('yo', 'PUT', { perfil, avisos: f.avisos });
      setAviso({ texto: 'Guardado. Te enseñamos las viviendas que encajen.', bien: true });
      alGuardar(j.comprador);
    } catch (err) { setAviso({ texto: err.message }); } finally { setCargando(false); }
  }

  async function borrarCuenta() {
    const hacer = async () => {
      setBorrando(true);
      try { await api('yo', 'DELETE', { password: clave }); alSalir('Tu cuenta se ha borrado.'); }
      catch (err) { setAviso({ texto: err.message }); setBorrando(false); }
    };
    if (Platform.OS === 'web') return hacer();
    Alert.alert('Borrar cuenta', 'Se borran tu cuenta y lo que buscas. No se puede deshacer.', [
      { text: 'Cancelar', style: 'cancel' }, { text: 'Borrar', style: 'destructive', onPress: hacer },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
      <View style={e.tarjeta}>
        <Text style={e.sub}>Lo que buscas</Text>
        <Text style={e.etiqueta}>Quiero</Text>
        <Fichas opciones={op?.operaciones || ['Comprar', 'Alquilar']} elegidas={f.operacion} onCambio={pon('operacion')} unica />
        <Text style={e.etiqueta}>Tipo de vivienda</Text>
        <Fichas opciones={op?.tipos || []} elegidas={f.tipos} onCambio={pon('tipos')} />
        <Zonas elegidas={f.zonas} onCambio={pon('zonas')} sugeridas={op?.zonas_sugeridas || []} max={op?.max_zonas || 15} />
        <Campo etiqueta={f.operacion === 'Alquilar' ? 'Alquiler máximo al mes (€)' : 'Precio máximo (€)'} value={f.precio} onChangeText={pon('precio')} keyboardType="number-pad" placeholder="Sin límite" />
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}><Campo etiqueta="Desde m²" value={f.m2} onChangeText={pon('m2')} keyboardType="number-pad" /></View>
          <View style={{ flex: 1 }}><Campo etiqueta="Habitaciones" value={f.hab} onChangeText={pon('hab')} keyboardType="number-pad" /></View>
        </View>
        <Campo etiqueta="Algo más (opcional)" value={f.notas} onChangeText={pon('notas')} multiline maxLength={400} placeholder="Terraza, ascensor, cerca del metro…" style={[e.input, { minHeight: 70, textAlignVertical: 'top' }]} />
        <Casilla marcada={f.avisos} onCambio={pon('avisos')} texto="Quiero que me avisen cuando entre una vivienda que encaje." />
        <Boton texto="Guardar y ver pisos" onPress={guardar} cargando={cargando} />
        <Aviso texto={aviso.texto} bien={aviso.bien} />
      </View>
      <View style={e.tarjeta}>
        <Text style={e.sub}>Tu cuenta</Text>
        <Text style={[e.texto, { marginBottom: 10 }]}>{comprador.nombre} · {comprador.email}</Text>
        <Boton texto="Salir" secundario onPress={() => alSalir()} />
        <View style={{ height: 18 }} />
        <Campo etiqueta="Para borrar la cuenta, tu contraseña" value={clave} onChangeText={setClave} secureTextEntry />
        <Boton texto="Borrar mi cuenta" secundario onPress={borrarCuenta} cargando={borrando} desactivado={clave.length < 8} />
      </View>
    </ScrollView>
  );
}

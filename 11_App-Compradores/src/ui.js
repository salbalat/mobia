// Colores (los de Mobia) y piezas comunes, los mismos que la página web «Busco casa».
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

export const C = {
  arena: '#e7eff4', fondo: '#f5f8fa', carbon: '#1c2b36', tenue: '#6f8796',
  borde: '#c3d5df', ocre: '#0b78a8', error: '#9b2c1a', ok: '#2f5d3a', blanco: '#ffffff',
};

export function Boton({ texto, onPress, cargando, secundario, desactivado }) {
  const off = desactivado || cargando;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={off}
      style={({ pressed }) => [e.boton, secundario && e.botonSec, (pressed || off) && { opacity: 0.6 }]}>
      {cargando ? <ActivityIndicator color={secundario ? C.carbon : C.blanco} />
        : <Text style={[e.botonTxt, secundario && { color: C.carbon }]}>{texto}</Text>}
    </Pressable>
  );
}

export function Campo({ etiqueta, ...props }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Text style={e.etiqueta}>{etiqueta}</Text>
      <TextInput placeholderTextColor={C.tenue} style={e.input} {...props} />
    </View>
  );
}

export function Casilla({ marcada, onCambio, texto }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: marcada }} onPress={() => onCambio(!marcada)} style={e.casilla}>
      <View style={[e.cuadro, marcada && { backgroundColor: C.carbon }]}>{marcada && <Text style={{ color: C.blanco, fontSize: 13 }}>✓</Text>}</View>
      <Text style={{ flex: 1, color: C.carbon, lineHeight: 20 }}>{texto}</Text>
    </Pressable>
  );
}

export function Fichas({ opciones, elegidas, onCambio, unica }) {
  return (
    <View style={e.fichas}>
      {opciones.map((o) => {
        const si = unica ? elegidas === o : elegidas.includes(o);
        const cambiar = () => onCambio(unica ? o : (si ? elegidas.filter((x) => x !== o) : [...elegidas, o]));
        return (
          <Pressable key={o} onPress={cambiar} accessibilityState={{ selected: si }} style={[e.ficha, si && e.fichaSi]}>
            <Text style={{ color: si ? C.blanco : C.carbon }}>{o}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Aviso({ texto, bien }) {
  if (!texto) return null;
  return <Text style={[e.aviso, { color: bien ? C.ok : C.error }]}>{texto}</Text>;
}

export const e = StyleSheet.create({
  tarjeta: { backgroundColor: C.blanco, borderRadius: 6, padding: 18, marginBottom: 16, borderWidth: 1, borderColor: '#d6e2ea' },
  titulo: { fontSize: 22, color: C.carbon, fontWeight: '600', marginBottom: 6 },
  sub: { fontSize: 13, color: C.ocre, textTransform: 'uppercase', letterSpacing: 1.2, marginBottom: 10 },
  texto: { color: C.carbon, lineHeight: 21 },
  tenue: { color: C.tenue, fontSize: 13, lineHeight: 19 },
  etiqueta: { fontSize: 12, color: C.ocre, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 6, fontWeight: '600' },
  input: { borderWidth: 1, borderColor: C.borde, borderRadius: 4, paddingHorizontal: 12, paddingVertical: 11, fontSize: 16, color: C.carbon, backgroundColor: C.blanco },
  boton: { backgroundColor: C.carbon, borderRadius: 4, paddingVertical: 14, alignItems: 'center', marginTop: 6 },
  botonSec: { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.borde },
  botonTxt: { color: C.blanco, fontSize: 16, fontWeight: '600' },
  casilla: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', marginBottom: 12 },
  cuadro: { width: 22, height: 22, borderWidth: 1, borderColor: C.ocre, borderRadius: 3, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  fichas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  ficha: { borderWidth: 1, borderColor: C.borde, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: C.blanco },
  fichaSi: { backgroundColor: C.carbon, borderColor: C.carbon },
  aviso: { marginTop: 10, lineHeight: 20 },
});

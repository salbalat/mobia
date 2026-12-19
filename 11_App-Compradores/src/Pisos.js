// «Pisos para ti»: las viviendas de la cartera que encajan con lo que busca.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Image, RefreshControl, Text, View } from 'react-native';
import { api } from './api';
import { Aviso, Boton, C, e } from './ui';

const eur = (n) => Math.round(n).toLocaleString('es-ES') + ' €';

function Piso({ x, alPedir }) {
  const [estado, setEstado] = useState(x.me_interesa ? 'hecho' : '');
  const [error, setError] = useState('');
  async function pedir() {
    setEstado('cargando'); setError('');
    try { await api('interes', 'POST', { ref: x.ref }); setEstado('hecho'); alPedir?.(); }
    catch (err) { setEstado(''); setError(err.message); }
  }
  const datos = [x.m2 && x.m2 + ' m²', x.hab && x.hab + ' hab.', x.banos && x.banos + (x.banos === 1 ? ' baño' : ' baños'), x.barrio + (x.ciudad && x.ciudad !== 'València' ? ', ' + x.ciudad : '')].filter(Boolean).join(' · ');
  return (
    <View style={[e.tarjeta, { padding: 0, overflow: 'hidden' }]}>
      <View style={{ height: 150, backgroundColor: C.arena, justifyContent: 'flex-end' }}>
        {x.fotos[0] ? <Image source={{ uri: x.fotos[0] }} style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} resizeMode="cover" /> : null}
        <Text style={{ margin: 10, alignSelf: 'flex-start', backgroundColor: 'rgba(22,20,15,.75)', color: C.blanco, fontSize: 12, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 3 }}>{x.ref}</Text>
      </View>
      <View style={{ padding: 16 }}>
        <Text style={{ fontSize: 18, color: C.carbon, fontWeight: '600' }}>{x.titulo}</Text>
        <Text style={{ fontSize: 20, color: C.carbon, marginVertical: 4 }}>{eur(x.precio)}{x.operacion === 'Alquilar' ? ' /mes' : ''}</Text>
        <Text style={e.tenue}>{datos}</Text>
        <Text style={{ color: C.ok, fontSize: 13, marginTop: 6 }}>Encaja {x.puntos}%: {x.motivos.join(' · ')}</Text>
        {x.descripcion ? <Text style={[e.tenue, { marginTop: 6 }]}>{x.descripcion.slice(0, 220)}</Text> : null}
        <Boton texto={estado === 'hecho' ? 'Te llamaremos ✓' : 'Me interesa'} onPress={pedir} cargando={estado === 'cargando'} desactivado={estado === 'hecho'} />
        <Aviso texto={error} />
      </View>
    </View>
  );
}

export default function Pisos({ alCaducar, cabecera }) {
  const [res, setRes] = useState(null);
  const [error, setError] = useState('');
  const [refrescando, setRefrescando] = useState(false);

  const cargar = useCallback(async () => {
    setError('');
    try { setRes(await api('pisos')); }
    catch (err) { if (err.codigo === 401) alCaducar(); else setError(err.message); }
  }, [alCaducar]);
  useEffect(() => { cargar(); }, [cargar]);

  if (!res && !error) return <ActivityIndicator style={{ marginTop: 40 }} color={C.carbon} />;
  const data = res?.data || [];
  return (
    <FlatList
      data={data}
      keyExtractor={(x) => x.ref}
      renderItem={({ item }) => <Piso x={item} />}
      contentContainerStyle={{ padding: 16 }}
      refreshControl={<RefreshControl refreshing={refrescando} onRefresh={async () => { setRefrescando(true); await cargar(); setRefrescando(false); }} />}
      ListHeaderComponent={(
        <View>
          {cabecera}
          <Text style={e.sub}>Pisos para ti</Text>
          <Aviso texto={error} />
          {data.length > 0 && <Text style={[e.texto, { marginBottom: 14 }]}>{data.length} de {res.total_cartera} viviendas encajan con lo que buscas. Pulsa «Me interesa» y un asesor te llama.</Text>}
        </View>
      )}
      ListEmptyComponent={res ? <View style={e.tarjeta}><Text style={e.texto}>Ahora mismo no tenemos ninguna que encaje. Prueba a ampliar zonas o precio, o espera: te la enseñaremos aquí en cuanto entre.</Text></View> : null}
    />
  );
}

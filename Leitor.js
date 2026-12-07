import { useState, useRef } from "react";
import { View, Text, Button, StyleSheet } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useSQLiteContext } from "expo-sqlite";

export default function Leitor({ esperado, onVoltar }) {
  const db = useSQLiteContext();
  const [permissao, pedirPermissao] = useCameraPermissions();
  const [resultado, setResultado] = useState(null);
  const travado = useRef(false);

  if (!permissao) return <View />;

  if (!permissao.granted) {
    return (
      <View style={styles.centro}>
        <Text style={styles.texto}>
          Precisamos da câmera para ler o QR Code.
        </Text>
        <Button title="Permitir câmera" onPress={pedirPermissao} />
      </View>
    );
  }

  async function aoLer({ data }) {
    if (travado.current) return;
    travado.current = true;
    const codigo = data.trim();

    // Modo conferência: o QR precisa ser da pessoa esperada
    if (esperado) {
      setResultado(
        codigo === esperado.codigo
          ? { ok: true, texto: `Confere: crachá de ${esperado.nome}` }
          : {
              ok: false,
              texto: `BLOQUEADO: este QR não pertence a ${esperado.nome}`,
            },
      );
      return;
    }

    // Modo livre: descobre de quem é o crachá
    const pessoa = await db.getFirstAsync(
      "SELECT * FROM pessoas WHERE codigo = ?",
      [codigo],
    );
    setResultado(
      pessoa
        ? {
            ok: true,
            texto: `Crachá reconhecido: ${pessoa.nome}`,
            detalhe: pessoa.cargo,
          }
        : { ok: false, texto: "Crachá não cadastrado" },
    );
  }

  function lerOutro() {
    travado.current = false;
    setResultado(null);
  }

  return (
    <View style={styles.tela}>
      <CameraView
        style={styles.camera}
        barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
        onBarcodeScanned={resultado ? undefined : aoLer}
      />
      <View style={styles.rodape}>
        {resultado ? (
          <>
            <Text
              style={[styles.status, resultado.ok ? styles.ok : styles.erro]}
            >
              {resultado.ok ? "✔ " : "✖ "}
              {resultado.texto}
            </Text>
            {resultado.detalhe ? (
              <Text style={styles.texto}>{resultado.detalhe}</Text>
            ) : null}
            <Button title="Ler outro" onPress={lerOutro} />
          </>
        ) : (
          <Text style={styles.texto}>
            {esperado
              ? `Aponte para o crachá de ${esperado.nome}`
              : "Aponte a câmera para um crachá"}
          </Text>
        )}
        {onVoltar ? <Button title="Voltar" onPress={onVoltar} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  centro: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    padding: 24,
  },
  tela: { flex: 1, gap: 12 },
  camera: { flex: 1, borderRadius: 12, overflow: "hidden" },
  rodape: { gap: 8, paddingBottom: 12 },
  texto: { fontSize: 18, textAlign: "center" },
  status: { fontSize: 20, fontWeight: "bold", textAlign: "center" },
  ok: { color: "#2F9E41" },
  erro: { color: "#CD191E" },
});

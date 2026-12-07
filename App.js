import { useState, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  Button,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from "react-native";
import { SQLiteProvider, useSQLiteContext } from "expo-sqlite";
import * as Crypto from "expo-crypto";
import QRCode from "react-native-qrcode-svg";
import * as Print from "expo-print";
// import * as Sharing from "expo-sharing";
import Leitor from "./Leitor";

async function iniciarBanco(db) {
  await db.execAsync(
    ` CREATE TABLE IF NOT EXISTS pessoas ( id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, cargo TEXT, codigo TEXT NOT NULL UNIQUE ); `,
  );
}
function Tela() {
  const db = useSQLiteContext();
  const [aba, setAba] = useState("cadastro");

  const [nome, setNome] = useState("");
  const [cargo, setCargo] = useState("");
  const [msg, setMsg] = useState("");

  const [busca, setBusca] = useState("");
  const [resultados, setResultados] = useState([]);
  const [selecionada, setSelecionada] = useState(null);
  const qrRef = useRef();

  async function cadastrar() {
    if (!nome.trim()) {
      setMsg("Informe o nome da pessoa.");
      return;
    }
    const codigo = Crypto.randomUUID();
    await db.runAsync(
      "INSERT INTO pessoas (nome, cargo, codigo) VALUES (?, ?, ?)",
      [nome.trim(), cargo.trim(), codigo],
    );
    setMsg(`Cadastrado: ${nome.trim()}`);
    setNome("");
    setCargo("");
  }
  async function buscar(texto) {
    setBusca(texto);
    const lista = await db.getAllAsync(
      "SELECT * FROM pessoas WHERE nome LIKE ? ORDER BY nome",
      [`%${texto}%`],
    );
    setResultados(lista);
  }
  function abrirBusca() {
    setAba("busca");
    setSelecionada(null);
    buscar("");
  }
  function abrirCadastro() {
    setAba("cadastro");
    setMsg("");
  }

  function imprimirCracha() {
    if (!qrRef.current || !selecionada) return;
    qrRef.current.toDataURL(async (base64) => {
      const html = `
      <html>
        <body style='font-family:sans-serif;text-align:center'>
          <div style='border:2px solid #000;border-radius:12px;width:300px;padding:24px;margin:auto'>
            <h2 style='margin:0'>${selecionada.nome}</h2>
            <p style='margin:4px 0 16px 0;color:#555'>${selecionada.cargo || ""}</p>
            <img src='data:image/png;base64,${base64}' width='200' />
          </div>
        </body>
      </html>`;
      try {
        await Print.printAsync({ html });
      } catch (e) {
        Alert.alert("Erro ao gerar o PDF", String(e.message || e));
      }
    });
  }

  // Excluir uma pessoa
  function confirmarExclusao() {
    Alert.alert(
      "Excluir pessoa",
      `Excluir ${selecionada.nome}? O QR Code dela deixará de funcionar.`,
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Excluir", style: "destructive", onPress: excluirPessoa },
      ],
    );
  }

  async function excluirPessoa() {
    await db.runAsync("DELETE FROM pessoas WHERE id = ?", [selecionada.id]);
    setSelecionada(null);
    buscar(busca); // atualiza a lista
  }

  // Limpar o banco inteiro
  function confirmarLimpeza() {
    Alert.alert(
      "Apagar todos os cadastros",
      "Isso remove TODAS as pessoas e não pode ser desfeito.",
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Apagar tudo", style: "destructive", onPress: limparBanco },
      ],
    );
  }

  async function limparBanco() {
    await db.execAsync(`
    DELETE FROM pessoas;
    DELETE FROM sqlite_sequence WHERE name = 'pessoas';
  `);
    setSelecionada(null);
    setResultados([]);
  }

  return (
    <View style={styles.container}>
      <Text style={styles.titulo}>Crachás</Text>
      <View style={styles.abas}>
        <View style={styles.aba}>
          <Button title="Cadastrar" onPress={abrirCadastro} />
        </View>
        <View style={styles.aba}>
          <Button title="Buscar" onPress={abrirBusca} />
        </View>
        <View style={styles.aba}>
          <Button title="Ler QR" onPress={() => setAba("leitor")} />
        </View>
      </View>
      {aba === "cadastro" && (
        <View style={styles.bloco}>
          <TextInput
            style={styles.input}
            value={nome}
            onChangeText={setNome}
            placeholder="Nome completo"
          />
          <TextInput
            style={styles.input}
            value={cargo}
            onChangeText={setCargo}
            placeholder="Cargo / Função"
          />
          <Button title="Salvar pessoa" onPress={cadastrar} />
          {msg ? <Text style={styles.msg}>{msg}</Text> : null}
        </View>
      )}
      {aba === "busca" && !selecionada && (
        <View style={styles.bloco}>
          <TextInput
            style={styles.input}
            value={busca}
            onChangeText={buscar}
            placeholder="Buscar pelo nome"
          />
          <FlatList
            data={resultados}
            keyExtractor={(item) => String(item.id)}
            ListEmptyComponent={
              <Text style={styles.vazio}>Nenhuma pessoa encontrada.</Text>
            }
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.item}
                onPress={() => setSelecionada(item)}
              >
                <Text style={styles.itemNome}>{item.nome}</Text>
                <Text style={styles.itemCargo}>{item.cargo}</Text>
              </TouchableOpacity>
            )}
          />
          <Button
            title="Apagar todos os cadastros"
            color="#CD191E"
            onPress={confirmarLimpeza}
          />
        </View>
      )}
      {aba === "busca" && selecionada && (
        <View style={[styles.bloco, styles.cracha]}>
          <Text style={styles.itemNome}>{selecionada.nome}</Text>
          <Text style={styles.itemCargo}>{selecionada.cargo}</Text>
          <QRCode
            value={selecionada.codigo}
            size={220}
            getRef={(c) => (qrRef.current = c)}
          />
          <Text style={styles.codigo}>{selecionada.codigo}</Text>
          <Button
            title="Conferir QR deste crachá"
            onPress={() => setAba("conferir")}
          />
          <Button
            title="Excluir esta pessoa"
            color="#CD191E"
            onPress={confirmarExclusao}
          />
          <Button title="Voltar à lista" onPress={() => setSelecionada(null)} />
          <Button
            title="Imprimir / Compartilhar crachá"
            onPress={imprimirCracha}
          />
        </View>
      )}
      {aba === "leitor" && <Leitor />}
      {aba === "conferir" && selecionada && (
        <Leitor esperado={selecionada} onVoltar={() => setAba("busca")} />
      )}
    </View>
  );
}
export default function App() {
  return (
    <SQLiteProvider databaseName="crachas.db" onInit={iniciarBanco}>
      <Tela />
    </SQLiteProvider>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, paddingTop: 56, gap: 16 },
  titulo: { fontSize: 24, fontWeight: "bold" },
  abas: { flexDirection: "row", gap: 12 },
  aba: { flex: 1 },
  bloco: { gap: 12, flex: 1 },
  input: { borderWidth: 1, borderColor: "#999", borderRadius: 8, padding: 12 },
  msg: { fontSize: 16, color: "#2F9E41" },
  vazio: { textAlign: "center", color: "#777", marginTop: 16 },
  item: { padding: 14, borderBottomWidth: 1, borderBottomColor: "#ddd" },
  itemNome: { fontSize: 18, fontWeight: "bold" },
  itemCargo: { fontSize: 14, color: "#555" },
  cracha: { alignItems: "center", gap: 12 },
  codigo: { fontSize: 11, color: "#555" },
});

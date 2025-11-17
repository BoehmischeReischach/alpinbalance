import React, { useState } from "react";
import { Button, Text, View } from "react-native";
import { supabase } from "../lib/supabase";

export default function TestConnection() {
  const [output, setOutput] = useState<string>("Noch nichts getestet...");

  const test = async () => {
    const { data, error } = await supabase.from("transactions").select("*").limit(1);

    if (error) setOutput("❌ Fehler: " + error.message);
    else setOutput("✔️ Verbindung OK — Tabelle gefunden!");
  };

  return (
    <View style={{ padding: 20 }}>
      <Text style={{ marginBottom: 20 }}>{output}</Text>
      <Button title="Test starten" onPress={test} />
    </View>
  );
}

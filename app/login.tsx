import { useRouter } from "expo-router";
import React, { useState } from "react";
import { Button, Platform, StyleSheet, Text, TextInput, View } from "react-native";
import { supabase } from "../lib/supabase";

const APP_NAME_LOGIN = "AlpinBalance";

export default function LoginScreen() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string>("");

  const handleSignUp = async () => {
    setMessage("Bitte warten...");
    const { error } = await supabase.auth.signUp({
      email,
      password,
    });
    if (error) {
      setMessage("❌ Registrierung fehlgeschlagen: " + error.message);
    } else {
      setMessage(
        "✅ Registrierung erfolgreich. Bitte ggf. dein E-Mail-Postfach prüfen und anschließend einloggen."
      );
    }
  };

  const handleSignIn = async () => {
    setMessage("Bitte warten...");
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) {
      setMessage("❌ Login fehlgeschlagen: " + error.message);
    } else {
      setMessage("✅ Login erfolgreich, du wirst weitergeleitet …");
      router.replace("/");
    }
  };

  return (
    <View style={stylesLogin.container}>
      <Text style={stylesLogin.title}>{APP_NAME_LOGIN}</Text>
      <Text style={stylesLogin.subtitle}>Dein smarter Finanzbegleiter aus den Bergen</Text>

      <Text style={stylesLogin.label}>E-Mail</Text>
      <TextInput
        style={stylesLogin.input}
        autoCapitalize="none"
        keyboardType="email-address"
        placeholder="dein.name@example.com"
        value={email}
        onChangeText={setEmail}
      />

      <Text style={stylesLogin.label}>Passwort</Text>
      <TextInput
        style={stylesLogin.input}
        secureTextEntry
        placeholder="mind. 6 Zeichen"
        value={password}
        onChangeText={setPassword}
      />

      <View style={stylesLogin.buttonRow}>
        <Button title="Registrieren" onPress={handleSignUp} />
      </View>
      <View style={stylesLogin.buttonRow}>
        <Button title="Einloggen" onPress={handleSignIn} />
      </View>

      {message.length > 0 && <Text style={stylesLogin.message}>{message}</Text>}

      <Text style={stylesLogin.hint}>
        Tipp: Zuerst registrieren, dann einloggen. Nach erfolgreichem Login wirst du
        automatisch zur Startseite weitergeleitet.
      </Text>
    </View>
  );
}

const cremeLogin = "#f5f5f0";
const greenLogin = "#0b7a3b";

const stylesLogin = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: Platform.OS === "android" ? 40 : 60,
    paddingHorizontal: 20,
    backgroundColor: cremeLogin,
  },
  title: {
    fontSize: 28,
    fontWeight: "800",
    marginBottom: 4,
    textAlign: "center",
    color: greenLogin,
  },
  subtitle: {
    fontSize: 12,
    textAlign: "center",
    color: "#4b5563",
    marginBottom: 20,
  },
  label: {
    marginTop: 10,
    fontSize: 14,
  },
  input: {
    backgroundColor: "white",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#d4d4d8",
    padding: 8,
    marginTop: 4,
  },
  buttonRow: {
    marginTop: 12,
  },
  message: {
    marginTop: 16,
    fontSize: 13,
  },
  hint: {
    marginTop: 20,
    fontSize: 12,
    color: "#71717a",
  },
});

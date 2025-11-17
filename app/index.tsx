import type { User } from "@supabase/supabase-js";
import { useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
    Button,
    Platform,
    SafeAreaView,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { supabase } from "../lib/supabase";

type TransactionType = "income" | "expense";

interface Transaction {
  id: string;
  user_id: string;
  type: TransactionType;
  amount: number;
  category: string;
  description: string | null;
  date: string; // YYYY-MM-DD
  created_at?: string;
}

type Period = "month" | "year" | "all";

const CATEGORY_SUGGESTIONS = [
  "Essen",
  "Miete",
  "Haushalt",
  "Auto",
  "Hobby",
  "Reisen",
  "Sonstiges",
];

const APP_NAME = "AlpinBalance";

export default function MoneyTracker() {
  const router = useRouter();

  const [activeTab, setActiveTab] = useState<"add" | "overview">("add");
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [loadingData, setLoadingData] = useState(false);

  const [period, setPeriod] = useState<Period>("month");

  // Formular
  const [amountInput, setAmountInput] = useState("");
  const [type, setType] = useState<TransactionType>("expense");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [dateInput, setDateInput] = useState(
    new Date().toISOString().slice(0, 10)
  ); // Standard: heute

  // Filter
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [typeFilter, setTypeFilter] = useState<"all" | "income" | "expense">("all");

  // 👤 User laden
  useEffect(() => {
    const loadUser = async () => {
      const { data, error } = await supabase.auth.getUser();
      if (error) {
        console.warn("Fehler beim Laden des Users:", error.message);
      }
      setUser(data.user ?? null);
      setLoadingUser(false);
    };
    loadUser();
  }, []);

  // ↪️ Wenn kein User: automatisch auf /login
  useEffect(() => {
    if (!loadingUser && !user) {
      router.replace("/login");
    }
  }, [loadingUser, user, router]);

  // 💾 Transaktionen aus Supabase laden
  const loadTransactions = async (u: User | null) => {
    if (!u) return;
    setLoadingData(true);
    const { data, error } = await supabase
      .from("transactions")
      .select("*")
      .eq("user_id", u.id)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) {
      console.warn("Fehler beim Laden der Transaktionen:", error.message);
    } else if (data) {
      setTransactions(data as Transaction[]);
    }
    setLoadingData(false);
  };

  useEffect(() => {
    if (user) {
      loadTransactions(user);
    }
  }, [user]);

  const addTransaction = async () => {
    const amountNumber = parseFloat(amountInput.replace(",", "."));

    if (!user) {
      alert("Bitte zuerst einloggen.");
      router.replace("/login");
      return;
    }

    if (isNaN(amountNumber) || amountNumber <= 0) {
      alert("Bitte einen gültigen Betrag eingeben.");
      return;
    }

    const dateString = dateInput.trim() || new Date().toISOString().slice(0, 10);
    // einfache Datum-Validierung JJJJ-MM-TT
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
      alert("Bitte ein Datum im Format JJJJ-MM-TT eingeben.");
      return;
    }

    const newRecord = {
      user_id: user!.id,
      type,
      amount: amountNumber,
      category: category.trim() || (type === "expense" ? "Sonstiges" : "Einnahme"),
      description: description.trim() || null,
      date: dateString,
    };

    const { data, error } = await supabase
      .from("transactions")
      .insert(newRecord)
      .select()
      .single();

    if (error) {
      alert("Speichern fehlgeschlagen: " + error.message);
      return;
    }

    setTransactions((prev) => [data as Transaction, ...prev]);
    setAmountInput("");
    setCategory("");
    setDescription("");
    setDateInput(new Date().toISOString().slice(0, 10));
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setTransactions([]);
    router.replace("/login");
  };

  const handleDelete = async (id: string) => {
    // Einfachheitshalber Web-Confirm, auf Mobile kein Popup nötig
    if (Platform.OS === "web") {
      // @ts-ignore
      const confirmed = window.confirm("Diese Buchung wirklich löschen?");
      if (!confirmed) return;
    }
    const { error } = await supabase.from("transactions").delete().eq("id", id);
    if (error) {
      alert("Löschen fehlgeschlagen: " + error.message);
      return;
    }
    setTransactions((prev) => prev.filter((t) => t.id !== id));
  };

  // Alle verfügbaren Kategorien (für Filter-Chips)
  const allCategoryNames = useMemo(() => {
    const set = new Set<string>();
    CATEGORY_SUGGESTIONS.forEach((c) => set.add(c));
    transactions.forEach((t) => set.add(t.category));
    return Array.from(set).sort((a, b) => a.localeCompare(b, "de"));
  }, [transactions]);

  const toggleCategoryFilter = (cat: string) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const resetCategoryFilter = () => {
    setSelectedCategories([]);
  };

  // 🔍 Filter + Auswertungen nach Zeitraum & Kategorie & Typ
  const {
    filteredTransactions,
    totalIncome,
    totalExpense,
    balance,
    byCategory,
  } = useMemo(() => {
    const now = new Date();
    const thisYear = now.getFullYear();
    const thisMonth = now.getMonth(); // 0–11

    const filtered: Transaction[] = [];
    let income = 0;
    let expense = 0;
    const categoryTotals: Record<string, number> = {};

    for (const t of transactions) {
      const d = new Date(t.date);
      if (isNaN(d.getTime())) continue;

      const y = d.getFullYear();
      const m = d.getMonth();

      let inPeriod = false;
      if (period === "all") inPeriod = true;
      else if (period === "year") inPeriod = y === thisYear;
      else if (period === "month") inPeriod = y === thisYear && m === thisMonth;

      if (!inPeriod) continue;

      if (typeFilter !== "all" && t.type !== typeFilter) {
        continue;
      }

      if (selectedCategories.length > 0 && !selectedCategories.includes(t.category)) {
        continue;
      }

      filtered.push(t);

      if (t.type === "income") income += t.amount;
      else expense += t.amount;

      if (!categoryTotals[t.category]) categoryTotals[t.category] = 0;
      categoryTotals[t.category] += t.type === "income" ? t.amount : -t.amount;
    }

    return {
      filteredTransactions: filtered,
      totalIncome: income,
      totalExpense: expense,
      balance: income - expense,
      byCategory: categoryTotals,
    };
  }, [transactions, period, selectedCategories, typeFilter]);

  const categoryEntries = Object.entries(byCategory) as [string, number][];
  const maxCategoryAbs =
    categoryEntries.reduce((max, [, value]) => {
      const abs = Math.abs(value);
      return abs > max ? abs : max;
    }, 0) || 1;

  const renderTransaction = ({ item }: { item: Transaction }) => (
    <View style={styles.transactionItem}>
      <View style={{ flex: 1 }}>
        <Text style={styles.transactionCategory}>
          {item.category} • {item.type === "income" ? "Einnahme" : "Ausgabe"}
        </Text>
        {item.description && item.description.length > 0 && (
          <Text style={styles.transactionDescription}>{item.description}</Text>
        )}
        <Text style={styles.transactionDate}>{item.date}</Text>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text
          style={[
            styles.transactionAmount,
            item.type === "income" ? styles.amountIncome : styles.amountExpense,
          ]}
        >
          {(item.type === "income" ? "+" : "-") +
            item.amount.toFixed(2).replace(".", ",") +
            " €"}
        </Text>
        <TouchableOpacity onPress={() => handleDelete(item.id)}>
          <Text style={styles.deleteText}>Löschen</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const periodLabel =
    period === "month" ? "Aktueller Monat" : period === "year" ? "Dieses Jahr" : "Alle Buchungen";

  const typeLabel =
    typeFilter === "all"
      ? "Einnahmen & Ausgaben"
      : typeFilter === "income"
      ? "nur Einnahmen"
      : "nur Ausgaben";

  if (loadingUser) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.center}>
          <Text>Benutzer wird geladen…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.center}>
          <Text>Weiterleitung zum Login…</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTopRow}>
          <View>
            <Text style={styles.appTitle}>{APP_NAME}</Text>
            <Text style={styles.appSubtitle}>Dein Geld im Blick – überall</Text>
          </View>
          <View style={styles.userBox}>
            <Text style={styles.userEmail} numberOfLines={1}>
              {user.email}
            </Text>
            <TouchableOpacity onPress={handleLogout}>
              <Text style={styles.logoutText}>Abmelden</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.headerCardsRow}>
          <View style={styles.headerCard}>
            <Text style={styles.headerCardLabel}>Saldo ({periodLabel})</Text>
            <Text
              style={[
                styles.headerCardValue,
                balance >= 0 ? styles.amountIncome : styles.amountExpense,
              ]}
            >
              {balance.toFixed(2).replace(".", ",")} €
            </Text>
          </View>
          <View style={styles.headerCardSmall}>
            <Text style={styles.headerCardLabel}>Einnahmen</Text>
            <Text style={[styles.headerCardValueSmall, styles.amountIncome]}>
              {totalIncome.toFixed(2).replace(".", ",")} €
            </Text>
          </View>
          <View style={styles.headerCardSmall}>
            <Text style={styles.headerCardLabel}>Ausgaben</Text>
            <Text style={[styles.headerCardValueSmall, styles.amountExpense]}>
              {totalExpense.toFixed(2).replace(".", ",")} €
            </Text>
          </View>
        </View>

        <View style={styles.colorStrip}>
          <View style={[styles.colorBlock, { backgroundColor: sky }]} />
          <View style={[styles.colorBlock, { backgroundColor: red }]} />
          <View style={[styles.colorBlock, { backgroundColor: yellow }]} />
          <View style={[styles.colorBlock, { backgroundColor: softGreen }]} />
          <View style={[styles.colorBlock, { backgroundColor: darkGreen }]} />
        </View>
      </View>

      <View style={styles.contentContainer}>
        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tabButton, activeTab === "add" && styles.activeTab]}
            onPress={() => setActiveTab("add")}
          >
            <Text style={[styles.tabText, activeTab === "add" && styles.activeTabText]}>
              Erfassen
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabButton, activeTab === "overview" && styles.activeTab]}
            onPress={() => setActiveTab("overview")}
          >
            <Text
              style={[
                styles.tabText,
                activeTab === "overview" && styles.activeTabText,
              ]}
            >
              Übersicht
            </Text>
          </TouchableOpacity>
        </View>

        {activeTab === "add" ? (
          <ScrollView style={{ flex: 1 }}>
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Buchung erfassen</Text>

              <Text style={styles.label}>Betrag (€)</Text>
              <TextInput
                style={styles.input}
                keyboardType="decimal-pad"
                value={amountInput}
                placeholder="z. B. 12,50"
                onChangeText={setAmountInput}
              />

              <Text style={styles.label}>Datum (JJJJ-MM-TT)</Text>
              {Platform.OS === "web" ? (
                <input
                  type="date"
                  value={dateInput}
                  onChange={(e) => setDateInput(e.target.value)}
                  style={{
                    backgroundColor: "#f9fafb",
                    borderColor: "#e5e7eb",
                    borderWidth: 1,
                    borderStyle: "solid",
                    borderRadius: 8,
                    padding: 8,
                    marginTop: 4,
                    width: "100%",
                    boxSizing: "border-box",
                  }}
                />
              ) : (
                <TextInput
                  style={styles.input}
                  value={dateInput}
                  placeholder="z. B. 2025-11-17"
                  onChangeText={setDateInput}
                />
              )}

              <Text style={styles.label}>Typ</Text>
              <View style={styles.row}>
                <TouchableOpacity
                  style={[
                    styles.typeButton,
                    type === "expense" && styles.typeExpenseActive,
                  ]}
                  onPress={() => setType("expense")}
                >
                  <Text
                    style={[
                      styles.typeButtonText,
                      type === "expense" && styles.typeButtonTextActive,
                    ]}
                  >
                    Ausgabe
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.typeButton,
                    type === "income" && styles.typeIncomeActive,
                  ]}
                  onPress={() => setType("income")}
                >
                  <Text
                    style={[
                      styles.typeButtonText,
                      type === "income" && styles.typeButtonTextActive,
                    ]}
                  >
                    Einnahme
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.label}>Kategorie</Text>
              <TextInput
                style={styles.input}
                value={category}
                placeholder="z. B. Essen, Miete, Freizeit"
                onChangeText={setCategory}
              />

              <View style={styles.suggestionRow}>
                {CATEGORY_SUGGESTIONS.map((cat) => {
                  const active = category === cat;
                  return (
                    <TouchableOpacity
                      key={cat}
                      style={[
                        styles.suggestionChip,
                        active && styles.suggestionChipActive,
                      ]}
                      onPress={() => setCategory(cat)}
                    >
                      <Text
                        style={[
                          styles.suggestionChipText,
                          active && styles.suggestionChipTextActive,
                        ]}
                      >
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.label}>Beschreibung (optional)</Text>
              <TextInput
                style={[styles.input, { minHeight: 60 }]}
                value={description}
                placeholder="Wofür wurde das Geld verwendet?"
                onChangeText={setDescription}
                multiline
              />

              <View style={styles.placeholderBox}>
                <Text style={styles.placeholderTitle}>Beleg scannen (geplant)</Text>
                <Text style={styles.placeholderText}>
                  Hier kommt später die Kamera-Funktion mit Belegerkennung (OCR).
                  Du kannst dann den Kassabon fotografieren und wir lesen Betrag &
                  Datum automatisch aus.
                </Text>
              </View>

              <View style={{ marginTop: 16 }}>
                <Button title="Speichern" onPress={addTransaction} />
              </View>
            </View>
          </ScrollView>
        ) : (
          <ScrollView style={{ flex: 1 }}>
            {/* Zeitraum-Filter */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Zeitraum & Typ</Text>
              <View style={styles.filterRow}>
                <TouchableOpacity
                  style={[
                    styles.filterButton,
                    period === "month" && styles.filterButtonActive,
                  ]}
                  onPress={() => setPeriod("month")}
                >
                  <Text
                    style={[
                      styles.filterButtonText,
                      period === "month" && styles.filterButtonTextActive,
                    ]}
                  >
                    Monat
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.filterButton,
                    period === "year" && styles.filterButtonActive,
                  ]}
                  onPress={() => setPeriod("year")}
                >
                  <Text
                    style={[
                      styles.filterButtonText,
                      period === "year" && styles.filterButtonTextActive,
                    ]}
                  >
                    Jahr
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.filterButton,
                    period === "all" && styles.filterButtonActive,
                  ]}
                  onPress={() => setPeriod("all")}
                >
                  <Text
                    style={[
                      styles.filterButtonText,
                      period === "all" && styles.filterButtonTextActive,
                    ]}
                  >
                    Alle
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.filterRow}>
                <TouchableOpacity
                  style={[
                    styles.filterButton,
                    typeFilter === "all" && styles.filterButtonActive,
                  ]}
                  onPress={() => setTypeFilter("all")}
                >
                  <Text
                    style={[
                      styles.filterButtonText,
                      typeFilter === "all" && styles.filterButtonTextActive,
                    ]}
                  >
                    Einnahmen & Ausgaben
                  </Text>
                </TouchableOpacity>
              </View>
              <View style={styles.filterRow}>
                <TouchableOpacity
                  style={[
                    styles.filterButton,
                    typeFilter === "income" && styles.filterButtonActive,
                  ]}
                  onPress={() => setTypeFilter("income")}
                >
                  <Text
                    style={[
                      styles.filterButtonText,
                      typeFilter === "income" && styles.filterButtonTextActive,
                    ]}
                  >
                    nur Einnahmen
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.filterButton,
                    typeFilter === "expense" && styles.filterButtonActive,
                  ]}
                  onPress={() => setTypeFilter("expense")}
                >
                  <Text
                    style={[
                      styles.filterButtonText,
                      typeFilter === "expense" && styles.filterButtonTextActive,
                    ]}
                  >
                    nur Ausgaben
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.filterInfo}>
                {periodLabel} • {typeLabel}
              </Text>
            </View>

            {/* Kategorie-Filter mit Chips */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Kategorien-Filter</Text>
              <View style={styles.suggestionRow}>
                <TouchableOpacity
                  style={[
                    styles.suggestionChip,
                    selectedCategories.length === 0 && styles.suggestionChipActive,
                  ]}
                  onPress={resetCategoryFilter}
                >
                  <Text
                    style={[
                      styles.suggestionChipText,
                      selectedCategories.length === 0 && styles.suggestionChipTextActive,
                    ]}
                  >
                    Alle
                  </Text>
                </TouchableOpacity>

                {allCategoryNames.map((cat) => {
                  const active = selectedCategories.includes(cat);
                  return (
                    <TouchableOpacity
                      key={cat}
                      style={[
                        styles.suggestionChip,
                        active && styles.suggestionChipActive,
                      ]}
                      onPress={() => toggleCategoryFilter(cat)}
                    >
                      <Text
                        style={[
                          styles.suggestionChipText,
                          active && styles.suggestionChipTextActive,
                        ]}
                      >
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {selectedCategories.length > 0 && (
                <Text style={styles.filterInfo}>
                  Aktiv: {selectedCategories.join(", ")}
                </Text>
              )}
            </View>

            {/* Zusammenfassung */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Überblick</Text>

              <View style={styles.summaryRow}>
                <Text>Einnahmen:</Text>
                <Text style={styles.amountIncome}>
                  {totalIncome.toFixed(2).replace(".", ",")} €
                </Text>
              </View>

              <View style={styles.summaryRow}>
                <Text>Ausgaben:</Text>
                <Text style={styles.amountExpense}>
                  {totalExpense.toFixed(2).replace(".", ",")} €
                </Text>
              </View>

              <View style={styles.summaryRow}>
                <Text>Saldo:</Text>
                <Text style={balance >= 0 ? styles.amountIncome : styles.amountExpense}>
                  {balance.toFixed(2).replace(".", ",")} €
                </Text>
              </View>
            </View>

            {/* Kategorien mit „Balken“ */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Nach Kategorie</Text>
              {loadingData ? (
                <Text style={styles.emptyText}>Daten werden geladen…</Text>
              ) : categoryEntries.length === 0 ? (
                <Text style={styles.emptyText}>Noch keine Daten im gewählten Zeitraum.</Text>
              ) : (
                categoryEntries.map(([cat, value]) => {
                  const widthPercent = Math.round(
                    (Math.abs(value) / maxCategoryAbs) * 100
                  );
                  return (
                    <View key={cat} style={styles.categoryRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.categoryLabel}>{cat}</Text>
                        <View style={styles.barBackground}>
                          <View
                            style={[
                              styles.barInner,
                              value >= 0 ? styles.barIncome : styles.barExpense,
                              { width: `${widthPercent}%` },
                            ]}
                          />
                        </View>
                      </View>
                      <Text
                        style={[
                          styles.categoryAmount,
                          value >= 0 ? styles.amountIncome : styles.amountExpense,
                        ]}
                      >
                        {value.toFixed(2).replace(".", ",")} €
                      </Text>
                    </View>
                  );
                })
              )}
            </View>

            {/* Verlauf */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>
                Verlauf ({periodLabel}
                {typeFilter !== "all" ? ` • ${typeLabel}` : ""}
                {selectedCategories.length > 0
                  ? ` • Kategorien: ${selectedCategories.join(", ")}`
                  : ""}
                )
              </Text>
              {loadingData ? (
                <Text style={styles.emptyText}>Daten werden geladen…</Text>
              ) : filteredTransactions.length === 0 ? (
                <Text style={styles.emptyText}>
                  Keine Buchungen im gewählten Zeitraum / Filter.
                </Text>
              ) : (
                filteredTransactions.map((item) => (
                  <React.Fragment key={item.id}>
                    {renderTransaction({ item })}
                  </React.Fragment>
                ))
              )}
            </View>
          </ScrollView>
        )}
      </View>
    </SafeAreaView>
  );
}

// Farben angelehnt an Südtirol-Grafik
const darkGreen = "#0b7a3b";
const softGreen = "#7ab648";
const yellow = "#f4c300";
const red = "#c1121f";
const sky = "#8ac6e8";
const creme = "#f5f5f0";

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: creme },
  header: {
    paddingTop: Platform.OS === "android" ? 40 : 20,
    paddingHorizontal: 16,
    paddingBottom: 8,
    backgroundColor: darkGreen,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  headerTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  appTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: "white",
  },
  appSubtitle: {
    fontSize: 12,
    color: "#e4f2e9",
    marginTop: 4,
  },
  userBox: {
    alignItems: "flex-end",
    maxWidth: "50%",
  },
  userEmail: {
    fontSize: 11,
    color: "#e2f3e9",
  },
  logoutText: {
    marginTop: 4,
    fontSize: 12,
    color: "#fffbeb",
    textDecorationLine: "underline",
  },
  headerCardsRow: {
    flexDirection: "row",
    marginTop: 18,
    gap: 10,
  },
  headerCard: {
    flex: 1.3,
    padding: 10,
    borderRadius: 14,
    backgroundColor: "white",
  },
  headerCardSmall: {
    flex: 1,
    padding: 8,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.9)",
  },
  headerCardLabel: {
    fontSize: 11,
    color: "#4b5563",
  },
  headerCardValue: {
    marginTop: 6,
    fontSize: 20,
    fontWeight: "700",
  },
  headerCardValueSmall: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: "600",
  },
  colorStrip: {
    marginTop: 10,
    flexDirection: "row",
    overflow: "hidden",
    borderRadius: 999,
  },
  colorBlock: {
    flex: 1,
    height: 6,
  },

  contentContainer: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
  },

  tabRow: {
    flexDirection: "row",
    backgroundColor: "#e4e4e7",
    borderRadius: 999,
    marginBottom: 12,
    padding: 4,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 8,
    alignItems: "center",
    borderRadius: 999,
  },
  activeTab: {
    backgroundColor: "#ffffff",
    elevation: 1,
  },
  tabText: { color: "#71717a", fontSize: 14 },
  activeTabText: { color: "#111827", fontWeight: "600" },

  card: {
    backgroundColor: "white",
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: "600",
    marginBottom: 8,
    color: "#111827",
  },

  label: { marginTop: 8, fontSize: 13, color: "#374151" },
  input: {
    backgroundColor: "#f9fafb",
    borderColor: "#e5e7eb",
    borderWidth: 1,
    borderRadius: 8,
    padding: 8,
    marginTop: 4,
  },

  row: { flexDirection: "row", gap: 10, marginVertical: 5 },

  typeButton: {
    flex: 1,
    paddingVertical: 8,
    alignItems: "center",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#d4d4d8",
  },
  typeExpenseActive: { backgroundColor: "#fee2e2", borderColor: "#fecaca" },
  typeIncomeActive: { backgroundColor: "#dcfce7", borderColor: "#bbf7d0" },
  typeButtonText: { color: "#52525b" },
  typeButtonTextActive: { fontWeight: "700" },

  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },

  amountIncome: { color: softGreen, fontWeight: "700" },
  amountExpense: { color: red, fontWeight: "700" },

  emptyText: { color: "#71717a", fontSize: 12, marginTop: 4 },

  transactionItem: {
    flexDirection: "row",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  transactionCategory: { fontWeight: "600", fontSize: 13 },
  transactionDescription: { fontSize: 12, color: "#71717a" },
  transactionDate: { fontSize: 11, color: "#a1a1aa" },
  transactionAmount: { marginLeft: 10, alignSelf: "center" },
  deleteText: {
    marginTop: 4,
    fontSize: 12,
    color: "#dc2626",
    textDecorationLine: "underline",
  },

  categoryRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 3,
    gap: 8,
  },
  categoryLabel: {
    fontSize: 13,
    marginBottom: 2,
  },
  barBackground: {
    height: 8,
    backgroundColor: "#e5e7eb",
    borderRadius: 999,
    overflow: "hidden",
  },
  barInner: {
    height: 8,
    borderRadius: 999,
  },
  barIncome: { backgroundColor: softGreen },
  barExpense: { backgroundColor: red },
  categoryAmount: {
    minWidth: 80,
    textAlign: "right",
    fontSize: 12,
  },

  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 6,
  },
  filterButton: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#d4d4d8",
    alignItems: "center",
  },
  filterButtonActive: {
    backgroundColor: "#ffffff",
    borderColor: softGreen,
  },
  filterButtonText: {
    fontSize: 12,
    color: "#4b5563",
  },
  filterButtonTextActive: {
    fontWeight: "600",
    color: darkGreen,
  },
  filterInfo: {
    fontSize: 11,
    color: "#6b7280",
    marginTop: 4,
  },

  suggestionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 6,
  },
  suggestionChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#d4d4d8",
    backgroundColor: "#f9fafb",
  },
  suggestionChipActive: {
    backgroundColor: softGreen,
    borderColor: softGreen,
  },
  suggestionChipText: {
    fontSize: 11,
    color: "#374151",
  },
  suggestionChipTextActive: {
    color: "white",
    fontWeight: "600",
  },

  placeholderBox: {
    marginTop: 16,
    padding: 10,
    borderRadius: 10,
    backgroundColor: "#ecfeff",
  },
  placeholderTitle: { fontWeight: "600", marginBottom: 4 },
  placeholderText: { fontSize: 12, color: "#0f172a" },

  center: { flex: 1, justifyContent: "center", alignItems: "center" },
});


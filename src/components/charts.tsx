// Gráficos simples feitos com View, sem dependência nativa.
// Cada barra tem rótulo para leitor de tela e área de toque de pelo menos 44dp.
import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { compactMoney } from "@/lib/stats";
import type { IconName } from "@/lib/types";
import { radius, space, useTheme } from "@/lib/theme";

// ---------------------------------------------------------------------------
// Colunas verticais (série mensal)
// ---------------------------------------------------------------------------

export type ColumnSegment = { value: number; color: string };

export type Column = {
  key: string;
  label: string;
  /** Segmentos empilhados de baixo para cima */
  segments: ColumnSegment[];
  /** Coluna fantasma lado a lado, para comparar (ex.: mesmo mês do ano anterior) */
  compare?: number;
  accessibilityLabel: string;
};

export function ColumnChart({
  columns,
  selectedKey,
  onSelect,
  height = 150,
  compareColor,
}: {
  columns: Column[];
  selectedKey?: string;
  onSelect?: (key: string) => void;
  height?: number;
  compareColor?: string;
}) {
  const t = useTheme();
  const max = Math.max(
    1,
    ...columns.map((c) =>
      Math.max(
        c.segments.reduce((s, x) => s + x.value, 0),
        c.compare ?? 0,
      ),
    ),
  );

  return (
    <View>
      <Text style={[styles.axis, { color: t.muted }]}>{compactMoney(max)}</Text>
      <View style={[styles.columns, { height, borderBottomColor: t.border }]}>
        {/* Linha de referência no meio do gráfico */}
        <View pointerEvents="none" style={[styles.midLine, { top: height / 2, borderColor: t.border }]} />
        {columns.map((c) => {
          const total = c.segments.reduce((s, x) => s + x.value, 0);
          const selected = c.key === selectedKey;
          return (
            <Pressable
              key={c.key}
              accessibilityRole={onSelect ? "button" : "text"}
              accessibilityLabel={c.accessibilityLabel}
              accessibilityState={onSelect ? { selected } : undefined}
              disabled={!onSelect}
              onPress={() => onSelect?.(c.key)}
              style={[styles.columnHit, selected && { backgroundColor: t.border + "66", borderRadius: radius.sm }]}
            >
              <View style={styles.columnBars}>
                {c.compare !== undefined && (
                  <View
                    style={[
                      styles.compareBar,
                      {
                        height: Math.max((c.compare / max) * height, c.compare ? 2 : 0),
                        backgroundColor: compareColor ?? t.border,
                      },
                    ]}
                  />
                )}
                <View style={[styles.stack, { height: (total / max) * height }]}>
                  {[...c.segments]
                    .reverse()
                    .map((seg, i) =>
                      seg.value > 0 ? (
                        <View key={i} style={{ flex: seg.value, backgroundColor: seg.color, minHeight: 2 }} />
                      ) : null,
                    )}
                </View>
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.labels}>
        {columns.map((c) => (
          <Text
            key={c.key}
            numberOfLines={1}
            style={[
              styles.colLabel,
              { color: c.key === selectedKey ? t.text : t.muted, fontWeight: c.key === selectedKey ? "800" : "500" },
            ]}
          >
            {c.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Barra 100% dividida (participação de cada pessoa, planejado x imprevisto)
// ---------------------------------------------------------------------------

export type SplitPart = { label: string; value: number; color: string; detail?: string };

export function SplitBar({ parts }: { parts: SplitPart[] }) {
  const t = useTheme();
  const total = parts.reduce((s, p) => s + p.value, 0);
  return (
    <View style={{ gap: space.md }}>
      <View
        accessible
        accessibilityLabel={parts
          .map((p) => `${p.label}: ${total ? Math.round((p.value / total) * 100) : 0} por cento`)
          .join(", ")}
        style={[styles.split, { backgroundColor: t.border }]}
      >
        {total > 0 &&
          parts.map((p) =>
            p.value > 0 ? <View key={p.label} style={{ flex: p.value, backgroundColor: p.color }} /> : null,
          )}
      </View>
      <View style={{ gap: space.sm }}>
        {parts.map((p) => (
          <View key={p.label} style={styles.legendRow}>
            <View style={[styles.dot, { backgroundColor: p.color }]} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: t.text, fontWeight: "600" }} numberOfLines={1}>
                {p.label}
              </Text>
              {p.detail && <Text style={{ color: t.muted, fontSize: 13 }}>{p.detail}</Text>}
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={{ color: t.text, fontWeight: "700" }}>{brl(p.value)}</Text>
              <Text style={{ color: t.muted, fontSize: 13 }}>{total ? Math.round((p.value / total) * 100) : 0}%</Text>
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Barras horizontais com variação em relação ao período anterior
// ---------------------------------------------------------------------------

export type RankRow = {
  key: string;
  label: string;
  icon: IconName;
  value: number;
  previous?: number;
};

export function RankBars({ rows, previousLabel }: { rows: RankRow[]; previousLabel: string }) {
  const t = useTheme();
  const max = Math.max(1, ...rows.map((r) => r.value));
  const total = rows.reduce((s, r) => s + r.value, 0);
  return (
    <View style={{ gap: space.md }}>
      {rows.map((r) => {
        const pct = total ? Math.round((r.value / total) * 100) : 0;
        const d = r.previous ? ((r.value - r.previous) / r.previous) * 100 : null;
        const up = d !== null && d >= 1;
        const down = d !== null && d <= -1;
        return (
          <View
            key={r.key}
            accessible
            accessibilityLabel={`${r.label}: ${brl(r.value)}, ${pct} por cento${
              d === null
                ? ""
                : `, ${Math.abs(Math.round(d))} por cento ${d > 0 ? "a mais" : "a menos"} que ${previousLabel}`
            }`}
            style={{ gap: 6 }}
          >
            <View style={styles.rankHead}>
              <Ionicons name={r.icon} size={18} color={t.muted} />
              <Text style={{ color: t.text, flex: 1 }} numberOfLines={1}>
                {r.label}
              </Text>
              {(up || down) && (
                <View style={[styles.deltaChip, { backgroundColor: up ? t.dangerSoft : t.primarySoft }]}>
                  <Ionicons name={up ? "arrow-up" : "arrow-down"} size={12} color={up ? t.danger : t.success} />
                  <Text style={{ color: up ? t.danger : t.success, fontSize: 12, fontWeight: "700" }}>
                    {Math.abs(Math.round(d!))}%
                  </Text>
                </View>
              )}
              {r.previous === 0 && r.value > 0 && (
                <View style={[styles.deltaChip, { backgroundColor: t.warningSoft }]}>
                  <Text style={{ color: t.warning, fontSize: 12, fontWeight: "700" }}>novo</Text>
                </View>
              )}
              <Text style={{ color: t.text, fontWeight: "700" }}>{brl(r.value)}</Text>
            </View>
            <View style={[styles.track, { backgroundColor: t.border }]}>
              <View
                style={[styles.fill, { width: `${Math.max((r.value / max) * 100, 2)}%`, backgroundColor: t.primary }]}
              />
            </View>
          </View>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Peças pequenas
// ---------------------------------------------------------------------------

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  const t = useTheme();
  return (
    <View style={styles.legend}>
      {items.map((i) => (
        <View key={i.label} style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: i.color }]} />
          <Text style={{ color: t.muted, fontSize: 13 }}>{i.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** Indicador de variação: "▲ 12% vs nov" */
export function DeltaBadge({ value, against }: { value: number | null; against: string }) {
  const t = useTheme();
  if (value === null || Math.abs(value) < 1) {
    return (
      <Text style={{ color: t.muted, fontSize: 13 }}>
        {value === null ? `Sem dados de ${against}` : `Igual a ${against}`}
      </Text>
    );
  }
  const up = value > 0;
  return (
    <View style={styles.deltaRow}>
      <Ionicons name={up ? "trending-up" : "trending-down"} size={16} color={up ? t.danger : t.success} />
      <Text style={{ color: up ? t.danger : t.success, fontWeight: "700", fontSize: 13 }}>
        {Math.abs(Math.round(value))}% {up ? "a mais" : "a menos"}
      </Text>
      <Text style={{ color: t.muted, fontSize: 13 }}>que {against}</Text>
    </View>
  );
}

const brlFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const brl = (c: number) => brlFmt.format(c / 100);

const styles = StyleSheet.create({
  axis: { fontSize: 11, marginBottom: 4 },
  columns: {
    flexDirection: "row",
    alignItems: "flex-end",
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  midLine: { position: "absolute", left: 0, right: 0, borderTopWidth: StyleSheet.hairlineWidth, borderStyle: "dashed" },
  columnHit: { flex: 1, height: "100%", justifyContent: "flex-end", alignItems: "center", minWidth: 20 },
  columnBars: { flexDirection: "row", alignItems: "flex-end", gap: 2, width: "72%", maxWidth: 36 },
  compareBar: { flex: 1, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  stack: { flex: 1, borderTopLeftRadius: 4, borderTopRightRadius: 4, overflow: "hidden" },
  labels: { flexDirection: "row", marginTop: 6 },
  colLabel: { flex: 1, textAlign: "center", fontSize: 11, textTransform: "capitalize" },
  split: { height: 14, borderRadius: radius.pill, overflow: "hidden", flexDirection: "row" },
  legendRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  dot: { width: 10, height: 10, borderRadius: 5 },
  rankHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  deltaChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: radius.pill,
  },
  track: { height: 8, borderRadius: radius.pill, overflow: "hidden" },
  fill: { height: 8, borderRadius: radius.pill },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  deltaRow: { flexDirection: "row", alignItems: "center", gap: 4, flexWrap: "wrap" },
});

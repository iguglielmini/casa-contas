"use no memo";
// Sem React Compiler aqui: a biblioteca chama os componentes como funções simples.
// Layout dos widgets. Usa os componentes da react-native-android-widget,
// que o Android desenha fora do app (não aceita View/Text do React Native).
import { FlexWidget, TextWidget } from "react-native-android-widget";

import { daysUntil, dueLabel } from "@/lib/format";
import type { WidgetSummary } from "./summary";

type Scheme = "light" | "dark";

// Mesmas cores do topo da tela inicial do app
const PALETTE = {
  light: {
    bg: "#1F6F5C",
    chip: "#FFFFFF29",
    text: "#FFFFFF",
    muted: "#FFFFFFC7",
    soft: "#FFFFFFA6",
    bar: "#9FE1CB",
    warn: "#FAC775",
    late: "#FFB4A8",
  },
  dark: {
    bg: "#143F35",
    chip: "#FFFFFF1A",
    text: "#F2F0EB",
    muted: "#F2F0EBB8",
    soft: "#F2F0EB99",
    bar: "#5CC6A6",
    warn: "#F2C063",
    late: "#F2867D",
  },
} as const;

type Pal = (typeof PALETTE)[Scheme];

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const brlShort = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const money = (c: number | null) => (c == null ? "A confirmar" : brl.format(c / 100));
const moneyShort = (c: number) => brlShort.format(c / 100);
const time = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function dueColor(p: Pal, iso: string) {
  const d = daysUntil(iso);
  if (d < 0) return p.late;
  if (d <= 1) return p.warn;
  return p.muted;
}

/** Cartão base: tocar em qualquer parte abre o app */
function Shell({ p, children, padding = 14 }: { p: Pal; children: React.ReactNode; padding?: number }) {
  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        height: "match_parent",
        width: "match_parent",
        backgroundColor: p.bg,
        borderRadius: 22,
        padding,
        flexDirection: "column",
      }}
    >
      {children}
    </FlexWidget>
  );
}

function Message({ p, title, text }: { p: Pal; title: string; text: string }) {
  return (
    <Shell p={p}>
      <FlexWidget
        style={{ height: "match_parent", width: "match_parent", justifyContent: "center", flexDirection: "column" }}
      >
        <TextWidget text={title} style={{ color: p.text, fontSize: 16, fontWeight: "bold" }} />
        <TextWidget text={text} style={{ color: p.muted, fontSize: 13, marginTop: 4 }} maxLines={2} />
      </FlexWidget>
    </Shell>
  );
}

// ---------------------------------------------------------------------------
// 4x2
// ---------------------------------------------------------------------------

export function LargeWidget({
  summary,
  scheme,
  width,
  height,
}: {
  summary: WidgetSummary;
  scheme: Scheme;
  width: number;
  height: number;
}) {
  const p = PALETTE[scheme];
  if (summary.state === "signed_out")
    return <Message p={p} title="Contas de Casa" text="Entre no app para ver o que falta pagar." />;
  if (summary.state === "no_house")
    return <Message p={p} title="Contas de Casa" text="Configure a casa no app para começar." />;

  const allPaid = summary.pendingCount === 0;
  const paidRatio = summary.total > 0 ? Math.min(summary.paid / summary.total, 1) : 0;
  const innerWidth = Math.max(width - 28, 40);
  // Em widgets baixos, some primeiro o rodapé e depois a barra, para não cortar o conteúdo
  const compact = height < 150;
  const showFooter = height >= 185;

  return (
    <Shell p={p}>
      <FlexWidget style={{ width: "match_parent", flexDirection: "row", alignItems: "center" }}>
        <TextWidget text="Contas de Casa" style={{ color: p.muted, fontSize: 12, fontWeight: "500" }} />
        <FlexWidget style={{ flex: 1 }} />
        {summary.pendingCount > 0 && (
          <FlexWidget style={{ backgroundColor: p.chip, borderRadius: 99, paddingHorizontal: 9, paddingVertical: 2 }}>
            <TextWidget
              text={summary.pendingCount === 1 ? "1 conta" : `${summary.pendingCount} contas`}
              style={{ color: p.text, fontSize: 11, fontWeight: "bold" }}
            />
          </FlexWidget>
        )}
      </FlexWidget>

      <TextWidget
        text={`Falta pagar em ${summary.monthName}`}
        style={{ color: p.muted, fontSize: 12, marginTop: compact ? 4 : 8 }}
      />
      <TextWidget
        text={allPaid ? "Tudo pago" : money(summary.pending)}
        style={{ color: p.text, fontSize: compact ? 24 : 28, fontWeight: "bold" }}
        maxLines={1}
      />

      {!compact && (
        <FlexWidget
          style={{
            width: innerWidth,
            height: 6,
            backgroundColor: p.chip,
            borderRadius: 99,
            marginTop: 6,
            flexDirection: "row",
          }}
        >
          <FlexWidget
            style={{
              width: Math.max(Math.round(innerWidth * paidRatio), paidRatio > 0 ? 6 : 0),
              height: 6,
              backgroundColor: p.bar,
              borderRadius: 99,
            }}
          />
        </FlexWidget>
      )}

      <FlexWidget style={{ flex: 1, height: 6 }} />

      {summary.next ? (
        <FlexWidget
          style={{
            width: "match_parent",
            backgroundColor: p.chip,
            borderRadius: 14,
            paddingHorizontal: 11,
            paddingVertical: 7,
            flexDirection: "row",
            alignItems: "center",
          }}
        >
          <FlexWidget style={{ flex: 1, flexDirection: "column" }}>
            <TextWidget
              text={summary.next.title}
              style={{ color: p.text, fontSize: 13, fontWeight: "bold" }}
              maxLines={1}
              truncate="END"
            />
            <TextWidget
              text={`${dueLabel(summary.next.dueDate, false)} · ${summary.next.responsible}`}
              style={{ color: dueColor(p, summary.next.dueDate), fontSize: 12 }}
              maxLines={1}
            />
          </FlexWidget>
          <TextWidget
            text={money(summary.next.amount)}
            style={{ color: p.text, fontSize: 13, fontWeight: "bold", marginLeft: 8 }}
          />
        </FlexWidget>
      ) : (
        <TextWidget text={`Nenhuma conta pendente em ${summary.monthName}.`} style={{ color: p.muted, fontSize: 13 }} />
      )}

      {showFooter && (
        <FlexWidget style={{ width: "match_parent", flexDirection: "row", marginTop: 6 }}>
          <FlexWidget style={{ flex: 1 }} />
          <TextWidget
            text={
              summary.stale ? `Sem conexão · ${time(summary.updatedAt)}` : `Atualizado às ${time(summary.updatedAt)}`
            }
            style={{ color: p.soft, fontSize: 10 }}
          />
        </FlexWidget>
      )}
    </Shell>
  );
}

// ---------------------------------------------------------------------------
// 2x2
// ---------------------------------------------------------------------------

export function SmallWidget({ summary, scheme }: { summary: WidgetSummary; scheme: Scheme }) {
  const p = PALETTE[scheme];
  if (summary.state !== "ok") {
    return (
      <Message
        p={p}
        title="Contas"
        text={summary.state === "signed_out" ? "Entre no app." : "Configure a casa no app."}
      />
    );
  }
  const allPaid = summary.pendingCount === 0;
  return (
    <Shell p={p} padding={13}>
      <TextWidget text="Falta pagar" style={{ color: p.muted, fontSize: 12, fontWeight: "500" }} />
      <TextWidget
        text={allPaid ? "Tudo pago" : moneyShort(summary.pending)}
        style={{ color: p.text, fontSize: 24, fontWeight: "bold", marginTop: 6 }}
        maxLines={1}
      />
      <TextWidget
        text={`de ${moneyShort(summary.total)} em ${summary.monthName.slice(0, 3)}`}
        style={{ color: p.muted, fontSize: 12 }}
        maxLines={1}
      />
      <FlexWidget style={{ flex: 1 }} />
      {summary.next && (
        <FlexWidget
          style={{
            width: "match_parent",
            backgroundColor: p.chip,
            borderRadius: 10,
            paddingHorizontal: 8,
            paddingVertical: 5,
          }}
        >
          <TextWidget
            text={`${capitalize(dueLabel(summary.next.dueDate, false).replace("Vence ", ""))} · ${summary.next.title}`}
            style={{ color: dueColor(p, summary.next.dueDate), fontSize: 12 }}
            maxLines={1}
            truncate="END"
          />
        </FlexWidget>
      )}
    </Shell>
  );
}

/** Versões clara e escura: o Android escolhe conforme o tema do celular */
export function renderFor(name: string, summary: WidgetSummary, width: number, height: number) {
  if (name === "FaltaPagarPequeno") {
    return {
      light: <SmallWidget summary={summary} scheme="light" />,
      dark: <SmallWidget summary={summary} scheme="dark" />,
    };
  }
  return {
    light: <LargeWidget summary={summary} scheme="light" width={width} height={height} />,
    dark: <LargeWidget summary={summary} scheme="dark" width={width} height={height} />,
  };
}

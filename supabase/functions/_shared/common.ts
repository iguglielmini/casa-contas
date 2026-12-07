import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

/** Cliente com chave secreta (ignora RLS). Só roda no servidor. */
export function adminClient(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL")!;
  let key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const secretKeys = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (secretKeys) {
    try {
      const parsed = JSON.parse(secretKeys) as Record<string, string>;
      key = parsed.default ?? Object.values(parsed)[0] ?? key;
    } catch {
      // mantém a chave legada
    }
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

/** Compara o segredo enviado pelo banco em tempo constante. */
export function isAuthorized(req: Request): boolean {
  const expected = Deno.env.get("WEBHOOK_SECRET");
  const got = req.headers.get("x-webhook-secret");
  if (!expected || !got || expected.length !== got.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) {
    diff |= expected.charCodeAt(i) ^ got.charCodeAt(i);
  }
  return diff === 0;
}

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function money(cents: number | null | undefined): string {
  return cents == null ? "valor a confirmar" : brl.format(cents / 100);
}

/** "2026-12-10" -> "10/12" */
export function shortDate(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export type Member = {
  user_id: string;
  display_name: string;
  expo_push_token: string | null;
};

export async function householdMembers(
  db: SupabaseClient,
  householdId: string,
): Promise<Member[]> {
  const { data, error } = await db
    .from("members")
    .select("user_id, display_name, expo_push_token")
    .eq("household_id", householdId);
  if (error) throw error;
  return data ?? [];
}

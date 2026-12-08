import type { Session } from "@supabase/supabase-js";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from "react";

import { supabase } from "@/lib/supabase";
import type { Household, Member } from "@/lib/types";
import { refreshWidgets } from "@/widget/refresh";
import { clearWidgetCache } from "@/widget/summary";

type Profile = {
  me: Member;
  partner: Member | null;
  members: Member[];
  household: Household;
};

type AuthState = {
  session: Session | null;
  initializing: boolean;
  profile: Profile | null;
  profileLoading: boolean;
  refreshProfile: () => Promise<unknown>;
  signOut: () => Promise<void>;
  /** Nome amigável do ponto de vista de quem está usando */
  nameFor: (userId: string | null | undefined) => string;
};

const AuthContext = createContext<AuthState | null>(null);

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data: mine, error } = await supabase
    .from("members")
    .select("household_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!mine) return null;

  const [membersRes, householdRes] = await Promise.all([
    supabase.from("members").select("*").eq("household_id", mine.household_id).order("joined_at"),
    supabase.from("households").select("id, name, invite_code").eq("id", mine.household_id).single(),
  ]);
  if (membersRes.error) throw membersRes.error;
  if (householdRes.error) throw householdRes.error;

  const members = membersRes.data as Member[];
  return {
    me: members.find((m) => m.user_id === userId)!,
    partner: members.find((m) => m.user_id !== userId) ?? null,
    members,
    household: householdRes.data as Household,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null>(null);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setInitializing(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (!next) queryClient.clear();
    });
    return () => sub.subscription.unsubscribe();
  }, [queryClient]);

  const userId = session?.user.id;
  const profileQuery = useQuery({
    queryKey: ["profile", userId],
    queryFn: () => fetchProfile(userId!),
    enabled: !!userId,
    staleTime: 60_000,
  });

  const { data: profileData, isPending: profilePending, refetch: refetchProfile } = profileQuery;

  const value = useMemo<AuthState>(() => {
    const profile = profileData ?? null;
    return {
      session,
      initializing,
      profile,
      profileLoading: !!userId && profilePending,
      refreshProfile: refetchProfile,
      signOut: async () => {
        // Para de receber push neste aparelho antes de sair
        if (userId) {
          await supabase.from("members").update({ expo_push_token: null }).eq("user_id", userId);
        }
        await supabase.auth.signOut();
        // O widget passa a pedir login, sem mostrar valores da conta anterior
        await clearWidgetCache();
        refreshWidgets({ state: "signed_out" });
      },
      nameFor: (id) => {
        if (!id) return "—";
        if (id === userId) return "Você";
        return profile?.members.find((m) => m.user_id === id)?.display_name ?? "—";
      },
    };
  }, [session, initializing, profileData, profilePending, refetchProfile, userId]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth fora do AuthProvider");
  return ctx;
}

/** Atalho para telas dentro da área logada, onde o perfil sempre existe. */
export function useProfile(): Profile {
  const { profile } = useAuth();
  if (!profile) throw new Error("Perfil indisponível");
  return profile;
}

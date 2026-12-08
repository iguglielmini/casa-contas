import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  type HostInstance,
  Keyboard,
  type KeyboardEvent,
  Platform,
  ScrollView,
  type ScrollViewInstance,
  type ScrollViewProps,
  View,
} from "react-native";

/** Espaço livre entre o campo focado e o topo do teclado */
const GAP = 24;

type Ctx = { onFieldFocus: (node: HostInstance | null) => void };
const KeyboardAwareContext = createContext<Ctx | null>(null);

/** Usado pelo Field: avisa qual campo recebeu foco */
export function useKeyboardAware() {
  return useContext(KeyboardAwareContext);
}

/**
 * ScrollView que nunca deixa o teclado cobrir o campo em uso.
 *
 * No Android com tela de borda a borda a janela não encolhe quando o teclado
 * abre, então o KeyboardAvoidingView não resolve. Aqui medimos quanto do
 * ScrollView o teclado cobre, damos esse espaço extra no fim do conteúdo e
 * rolamos até o campo focado.
 */
export function KeyboardAwareScroll({
  children,
  contentContainerStyle,
  ...props
}: ScrollViewProps & { children: ReactNode }) {
  const scrollRef = useRef<ScrollViewInstance>(null);
  const contentRef = useRef<HostInstance>(null);
  const focused = useRef<HostInstance | null>(null);
  const scrollY = useRef(0);
  const viewportHeight = useRef(0);
  const keyboardTop = useRef<number | null>(null);
  const [overlap, setOverlap] = useState(0);
  const overlapRef = useRef(0);

  const ensureVisible = useCallback(() => {
    const field = focused.current;
    const content = contentRef.current;
    const scroll = scrollRef.current;
    if (!field || !content || !scroll || keyboardTop.current == null) return;

    field.measureLayout(
      content,
      (_x, y, _w, h) => {
        const visible = viewportHeight.current - overlapRef.current;
        const top = scrollY.current;
        const bottom = top + visible;
        if (y + h + GAP > bottom) {
          scroll.scrollTo({ y: y + h + GAP - visible, animated: true });
        } else if (y - GAP < top) {
          scroll.scrollTo({ y: Math.max(y - GAP, 0), animated: true });
        }
      },
      () => {},
    );
  }, []);

  // Quanto do ScrollView fica atrás do teclado
  const measureOverlap = useCallback(
    (kbTop: number) => {
      const scroll = scrollRef.current as unknown as HostInstance | null;
      if (!scroll) return;
      scroll.measureInWindow((_x, y, _w, h) => {
        const value = Math.max(0, y + h - kbTop);
        overlapRef.current = value;
        setOverlap(value);
        // Espera o espaço extra entrar no layout antes de rolar
        requestAnimationFrame(ensureVisible);
      });
    },
    [ensureVisible],
  );

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const show = Keyboard.addListener(showEvent, (e: KeyboardEvent) => {
      keyboardTop.current = e.endCoordinates.screenY;
      measureOverlap(e.endCoordinates.screenY);
    });
    const hide = Keyboard.addListener(hideEvent, () => {
      keyboardTop.current = null;
      overlapRef.current = 0;
      setOverlap(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [measureOverlap]);

  const ctx = useMemo<Ctx>(
    () => ({
      onFieldFocus: (node) => {
        focused.current = node;
        // Teclado já aberto (trocando de campo): rola na hora
        if (keyboardTop.current != null) requestAnimationFrame(ensureVisible);
      },
    }),
    [ensureVisible],
  );

  return (
    <KeyboardAwareContext.Provider value={ctx}>
      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "none"}
        {...props}
        onLayout={(e) => {
          viewportHeight.current = e.nativeEvent.layout.height;
          props.onLayout?.(e);
        }}
        onScroll={(e) => {
          scrollY.current = e.nativeEvent.contentOffset.y;
          props.onScroll?.(e);
        }}
        scrollEventThrottle={16}
        contentContainerStyle={{ flexGrow: 1 }}
      >
        {/* O estilo vai na View interna para manter gap e padding entre os campos */}
        <View ref={contentRef} collapsable={false} style={[{ flexGrow: 1 }, contentContainerStyle]}>
          {children}
        </View>
        {/* Espaço do tamanho da parte coberta, para dar para rolar até o último campo */}
        <View style={{ height: overlap }} />
      </ScrollView>
    </KeyboardAwareContext.Provider>
  );
}

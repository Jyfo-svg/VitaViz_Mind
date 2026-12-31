import { flushSync } from "react-dom";
import { captureTextOrigin, flyMessage } from "../utils/sendFlight";
import { memo, useLayoutEffect, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  AlertCircle,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  RefreshCw,
  Square,
} from "lucide-react";
import { useReducedMotion } from "../appearance";
import { isDemoMode } from "../demo/demoFlag";
import type {
  AiChatMessage,
  AiErrorInfo,
  AiToolCallSummary,
} from "../types/ai";
import { AiApiError, sendAiChat } from "../utils/aiApi";
import type { AiRuntimeConfig } from "../utils/aiConfig";
import {
  AI_MAX_MESSAGE_CHARS,
  AI_MAX_PAYLOAD_BYTES,
  formatCoveragePercent,
  formatDateRange,
  summarizeToolEvidence,
  toolLabel,
  utf8ByteLength,
} from "../utils/aiFormat";
import {
  computeLatestReplyScrollTop,
  computeLongReplyFollowScrollTop,
  computePinnedTurnScrollTop,
  computeTurnStageMinHeight,
  replyBottomInLog,
  SEND_MOTION,
  formatThinkingDots,
  groupChatTurns,
  nextThinkingDotCount,
  THINKING_DOT_INTERVAL_MS,
} from "../utils/aiTurnMotion";
import { beijingGreeting } from "../utils/beijingDate";
import { triggerHaptic } from "../utils/haptics";
import { nativeAnimationsEnabled, type BiometricStatus } from "../utils/nativeBridge";
import { createTypewriter, stepTypewriter } from "../utils/typewriter";
import type { CloudAuthState, HealthAiStatusState } from "../types/panel";
import SafeMarkdown from "./SafeMarkdown";
import VitaVizMark from "./VitaVizMark";

export interface ArchivedAiSession {
  id: string;
  conversationId?: string;
  title: string;
  updatedAt: number;
  messages: AiChatMessage[];
}

interface AiTabPageProps {
  active: boolean;
  aiRuntime: AiRuntimeConfig;
  cloudAuth: CloudAuthState;
  status: HealthAiStatusState;
  onRefreshStatus: () => void;
  onCloudLogout: () => void;
  onCloudUnauthorized: (notice?: string) => void;
  historyOpen: boolean;
  onCloseHistory: () => void;
  messages: AiChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<AiChatMessage[]>>;
  conversationId: string | undefined;
  setConversationId: React.Dispatch<React.SetStateAction<string | undefined>>;
  archivedSessions: ArchivedAiSession[];
  onRestoreSession: (session: ArchivedAiSession) => void;
  pending: boolean;
  setPending: React.Dispatch<React.SetStateAction<boolean>>;
  biometricStatus: BiometricStatus;
  biometricBusy: boolean;
  biometricMessage: string | null;
  onToggleBiometric: () => void;
  onOpenDemoFeedback?: () => void;
}

function makeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `m-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

function CompactEvidence({ toolCalls }: { toolCalls?: AiToolCallSummary[] }) {
  const [open, setOpen] = useState(false);
  const calls = toolCalls ?? [];
  if (!calls.length) return null;
  const summary = summarizeToolEvidence(calls);

  return (
    <div style={{ marginTop: 8 }}>
      <button
        type="button"
        className="vv-pill-tag"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        style={{ gap: 4, cursor: "pointer" }}
      >
        <Database size={12} />
        已核验 {summary.total} 项数据
        {open ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
      </button>
      {open && (
        <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 6 }}>
          {calls.map((c) => (
            <div
              key={c.id}
              style={{
                padding: "8px 10px",
                borderRadius: 12,
                background: "var(--vv-surface-soft)",
                border: "1px solid var(--vv-line)",
                fontSize: 12,
              }}
            >
              <strong>{toolLabel(c.name)}</strong>{" "}
              {c.success ? (
                <span className="vv-sub">
                  {formatDateRange(c.dateRange)} · 有效 {c.metadata.sampleCount} · 覆盖{" "}
                  {formatCoveragePercent(c.metadata.coverageRate).text}
                </span>
              ) : (
                <span className="vv-sub">查询失败：{c.error}</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const AiTabPage = memo(function AiTabPage({
  active,
  aiRuntime,
  cloudAuth,
  status,
  onRefreshStatus,
  onCloudLogout,
  onCloudUnauthorized,
  historyOpen,
  onCloseHistory,
  messages,
  setMessages,
  conversationId,
  setConversationId,
  archivedSessions,
  onRestoreSession,
  pending,
  setPending,
  biometricStatus,
  biometricBusy,
  biometricMessage,
  onToggleBiometric,
  onOpenDemoFeedback,
}: AiTabPageProps) {
  const reducedMotion = useReducedMotion();
  const mounted = useRef(true);
  const [inFlight, setInFlight] = useState(false);
  const motionEnabled = useRef(!reducedMotion);
  const [input, setInput] = useState("");
  const [greeting, setGreeting] = useState(() => beijingGreeting());
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [thinkingDots, setThinkingDots] = useState(1);

  // Dynamic viewport stage height so the latest turn always pins cleanly at top-right
  const [turnStageMinHeight, setTurnStageMinHeight] = useState(0);

  // Local buffered typewriter state
  const [typingId, setTypingId] = useState<string | null>(null);
  const [displayedById, setDisplayedById] = useState<Record<string, string>>({});
  const [stoppedLocallyIds, setStoppedLocallyIds] = useState<Record<string, boolean>>({});

  const pendingLockRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const typingRafRef = useRef<number | null>(null);
  const activeTypingIdRef = useRef<string | null>(null);

  // Coordinated scroll & single-bubble animation refs (zero duplicate clones, zero competing scrolls)
  const finishFlight = useRef<(() => void) | null>(null);
  const expectedScrollTopRef = useRef<number | null>(null);
  const userDetachedRef = useRef(false);
  const lastScrollTopRef = useRef(0);
  const needsScrollToLatestRef = useRef(messages.length > 0);
  const scrollAlignRafRef = useRef<number[]>([]);

  const surfaceRef = useRef<HTMLDivElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const latestTurnRef = useRef<HTMLDivElement | null>(null);
  const activeAssistantRef = useRef<HTMLDivElement | null>(null);
  const bubbleRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const turns = useMemo(() => groupChatTurns(messages), [messages]);

  const isServiceReady =
    !aiRuntime.isDisabled &&
    (!aiRuntime.isCloud || cloudAuth.authenticated) &&
    Boolean(status.health?.configured);

  const isTyping = typingId !== null;
  const isBusy = pending || isTyping;

  function applyProgrammaticScrollTop(el: HTMLElement, nextTop: number) {
    el.scrollTop = nextTop;
    const applied = el.scrollTop;
    expectedScrollTopRef.current = applied;
    lastScrollTopRef.current = applied;
  }

  useLayoutEffect(() => {
    mounted.current = true;
    const finish = () => finishFlight.current?.();
    window.addEventListener("popstate", finish);
    window.addEventListener("pagehide", finish);
    return () => {
      mounted.current = false;
      finish();
      window.removeEventListener("popstate", finish);
      window.removeEventListener("pagehide", finish);
    };
  }, []);

  useLayoutEffect(() => {
    if (!active || historyOpen || reducedMotion) finishFlight.current?.();
  }, [active, historyOpen, reducedMotion]);

  function logVerticalPads(logEl: HTMLElement) {
    const cs = getComputedStyle(logEl);
    const top = parseFloat(cs.paddingTop) || 68;
    const bottom = parseFloat(cs.paddingBottom) || 168;
    return { top, bottom };
  }

  function followGrowingReplyIfNeeded() {
    const logEl = logRef.current;
    const assistantEl = activeAssistantRef.current;
    const turnEl = latestTurnRef.current;
    if (!logEl || !turnEl || !assistantEl || userDetachedRef.current) return;
    if (finishFlight.current) return;

    const { bottom } = logVerticalPads(logEl);
    const contentBottomOffset = replyBottomInLog(logEl, assistantEl);
    const nextTop = computeLongReplyFollowScrollTop({
      userDetached: userDetachedRef.current,
      scrollTop: logEl.scrollTop,
      clientHeight: logEl.clientHeight,
      contentBottomOffset,
      bottomBreathingPx: bottom + 10,
    });
    if (nextTop != null && nextTop > logEl.scrollTop) {
      applyProgrammaticScrollTop(logEl, nextTop);
    }
  }

  function stopLocalTypewriter(markStopped = false) {
    if (typingRafRef.current != null) {
      window.cancelAnimationFrame(typingRafRef.current);
      typingRafRef.current = null;
    }
    const id = activeTypingIdRef.current;
    activeTypingIdRef.current = null;
    setTypingId(null);
    if (id && markStopped) {
      setStoppedLocallyIds((prev) => ({ ...prev, [id]: true }));
    }
  }

  function startTypewriter(msgId: string, fullText: string) {
    if (!mounted.current) return;
    stopLocalTypewriter(false);
    if (reducedMotion || !nativeAnimationsEnabled() || !active || (typeof document !== "undefined" && document.hidden)) {
      setDisplayedById((prev) => ({ ...prev, [msgId]: fullText }));
      // A complete, non-animated answer starts at its top. Never skip its opening lines.
      return;
    }

    const tw = createTypewriter(fullText);
    activeTypingIdRef.current = msgId;
    setTypingId(msgId);
    // Reveal first character immediately so the 3-dot loader transitions cleanly into content with zero empty flash
    const initial = stepTypewriter(tw, 50, performance.now());
    setDisplayedById((prev) => ({ ...prev, [msgId]: initial.text }));

    const startedAt = performance.now();
    const tick = (now: number) => {
      if (activeTypingIdRef.current !== msgId) return;
      if (typeof document !== "undefined" && document.hidden) {
        stopLocalTypewriter(true);
        return;
      }
      const res = stepTypewriter(tw, now - startedAt + 50, now);
      setDisplayedById((prev) => ({ ...prev, [msgId]: res.text }));
      if (res.shouldHaptic) {
        triggerHaptic("type");
      }
      followGrowingReplyIfNeeded();
      if (res.done) {
        typingRafRef.current = null;
        activeTypingIdRef.current = null;
        setTypingId(null);
      } else {
        typingRafRef.current = window.requestAnimationFrame(tick);
      }
    };
    typingRafRef.current = window.requestAnimationFrame(tick);
  }

  function cancelPendingScrollAlign() {
    for (const id of scrollAlignRafRef.current) {
      window.cancelAnimationFrame(id);
    }
    scrollAlignRafRef.current = [];
  }

  function alignToLatestReplyNow() {
    const logEl = logRef.current;
    const turnEl = latestTurnRef.current;
    if (!logEl || !turnEl || historyOpen || userDetachedRef.current || finishFlight.current) return;
    const { top, bottom } = logVerticalPads(logEl);
    const assistantEl = activeAssistantRef.current;
    const replyBottomOffset = assistantEl ? replyBottomInLog(logEl, assistantEl) : null;
    const nextTop = computeLatestReplyScrollTop({
      scrollHeight: logEl.scrollHeight,
      clientHeight: logEl.clientHeight,
      turnOffsetTop: turnEl.offsetTop,
      replyBottomOffset,
      topPaddingPx: top,
      bottomPaddingPx: bottom + 10,
    });
    applyProgrammaticScrollTop(logEl, nextTop);
  }

  // When mounting into an existing conversation, returning from another primary tab,
  // closing history, or restoring a session, wait until layout settles and show the latest reply.
  useLayoutEffect(() => {
    if (!active || historyOpen || turns.length === 0) {
      cancelPendingScrollAlign();
      return;
    }
    if (turns.length > 0 && !userDetachedRef.current && needsScrollToLatestRef.current) {
      alignToLatestReplyNow();
      cancelPendingScrollAlign();
      // Re-run once after frame layout/markdown/resize settles to prevent jumping back to msg 1.
      const raf1 = window.requestAnimationFrame(() => {
        if (!mounted.current || userDetachedRef.current || !needsScrollToLatestRef.current) return;
        alignToLatestReplyNow();
        const raf2 = window.requestAnimationFrame(() => {
          if (!mounted.current || userDetachedRef.current || !needsScrollToLatestRef.current) return;
          alignToLatestReplyNow();
          needsScrollToLatestRef.current = false;
          scrollAlignRafRef.current = [];
        });
        scrollAlignRafRef.current = [raf2];
      });
      scrollAlignRafRef.current = [raf1];
    }
  }, [active, historyOpen, turns.length, turnStageMinHeight]);

  // Mark for re-alignment whenever the user leaves the AI tab or opens history,
  // or resets to a new empty conversation.
  useEffect(() => {
    if (!active || historyOpen) {
      cancelPendingScrollAlign();
      if (turns.length > 0) {
        userDetachedRef.current = false;
        needsScrollToLatestRef.current = true;
      }
    }
  }, [active, historyOpen, turns.length]);

  useEffect(() => {
    if (turns.length === 0) {
      cancelPendingScrollAlign();
      userDetachedRef.current = false;
      needsScrollToLatestRef.current = false;
    }
  }, [turns.length]);

  // Stop typewriter & haptics immediately when leaving AI tab, entering background, or unmounting
  useEffect(() => {
    if (!active && activeTypingIdRef.current) {
      stopLocalTypewriter(true);
    }
  }, [active]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) finishFlight.current?.();
      if (document.hidden && activeTypingIdRef.current) {
        stopLocalTypewriter(true);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      cancelPendingScrollAlign();
      stopLocalTypewriter(false);
      finishFlight.current?.();
    };
  }, []);

  // Update Beijing greeting every 30s
  useEffect(() => {
    const id = window.setInterval(() => setGreeting(beijingGreeting()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Minimalist 3-dot loader cadence: "." -> ".." -> "..." -> "." every 400ms
  useEffect(() => {
    if (!pending || inFlight) {
      setThinkingDots(1);
      return;
    }
    setThinkingDots(1);
    const timer = window.setInterval(() => {
      setThinkingDots((prev) => nextThinkingDotCount(prev));
    }, THINKING_DOT_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [pending, inFlight]);

  // Measure visible chat viewport height for the latest-turn stage without fighting scrollTop!
  useEffect(() => {
    const el = logRef.current;
    if (!el || historyOpen) return;
    const syncStageHeight = () => {
      const { top, bottom } = logVerticalPads(el);
      const nextH = computeTurnStageMinHeight(el.clientHeight, top + bottom);
      setTurnStageMinHeight((prev) => (Math.abs(prev - nextH) >= 2 ? nextH : prev));
    };
    syncStageHeight();
    const ro = new ResizeObserver(syncStageHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, [historyOpen]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [input]);

  function handleUserScrollIntent() {
    finishFlight.current?.();
    cancelPendingScrollAlign();
    needsScrollToLatestRef.current = false;
  }

  function handleLogScroll() {
    const el = logRef.current;
    if (!el) return;
    const currentTop = el.scrollTop;
    const expected = expectedScrollTopRef.current;
    if (expected !== null && Math.abs(currentTop - expected) <= 2) {
      expectedScrollTopRef.current = null;
      lastScrollTopRef.current = currentTop;
      return;
    }
    expectedScrollTopRef.current = null;

    const prevTop = lastScrollTopRef.current;
    lastScrollTopRef.current = currentTop;

    // If user scrolls upward, detach auto-follow immediately so we never yank them back down while reading history
    if (currentTop < prevTop - 2) {
      userDetachedRef.current = true;
      return;
    }

    // Re-attach auto-follow only when user scrolls all the way back to the active reply bottom
    const distanceFromBottom = el.scrollHeight - currentTop - el.clientHeight;
    if (distanceFromBottom < 24) {
      userDetachedRef.current = false;
    }
  }

  const estimatedBytes = utf8ByteLength(
    JSON.stringify({
      message: input,
      model: "auto",
      ...(conversationId ? { conversationId } : {}),
    }),
  );
  const overLimit = input.length > AI_MAX_MESSAGE_CHARS || estimatedBytes > AI_MAX_PAYLOAD_BYTES;
  const canSend = isServiceReady && !pending && !isTyping && Boolean(input.trim()) && !overLimit;

  function handleStopAction() {
    if (pending) {
      abortRef.current?.abort();
    } else if (isTyping) {
      stopLocalTypewriter(true);
    }
  }

  async function submitMessage(rawText: string, forceNew = false) {
    const trimmed = rawText.trim();
    if (!trimmed || pending || isTyping || pendingLockRef.current || !isServiceReady) return;

    const activeConvId = forceNew ? undefined : conversationId;
    if (forceNew) setConversationId(undefined);

    const payloadBytes = utf8ByteLength(
      JSON.stringify({
        message: trimmed,
        model: "auto",
        ...(activeConvId ? { conversationId: activeConvId } : {}),
      }),
    );
    if (trimmed.length > AI_MAX_MESSAGE_CHARS || payloadBytes > AI_MAX_PAYLOAD_BYTES) return;

    pendingLockRef.current = true;
    const field = textareaRef.current;
    const animate = !reducedMotion && nativeAnimationsEnabled() && !document.hidden;
    motionEnabled.current = animate;
    const origin = animate && field && field.value.trim() === trimmed ? captureTextOrigin(field) : null;
    finishFlight.current?.();
    userDetachedRef.current = false;
    triggerHaptic("send");

    const userMsgId = makeId();
    const userMsg: AiChatMessage = {
      id: userMsgId,
      role: "user",
      content: trimmed,
      createdAt: Date.now(),
      requestedMode: "auto",
    };

    // Commit the real bubble and remove the input text in one paint. Capture
    // the keyboard-open coordinates above, before blur can change the insets.
    flushSync(() => {
      if (historyOpen) onCloseHistory();
      setInput("");
      setPending(true);
      setInFlight(Boolean(origin));
      setMessages((prev) => [...prev, userMsg]);
    });
    field?.blur();
    const log = logRef.current;
    const turn = latestTurnRef.current;
    const bubble = bubbleRefs.current.get(userMsgId);
    const landing = new Promise<void>((resolve) => {
      const landed = () => {
        finishFlight.current = null;
        if (mounted.current) setInFlight(false);
        resolve();
      };
      if (!log || !turn || !bubble) return landed();
      const finish = flyMessage({
        log, turn, bubble, origin, landed,
        scroll: top => applyProgrammaticScrollTop(log, top),
      });
      if (origin) finishFlight.current = finish;
    });

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await sendAiChat(
        {
          message: trimmed,
          model: "auto",
          conversationId: activeConvId,
        },
        controller.signal,
      );
      // Request starts in the send handler. Only presentation waits for landing.
      await landing;
      if (controller.signal.aborted) return;
      setConversationId(response.conversationId);
      const assistantId = makeId();
      setPending(false);
      setMessages((prev) => [
        ...prev,
        {
          id: assistantId,
          role: "assistant",
          content: response.answer,
          createdAt: Date.now(),
          requestedMode: "auto",
          model: response.model,
          toolCalls: response.toolCalls,
          usage: response.usage,
        },
      ]);
      startTypewriter(assistantId, response.answer);
    } catch (err) {
      await landing;
      if (controller.signal.aborted) return;
      const info: AiErrorInfo =
        err instanceof AiApiError
          ? err.info
          : {
              status: 0,
              code: "unknown",
              kind: "unknown",
              title: "请求失败",
              message: String(err),
              recoverable: true,
              retryable: true,
            };

      if (info.kind === "unauthorized" && aiRuntime.isCloud) {
        onCloudUnauthorized(info.message);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: makeId(),
          role: "assistant",
          content: "",
          createdAt: Date.now(),
          error: info,
          failedPrompt: trimmed,
          failedMode: "auto",
        },
      ]);
    } finally {
      abortRef.current = null;
      pendingLockRef.current = false;
      setPending(false);
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (canSend) void submitMessage(input);
    }
  }

  async function copyAnswer(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
    } catch {
      // Clipboard unavailable in restricted WebView
    }
  }

  function renderAssistantMessage(msg: AiChatMessage, isLatestAssistant: boolean) {
    if (msg.error) {
      return (
        <div
          key={msg.id}
          ref={isLatestAssistant ? activeAssistantRef : undefined}
          role="alert"
          style={{
            padding: 12,
            borderRadius: 16,
            background: "var(--vv-heart-bg)",
            color: "var(--vv-ink)",
            fontSize: 13,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 650 }}>
            <AlertCircle size={15} />
            {msg.error.title}
          </div>
          <p style={{ margin: "6px 0 8px", color: "var(--vv-muted)" }}>
            {msg.error.message}
          </p>
          {msg.failedPrompt && isServiceReady && (
            <button
              type="button"
              className="vv-action-btn"
              disabled={pending || isTyping}
              onClick={() =>
                void submitMessage(msg.failedPrompt!, Boolean(msg.error?.needsNewConversation))
              }
            >
              <RefreshCw size={14} />
              重试
            </button>
          )}
        </div>
      );
    }

    const isCurrentlyTyping = typingId === msg.id;
    const renderedText = msg.id in displayedById ? displayedById[msg.id] : msg.content;
    const wasStoppedLocally =
      Boolean(stoppedLocallyIds[msg.id]) && renderedText.length < msg.content.length;

    return (
      <div
        key={msg.id}
        ref={isLatestAssistant ? activeAssistantRef : undefined}
        className={`vv-ai-bubble-assistant ${isCurrentlyTyping ? "is-typing" : ""}`}
      >
        <SafeMarkdown content={renderedText} />

        {wasStoppedLocally && (
          <div className="vv-ai-stopped-row">
            <span className="vv-sub">已停止本地逐字展示（服务端回复已完整接收）</span>
            <button
              type="button"
              className="vv-pill-tag"
              style={{ cursor: "pointer" }}
              onClick={() => {
                setDisplayedById((prev) => ({ ...prev, [msg.id]: msg.content }));
                setStoppedLocallyIds((prev) => ({ ...prev, [msg.id]: false }));
              }}
            >
              展开全文
            </button>
          </div>
        )}

        {!isCurrentlyTyping && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              marginTop: 6,
            }}
          >
            <CompactEvidence toolCalls={msg.toolCalls} />
            <button
              type="button"
              className="vv-pill-tag"
              style={{ cursor: "pointer", gap: 4 }}
              onClick={() => void copyAnswer(msg.id, msg.content)}
            >
              {copiedId === msg.id ? <Check size={12} /> : <Copy size={12} />}
              {copiedId === msg.id ? "已复制" : "复制"}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="vv-ai-page">
      <div className="vv-ai-surface" ref={surfaceRef}>
        {historyOpen ? (
          <div className="vv-ai-log" role="region" aria-label="历史对话与会话状态">
            <div className="vv-card-head" style={{ paddingBottom: 8 }}>
              <h2 style={{ margin: 0, fontSize: 16 }}>历史对话</h2>
              <button type="button" className="vv-action-btn" onClick={onCloseHistory}>
                返回对话
              </button>
            </div>

            {archivedSessions.length === 0 ? (
              <p className="vv-sub" style={{ padding: "12px 2px" }}>
                暂无历史对话记录
              </p>
            ) : (
              <div>
                {archivedSessions.map((sess) => (
                  <button
                    key={sess.id}
                    type="button"
                    className="vv-history-item"
                    onClick={() => {
                      stopLocalTypewriter(false);
                      finishFlight.current?.();
                      cancelPendingScrollAlign();
                      userDetachedRef.current = false;
                      needsScrollToLatestRef.current = true;
                      onRestoreSession(sess);
                    }}
                  >
                    <strong style={{ fontSize: 14, color: "var(--vv-ink)" }}>
                      {sess.title}
                    </strong>
                    <span className="vv-sub">{sess.messages.length} 条消息</span>
                  </button>
                ))}
              </div>
            )}

            <div className="vv-account-section">
              <div className="vv-account-bar">
                <div className="vv-sub">
                  {isDemoMode
                    ? "本地体验模式 · 本地模拟 AI（零 API 费用）"
                    : isServiceReady
                      ? "授权设备已连接云端 AI 服务"
                      : "云端 AI 服务检测中或未连通"}
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  {isDemoMode && onOpenDemoFeedback && (
                    <button
                      type="button"
                      className="vv-action-btn is-primary"
                      onClick={() => {
                        onCloseHistory();
                        onOpenDemoFeedback();
                      }}
                    >
                      本地数据与隐私
                    </button>
                  )}
                  {!isDemoMode && !isServiceReady && (
                    <button
                      type="button"
                      className="vv-action-btn"
                      onClick={onRefreshStatus}
                      disabled={status.loading}
                    >
                      <RefreshCw size={14} className={status.loading ? "vv-spin" : ""} />
                      重试
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div
            className="vv-ai-log"
            ref={logRef}
            role="log"
            aria-live="polite"
            onPointerDown={handleUserScrollIntent}
            onTouchStart={handleUserScrollIntent}
            onWheel={handleUserScrollIntent}
            onScroll={handleLogScroll}
          >
            {turns.length === 0 ? (
              <div className="vv-ai-welcome">
                <VitaVizMark size={78} />
                <p className="vv-ai-greeting">{greeting}</p>
                {!isServiceReady && !status.loading && (
                  <button
                    type="button"
                    className="vv-action-btn"
                    onClick={onRefreshStatus}
                    style={{ marginTop: 4 }}
                  >
                    <RefreshCw size={14} />
                    重新检测云端 AI 状态
                  </button>
                )}
              </div>
            ) : (
              turns.map((turn, idx) => {
                const isLatest = idx === turns.length - 1;
                return (
                  <div
                    key={turn.id}
                    ref={isLatest ? latestTurnRef : undefined}
                    className={`vv-ai-turn ${isLatest ? "is-latest" : ""}`}
                    style={
                      isLatest && turnStageMinHeight > 0
                        ? { minHeight: `${turnStageMinHeight}px` }
                        : undefined
                    }
                  >
                    {turn.user && (
                      <div
                        ref={(el) => {
                          if (el) bubbleRefs.current.set(turn.user!.id, el);
                          else bubbleRefs.current.delete(turn.user!.id);
                        }}
                        className="vv-ai-bubble-user"
                      >
                        {turn.user.content}
                      </div>
                    )}

                    {turn.assistants.map((aMsg, aIdx) =>
                      renderAssistantMessage(
                        aMsg,
                        isLatest && aIdx === turn.assistants.length - 1,
                      ),
                    )}

                    {isLatest && pending && !inFlight && (
                      <div
                        className="vv-ai-thinking"
                        style={{ animationDuration: motionEnabled.current ? SEND_MOTION.dotsFadeMs + "ms" : "0ms" }}
                        role="status"
                        aria-label="思考中"
                      >
                        <span className="vv-ai-thinking-dots">
                          {formatThinkingDots(thinkingDots)}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        <div className="vv-ai-composer-float">
          <form
            className="vv-ai-composer"
            onSubmit={(e) => {
              e.preventDefault();
              if (isBusy) {
                handleStopAction();
                return;
              }
              if (canSend) void submitMessage(input);
            }}
          >
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              disabled={!isServiceReady || pending}
              aria-label="输入健康问题"
              placeholder={
                isServiceReady ? "问问你的健康数据…" : "云端 AI 暂未就绪"
              }
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
            />
            {isBusy ? (
              <button
                type="button"
                className="vv-ai-send vv-ai-stop"
                aria-label={pending ? "停止等待回复" : "停止逐字显示"}
                title={pending ? "停止等待回复" : "停止本地逐字显示"}
                onClick={handleStopAction}
              >
                <Square size={15} />
              </button>
            ) : (
              <button
                type="submit"
                className="vv-ai-send"
                aria-label="发送"
                onMouseDown={(e) => e.preventDefault()}
                disabled={!canSend}
              >
                <ArrowUp />
              </button>
            )}
          </form>
          {overLimit && (
            <div className="vv-sub" style={{ color: "var(--vv-heart)", marginTop: 4, paddingLeft: 12 }}>
              消息超出长度限制，请精简后再发送。
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

export default AiTabPage;

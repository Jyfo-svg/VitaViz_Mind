import type {
  AiAuthLoginRequest,
  AiAuthLoginResponse,
  AiAuthLogoutResponse,
  AiAuthSessionResponse,
  AiBudgetResponse,
  AiChatResponse,
  AiConsent,
  AiErrorInfo,
  AiHealthResponse,
  AiLivenessResponse,
  AiModelMode,
  AiRuntimeMode,
  AiUsageResponse,
} from "../types/ai";

import {
  demoFetchAiBudget,
  demoFetchAiHealth,
  demoFetchAiSession,
  demoFetchAiUsage,
  demoSendAiChat,
} from "../demo/demoStore";



import { getAiRuntimeConfig, type AiRuntimeConfig } from "./aiConfig";

import { AI_MAX_PAYLOAD_BYTES, utf8ByteLength, validateChatPayload } from "./aiFormat";

const CHAT_TIMEOUT_MS = 150_000;

const STATUS_TIMEOUT_MS = 8_000;

const AUTH_TIMEOUT_MS = 12_000;

export interface AiRequestOptions {
  signal?: AbortSignal;
  config?: AiRuntimeConfig;
}

export class AiApiError extends Error {
  readonly info: AiErrorInfo;
  constructor(info: AiErrorInfo) {
    super(info.message);
    this.name = "AiApiError";
    this.info = info;
  }
}

function normalizeOptions(signalOrOptions?: AbortSignal | AiRequestOptions): AiRequestOptions {
  if (!signalOrOptions) return {};
  if (typeof AbortSignal !== "undefined" && signalOrOptions instanceof AbortSignal) {
    return { signal: signalOrOptions };
  }
  return signalOrOptions as AiRequestOptions;
}

function parseRetryAfter(raw: string | null): number | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (/^\d+$/.test(trimmed)) {
    const sec = Number(trimmed);
    return Number.isFinite(sec) && sec > 0 ? sec : undefined;
  }
  const ts = Date.parse(trimmed);
  if (Number.isFinite(ts)) {
    const diff = Math.ceil((ts - Date.now()) / 1000);
    return diff > 0 ? diff : undefined;
  }
  return undefined;
}

const DIAGNOSTIC_HINTS: Record<string, string> = {
  consent_shape: "授权字段格式不符合契约要求",
  consent_dates: "授权起止日期无效、倒置或超过今日",
  tool_count: "授权工具数量超出允许范围",
  tool_grant: "包含未支持或重复的工具授权项",
  unexpected_metrics: "当前工具不支持附带 metrics 指标列表",
  comparison_needs_two_days: "双周期对比至少需要 2 天日期跨度",
  metric_grant: "趋势或周期对比工具缺少有效的指标选择",
  consent_span: "超过 31 天的窗口仅允许单独授权趋势工具按月汇总",
  calls_after_limit: "模型在达到工具调用上限后仍尝试调用工具",
};

export function mapHttpError(
  status: number,
  body: Record<string, unknown> | null,
  options?: { mode?: AiRuntimeMode; retryAfterSec?: number },
): AiErrorInfo {
  const mode: AiRuntimeMode = options?.mode ?? getAiRuntimeConfig().mode;
  const isCloud = mode === "cloud";
  const retryAfterSec = options?.retryAfterSec;
  const code = typeof body?.error === "string" ? body.error : `http_${status}`;
  const reason = typeof body?.diagnostic === "string" && /^[a-z_]{1,60}$/.test(body.diagnostic) ? body.diagnostic : "";
  const reasonHint = reason
    ? (DIAGNOSTIC_HINTS[reason] ? `${DIAGNOSTIC_HINTS[reason]}（${reason}）` : `原因：${reason}`)
    : "";
  const rawMessage = typeof body?.message === "string" ? body.message.trim() : "";
  const serverMessage = rawMessage
    ? (reason ? `${rawMessage}（${DIAGNOSTIC_HINTS[reason] ? `${DIAGNOSTIC_HINTS[reason]}: ${reason}` : reason}）` : rawMessage)
    : "";

  if (status === 401) {
    if (code === "totp_required") {
      return {
        status,
        code: "totp_required",
        kind: "totp_required",
        title: "需要两步验证码",
        message: serverMessage || "当前账号已开启两步验证，请输入 6 位动态验证码（TOTP）。",
        recoverable: true,
        retryable: false,
      };
    }
    if (code === "invalid_credentials") {
      return {
        status,
        code: "invalid_credentials",
        kind: "invalid_credentials",
        title: "身份验证未通过",
        message: serverMessage || "密码或两步验证码不正确，请检查后重试。",
        recoverable: true,
        retryable: false,
      };
    }
    return {
      status,
      code: "unauthorized",
      kind: "unauthorized",
      title: "登录状态已失效",
      message: serverMessage || "当前登录凭证已过期或已注销，请重新登录个人账号。",
      recoverable: true,
      retryable: false,
    };
  }

  if (status === 404 || code === "conversation_expired") {
    return {
      status,
      code: code === "not_found" ? "not_found" : "conversation_expired",
      kind: "conversation_expired",
      title: "会话已过期",
      message:
        serverMessage ||
        (isCloud
          ? "当前云端会话已过期（空闲 30 分钟后失效），请开启新对话继续提问。"
          : "当前本地会话已过期或 AI 服务已重启（空闲 30 分钟后失效），请开启新对话继续提问。"),
      recoverable: true,
      needsNewConversation: true,
      retryable: false,
    };
  }

  if (status === 409 || code === "conversation_busy") {
    return {
      status,
      code: "conversation_busy",
      kind: "conversation_busy",
      title: "会话处理中",
      message: serverMessage || "当前会话正在处理上一条分析请求，请等待完成后再发送。",
      recoverable: true,
      retryable: true,
    };
  }

  if (status === 402 || code === "insufficient_balance") {
    return {
      status,
      code: "insufficient_balance",
      kind: "insufficient_balance",
      title: "模型额度不足",
      message: serverMessage || "DeepSeek 账户余额不足，请检查账户额度后再试。",
      recoverable: true,
      retryable: false,
    };
  }

  if (status === 426 || code === "version_too_old" || code === "min_version_required") {
    return {
      status,
      code: "version_too_old",
      kind: "origin_forbidden",
      title: "应用版本过低",
      message: serverMessage || "当前应用版本低于服务端最低准入要求，请升级至最新版本后再访问。",
      recoverable: false,
      retryable: false,
    };
  }

  if (status === 403 && (code === "device_revoked" || code === "device_not_authorized")) {
    return {
      status,
      code,
      kind: "origin_forbidden",
      title: code === "device_revoked" ? "设备权限已撤销" : "设备未获访问授权",
      message:
        serverMessage ||
        (code === "device_revoked"
          ? "当前设备的正式服务访问权限已被撤销，请联系管理员重新授权。"
          : "当前设备尚未获得访问正式生产服务的授权。"),
      recoverable: false,
      retryable: false,
    };
  }

  if (status === 403 || code === "local_only" || code === "origin_forbidden") {
    if (code === "origin_forbidden" || (isCloud && code !== "local_only")) {
      return {
        status,
        code: "origin_forbidden",
        kind: "origin_forbidden",
        title: "跨域来源未授权",
        message:
          serverMessage ||
          "当前前端页面域名不在云端 AI 服务的 CORS 允许列表中，请核对服务端 CORS_ALLOWED_ORIGINS 配置。",
        recoverable: false,
        retryable: false,
      };
    }
    return {
      status,
      code: "local_only",
      kind: "local_only",
      title: "访问被本地守卫拒绝",
      message: serverMessage || "AI 服务仅接受来自本机同源开发页面的请求，请通过本地开发地址访问。",
      recoverable: false,
      retryable: false,
    };
  }

  if (status === 413 || code === "payload_too_large") {
    return {
      status,
      code: "payload_too_large",
      kind: "payload_too_large",
      title: "请求内容过大",
      message: serverMessage || "请求体超过 8 KiB 上限，请缩短问题后重新发送。",
      recoverable: true,
      retryable: false,
    };
  }

  if (status === 415 || code === "json_required") {
    return {
      status,
      code: "json_required",
      kind: "json_required",
      title: "请求格式错误",
      message: serverMessage || "AI 接口仅接受 application/json 请求体。",
      recoverable: true,
      retryable: false,
    };
  }

  if (status === 429) {
    if (code === "auth_locked") {
      return {
        status,
        code: "auth_locked",
        kind: "auth_locked",
        title: "登录已暂时锁定",
        message:
          serverMessage ||
          (retryAfterSec
            ? `登录失败次数过多，请等待 ${retryAfterSec} 秒后再试。`
            : "登录失败次数过多，请稍后再试。"),
        recoverable: true,
        retryable: false,
        retryAfterSec,
      };
    }
    if (code === "budget_exceeded") {
      return {
        status,
        code: "budget_exceeded",
        kind: "budget_exceeded",
        title: "费用已达预算上限",
        message: serverMessage || "今日或本月费用已达上限，请查看用量面板或稍后再试。",
        recoverable: true,
        retryable: false,
      };
    }
    if (code === "concurrency_limit") {
      return {
        status,
        code: "concurrency_limit",
        kind: "concurrency_limit",
        title: "并发请求过多",
        message: serverMessage || "当前已有正在执行的分析请求，请等待其完成后再发送。",
        recoverable: true,
        retryable: true,
        retryAfterSec,
      };
    }
    if (code === "conversation_limit") {
      return {
        status,
        code,
        kind: "conversation_limit",
        title: "并发会话已满",
        message: serverMessage || "当前活跃会话数量已达上限（64 个），请稍后再试。",
        recoverable: true,
        retryable: true,
      };
    }
    if (code === "rate_limit") {
      return {
        status,
        code,
        kind: "rate_limit",
        title: isCloud ? "请求频率受限" : "本机请求过于频繁",
        message:
          serverMessage ||
          (isCloud
            ? "已触发云端接口频率保护，请稍等片刻后重试。"
            : "已触发本机每分钟请求频率保护，请稍等片刻后重试。"),
        recoverable: true,
        retryable: true,
        retryAfterSec,
      };
    }
    return {
      status,
      code: "rate_limited",
      kind: "rate_limited",
      title: "上游触发限流",
      message: serverMessage || "DeepSeek 上游触发限流，请稍后重试。",
      recoverable: true,
      retryable: true,
      retryAfterSec,
    };
  }

  if (status === 504 || code === "timeout") {
    return {
      status,
      code: "timeout",
      kind: "timeout",
      title: "分析请求超时",
      message: serverMessage || "上游模型或工具分析响应超时，建议缩小查询时间范围后重试。",
      recoverable: true,
      retryable: true,
    };
  }

  if (status === 503) {
    if (code === "auth_not_configured") {
      return {
        status,
        code: "auth_not_configured",
        kind: "auth_not_configured",
        title: "云端账号认证未配置",
        message: serverMessage || "云端服务尚未配置个人登录密码哈希（AI_AUTH_PASSWORD_HASH），暂时无法登录。",
        recoverable: false,
        retryable: false,
      };
    }
    if (code === "database_error") {
      return {
        status,
        code: "database_error",
        kind: "database_error",
        title: isCloud ? "云端健康库尚未就绪" : "只读健康库不可用",
        message:
          serverMessage ||
          (isCloud
            ? "云端只读健康数据库尚未完成同步或暂时不可用。不勾选健康工具时，纯文本对话仍可正常使用。"
            : "无法读取本地健康数据库，请检查数据库文件状态后重试。"),
        recoverable: true,
        retryable: true,
      };
    }
    if (code === "missing_key") {
      return {
        status,
        code,
        kind: "missing_key",
        title: "未配置 DeepSeek 密钥",
        message:
          serverMessage ||
          (isCloud
            ? "云端服务尚未配置 DEEPSEEK_API_KEY，请在服务端环境变量中配置并重启容器。"
            : "请在服务端配置 DEEPSEEK_API_KEY 或 .env.ai.local，然后重启 AI 服务。"),
        recoverable: true,
        retryable: false,
      };
    }
    if (code === "invalid_model_config") {
      return {
        status,
        code,
        kind: "invalid_model_config",
        title: "模型配置无效",
        message: serverMessage || "请检查服务端的 DeepSeek 模型配置，然后重启 AI 服务。",
        recoverable: true,
        retryable: false,
      };
    }
    if (code === "ai_service_unreachable") {
      return {
        status,
        code,
        kind: "service_unreachable",
        title: isCloud ? "云端 AI 服务不可用" : "AI 服务未启动",
        message:
          serverMessage ||
          (isCloud
            ? "暂时无法连接到云端 AI 服务，请稍后重试或检查服务器运行状态。"
            : "无法连接到本地 Health AI 服务（127.0.0.1:3002），请先运行 npm run dev:ai。"),
        recoverable: true,
        retryable: true,
      };
    }
    return {
      status,
      code,
      kind: "service_unreachable",
      title: isCloud ? "云端 AI 服务暂时不可用" : "AI 服务暂时不可用",
      message: serverMessage || "AI 服务暂时不可用，请稍后重试。",
      recoverable: true,
      retryable: true,
    };
  }

  if (status === 502) {
    if (code === "invalid_tool_protocol") {
      return {
        status,
        code,
        kind: "invalid_tool_protocol",
        title: "工具调用协议异常",
        message: serverMessage || "模型返回了无法验证的工具调用格式，已安全拦截，请重新发送。",
        recoverable: true,
        retryable: true,
      };
    }
    if (code === "authentication") {
      return {
        status,
        code,
        kind: "authentication",
        title: "DeepSeek 身份验证失败",
        message:
          serverMessage ||
          (isCloud
            ? "云端 DeepSeek 密钥无效或已失效，请检查服务端环境变量配置。"
            : "DeepSeek 密钥无效或已失效，请检查服务端 .env.ai.local 配置。"),
        recoverable: true,
        retryable: false,
      };
    }
    return {
      status,
      code: "upstream_error",
      kind: "upstream_error",
      title: "上游响应异常",
      message: serverMessage || "DeepSeek 返回了异常或未完成的响应，请重试。",
      recoverable: true,
      retryable: true,
    };
  }

  if (status === 400 || code === "invalid_arguments" || code === "consent_required") {
    if (code === "consent_required") {
      return {
        status,
        code: "consent_required",
        kind: "consent_required",
        title: "请先确认隐私授权",
        message: serverMessage || "发送前请核对授权日期和指标，并勾选隐私同意。",
        recoverable: true,
        retryable: false,
      };
    }
    if (code === "call_limit") {
      return {
        status,
        code: "call_limit",
        kind: "unknown",
        title: "工具调用超出单轮上限",
        message:
          serverMessage ||
          (reasonHint
            ? `本次分析工具调用超出单轮上限：${reasonHint}。请缩小查询范围或分步提问。`
            : "本次分析的工具调用次数超出单轮上限，请缩小日期范围或分步提问后重试。"),
        recoverable: true,
        retryable: true,
      };
    }
    if (code === "unknown_tool") {
      return {
        status,
        code: "unknown_tool",
        kind: "invalid_arguments",
        title: "工具未在授权范围内",
        message:
          serverMessage ||
          (reasonHint ? `模型请求了未授权工具：${reasonHint}` : "模型请求了未授权的健康数据工具，请核对授权范围后重试。"),
        recoverable: true,
        retryable: false,
      };
    }
    if (code === "invalid_request") {
      return {
        status,
        code: "invalid_request",
        kind: "invalid_arguments",
        title: "请求体格式无效",
        message: serverMessage || "请求 JSON 格式无效，请刷新页面后重试。",
        recoverable: true,
        retryable: false,
      };
    }
    const localMismatchHint =
      !isCloud && !reason && !serverMessage
        ? "若本地 127.0.0.1:3002 运行的是旧版 AI 服务（不支持 consent 字段），请从当前工作区重启 npm run dev:ai 或通过 VITE_AI_API_BASE 连接云端 G-1 服务。"
        : "";
    return {
      status,
      code: "invalid_arguments",
      kind: "invalid_arguments",
      title: "参数校验未通过",
      message:
        serverMessage ||
        (reasonHint
          ? `请求参数不符合契约要求：${reasonHint}`
          : localMismatchHint
            ? `请求参数不符合契约要求。${localMismatchHint}`
            : "请求参数不符合契约要求，请检查输入内容或日期范围后重试。"),
      recoverable: true,
      retryable: false,
    };
  }

  return {
    status,
    code,
    kind: "unknown",
    title: `请求失败 (${status})`,
    message: serverMessage || "AI 请求发生未知错误，请稍后重试。",
    recoverable: true,
    retryable: true,
  };
}

export function mapNetworkError(
  err: unknown,
  userAborted: boolean,
  mode: AiRuntimeMode = getAiRuntimeConfig().mode,
): AiErrorInfo {
  if (userAborted) {
    return {
      status: 0,
      code: "aborted",
      kind: "aborted",
      title: "已取消等待",
      message: "已停止等待本次响应。若服务端仍在处理当前会话，稍等几秒再续聊即可避免并发冲突。",
      recoverable: true,
      retryable: true,
    };
  }
  if (err instanceof DOMException && err.name === "TimeoutError") {
    return {
      status: 504,
      code: "timeout",
      kind: "timeout",
      title: "等待响应超时",
      message: "浏览器等待超时仍未收到完整回复，请检查网络或缩小查询范围后重试。",
      recoverable: true,
      retryable: true,
    };
  }
  if (mode === "cloud") {
    return {
      status: 503,
      code: "ai_service_unreachable",
      kind: "service_unreachable",
      title: "无法连接云端 AI 服务",
      message: "连接云端 AI 接口失败，请检查网络连接、HTTPS 证书或云端服务运行状态后重试。",
      recoverable: true,
      retryable: true,
    };
  }
  return {
    status: 503,
    code: "ai_service_unreachable",
    kind: "service_unreachable",
    title: "无法连接本地 AI 服务",
    message: "未检测到运行中的本地 Health AI 服务（127.0.0.1:3002），请确认已执行 npm run dev:ai。",
    recoverable: true,
    retryable: true,
  };
}

export async function fetchAiSession(
  signalOrOptions?: AbortSignal | AiRequestOptions,
): Promise<AiAuthSessionResponse> {
  return demoFetchAiSession();
}

export async function fetchAiHealth(
  signalOrOptions?: AbortSignal | AiRequestOptions,
): Promise<AiHealthResponse> {
  return demoFetchAiHealth();
}

export async function sendAiChat(
  params: { message: string; model: AiModelMode; conversationId?: string; consent?: AiConsent },
  signalOrOptions?: AbortSignal | AiRequestOptions,
): Promise<AiChatResponse> {
  const options = normalizeOptions(signalOrOptions);
  try {
      return await demoSendAiChat(params, options.signal);
    } catch (err) {
      throw new AiApiError(mapNetworkError(err, Boolean(options.signal?.aborted), "local"));
    }
}

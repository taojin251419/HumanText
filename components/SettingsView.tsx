'use client';

import React, { useState } from 'react';
import {
  Activity,
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  Trash2,
} from 'lucide-react';
import type {
  ApiCallUsage,
  ConnectionTestResult,
  DeepSeekModelId,
  ModelRoutingPolicy,
  ServerConfigInfo,
  UsageLedger,
} from '@/lib/types';

interface SettingsViewProps {
  theme: 'light' | 'dark';
  onSetTheme: (theme: 'light' | 'dark') => void;
  serverConfig: ServerConfigInfo | null;
  usageLedger: UsageLedger;
  historyCount: number;
  styleCount: number;
  onUpdateRoutingPolicy: (partial: Partial<ModelRoutingPolicy>) => Promise<void>;
  onResetRoutingPolicy: () => Promise<void>;
  onConnectionTestUsage: (usage: ApiCallUsage) => void;
  onClearAllData: () => void;
}

const ACTION_LABELS: Record<
  'diagnose' | 'optimize' | 'style_extract' | 'connection_test',
  string
> = {
  diagnose: '文章诊断',
  optimize: '多阶段润色',
  style_extract: '个人风格提取',
  connection_test: 'API 连接测试',
};

const ROUTING_FIELDS: Array<{
  key: keyof Pick<
    ModelRoutingPolicy,
    'diagnose' | 'standardOptimize' | 'deepOptimize' | 'styleExtract'
  >;
  label: string;
  desc: string;
  defaultLabel: string;
}> = [
  {
    key: 'diagnose',
    label: '文章诊断（13 维特征识别）',
    desc: '快速结构化分析与原文高亮定位',
    defaultLabel: '默认 Flash',
  },
  {
    key: 'standardOptimize',
    label: '普通润色（轻度润色 / 口语化）',
    desc: '低延迟流畅改写，默认关闭思考模式',
    defaultLabel: '默认 Flash',
  },
  {
    key: 'deepOptimize',
    label: '深度润色（深度 / 专栏 / 商业 / 自定义）',
    desc: '高信息密度结构重塑与精准表达优化',
    defaultLabel: '默认 Pro',
  },
  {
    key: 'styleExtract',
    label: '个人风格提取（9 维文风档案）',
    desc: '跨多篇原创样本提炼稳定写作特征',
    defaultLabel: '默认 Pro',
  },
];

export default function SettingsView({
  theme,
  onSetTheme,
  serverConfig,
  usageLedger,
  historyCount,
  styleCount,
  onUpdateRoutingPolicy,
  onResetRoutingPolicy,
  onConnectionTestUsage,
  onClearAllData,
}: SettingsViewProps) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearedFeedback, setClearedFeedback] = useState(false);

  // API Connection Test state
  const [testModel, setTestModel] = useState<DeepSeekModelId>('deepseek-flash');
  const [isTestingConn, setIsTestingConn] = useState(false);
  const [connResult, setConnResult] = useState<ConnectionTestResult | null>(null);

  // Admin Model Routing save status
  const [routingSaving, setRoutingSaving] = useState(false);
  const [routingFeedback, setRoutingFeedback] = useState<string | null>(null);
  const [routingError, setRoutingError] = useState<string | null>(null);

  const handleConfirmClearAll = () => {
    onClearAllData();
    setConfirmClear(false);
    setClearedFeedback(true);
    setTimeout(() => setClearedFeedback(false), 3000);
  };

  const handleTestConnection = async () => {
    setIsTestingConn(true);
    setConnResult(null);
    try {
      const res = await fetch('/api/health/test-connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: testModel }),
      });
      const data = (await res.json()) as Partial<ConnectionTestResult> & { error?: string };
      if (!res.ok && typeof data.ok !== 'boolean') {
        setConnResult({
          ok: false,
          provider: 'DeepSeek Official API',
          baseUrl: serverConfig?.baseUrl ?? 'https://api.deepseek.com',
          model: testModel,
          latencyMs: 0,
          message: data.error || '连接测试失败。',
          testedAt: new Date().toISOString(),
        });
        return;
      }
      setConnResult(data as ConnectionTestResult);
      if (data.usage) {
        onConnectionTestUsage(data.usage);
      }
    } catch {
      setConnResult({
        ok: false,
        provider: 'DeepSeek Official API',
        baseUrl: serverConfig?.baseUrl ?? 'https://api.deepseek.com',
        model: testModel,
        latencyMs: 0,
        message: '无法连接本地服务端接口，请确认服务正在运行。',
        testedAt: new Date().toISOString(),
      });
    } finally {
      setIsTestingConn(false);
    }
  };

  const handleRoutingChange = async (partial: Partial<ModelRoutingPolicy>) => {
    setRoutingSaving(true);
    setRoutingError(null);
    setRoutingFeedback(null);
    try {
      await onUpdateRoutingPolicy(partial);
      setRoutingFeedback('已更新管理员模型路由配置');
      setTimeout(() => setRoutingFeedback(null), 2200);
    } catch (err) {
      setRoutingError(err instanceof Error ? err.message : '更新模型路由失败。');
    } finally {
      setRoutingSaving(false);
    }
  };

  const handleResetRouting = async () => {
    setRoutingSaving(true);
    setRoutingError(null);
    setRoutingFeedback(null);
    try {
      await onResetRoutingPolicy();
      setRoutingFeedback('已恢复默认模型路由策略');
      setTimeout(() => setRoutingFeedback(null), 2200);
    } catch (err) {
      setRoutingError(err instanceof Error ? err.message : '恢复默认路由失败。');
    } finally {
      setRoutingSaving(false);
    }
  };

  const routing = serverConfig?.routingPolicy;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="border-b border-[#E4E0D8] px-5 py-3.5 dark:border-[#2B2E2B] sm:px-6">
        <h1 className="text-[16px] font-semibold tracking-tight text-[#1E1F1E] dark:text-[#EAE9E4]">
          设置、DeepSeek 服务管理与数据隐私
        </h1>
        <p className="mt-0.5 text-xs text-[#6B6E6A] dark:text-[#8E928E]">
          管理外观主题、测试 DeepSeek 官方 API 连通性、调整任务模型路由、查看 Token 与费用估算及本地数据
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-6">
        <div className="mx-auto max-w-4xl space-y-8">
          {/* Appearance */}
          <section className="space-y-3">
            <h2 className="text-xs font-semibold text-[#5C605C] dark:text-[#989C98]">
              外观模式
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => onSetTheme('light')}
                className={`flex items-center justify-between rounded-md border p-4 text-left transition-colors ${
                  theme === 'light'
                    ? 'border-[#3E6B53] bg-[#EEF4F0] dark:border-[#6FA687]'
                    : 'border-[#E4E0D8] bg-[#FCFBF8] hover:border-[#CBC6BC] dark:border-[#2B2E2B] dark:bg-[#1B1D1B]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Sun className="h-4 w-4 text-[#3E6B53]" />
                  <div>
                    <div className="text-sm font-medium text-[#1E1F1E] dark:text-[#EAE9E4]">
                      浅色纸张模式
                    </div>
                    <div className="text-xs text-[#6B6E6A] dark:text-[#8E928E]">
                      米白色画布与石墨黑正文，适合长时间白天阅读编辑
                    </div>
                  </div>
                </div>
                {theme === 'light' && <Check className="h-4 w-4 text-[#3E6B53]" />}
              </button>

              <button
                type="button"
                onClick={() => onSetTheme('dark')}
                className={`flex items-center justify-between rounded-md border p-4 text-left transition-colors ${
                  theme === 'dark'
                    ? 'border-[#6FA687] bg-[#1E2B23]'
                    : 'border-[#E4E0D8] bg-[#FCFBF8] hover:border-[#CBC6BC] dark:border-[#2B2E2B] dark:bg-[#1B1D1B]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Moon className="h-4 w-4 text-[#7EB596]" />
                  <div>
                    <div className="text-sm font-medium text-[#1E1F1E] dark:text-[#EAE9E4]">
                      深色石墨模式
                    </div>
                    <div className="text-xs text-[#6B6E6A] dark:text-[#8E928E]">
                      低眩光暖炭灰背景，保护夜间写作视觉舒适度
                    </div>
                  </div>
                </div>
                {theme === 'dark' && <Check className="h-4 w-4 text-[#7EB596]" />}
              </button>
            </div>
          </section>

          {/* DeepSeek Official Service Overview & API Connection Test */}
          <section className="space-y-3">
            <h2 className="text-xs font-semibold text-[#5C605C] dark:text-[#989C98]">
              DeepSeek 官方 API 配置与连通性测试
            </h2>

            <div className="grid grid-cols-1 gap-px overflow-hidden rounded-md border border-[#E4E0D8] bg-[#E4E0D8] dark:border-[#2B2E2B] dark:bg-[#2B2E2B] sm:grid-cols-2 lg:grid-cols-4">
              <div className="bg-[#FCFBF8] p-4 dark:bg-[#1B1D1B]">
                <div className="text-xs text-[#6B6E6A] dark:text-[#8E928E]">官方接口地址</div>
                <div className="font-tabular mt-1 truncate text-xs font-medium text-[#1E1F1E] dark:text-[#EAE9E4]">
                  {serverConfig?.baseUrl ?? 'https://api.deepseek.com'}
                </div>
              </div>
              <div className="bg-[#FCFBF8] p-4 dark:bg-[#1B1D1B]">
                <div className="text-xs text-[#6B6E6A] dark:text-[#8E928E]">主模型 / 快速模型</div>
                <div className="font-tabular mt-1 text-xs font-medium text-[#1E1F1E] dark:text-[#EAE9E4]">
                  {serverConfig
                    ? `${serverConfig.proModel} / ${serverConfig.flashModel}`
                    : 'deepseek-v4-pro / deepseek-flash'}
                </div>
              </div>
              <div className="bg-[#FCFBF8] p-4 dark:bg-[#1B1D1B]">
                <div className="text-xs text-[#6B6E6A] dark:text-[#8E928E]">频率限流 / 单日上限</div>
                <div className="font-tabular mt-1 text-xs font-medium text-[#1E1F1E] dark:text-[#EAE9E4]">
                  {serverConfig
                    ? `${serverConfig.rateLimitPerMinute} 次/分 · ${serverConfig.dailyCallsUsed} / ${serverConfig.dailyCallLimit} 次/日`
                    : '读取中…'}
                </div>
              </div>
              <div className="bg-[#FCFBF8] p-4 dark:bg-[#1B1D1B]">
                <div className="text-xs text-[#6B6E6A] dark:text-[#8E928E]">服务端密钥状态</div>
                <div className="mt-1 text-xs font-medium text-[#1E1F1E] dark:text-[#EAE9E4]">
                  {serverConfig === null
                    ? '检查中…'
                    : serverConfig.apiKeyConfigured
                    ? 'DEEPSEEK_API_KEY 已配置'
                    : '未检测到 DEEPSEEK_API_KEY'}
                </div>
              </div>
            </div>

            {/* Connection Test Bar */}
            <div className="space-y-3 rounded-md border border-[#E4E0D8] bg-[#FCFBF8] p-4 dark:border-[#2B2E2B] dark:bg-[#1B1D1B]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-medium text-[#1E1F1E] dark:text-[#EAE9E4]">
                    API 连接测试
                  </div>
                  <p className="text-[11.5px] text-[#6B6E6A] dark:text-[#8E928E]">
                    向 DeepSeek 官方接口发起轻量探测请求，验证服务端密钥、网络连通性与所选模型可用性
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    aria-label="选择测试模型"
                    value={testModel}
                    onChange={(e) => setTestModel(e.target.value as DeepSeekModelId)}
                    className="rounded-md border border-[#DCD8CF] bg-[#F7F6F2] px-2.5 py-1.5 text-xs text-[#1E1F1E] focus:border-[#3E6B53] focus:outline-none dark:border-[#323632] dark:bg-[#161716] dark:text-[#EAE9E4]"
                  >
                    <option value="deepseek-flash">deepseek-flash</option>
                    <option value="deepseek-v4-pro">deepseek-v4-pro</option>
                  </select>

                  <button
                    type="button"
                    onClick={handleTestConnection}
                    disabled={isTestingConn}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#3E6B53] px-3.5 py-1.5 text-xs font-medium text-[#F7F6F2] transition-colors hover:bg-[#315743] disabled:opacity-55 whitespace-nowrap"
                  >
                    {isTestingConn ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Activity className="h-3.5 w-3.5" />
                    )}
                    {isTestingConn ? '测试中…' : '测试连接'}
                  </button>
                </div>
              </div>

              {connResult && (
                <div
                  role="status"
                  className={`flex items-start gap-2 rounded-md border p-3 text-xs ${
                    connResult.ok
                      ? 'border-[#CFE0D5] bg-[#EDF5F0] text-[#2B523D] dark:border-[#2A3F32] dark:bg-[#1B2A21] dark:text-[#98C8AC]'
                      : 'border-[#DFC0C0] bg-[#FAF0F0] text-[#8C3333] dark:border-[#4F2D2D] dark:bg-[#2A1B1B] dark:text-[#EAA8A8]'
                  }`}
                >
                  {connResult.ok ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  )}
                  <div className="space-y-0.5">
                    <div className="font-medium">{connResult.message}</div>
                    <div className="font-tabular text-[11px] opacity-80">
                      端点：{connResult.baseUrl} · 模型：{connResult.model}
                      {connResult.usage ? ` · Tokens: ${connResult.usage.totalTokens}` : ''}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Admin Model Routing Controls */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-[#5C605C] dark:text-[#989C98]">
                管理员模型分配策略（仅限 DeepSeek 官方模型）
              </h2>
              <button
                type="button"
                onClick={handleResetRouting}
                disabled={routingSaving}
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-[#5C605C] hover:bg-[#EAE7DF] hover:text-[#1E1F1E] disabled:opacity-40 dark:text-[#989C98] dark:hover:bg-[#242724] dark:hover:text-[#EAE9E4] whitespace-nowrap"
              >
                <RotateCcw className="h-3 w-3" />
                恢复默认路由
              </button>
            </div>

            <div className="divide-y divide-[#ECE9E1] rounded-md border border-[#E4E0D8] bg-[#FCFBF8] dark:divide-[#272A27] dark:border-[#2B2E2B] dark:bg-[#1B1D1B]">
              {ROUTING_FIELDS.map((item) => (
                <div
                  key={item.key}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[#1E1F1E] dark:text-[#EAE9E4]">
                      {item.label}
                    </div>
                    <div className="mt-0.5 text-[11.5px] text-[#6B6E6A] dark:text-[#8E928E]">
                      {item.desc} · {item.defaultLabel}
                    </div>
                  </div>

                  <select
                    aria-label={`${item.label} 使用模型`}
                    disabled={!routing || routingSaving}
                    value={routing?.[item.key] ?? (item.key === 'diagnose' || item.key === 'standardOptimize' ? 'deepseek-flash' : 'deepseek-v4-pro')}
                    onChange={(e) =>
                      handleRoutingChange({
                        [item.key]: e.target.value as DeepSeekModelId,
                      })
                    }
                    className="font-tabular rounded-md border border-[#DCD8CF] bg-[#F7F6F2] px-2.5 py-1.5 text-xs font-medium text-[#1E1F1E] focus:border-[#3E6B53] focus:outline-none disabled:opacity-50 dark:border-[#323632] dark:bg-[#161716] dark:text-[#EAE9E4]"
                  >
                    <option value="deepseek-flash">deepseek-flash</option>
                    <option value="deepseek-v4-pro">deepseek-v4-pro</option>
                  </select>
                </div>
              ))}

              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div>
                  <div className="text-xs font-medium text-[#1E1F1E] dark:text-[#EAE9E4]">
                    深度写作任务启用思考模式（Thinking Mode）
                  </div>
                  <div className="mt-0.5 text-[11.5px] text-[#6B6E6A] dark:text-[#8E928E]">
                    普通写作与诊断任务默认关闭思考模式，以降低费用与响应延迟；仅在需要极高推理深度时按需开启
                  </div>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#3C3F3C] dark:text-[#D5D7D2]">
                  <input
                    type="checkbox"
                    aria-label="深度写作任务启用思考模式"
                    disabled={!routing || routingSaving}
                    checked={Boolean(routing?.enableThinkingOnDeep)}
                    onChange={(e) =>
                      handleRoutingChange({
                        enableThinkingOnDeep: e.target.checked,
                      })
                    }
                    className="h-3.5 w-3.5 accent-[#3E6B53]"
                  />
                  <span>{routing?.enableThinkingOnDeep ? '已开启' : '默认关闭'}</span>
                </label>
              </div>
            </div>

            {routingFeedback && (
              <p className="text-xs text-[#2B523D] dark:text-[#98C8AC]">{routingFeedback}</p>
            )}
            {routingError && (
              <p role="alert" className="text-xs text-[#8C3333] dark:text-[#EAA8A8]">
                {routingError}
              </p>
            )}
          </section>

          {/* Real API Call, Token Usage & Cost Estimation Ledger */}
          <section className="space-y-3">
            <h2 className="text-xs font-semibold text-[#5C605C] dark:text-[#989C98]">
              实际模型调用次数、Token 用量与费用估算
            </h2>

            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-[#E4E0D8] bg-[#E4E0D8] dark:border-[#2B2E2B] dark:bg-[#2B2E2B] sm:grid-cols-4">
              <div className="bg-[#FCFBF8] p-4 dark:bg-[#1B1D1B]">
                <div className="text-xs text-[#6B6E6A] dark:text-[#8E928E]">累计 API 调用</div>
                <div className="font-tabular mt-1 text-lg font-semibold text-[#1E1F1E] dark:text-[#EAE9E4]">
                  {usageLedger.totalCalls.toLocaleString()}
                </div>
              </div>
              <div className="bg-[#FCFBF8] p-4 dark:bg-[#1B1D1B]">
                <div className="text-xs text-[#6B6E6A] dark:text-[#8E928E]">输入 Tokens</div>
                <div className="font-tabular mt-1 text-lg font-semibold text-[#1E1F1E] dark:text-[#EAE9E4]">
                  {usageLedger.totalInputTokens.toLocaleString()}
                </div>
              </div>
              <div className="bg-[#FCFBF8] p-4 dark:bg-[#1B1D1B]">
                <div className="text-xs text-[#6B6E6A] dark:text-[#8E928E]">输出 Tokens</div>
                <div className="font-tabular mt-1 text-lg font-semibold text-[#1E1F1E] dark:text-[#EAE9E4]">
                  {usageLedger.totalOutputTokens.toLocaleString()}
                </div>
              </div>
              <div className="bg-[#FCFBF8] p-4 dark:bg-[#1B1D1B]">
                <div className="text-xs text-[#6B6E6A] dark:text-[#8E928E]">累计费用估算</div>
                <div className="font-tabular mt-1 text-base font-semibold text-[#1E1F1E] dark:text-[#EAE9E4]">
                  ¥{usageLedger.estimatedCostCny.toFixed(4)}
                </div>
                <div className="font-tabular text-[11px] text-[#7B7F7B] dark:text-[#8A8E8A]">
                  ≈ ${usageLedger.estimatedCostUsd.toFixed(5)}
                </div>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-[#6B6E6A] dark:text-[#8E928E]">
              {serverConfig?.pricingReferenceNote ??
                'Token 用量直接来自 DeepSeek 官方 API 返回值，费用按单价参考估算。'}
            </p>

            {usageLedger.recentEvents.length > 0 && (
              <div className="overflow-x-auto rounded-md border border-[#E4E0D8] bg-[#FCFBF8] dark:border-[#2B2E2B] dark:bg-[#1B1D1B]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#ECE9E1] text-[#6B6E6A] dark:border-[#272A27] dark:text-[#8E928E]">
                    <tr>
                      <th className="px-3.5 py-2.5 font-medium">时间</th>
                      <th className="px-3.5 py-2.5 font-medium">任务</th>
                      <th className="px-3.5 py-2.5 font-medium">模型</th>
                      <th className="px-3.5 py-2.5 text-right font-medium">调用</th>
                      <th className="px-3.5 py-2.5 text-right font-medium">总 Tokens</th>
                      <th className="px-3.5 py-2.5 text-right font-medium">估算费用</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECE9E1] dark:divide-[#262926]">
                    {usageLedger.recentEvents.slice(0, 10).map((ev) => (
                      <tr key={ev.id}>
                        <td className="font-tabular px-3.5 py-2 text-[#6B6E6A] dark:text-[#8E928E]">
                          {new Date(ev.timestamp).toLocaleTimeString('zh-CN')}
                        </td>
                        <td className="px-3.5 py-2 text-[#1E1F1E] dark:text-[#EAE9E4]">
                          {ACTION_LABELS[ev.action] ?? ev.action}
                        </td>
                        <td className="font-tabular px-3.5 py-2 text-[#5C605C] dark:text-[#9CA09C]">
                          {ev.model}
                        </td>
                        <td className="font-tabular px-3.5 py-2 text-right text-[#1E1F1E] dark:text-[#EAE9E4]">
                          {ev.calls}
                        </td>
                        <td className="font-tabular px-3.5 py-2 text-right text-[#1E1F1E] dark:text-[#EAE9E4]">
                          {ev.totalTokens.toLocaleString()}
                        </td>
                        <td className="font-tabular px-3.5 py-2 text-right text-[#5C605C] dark:text-[#9CA09C]">
                          ¥{(ev.estimatedCostCny ?? 0).toFixed(4)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Privacy & One-Click Wipe */}
          <section className="space-y-3">
            <h2 className="text-xs font-semibold text-[#5C605C] dark:text-[#989C98]">
              数据与隐私管理
            </h2>

            <div className="space-y-4 rounded-md border border-[#E4E0D8] bg-[#FCFBF8] p-5 dark:border-[#2B2E2B] dark:bg-[#1B1D1B]">
              <div className="flex items-start gap-2.5 text-xs leading-relaxed text-[#4E524E] dark:text-[#A9ADA9]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#3E6B53] dark:text-[#7EB596]" />
                <div className="space-y-1">
                  <p>1. 当前无需注册账号。你的个人风格配置与主动保存的历史记录仅存放在当前浏览器的本地存储中。</p>
                  <p>2. 执行诊断、润色或风格提取时，文章通过服务端安全调用 DeepSeek 官方 API（https://api.deepseek.com）处理，不会回退或转发至任何其他模型供应商；服务端严格禁止在日志中记录文章全文与 API Key。</p>
                  <p>3. API Key 仅通过服务端环境变量 DEEPSEEK_API_KEY 管理，永不暴露至浏览器前端或代码仓库。</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ECE9E1] pt-4 dark:border-[#272A27]">
                <div className="text-xs text-[#6B6E6A] dark:text-[#8E928E]">
                  当前本地数据：
                  <span className="font-tabular text-[#1E1F1E] dark:text-[#EAE9E4]">
                    {historyCount} 条历史记录 · {styleCount} 个风格档案 · {usageLedger.totalCalls} 次调用统计
                  </span>
                </div>

                {!confirmClear ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#DFC0C0] bg-[#FAF0F0] px-3.5 py-1.5 text-xs font-medium text-[#8C3333] transition-colors hover:bg-[#F3DFDF] dark:border-[#523030] dark:bg-[#2A1B1B] dark:text-[#EAA8A8] dark:hover:bg-[#382222] whitespace-nowrap"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    一键清空全部本地数据
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[#8C3333] dark:text-[#EAA8A8]">
                      确认清空历史、风格库、草稿与统计？
                    </span>
                    <button
                      type="button"
                      onClick={handleConfirmClearAll}
                      className="rounded-md bg-[#8C3333] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#732828] whitespace-nowrap"
                    >
                      确认清空
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="rounded-md border border-[#DCD8CF] px-3 py-1.5 text-xs text-[#5C605C] hover:bg-[#EFECE6] dark:border-[#363A36] dark:text-[#B4B8B4] whitespace-nowrap"
                    >
                      取消
                    </button>
                  </div>
                )}
              </div>

              {clearedFeedback && (
                <div className="flex items-center gap-2 text-xs text-[#2B523D] dark:text-[#98C8AC]">
                  <Check className="h-3.5 w-3.5" />
                  <span>已清空全部本地历史记录、个人风格档案、草稿与调用统计。</span>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

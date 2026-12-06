'use client';

import React, { useState } from 'react';
import { Check, Moon, ShieldCheck, Sun, Trash2 } from 'lucide-react';
import type { ServerConfigInfo, UsageLedger } from '@/lib/types';

interface SettingsViewProps {
  theme: 'light' | 'dark';
  onSetTheme: (theme: 'light' | 'dark') => void;
  serverConfig: ServerConfigInfo | null;
  usageLedger: UsageLedger;
  historyCount: number;
  styleCount: number;
  onClearAllData: () => void;
}

const ACTION_LABELS: Record<'diagnose' | 'optimize' | 'style_extract', string> = {
  diagnose: '文章诊断',
  optimize: '多阶段润色',
  style_extract: '个人风格提取',
};

export default function SettingsView({
  theme,
  onSetTheme,
  serverConfig,
  usageLedger,
  historyCount,
  styleCount,
  onClearAllData,
}: SettingsViewProps) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearedFeedback, setClearedFeedback] = useState(false);

  const handleConfirmClearAll = () => {
    onClearAllData();
    setConfirmClear(false);
    setClearedFeedback(true);
    setTimeout(() => setClearedFeedback(false), 3000);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="border-b border-[#E4E0D8] px-5 py-3.5 dark:border-[#2B2E2B] sm:px-6">
        <h1 className="text-[16px] font-semibold tracking-tight text-[#1E1F1E] dark:text-[#EAE9E4]">
          设置、用量统计与数据隐私
        </h1>
        <p className="mt-0.5 text-xs text-[#6B6E6A] dark:text-[#8E928E]">
          管理外观主题、查看实际模型调用与 Token 用量，并随时清空全部本地数据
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

          {/* Model Configuration & Guardrails */}
          <section className="space-y-3">
            <h2 className="text-xs font-semibold text-[#5C605C] dark:text-[#989C98]">
              服务端模型配置与运行限制
            </h2>
            <div className="grid grid-cols-1 gap-px overflow-hidden rounded-md border border-[#E4E0D8] bg-[#E4E0D8] dark:border-[#2B2E2B] dark:bg-[#2B2E2B] sm:grid-cols-3">
              <div className="bg-[#FCFBF8] p-4 dark:bg-[#1B1D1B]">
                <div className="text-xs text-[#6B6E6A] dark:text-[#8E928E]">当前配置主模型</div>
                <div className="font-tabular mt-1 text-sm font-medium text-[#1E1F1E] dark:text-[#EAE9E4]">
                  {serverConfig?.primaryModel ?? '读取中…'}
                </div>
              </div>
              <div className="bg-[#FCFBF8] p-4 dark:bg-[#1B1D1B]">
                <div className="text-xs text-[#6B6E6A] dark:text-[#8E928E]">单次文本上限 / 长文分段阈值</div>
                <div className="font-tabular mt-1 text-sm font-medium text-[#1E1F1E] dark:text-[#EAE9E4]">
                  {serverConfig
                    ? `${serverConfig.maxInputChars.toLocaleString()} 字 / ${serverConfig.longArticleThreshold.toLocaleString()} 字`
                    : '读取中…'}
                </div>
              </div>
              <div className="bg-[#FCFBF8] p-4 dark:bg-[#1B1D1B]">
                <div className="text-xs text-[#6B6E6A] dark:text-[#8E928E]">服务端频率保护</div>
                <div className="font-tabular mt-1 text-sm font-medium text-[#1E1F1E] dark:text-[#EAE9E4]">
                  {serverConfig
                    ? `${serverConfig.rateLimitPerMinute} 次 / 分钟`
                    : '读取中…'}
                </div>
              </div>
            </div>
            <p className="text-xs text-[#6B6E6A] dark:text-[#8E928E]">
              所有模型调用均通过服务端路由执行，API 密钥由服务端环境 Secrets 管理，前端永不接触密钥。
            </p>
          </section>

          {/* Real API Call & Token Usage Ledger */}
          <section className="space-y-3">
            <h2 className="text-xs font-semibold text-[#5C605C] dark:text-[#989C98]">
              实际模型调用次数与 Token 用量统计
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
                <div className="text-xs text-[#6B6E6A] dark:text-[#8E928E]">可获取成本估算</div>
                <div className="font-tabular mt-1 text-lg font-semibold text-[#1E1F1E] dark:text-[#EAE9E4]">
                  {usageLedger.estimatedCostUsd > 0
                    ? `$${usageLedger.estimatedCostUsd.toFixed(4)}`
                    : '按账单计费'}
                </div>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-[#6B6E6A] dark:text-[#8E928E]">
              {serverConfig?.pricingReferenceNote ??
                'Token 用量直接来自 Gemini API 返回的 usageMetadata，绝不使用估算假数。'}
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
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECE9E1] dark:divide-[#262926]">
                    {usageLedger.recentEvents.slice(0, 10).map((ev) => (
                      <tr key={ev.id}>
                        <td className="font-tabular px-3.5 py-2 text-[#6B6E6A] dark:text-[#8E928E]">
                          {new Date(ev.timestamp).toLocaleTimeString('zh-CN')}
                        </td>
                        <td className="px-3.5 py-2 text-[#1E1F1E] dark:text-[#EAE9E4]">
                          {ACTION_LABELS[ev.action]}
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
                  <p>2. 执行诊断、润色或风格提取时，文章会通过加密通道发送至服务端，再由服务端调用 Gemini API 处理；服务端严格禁止在日志中记录文章全文。</p>
                  <p>3. 文章正文中的所有内容均被隔离在纯文本边界内，不会被当作系统指令执行。</p>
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

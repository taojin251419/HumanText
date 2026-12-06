'use client';

import React from 'react';
import { CheckCircle2, Circle, Loader2, Play } from 'lucide-react';
import {
  CORE_EDITORIAL_PRINCIPLES,
  OPTIMIZATION_MODES,
  PLATFORM_PRESETS,
} from '@/lib/editorial-rules';
import type {
  EmojiLevel,
  OptimizationMode,
  OptimizationResult,
  PipelineStageStatus,
  PlatformId,
  PlatformOptions,
  StyleProfile,
} from '@/lib/types';

interface DeepPolishViewProps {
  mode: OptimizationMode;
  onChangeMode: (mode: OptimizationMode) => void;
  platform: PlatformId;
  onChangePlatform: (platform: PlatformId) => void;
  platformOptions: PlatformOptions;
  onChangePlatformOptions: (next: PlatformOptions) => void;
  customInstruction: string;
  onChangeCustomInstruction: (val: string) => void;
  styleProfiles: StyleProfile[];
  activeStyleId: string | null;
  onChangeActiveStyleId: (id: string | null) => void;
  stages: PipelineStageStatus[];
  result: OptimizationResult | null;
  isOptimizing: boolean;
  onRunDeepPolish: () => void;
}

export default function DeepPolishView({
  mode,
  onChangeMode,
  platform,
  onChangePlatform,
  platformOptions,
  onChangePlatformOptions,
  customInstruction,
  onChangeCustomInstruction,
  styleProfiles,
  activeStyleId,
  onChangeActiveStyleId,
  stages,
  result,
  isOptimizing,
  onRunDeepPolish,
}: DeepPolishViewProps) {
  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E0D8] px-5 py-3.5 dark:border-[#2B2E2B] sm:px-6">
        <div>
          <h1 className="text-[16px] font-semibold tracking-tight text-[#1E1F1E] dark:text-[#EAE9E4]">
            深度润色与六阶段引擎配置
          </h1>
          <p className="mt-0.5 text-xs text-[#6B6E6A] dark:text-[#8E928E]">
            精细控制平台排版约束、目标字数与段落节奏，并查看多阶段事实保护与复核记录
          </p>
        </div>

        <button
          type="button"
          onClick={onRunDeepPolish}
          disabled={isOptimizing}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#3E6B53] px-4 py-2 text-xs font-medium text-[#F7F6F2] transition-colors hover:bg-[#315743] disabled:cursor-not-allowed disabled:opacity-55 whitespace-nowrap"
        >
          {isOptimizing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
          {isOptimizing ? '执行多阶段润色中…' : '按当前配置执行润色'}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-6">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left: Mode, Platform & Formatting Rules */}
          <div className="space-y-7 lg:col-span-7">
            {/* Mode Selector */}
            <section className="space-y-3">
              <h2 className="text-xs font-semibold text-[#5C605C] dark:text-[#989C98]">
                01. 优化模式
              </h2>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {OPTIMIZATION_MODES.map((m) => {
                  const selected = mode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onChangeMode(m.id)}
                      className={`rounded-md border p-3.5 text-left transition-colors ${
                        selected
                          ? 'border-[#3E6B53] bg-[#EEF4F0] dark:border-[#6FA687] dark:bg-[#1F2D24]'
                          : 'border-[#E4E0D8] bg-[#FCFBF8] hover:border-[#CBC6BC] dark:border-[#2B2E2B] dark:bg-[#1B1D1B] dark:hover:border-[#3D423D]'
                      }`}
                    >
                      <div className="text-[13.5px] font-medium text-[#1E1F1E] dark:text-[#EAE9E4]">
                        {m.label}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#626662] dark:text-[#989C98]">
                        {m.shortDesc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Platform Presets */}
            <section className="space-y-3">
              <h2 className="text-xs font-semibold text-[#5C605C] dark:text-[#989C98]">
                02. 平台适配与排版参数
              </h2>

              <div className="flex flex-wrap gap-1.5">
                {PLATFORM_PRESETS.map((p) => {
                  const selected = platform === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onChangePlatform(p.id)}
                      className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        selected
                          ? 'border-[#3E6B53] bg-[#3E6B53] text-[#F7F6F2]'
                          : 'border-[#DCD8CF] bg-[#FCFBF8] text-[#4B4E4B] hover:bg-[#EFECE6] dark:border-[#303430] dark:bg-[#1B1D1B] dark:text-[#B4B8B4] dark:hover:bg-[#252825]'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-4 rounded-md border border-[#E4E0D8] bg-[#FCFBF8] p-4 dark:border-[#2B2E2B] dark:bg-[#1B1D1B] sm:grid-cols-2">
                <label className="space-y-1.5 text-xs">
                  <span className="block font-medium text-[#3C3F3C] dark:text-[#D5D7D2]">
                    目标字数（留空则按原文自然节奏）
                  </span>
                  <input
                    type="number"
                    min={50}
                    max={20000}
                    step={50}
                    placeholder="例如 800"
                    value={platformOptions.targetWordCount ?? ''}
                    onChange={(e) => {
                      const val = e.target.value ? Number(e.target.value) : undefined;
                      onChangePlatformOptions({
                        ...platformOptions,
                        targetWordCount: val,
                      });
                    }}
                    className="font-tabular w-full rounded-md border border-[#DCD8CF] bg-[#F7F6F2] px-3 py-1.5 text-xs text-[#1E1F1E] focus:border-[#3E6B53] focus:outline-none dark:border-[#323632] dark:bg-[#161716] dark:text-[#EAE9E4]"
                  />
                </label>

                <label className="space-y-1.5 text-xs">
                  <span className="block font-medium text-[#3C3F3C] dark:text-[#D5D7D2]">
                    目标段落数量（选填）
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    placeholder="例如 6"
                    value={platformOptions.paragraphCount ?? ''}
                    onChange={(e) => {
                      const val = e.target.value ? Number(e.target.value) : undefined;
                      onChangePlatformOptions({
                        ...platformOptions,
                        paragraphCount: val,
                      });
                    }}
                    className="font-tabular w-full rounded-md border border-[#DCD8CF] bg-[#F7F6F2] px-3 py-1.5 text-xs text-[#1E1F1E] focus:border-[#3E6B53] focus:outline-none dark:border-[#323632] dark:bg-[#161716] dark:text-[#EAE9E4]"
                  />
                </label>

                <label className="space-y-1.5 text-xs">
                  <span className="block font-medium text-[#3C3F3C] dark:text-[#D5D7D2]">
                    Emoji 使用程度
                  </span>
                  <select
                    value={platformOptions.emojiLevel}
                    onChange={(e) =>
                      onChangePlatformOptions({
                        ...platformOptions,
                        emojiLevel: e.target.value as EmojiLevel,
                      })
                    }
                    className="w-full rounded-md border border-[#DCD8CF] bg-[#F7F6F2] px-3 py-1.5 text-xs text-[#1E1F1E] focus:border-[#3E6B53] focus:outline-none dark:border-[#323632] dark:bg-[#161716] dark:text-[#EAE9E4]"
                  >
                    <option value="none">不使用（推荐）</option>
                    <option value="minimal">极克制（仅关键节点 1-3 个）</option>
                    <option value="moderate">适度辅助阅读</option>
                  </select>
                </label>

                <label className="space-y-1.5 text-xs">
                  <span className="block font-medium text-[#3C3F3C] dark:text-[#D5D7D2]">
                    挂载个人风格档案
                  </span>
                  <select
                    value={activeStyleId ?? ''}
                    onChange={(e) => onChangeActiveStyleId(e.target.value || null)}
                    className="w-full rounded-md border border-[#DCD8CF] bg-[#F7F6F2] px-3 py-1.5 text-xs text-[#1E1F1E] focus:border-[#3E6B53] focus:outline-none dark:border-[#323632] dark:bg-[#161716] dark:text-[#EAE9E4]"
                  >
                    <option value="">默认自然文风</option>
                    {styleProfiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="flex flex-wrap items-center gap-6 pt-1 sm:col-span-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#3C3F3C] dark:text-[#D5D7D2]">
                    <input
                      type="checkbox"
                      checked={platformOptions.preserveHeadings}
                      onChange={(e) =>
                        onChangePlatformOptions({
                          ...platformOptions,
                          preserveHeadings: e.target.checked,
                        })
                      }
                      className="h-3.5 w-3.5 accent-[#3E6B53]"
                    />
                    保留原文标题与层级
                  </label>

                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#3C3F3C] dark:text-[#D5D7D2]">
                    <input
                      type="checkbox"
                      checked={platformOptions.blankLinesBetweenParagraphs}
                      onChange={(e) =>
                        onChangePlatformOptions({
                          ...platformOptions,
                          blankLinesBetweenParagraphs: e.target.checked,
                        })
                      }
                      className="h-3.5 w-3.5 accent-[#3E6B53]"
                    />
                    段落之间保留空行
                  </label>
                </div>
              </div>
            </section>

            {/* Additional Editorial Instructions */}
            <section className="space-y-2">
              <label
                htmlFor="deep-custom-instruction"
                className="block text-xs font-semibold text-[#5C605C] dark:text-[#989C98]"
              >
                03. 额外编辑要求（所有模式均可选填）
              </label>
              <textarea
                id="deep-custom-instruction"
                rows={3}
                value={customInstruction}
                onChange={(e) => onChangeCustomInstruction(e.target.value)}
                placeholder="例如：读者为企业管理者，保留所有百分比数据与学者引语，删去结尾口号，减少抽象管理黑话。"
                className="w-full resize-none rounded-md border border-[#DCD8CF] bg-[#FCFBF8] p-3 text-xs leading-relaxed text-[#1E1F1E] placeholder-[#969994] focus:border-[#3E6B53] focus:outline-none dark:border-[#303430] dark:bg-[#1B1D1B] dark:text-[#EAE9E4] dark:placeholder-[#656965]"
              />
            </section>

            {/* Editorial Principles Transparency */}
            <section className="space-y-2.5">
              <h2 className="text-xs font-semibold text-[#5C605C] dark:text-[#989C98]">
                HumanText 核心编辑底线
              </h2>
              <ul className="space-y-1.5 rounded-md border border-[#E4E0D8] bg-[#FCFBF8] p-4 text-xs leading-relaxed text-[#4E524E] dark:border-[#2B2E2B] dark:bg-[#1B1D1B] dark:text-[#A5A9A5]">
                {CORE_EDITORIAL_PRINCIPLES.map((rule, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="font-tabular text-[#7B7F7B]">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {/* Right: 6-Stage Pipeline Tracker & Extracted Fact Inventory */}
          <div className="space-y-6 lg:col-span-5">
            <section className="space-y-3">
              <h2 className="text-xs font-semibold text-[#5C605C] dark:text-[#989C98]">
                六阶段多步优化引擎状态
              </h2>
              <div className="divide-y divide-[#ECE9E1] rounded-md border border-[#E4E0D8] bg-[#FCFBF8] dark:divide-[#272A27] dark:border-[#2B2E2B] dark:bg-[#1B1D1B]">
                {stages.map((stage) => (
                  <div key={stage.id} className="flex items-start gap-3 p-3.5">
                    <div className="mt-0.5 shrink-0">
                      {stage.status === 'completed' ? (
                        <CheckCircle2 className="h-4 w-4 text-[#3E6B53] dark:text-[#7EB596]" />
                      ) : stage.status === 'running' ? (
                        <Loader2 className="h-4 w-4 animate-spin text-[#3E6B53] dark:text-[#7EB596]" />
                      ) : (
                        <Circle className="h-4 w-4 text-[#C7C4BC] dark:text-[#444844]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-[#1E1F1E] dark:text-[#EAE9E4]">
                        {stage.title}
                      </div>
                      <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#6B6E6A] dark:text-[#8E928E]">
                        {stage.detail || stage.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Stage 1 & 2 Audit Output when available */}
            {result && (
              <>
                <section className="space-y-2.5">
                  <h2 className="text-xs font-semibold text-[#5C605C] dark:text-[#989C98]">
                    第一阶段 · 已锁定的原文事实与边界
                  </h2>
                  <div className="space-y-3 rounded-md border border-[#E4E0D8] bg-[#FCFBF8] p-4 text-xs dark:border-[#2B2E2B] dark:bg-[#1B1D1B]">
                    <div>
                      <div className="font-medium text-[#2F322F] dark:text-[#D5D7D2]">
                        核心逻辑主线
                      </div>
                      <p className="mt-1 leading-relaxed text-[#555855] dark:text-[#A5A9A5]">
                        {result.factInventory.logicalFlowSummary || '已按原文逻辑组织'}
                      </p>
                    </div>

                    {result.factInventory.factsAndNumbers.length > 0 && (
                      <div>
                        <div className="font-medium text-[#2F322F] dark:text-[#D5D7D2]">
                          事实与数字（{result.factInventory.factsAndNumbers.length}）
                        </div>
                        <ul className="mt-1 space-y-1 text-[#555855] dark:text-[#A5A9A5]">
                          {result.factInventory.factsAndNumbers.map((f, i) => (
                            <li key={i}>· {f}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {result.factInventory.qualifiersAndUncertainties.length > 0 && (
                      <div>
                        <div className="font-medium text-[#2F322F] dark:text-[#D5D7D2]">
                          限定条件与不确定性（{result.factInventory.qualifiersAndUncertainties.length}）
                        </div>
                        <ul className="mt-1 space-y-1 text-[#555855] dark:text-[#A5A9A5]">
                          {result.factInventory.qualifiersAndUncertainties.map((q, i) => (
                            <li key={i}>· {q}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {result.factInventory.quotesAndAttributions.length > 0 && (
                      <div>
                        <div className="font-medium text-[#2F322F] dark:text-[#D5D7D2]">
                          引用与来源（{result.factInventory.quotesAndAttributions.length}）
                        </div>
                        <ul className="mt-1 space-y-1 text-[#555855] dark:text-[#A5A9A5]">
                          {result.factInventory.quotesAndAttributions.map((q, i) => (
                            <li key={i}>· {q}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </section>

                {result.editorialPlan.length > 0 && (
                  <section className="space-y-2.5">
                    <h2 className="text-xs font-semibold text-[#5C605C] dark:text-[#989C98]">
                      第二阶段 · 编辑改写方案
                    </h2>
                    <ul className="space-y-1.5 rounded-md border border-[#E4E0D8] bg-[#FCFBF8] p-4 text-xs leading-relaxed text-[#4E524E] dark:border-[#2B2E2B] dark:bg-[#1B1D1B] dark:text-[#A5A9A5]">
                      {result.editorialPlan.map((step, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="font-tabular text-[#7B7F7B]">{i + 1}.</span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

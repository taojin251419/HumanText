'use client';

import React, { useMemo, useState } from 'react';
import { ArrowRight, Info, Loader2, ScanSearch, Square } from 'lucide-react';
import { DIAGNOSTIC_CATEGORIES, DIAGNOSIS_DISCLAIMER } from '@/lib/editorial-rules';
import { computeTextHighlights } from '@/lib/text-utils';
import type { DiagnosisResult, DiagnosticCategoryId } from '@/lib/types';

interface DiagnoseViewProps {
  originalText: string;
  onChangeOriginalText: (val: string) => void;
  diagnosis: DiagnosisResult | null;
  isDiagnosing: boolean;
  error: string | null;
  onRunDiagnosis: () => void;
  onCancelTask: () => void;
  onGoToWorkbench: () => void;
}

export default function DiagnoseView({
  originalText,
  onChangeOriginalText,
  diagnosis,
  isDiagnosing,
  error,
  onRunDiagnosis,
  onCancelTask,
  onGoToWorkbench,
}: DiagnoseViewProps) {
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<DiagnosticCategoryId | 'all'>('all');

  const filteredIssues = useMemo(() => {
    if (!diagnosis) return [];
    if (categoryFilter === 'all') return diagnosis.issues;
    return diagnosis.issues.filter((i) => i.category === categoryFilter);
  }, [diagnosis, categoryFilter]);

  const segments = useMemo(
    () => computeTextHighlights(originalText, filteredIssues),
    [originalText, filteredIssues]
  );

  const presentCategories = useMemo(() => {
    if (!diagnosis) return [];
    const counts = new Map<DiagnosticCategoryId, number>();
    for (const issue of diagnosis.issues) {
      counts.set(issue.category, (counts.get(issue.category) ?? 0) + 1);
    }
    return DIAGNOSTIC_CATEGORIES.filter((c) => counts.has(c.id)).map((c) => ({
      ...c,
      count: counts.get(c.id) ?? 0,
    }));
  }, [diagnosis]);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E0D8] px-5 py-3.5 dark:border-[#2B2E2B] sm:px-6">
        <div>
          <h1 className="text-[16px] font-semibold tracking-tight text-[#1E1F1E] dark:text-[#EAE9E4]">
            AI 文风特征诊断
          </h1>
          <p className="mt-0.5 text-xs text-[#6B6E6A] dark:text-[#8E928E]">
            识别 13 类机械表达、模板结构与翻译腔特征，在原文中逐句高亮并说明修改依据
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {isDiagnosing && (
            <button
              type="button"
              onClick={onCancelTask}
              aria-label="取消当前诊断"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#DFC0C0] bg-[#FAF0F0] px-3 py-2 text-xs font-medium text-[#8C3333] transition-colors hover:bg-[#F3DFDF] dark:border-[#523030] dark:bg-[#2A1B1B] dark:text-[#EAA8A8] whitespace-nowrap"
            >
              <Square className="h-3 w-3 fill-current" />
              取消
            </button>
          )}
          <button
            type="button"
            onClick={onRunDiagnosis}
            disabled={isDiagnosing}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#3E6B53] px-3.5 py-2 text-xs font-medium text-[#F7F6F2] transition-colors hover:bg-[#315743] disabled:cursor-not-allowed disabled:opacity-55 whitespace-nowrap"
          >
            {isDiagnosing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ScanSearch className="h-3.5 w-3.5" />
            )}
            {isDiagnosing ? '正在诊断…' : '开始文风诊断'}
          </button>

          <button
            type="button"
            onClick={onGoToWorkbench}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D8D4CB] bg-[#FCFBF8] px-3 py-2 text-xs font-medium text-[#3C3F3C] transition-colors hover:bg-[#EFECE6] dark:border-[#353935] dark:bg-[#222522] dark:text-[#D5D7D2] dark:hover:bg-[#2B2E2B] whitespace-nowrap"
          >
            前往润色
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Disclaimer Strip */}
      <div className="flex items-center gap-2 border-b border-[#E4E0D8] bg-[#F3F1EC] px-5 py-2 text-xs text-[#555855] dark:border-[#2B2E2B] dark:bg-[#1B1D1B] dark:text-[#9CA09C] sm:px-6">
        <Info className="h-3.5 w-3.5 shrink-0 text-[#3E6B53] dark:text-[#7EB596]" />
        <span>{diagnosis?.disclaimer ?? DIAGNOSIS_DISCLAIMER}</span>
      </div>

      {error && (
        <div
          role="alert"
          className="mx-5 mt-4 rounded-md border border-[#DFC0C0] bg-[#FAF0F0] px-4 py-2.5 text-xs text-[#8C3333] dark:border-[#4F2D2D] dark:bg-[#2A1B1B] dark:text-[#EAA8A8] sm:mx-6"
        >
          {error}
        </div>
      )}

      {/* Dual Pane: Highlighted Original Left, Structured Issues Right */}
      <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-[#E4E0D8] overflow-hidden dark:divide-[#2B2E2B] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        {/* Left: Highlighted Original Article */}
        <div className="flex min-h-0 flex-col bg-[#FCFBF8] dark:bg-[#191B19] lg:col-span-7">
          <div className="flex items-center justify-between border-b border-[#ECE9E1] px-5 py-2.5 text-xs text-[#6B6E6A] dark:border-[#262926] dark:text-[#8E928E]">
            <span>原文诊断高亮视图（点击高亮片段可定位修改依据）</span>
            {diagnosis && (
              <span className="font-tabular">
                共识别 {diagnosis.issues.length} 处文风特征
              </span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
            {!originalText.trim() ? (
              <div className="space-y-3">
                <label
                  htmlFor="diagnose-textarea"
                  className="block text-xs font-medium text-[#5C605C] dark:text-[#989C98]"
                >
                  直接在此粘贴文章进行 13 维文风诊断
                </label>
                <textarea
                  id="diagnose-textarea"
                  value={originalText}
                  onChange={(e) => onChangeOriginalText(e.target.value)}
                  placeholder="请粘贴需要诊断的文章内容（建议 100 字以上）…"
                  rows={12}
                  className="w-full resize-none rounded-md border border-[#E4E0D8] bg-[#F7F6F2] p-4 text-[15px] leading-[1.85] text-[#1E1F1E] placeholder-[#969994] focus:border-[#3E6B53] focus:outline-none dark:border-[#2F332F] dark:bg-[#161716] dark:text-[#EAE9E4] dark:placeholder-[#626662]"
                />
              </div>
            ) : diagnosis ? (
              <article className="font-editorial text-[15.5px] leading-[1.95] text-[#1E1F1E] dark:text-[#EAE9E4] whitespace-pre-wrap break-words">
                {segments.map((seg, idx) => {
                  if (!seg.issueId) {
                    return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
                  }
                  const isSelected = selectedIssueId === seg.issueId;
                  const severityClass =
                    seg.severity === 'high'
                      ? 'bg-[#F4DFDF] decoration-[#B35A5A] dark:bg-[#3B2424]'
                      : seg.severity === 'medium'
                      ? 'bg-[#F3E8D0] decoration-[#B38A42] dark:bg-[#38301F]'
                      : 'bg-[#E6EFEA] decoration-[#4B7E62] dark:bg-[#203328]';

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedIssueId(seg.issueId ?? null)}
                      className={`inline cursor-pointer rounded-sm px-0.5 text-left underline decoration-1 underline-offset-4 transition-colors ${severityClass} ${
                        isSelected ? 'ring-2 ring-[#3E6B53] dark:ring-[#7EB596]' : ''
                      }`}
                    >
                      {seg.text}
                    </button>
                  );
                })}
              </article>
            ) : (
              <textarea
                aria-label="待诊断原文"
                value={originalText}
                onChange={(e) => onChangeOriginalText(e.target.value)}
                rows={16}
                className="h-full w-full resize-none bg-transparent text-[15.5px] leading-[1.9] text-[#1E1F1E] focus:outline-none dark:text-[#EAE9E4]"
              />
            )}
          </div>
        </div>

        {/* Right: Issue Breakdown & Editorial Suggestions */}
        <div className="flex min-h-0 flex-col bg-[#F7F6F2] dark:bg-[#161716] lg:col-span-5">
          {diagnosis ? (
            <>
              <div className="space-y-3 border-b border-[#E4E0D8] px-5 py-4 dark:border-[#2B2E2B]">
                <p className="text-[13px] leading-relaxed text-[#2C2F2C] dark:text-[#DCDFD9]">
                  {diagnosis.summary}
                </p>

                {presentCategories.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCategoryFilter('all')}
                      className={`rounded-md px-2.5 py-1 text-xs transition-colors whitespace-nowrap ${
                        categoryFilter === 'all'
                          ? 'bg-[#3E6B53] text-[#F7F6F2]'
                          : 'bg-[#ECE9E1] text-[#4B4E4B] hover:bg-[#E2DFD6] dark:bg-[#242724] dark:text-[#B1B5B1]'
                      }`}
                    >
                      全部 ({diagnosis.issues.length})
                    </button>
                    {presentCategories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCategoryFilter(cat.id)}
                        className={`rounded-md px-2.5 py-1 text-xs transition-colors whitespace-nowrap ${
                          categoryFilter === cat.id
                            ? 'bg-[#3E6B53] text-[#F7F6F2]'
                            : 'bg-[#ECE9E1] text-[#4B4E4B] hover:bg-[#E2DFD6] dark:bg-[#242724] dark:text-[#B1B5B1]'
                        }`}
                      >
                        {cat.label} ({cat.count})
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
                {filteredIssues.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[#757874] dark:text-[#8A8E8A]">
                    当前筛选条件下没有发现明显的机械文风问题。
                  </p>
                ) : (
                  filteredIssues.map((issue) => {
                    const isSelected = selectedIssueId === issue.id;
                    const severityLabel =
                      issue.severity === 'high'
                        ? '优先修改'
                        : issue.severity === 'medium'
                        ? '建议优化'
                        : '轻微提示';

                    return (
                      <button
                        key={issue.id}
                        type="button"
                        onClick={() => setSelectedIssueId(issue.id)}
                        className={`block w-full rounded-md border p-3.5 text-left transition-colors ${
                          isSelected
                            ? 'border-[#3E6B53] bg-[#FCFBF8] dark:border-[#6FA687] dark:bg-[#1E221F]'
                            : 'border-[#E4E0D8] bg-[#FCFBF8] hover:border-[#CBC6BC] dark:border-[#2B2E2B] dark:bg-[#1B1D1B] dark:hover:border-[#3D423D]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-[#1E1F1E] dark:text-[#EAE9E4]">
                            {issue.categoryLabel}
                          </span>
                          <span className="text-[11px] text-[#6B6E6A] dark:text-[#8E928E]">
                            {severityLabel}
                          </span>
                        </div>

                        <p className="mt-2 rounded bg-[#F3F1EC] px-2.5 py-1.5 text-xs leading-relaxed text-[#3A3D3A] dark:bg-[#232623] dark:text-[#CFD2CD]">
                          “{issue.excerpt}”
                        </p>

                        <p className="mt-2 text-xs leading-relaxed text-[#4E524E] dark:text-[#A9ADA9]">
                          <span className="font-medium text-[#2F322F] dark:text-[#D5D7D2]">原因：</span>
                          {issue.reason}
                        </p>

                        <p className="mt-1.5 text-xs leading-relaxed text-[#2F5943] dark:text-[#8AC0A1]">
                          <span className="font-medium">建议：</span>
                          {issue.suggestion}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 overflow-y-auto px-5 py-5">
              <h2 className="text-xs font-semibold text-[#5C605C] dark:text-[#989C98]">
                13 项中文文风诊断维度
              </h2>
              <div className="mt-3 divide-y divide-[#E7E4DC] border-t border-b border-[#E7E4DC] dark:divide-[#272A27] dark:border-[#272A27]">
                {DIAGNOSTIC_CATEGORIES.map((cat, idx) => (
                  <div key={cat.id} className="py-2.5">
                    <div className="text-xs font-medium text-[#1E1F1E] dark:text-[#EAE9E4]">
                      <span className="font-tabular mr-2 text-[#7B7F7B]">
                        {String(idx + 1).padStart(2, '0')}.
                      </span>
                      {cat.label}
                    </div>
                    <p className="mt-0.5 pl-6 text-[11.5px] leading-relaxed text-[#6B6E6A] dark:text-[#8E928E]">
                      {cat.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

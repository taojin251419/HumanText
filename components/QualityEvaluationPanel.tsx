'use client';

import React from 'react';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type { OptimizationResult } from '@/lib/types';

interface QualityEvaluationPanelProps {
  result: OptimizationResult | null;
}

export default function QualityEvaluationPanel({ result }: QualityEvaluationPanelProps) {
  if (!result) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-6 py-16 text-center">
        <p className="text-sm font-medium text-[#3C3F3C] dark:text-[#D1D4CF]">
          尚无编辑质量评价
        </p>
        <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[#757874] dark:text-[#8A8E8A]">
          完成一次润色后，系统将基于实际成稿输出五维辅助编辑质量评价与语义保真核查报告。
        </p>
      </div>
    );
  }

  return (
    <div className="h-full space-y-5 overflow-y-auto px-4 py-4 sm:px-5">
      {/* Mandatory editorial disclaimer */}
      <div className="flex items-start gap-2.5 rounded-md border border-[#E4E0D8] bg-[#F3F1EC] p-3 text-xs leading-relaxed text-[#555855] dark:border-[#2C2F2C] dark:bg-[#1D1F1D] dark:text-[#A4A8A4]">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3E6B53] dark:text-[#7EB596]" />
        <span>{result.qualityDisclaimer}</span>
      </div>

      {/* Overall Summary */}
      <section className="space-y-1.5">
        <h3 className="text-xs font-semibold text-[#6B6E6A] dark:text-[#8E928E]">
          编辑总评
        </h3>
        <p className="text-[13.5px] leading-relaxed text-[#1E1F1E] dark:text-[#EAE9E4]">
          {result.overallSummary}
        </p>
      </section>

      {/* Five Dimensions */}
      <section className="space-y-3">
        <h3 className="text-xs font-semibold text-[#6B6E6A] dark:text-[#8E928E]">
          五维编辑质量评价（10 分制辅助参考）
        </h3>
        <div className="divide-y divide-[#ECE9E1] rounded-md border border-[#E4E0D8] bg-[#FCFBF8] dark:divide-[#272A27] dark:border-[#2B2E2B] dark:bg-[#1A1C1A]">
          {result.qualityEvaluation.map((dim) => {
            const pct = Math.min(100, Math.max(10, (dim.score / 10) * 100));
            return (
              <div key={dim.key} className="space-y-2 p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[13.5px] font-medium text-[#1E1F1E] dark:text-[#EAE9E4]">
                    {dim.label}
                  </span>
                  <div className="flex items-center gap-2.5">
                    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[#E8E5DD] dark:bg-[#2B2E2B]">
                      <div
                        className="h-full bg-[#3E6B53] dark:bg-[#6FA687]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="font-tabular w-9 text-right text-sm font-semibold text-[#2A4D3A] dark:text-[#92C4A7]">
                      {dim.score.toFixed(1)}
                    </span>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-[#4E524E] dark:text-[#A9ADA9]">
                  {dim.rationale}
                </p>

                <div className="rounded bg-[#F4F2EC] px-3 py-2 text-xs leading-relaxed text-[#3E413E] dark:bg-[#222522] dark:text-[#C5C8C3]">
                  <span className="text-[#757874] dark:text-[#8A8E8A]">文中例句：</span>
                  “{dim.exampleSentence}”
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Semantic & Fact Preservation Audit */}
      <section className="space-y-2.5">
        <h3 className="text-xs font-semibold text-[#6B6E6A] dark:text-[#8E928E]">
          第五阶段 · 事实与语义一致性检查
        </h3>
        {result.semanticFlags.length === 0 ? (
          <div className="flex items-start gap-2 rounded-md border border-[#D4E3DA] bg-[#EDF5F0] p-3 text-xs text-[#2B523D] dark:border-[#2A3F32] dark:bg-[#1B2A21] dark:text-[#98C8AC]">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <span>未检测到明显的事实偏差、数据改动或作者立场偏移。</span>
          </div>
        ) : (
          <div className="space-y-2.5">
            {result.semanticFlags.map((flag, idx) => (
              <div
                key={idx}
                className="space-y-1.5 rounded-md border border-[#E5D8C1] bg-[#FAF6ED] p-3 text-xs dark:border-[#423828] dark:bg-[#231F18]"
              >
                <div className="flex items-center gap-1.5 font-medium text-[#7A5420] dark:text-[#DFB77E]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    潜在语义变动提示 · 风险级别：
                    {flag.riskLevel === 'high' ? '高' : flag.riskLevel === 'medium' ? '中' : '低'}
                  </span>
                </div>
                <p className="leading-relaxed text-[#3D3A34] dark:text-[#D1CBC0]">
                  {flag.note}
                </p>
                {flag.originalExcerpt && (
                  <p className="text-[11.5px] text-[#6B665D] dark:text-[#9E988D]">
                    原文：{flag.originalExcerpt}
                  </p>
                )}
                {flag.revisedExcerpt && (
                  <p className="text-[11.5px] text-[#6B665D] dark:text-[#9E988D]">
                    改写：{flag.revisedExcerpt}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Anti-mechanical review notes */}
      {result.antiMechanicalReviewNotes.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-xs font-semibold text-[#6B6E6A] dark:text-[#8E928E]">
            第四阶段 · 反机械表达独立复核记录
          </h3>
          <ul className="space-y-1.5 rounded-md border border-[#E4E0D8] bg-[#FCFBF8] p-3.5 text-xs leading-relaxed text-[#4B4E4B] dark:border-[#2B2E2B] dark:bg-[#1A1C1A] dark:text-[#ADB1AD]">
            {result.antiMechanicalReviewNotes.map((note, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="font-tabular text-[#757874] dark:text-[#7D827D]">
                  {idx + 1}.
                </span>
                <span>{note}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

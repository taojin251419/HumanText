'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';
import type { TextMetrics } from '@/lib/text-utils';

interface BottomStatusBarProps {
  originalMetrics: TextMetrics;
  optimizedMetrics: TextMetrics;
  changedParagraphs: number;
  totalParagraphs: number;
  isBusy: boolean;
  progressPercent: number;
  progressLabel: string;
  isLongArticle: boolean;
}

export default function BottomStatusBar({
  originalMetrics,
  optimizedMetrics,
  changedParagraphs,
  totalParagraphs,
  isBusy,
  progressPercent,
  progressLabel,
  isLongArticle,
}: BottomStatusBarProps) {
  return (
    <footer className="flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-1.5 border-t border-[#E4E0D8] bg-[#F2F0EB] px-4 py-2 text-[12px] text-[#5C605C] dark:border-[#2B2E2B] dark:bg-[#1B1D1B] dark:text-[#989C98] sm:px-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="whitespace-nowrap">
          原文 <strong className="font-tabular font-medium text-[#1E1F1E] dark:text-[#EAE9E4]">{originalMetrics.effectiveWordCount.toLocaleString()}</strong> 字
          <span className="mx-1.5 text-[#B4B6B1] dark:text-[#4D524D]">·</span>
          <span className="font-tabular">{originalMetrics.paragraphCount}</span> 段
        </span>

        {optimizedMetrics.effectiveWordCount > 0 && (
          <>
            <span className="text-[#C7C4BC] dark:text-[#3A3E3A]" aria-hidden="true">/</span>
            <span className="whitespace-nowrap">
              结果 <strong className="font-tabular font-medium text-[#1E1F1E] dark:text-[#EAE9E4]">{optimizedMetrics.effectiveWordCount.toLocaleString()}</strong> 字
            </span>
          </>
        )}

        {totalParagraphs > 0 && (
          <>
            <span className="text-[#C7C4BC] dark:text-[#3A3E3A]" aria-hidden="true">/</span>
            <span className="whitespace-nowrap">
              修改段落 <strong className="font-tabular font-medium text-[#3E6B53] dark:text-[#7EB596]">{changedParagraphs}</strong> / <span className="font-tabular">{totalParagraphs}</span>
            </span>
          </>
        )}

        {isLongArticle && (
          <>
            <span className="text-[#C7C4BC] dark:text-[#3A3E3A]" aria-hidden="true">/</span>
            <span className="text-[#3E6B53] dark:text-[#7EB596] whitespace-nowrap">
              长文自动分段模式
            </span>
          </>
        )}
      </div>

      <div className="flex items-center gap-3">
        {isBusy && (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#3E6B53] dark:text-[#7EB596]" aria-hidden="true" />
        )}
        <span className="max-w-[280px] truncate text-[#4B4E4B] dark:text-[#B1B5B1] sm:max-w-[380px]">
          {progressLabel}
        </span>
        <div
          className="h-1.5 w-20 overflow-hidden rounded-full bg-[#DFDCD4] dark:bg-[#2C2F2C]"
          role="progressbar"
          aria-label="任务进度"
          aria-valuenow={progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full bg-[#3E6B53] transition-[width] duration-200 dark:bg-[#6BA384]"
            style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
          />
        </div>
        <span className="font-tabular w-8 text-right text-[11px] text-[#6B6E6A] dark:text-[#8E928E]">
          {progressPercent}%
        </span>
      </div>
    </footer>
  );
}

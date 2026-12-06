'use client';

import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Search, Trash2 } from 'lucide-react';
import { OPTIMIZATION_MODES, PLATFORM_PRESETS } from '@/lib/editorial-rules';
import type { HistoryRecord, OptimizationMode } from '@/lib/types';

interface HistoryViewProps {
  records: HistoryRecord[];
  onRestoreRecord: (record: HistoryRecord) => void;
  onDeleteRecord: (id: string) => void;
  onClearHistory: () => void;
}

export default function HistoryView({
  records,
  onRestoreRecord,
  onDeleteRecord,
  onClearHistory,
}: HistoryViewProps) {
  const [query, setQuery] = useState('');
  const [modeFilter, setModeFilter] = useState<OptimizationMode | 'all'>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((rec) => {
      if (modeFilter !== 'all' && rec.mode !== modeFilter) return false;
      if (!q) return true;
      return (
        rec.title.toLowerCase().includes(q) ||
        rec.originalText.toLowerCase().includes(q) ||
        rec.optimizedText.toLowerCase().includes(q)
      );
    });
  }, [records, query, modeFilter]);

  const getModeLabel = (id: OptimizationMode) =>
    OPTIMIZATION_MODES.find((m) => m.id === id)?.label ?? id;

  const getPlatformLabel = (id: string) =>
    PLATFORM_PRESETS.find((p) => p.id === id)?.label ?? id;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E0D8] px-5 py-3.5 dark:border-[#2B2E2B] sm:px-6">
        <div>
          <h1 className="text-[16px] font-semibold tracking-tight text-[#1E1F1E] dark:text-[#EAE9E4]">
            本地历史记录
          </h1>
          <p className="mt-0.5 text-xs text-[#6B6E6A] dark:text-[#8E928E]">
            仅保存在当前浏览器本地，只有主动点击“保存历史”的文稿会被记录
          </p>
        </div>

        {records.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#DFC6C6] px-3 py-1.5 text-xs font-medium text-[#8C3333] transition-colors hover:bg-[#FAF0F0] dark:border-[#4C2D2D] dark:text-[#E5A3A3] dark:hover:bg-[#2A1B1B] whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            清空历史记录
          </button>
        )}
      </div>

      {/* Filter Row */}
      <div className="flex flex-wrap items-center gap-3 border-b border-[#ECE9E1] bg-[#F7F6F2] px-5 py-3 dark:border-[#262926] dark:bg-[#161716] sm:px-6">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#7B7F7B]" />
          <input
            type="search"
            aria-label="搜索历史文稿"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索标题或正文关键词…"
            className="w-full rounded-md border border-[#DCD8CF] bg-[#FCFBF8] py-1.5 pr-3 pl-8 text-xs text-[#1E1F1E] placeholder-[#969994] focus:border-[#3E6B53] focus:outline-none dark:border-[#303430] dark:bg-[#1B1D1B] dark:text-[#EAE9E4]"
          />
        </div>

        <select
          aria-label="按优化模式筛选历史"
          value={modeFilter}
          onChange={(e) => setModeFilter(e.target.value as OptimizationMode | 'all')}
          className="rounded-md border border-[#DCD8CF] bg-[#FCFBF8] px-2.5 py-1.5 text-xs text-[#1E1F1E] focus:border-[#3E6B53] focus:outline-none dark:border-[#303430] dark:bg-[#1B1D1B] dark:text-[#EAE9E4]"
        >
          <option value="all">全部模式</option>
          {OPTIMIZATION_MODES.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
        {filtered.length === 0 ? (
          <div className="mx-auto flex max-w-md flex-col items-center justify-center py-20 text-center">
            <p className="text-sm font-medium text-[#3C3F3C] dark:text-[#D5D7D2]">
              {records.length === 0 ? '暂无已保存的历史记录' : '没有匹配的文稿记录'}
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#757874] dark:text-[#8A8E8A]">
              {records.length === 0
                ? '在工作台完成润色后，点击右上角“保存历史”即可将原文、成稿与五维质量评价保留在本地。'
                : '请尝试更换搜索词或切换筛选模式。'}
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-5xl divide-y divide-[#E4E0D8] rounded-md border border-[#E4E0D8] bg-[#FCFBF8] dark:divide-[#272A27] dark:border-[#2B2E2B] dark:bg-[#1B1D1B]">
            {filtered.map((rec) => (
              <div
                key={rec.id}
                className="flex flex-col justify-between gap-3 p-4 transition-colors hover:bg-[#F5F3EE] dark:hover:bg-[#212421] sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="truncate text-[14px] font-medium text-[#1E1F1E] dark:text-[#EAE9E4]">
                    {rec.title}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6B6E6A] dark:text-[#8E928E]">
                    <span>{getModeLabel(rec.mode)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{getPlatformLabel(rec.platform)}</span>
                    {rec.styleProfileName && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>风格：{rec.styleProfileName}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-tabular">
                      {rec.originalCharCount} → {rec.optimizedCharCount} 字
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-tabular">
                      {new Date(rec.createdAt).toLocaleString('zh-CN')}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onRestoreRecord(rec)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#D8D4CB] bg-[#FCFBF8] px-3 py-1.5 text-xs font-medium text-[#2A4D3A] transition-colors hover:bg-[#E6EFEA] dark:border-[#353935] dark:bg-[#222522] dark:text-[#98C8AC] dark:hover:bg-[#24352B] whitespace-nowrap"
                  >
                    载入工作台
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRecord(rec.id)}
                    aria-label={`删除历史记录 ${rec.title}`}
                    className="rounded p-1.5 text-[#7B7F7B] hover:bg-[#EAE7DF] hover:text-[#8C3333] dark:hover:bg-[#2A2D2A] dark:hover:text-[#E7A8A8]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

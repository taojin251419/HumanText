'use client';

import React from 'react';
import { Check, RotateCcw, Undo2 } from 'lucide-react';
import type { ParagraphDecision, ParagraphDiffBlock } from '@/lib/types';

interface DiffViewerProps {
  blocks: ParagraphDiffBlock[];
  decisions: Record<number, ParagraphDecision>;
  onToggleDecision: (paragraphIndex: number, decision: ParagraphDecision) => void;
  onAcceptAll: () => void;
  onRestoreOriginalAll: () => void;
}

export default function DiffViewer({
  blocks,
  decisions,
  onToggleDecision,
  onAcceptAll,
  onRestoreOriginalAll,
}: DiffViewerProps) {
  if (blocks.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-6 py-16 text-center">
        <p className="text-sm font-medium text-[#3C3F3C] dark:text-[#D1D4CF]">
          暂无可对照的修改内容
        </p>
        <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-[#757874] dark:text-[#8A8E8A]">
          点击上方“开始润色”完成文章优化后，可在此逐段查看增删差异并单独接受或拒绝修改。
        </p>
      </div>
    );
  }

  const changedCount = blocks.filter((b) => b.changed).length;
  const acceptedCount = blocks.filter(
    (b) => b.changed && (decisions[b.index] ?? 'accepted') === 'accepted'
  ).length;

  return (
    <div className="flex h-full flex-col">
      {/* Diff summary & bulk actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4E0D8] px-4 py-2.5 text-xs dark:border-[#2B2E2B]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#5C605C] dark:text-[#989C98]">
          <span>
            共 <strong className="font-tabular text-[#1E1F1E] dark:text-[#EAE9E4]">{changedCount}</strong> 处段落改写
          </span>
          <span aria-hidden="true">·</span>
          <span>
            已采纳 <strong className="font-tabular text-[#3E6B53] dark:text-[#7EB596]">{acceptedCount}</strong> 处
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-2">
            <span className="rounded bg-[#F4DFDF] px-1.5 py-0.5 text-[11px] text-[#8A3535] line-through dark:bg-[#3A2323] dark:text-[#E7A8A8]">
              删除
            </span>
            <span className="rounded bg-[#DFEDE5] px-1.5 py-0.5 text-[11px] text-[#28563E] dark:bg-[#1E3528] dark:text-[#9DD3B4]">
              新增
            </span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onAcceptAll}
            className="inline-flex items-center gap-1 rounded-md border border-[#D8D4CB] bg-[#FCFBF8] px-2.5 py-1 text-xs font-medium text-[#2A4D3A] transition-colors hover:bg-[#E6EFEA] dark:border-[#353935] dark:bg-[#222522] dark:text-[#98C8AC] dark:hover:bg-[#25362C] whitespace-nowrap"
          >
            <Check className="h-3.5 w-3.5" />
            全部接受
          </button>
          <button
            type="button"
            onClick={onRestoreOriginalAll}
            className="inline-flex items-center gap-1 rounded-md border border-[#D8D4CB] bg-[#FCFBF8] px-2.5 py-1 text-xs font-medium text-[#5C605C] transition-colors hover:bg-[#EFECE6] dark:border-[#353935] dark:bg-[#222522] dark:text-[#B4B8B4] dark:hover:bg-[#2A2D2A] whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            恢复原文
          </button>
        </div>
      </div>

      {/* Paragraph list */}
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
        {blocks.map((block) => {
          const decision = decisions[block.index] ?? 'accepted';
          const isRejected = decision === 'rejected';

          return (
            <div
              key={block.index}
              className={`rounded-md border p-4 transition-colors ${
                !block.changed
                  ? 'border-[#ECE9E1] bg-[#FAF9F5] dark:border-[#262926] dark:bg-[#191B19]'
                  : isRejected
                  ? 'border-[#E4E0D8] bg-[#F5F3EE] opacity-85 dark:border-[#2C2F2C] dark:bg-[#1C1D1C]'
                  : 'border-[#DDD9D0] bg-[#FCFBF8] dark:border-[#2F332F] dark:bg-[#1E201E]'
              }`}
            >
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-[#6B6E6A] dark:text-[#8E928E]">
                  <span className="font-tabular font-medium text-[#3C3F3C] dark:text-[#CFD2CD]">
                    第 {block.index + 1} 段
                  </span>
                  {block.changed ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          isRejected
                            ? 'text-[#8C5A3C] dark:text-[#CFA382]'
                            : 'text-[#3E6B53] dark:text-[#7EB596]'
                        }
                      >
                        {isRejected ? '已保留原文' : '已采纳润色'}
                      </span>
                    </>
                  ) : (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>无变动</span>
                    </>
                  )}
                </div>

                {block.changed && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleDecision(block.index, 'accepted')}
                      aria-label={`接受第 ${block.index + 1} 段修改`}
                      className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11.5px] transition-colors whitespace-nowrap ${
                        !isRejected
                          ? 'bg-[#3E6B53] text-[#F7F6F2]'
                          : 'border border-[#D8D4CB] text-[#4B4E4B] hover:bg-[#EAE7DF] dark:border-[#363A36] dark:text-[#B4B8B4] dark:hover:bg-[#292C29]'
                      }`}
                    >
                      <Check className="h-3 w-3" />
                      接受
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleDecision(block.index, 'rejected')}
                      aria-label={`拒绝第 ${block.index + 1} 段修改并恢复原文`}
                      className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11.5px] transition-colors whitespace-nowrap ${
                        isRejected
                          ? 'bg-[#7A4444] text-[#FAF8F6] dark:bg-[#6A3939]'
                          : 'border border-[#D8D4CB] text-[#4B4E4B] hover:bg-[#EAE7DF] dark:border-[#363A36] dark:text-[#B4B8B4] dark:hover:bg-[#292C29]'
                      }`}
                    >
                      <Undo2 className="h-3 w-3" />
                      恢复原文
                    </button>
                  </div>
                )}
              </div>

              <p className="text-[15px] leading-[1.85] text-[#1E1F1E] dark:text-[#EAE9E4] whitespace-pre-wrap break-words">
                {isRejected ? (
                  <span>{block.original}</span>
                ) : (
                  block.tokens.map((token, tIdx) => {
                    if (token.type === 'delete') {
                      return (
                        <del
                          key={tIdx}
                          className="mx-0.5 rounded-sm bg-[#F4DFDF] px-0.5 text-[#8A3535] decoration-[#B35A5A] dark:bg-[#3A2323] dark:text-[#E7A8A8]"
                        >
                          {token.value}
                        </del>
                      );
                    }
                    if (token.type === 'insert') {
                      return (
                        <ins
                          key={tIdx}
                          className="mx-0.5 rounded-sm bg-[#DFEDE5] px-0.5 text-[#25543B] no-underline dark:bg-[#1E3528] dark:text-[#9DD3B4]"
                        >
                          {token.value}
                        </ins>
                      );
                    }
                    return <React.Fragment key={tIdx}>{token.value}</React.Fragment>;
                  })
                )}
              </p>

              {block.changed && block.reason && (
                <div className="mt-3 border-t border-[#ECE9E1] pt-2.5 text-xs leading-relaxed text-[#5C605C] dark:border-[#292C29] dark:text-[#9A9E9A]">
                  <span className="font-medium text-[#3C3F3C] dark:text-[#CFD2CD]">修改理由：</span>
                  {block.reason}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

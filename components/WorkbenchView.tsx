'use client';

import React, { useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Copy,
  Download,
  FileUp,
  Loader2,
  RefreshCw,
  ScanSearch,
  Sparkles,
  Square,
  Undo2,
} from 'lucide-react';
import { OPTIMIZATION_MODES, PLATFORM_PRESETS } from '@/lib/editorial-rules';
import { SAMPLE_ARTICLES } from '@/lib/samples';
import { formatAsMarkdown, formatAsTxt } from '@/lib/text-utils';
import type {
  OptimizationMode,
  OptimizationResult,
  ParagraphDecision,
  ParagraphDiffBlock,
  PlatformId,
  StyleProfile,
} from '@/lib/types';
import DiffViewer from './DiffViewer';
import QualityEvaluationPanel from './QualityEvaluationPanel';

interface WorkbenchViewProps {
  originalText: string;
  onChangeOriginalText: (val: string) => void;
  optimizedText: string;
  onChangeOptimizedText: (val: string) => void;
  mode: OptimizationMode;
  onChangeMode: (mode: OptimizationMode) => void;
  platform: PlatformId;
  onChangePlatform: (platform: PlatformId) => void;
  customInstruction: string;
  onChangeCustomInstruction: (val: string) => void;
  styleProfiles: StyleProfile[];
  activeStyleId: string | null;
  onChangeActiveStyleId: (id: string | null) => void;
  result: OptimizationResult | null;
  diffBlocks: ParagraphDiffBlock[];
  paragraphDecisions: Record<number, ParagraphDecision>;
  onToggleParagraphDecision: (idx: number, decision: ParagraphDecision) => void;
  onAcceptAllDiffs: () => void;
  onRestoreOriginalAll: () => void;
  canUndo: boolean;
  onUndo: () => void;
  isOptimizing: boolean;
  isDiagnosing: boolean;
  error: string | null;
  onOptimize: () => void;
  onDiagnose: () => void;
  onCancelTask: () => void;
  onSaveToHistory: () => void;
  savedNotice: boolean;
  isLongArticle: boolean;
  maxInputChars: number;
}

type RightTab = 'editor' | 'diff' | 'quality';

export default function WorkbenchView({
  originalText,
  onChangeOriginalText,
  optimizedText,
  onChangeOptimizedText,
  mode,
  onChangeMode,
  platform,
  onChangePlatform,
  customInstruction,
  onChangeCustomInstruction,
  styleProfiles,
  activeStyleId,
  onChangeActiveStyleId,
  result,
  diffBlocks,
  paragraphDecisions,
  onToggleParagraphDecision,
  onAcceptAllDiffs,
  onRestoreOriginalAll,
  canUndo,
  onUndo,
  isOptimizing,
  isDiagnosing,
  error,
  onOptimize,
  onDiagnose,
  onCancelTask,
  onSaveToHistory,
  savedNotice,
  isLongArticle,
  maxInputChars,
}: WorkbenchViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rightTab, setRightTab] = useState<RightTab>('editor');
  const [mobilePane, setMobilePane] = useState<'original' | 'result'>('original');
  const [copiedKey, setCopiedKey] = useState<'original' | 'result' | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const handleCopy = async (target: 'original' | 'result', content: string) => {
    if (!content.trim()) return;
    try {
      await navigator.clipboard.writeText(content);
      setCopiedKey(target);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Fallback copy if clipboard permission restricted
      const ta = document.createElement('textarea');
      ta.value = content;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedKey(target);
      setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const ext = file.name.toLowerCase();
    if (!ext.endsWith('.txt') && !ext.endsWith('.md') && !ext.endsWith('.markdown')) {
      setImportError('仅支持导入 .txt 或 .md 文本文件。');
      e.target.value = '';
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setImportError('文件体积过大，请导入 2MB 以内的纯文本或 Markdown 文件。');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      if (!content.trim()) {
        setImportError('导入的文件内容为空。');
        return;
      }
      onChangeOriginalText(content.slice(0, maxInputChars));
    };
    reader.onerror = () => {
      setImportError('读取文件失败，请重试。');
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const triggerDownload = (filename: string, content: string, mimeType: string) => {
    if (!content.trim()) return;
    const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportTxt = () => {
    const content = formatAsTxt(optimizedText, result);
    triggerDownload(`humantext-optimized-${Date.now()}.txt`, content, 'text/plain');
  };

  const handleExportMd = () => {
    const content = formatAsMarkdown(optimizedText, result);
    triggerDownload(`humantext-optimized-${Date.now()}.md`, content, 'text/markdown');
  };

  const currentModeMeta =
    OPTIMIZATION_MODES.find((m) => m.id === mode) ?? OPTIMIZATION_MODES[1];

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Top Compact Toolbar */}
      <div className="shrink-0 border-b border-[#E4E0D8] bg-[#F7F6F2] px-4 py-3 dark:border-[#2B2E2B] dark:bg-[#161716] sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Mode, Platform & Style Selectors */}
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-1.5 text-xs text-[#6B6E6A] dark:text-[#8E928E]">
              <span className="whitespace-nowrap">模式</span>
              <select
                aria-label="选择优化模式"
                value={mode}
                onChange={(e) => onChangeMode(e.target.value as OptimizationMode)}
                className="rounded-md border border-[#DCD8CF] bg-[#FCFBF8] px-2.5 py-1.5 text-xs font-medium text-[#1E1F1E] focus:border-[#3E6B53] focus:outline-none dark:border-[#303430] dark:bg-[#1E201E] dark:text-[#EAE9E4]"
              >
                {OPTIMIZATION_MODES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1.5 text-xs text-[#6B6E6A] dark:text-[#8E928E]">
              <span className="whitespace-nowrap">平台</span>
              <select
                aria-label="选择适配平台"
                value={platform}
                onChange={(e) => onChangePlatform(e.target.value as PlatformId)}
                className="rounded-md border border-[#DCD8CF] bg-[#FCFBF8] px-2.5 py-1.5 text-xs font-medium text-[#1E1F1E] focus:border-[#3E6B53] focus:outline-none dark:border-[#303430] dark:bg-[#1E201E] dark:text-[#EAE9E4]"
              >
                {PLATFORM_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1.5 text-xs text-[#6B6E6A] dark:text-[#8E928E]">
              <span className="whitespace-nowrap">个人风格</span>
              <select
                aria-label="选择个人风格档案"
                value={activeStyleId ?? ''}
                onChange={(e) => onChangeActiveStyleId(e.target.value || null)}
                className="max-w-[160px] rounded-md border border-[#DCD8CF] bg-[#FCFBF8] px-2.5 py-1.5 text-xs font-medium text-[#1E1F1E] focus:border-[#3E6B53] focus:outline-none dark:border-[#303430] dark:bg-[#1E201E] dark:text-[#EAE9E4]"
              >
                <option value="">默认自然文风</option>
                {styleProfiles.map((profile) => (
                  <option key={profile.id} value={profile.id}>
                    {profile.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Primary Actions */}
          <div className="flex items-center gap-2">
            {(isOptimizing || isDiagnosing) && (
              <button
                type="button"
                onClick={onCancelTask}
                aria-label="取消当前请求"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#DFC0C0] bg-[#FAF0F0] px-3 py-1.5 text-xs font-medium text-[#8C3333] transition-colors hover:bg-[#F3DFDF] dark:border-[#523030] dark:bg-[#2A1B1B] dark:text-[#EAA8A8] dark:hover:bg-[#382222] whitespace-nowrap"
              >
                <Square className="h-3 w-3 fill-current" />
                取消
              </button>
            )}

            <button
              type="button"
              onClick={onDiagnose}
              disabled={isDiagnosing || isOptimizing}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D8D4CB] bg-[#FCFBF8] px-3 py-1.5 text-xs font-medium text-[#3C3F3C] transition-colors hover:bg-[#EFECE6] disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#353935] dark:bg-[#1E201E] dark:text-[#D5D7D2] dark:hover:bg-[#282B28] whitespace-nowrap"
            >
              {isDiagnosing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ScanSearch className="h-3.5 w-3.5" />
              )}
              文风诊断
            </button>

            <button
              type="button"
              onClick={() => {
                setMobilePane('result');
                onOptimize();
              }}
              disabled={isOptimizing || isDiagnosing}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#3E6B53] px-4 py-1.5 text-xs font-medium text-[#F7F6F2] transition-colors hover:bg-[#315743] disabled:cursor-not-allowed disabled:opacity-55 whitespace-nowrap"
            >
              {isOptimizing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {isOptimizing ? '流式润色中…' : '开始润色'}
            </button>
          </div>
        </div>

        {/* Custom Instruction Row when mode === 'custom' */}
        {mode === 'custom' && (
          <div className="mt-2.5 flex items-center gap-2">
            <label htmlFor="custom-mode-input" className="text-xs text-[#6B6E6A] dark:text-[#8E928E] whitespace-nowrap">
              自定义要求
            </label>
            <input
              id="custom-mode-input"
              type="text"
              value={customInstruction}
              onChange={(e) => onChangeCustomInstruction(e.target.value)}
              placeholder="例如：面向技术团队负责人，语气平实克制，尽量用短句，保留所有指标与年份…"
              className="w-full rounded-md border border-[#DCD8CF] bg-[#FCFBF8] px-3 py-1.5 text-xs text-[#1E1F1E] placeholder-[#969994] focus:border-[#3E6B53] focus:outline-none dark:border-[#303430] dark:bg-[#1E201E] dark:text-[#EAE9E4] dark:placeholder-[#656965]"
            />
          </div>
        )}

        {/* Subtle Contextual Hint & Privacy Notice */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#757874] dark:text-[#838783]">
          <span>
            {currentModeMeta.shortDesc}
            {isLongArticle && ' · 已自动启用长文分段规划与跨段衔接'}
          </span>
          <span>文章内容仅通过服务端发送至 DeepSeek 官方 API 处理，服务端不记录文章全文日志</span>
        </div>
      </div>

      {/* Validation / API Error Banner */}
      {(error || importError) && (
        <div
          role="alert"
          className="mx-4 mt-3 flex items-center justify-between gap-3 rounded-md border border-[#DFC0C0] bg-[#FAF0F0] px-4 py-2.5 text-xs text-[#8C3333] dark:border-[#4F2D2D] dark:bg-[#2A1B1B] dark:text-[#EAA8A8] sm:mx-6"
        >
          <span>{error ?? importError}</span>
        </div>
      )}

      {/* Mobile Pane Toggle (visible < lg) */}
      <div className="flex border-b border-[#E4E0D8] bg-[#F2F0EB] px-4 py-1.5 dark:border-[#2B2E2B] dark:bg-[#1B1D1B] lg:hidden">
        <div className="grid w-full grid-cols-2 gap-1 rounded-md bg-[#E7E4DC] p-0.5 dark:bg-[#262926]">
          <button
            type="button"
            onClick={() => setMobilePane('original')}
            className={`rounded py-1.5 text-xs font-medium transition-colors ${
              mobilePane === 'original'
                ? 'bg-[#FCFBF8] text-[#1E1F1E] dark:bg-[#191B19] dark:text-[#EAE9E4]'
                : 'text-[#5C605C] dark:text-[#989C98]'
            }`}
          >
            原始文章
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('result')}
            className={`rounded py-1.5 text-xs font-medium transition-colors ${
              mobilePane === 'result'
                ? 'bg-[#FCFBF8] text-[#1E1F1E] dark:bg-[#191B19] dark:text-[#EAE9E4]'
                : 'text-[#5C605C] dark:text-[#989C98]'
            }`}
          >
            优化结果与对照
          </button>
        </div>
      </div>

      {/* Main Dual-Pane Editorial Canvas */}
      <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-[#E4E0D8] overflow-hidden dark:divide-[#2B2E2B] lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        {/* LEFT PANE: Original Article Editor */}
        <section
          aria-label="原始文章编辑器"
          className={`flex min-h-0 flex-col bg-[#FCFBF8] dark:bg-[#191B19] ${
            mobilePane === 'original' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECE9E1] px-4 py-2.5 dark:border-[#262926] sm:px-5">
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-semibold text-[#3C3F3C] dark:text-[#D5D7D2]">
                原始文章
              </h2>
              <span className="text-[#C7C4BC] dark:text-[#3A3E3A]" aria-hidden="true">·</span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.markdown,text/plain,text/markdown"
                onChange={handleFileImport}
                className="hidden"
                aria-label="导入 TXT 或 Markdown 文件"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-[#4B4E4B] transition-colors hover:bg-[#EFECE6] hover:text-[#1E1F1E] dark:text-[#A0A4A0] dark:hover:bg-[#242724] dark:hover:text-[#EAE9E4] whitespace-nowrap"
              >
                <FileUp className="h-3.5 w-3.5" />
                导入 TXT / MD
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleCopy('original', originalText)}
                disabled={!originalText.trim()}
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-[#5C605C] transition-colors hover:bg-[#EFECE6] hover:text-[#1E1F1E] disabled:opacity-40 dark:text-[#989C98] dark:hover:bg-[#242724] dark:hover:text-[#EAE9E4] whitespace-nowrap"
              >
                {copiedKey === 'original' ? (
                  <Check className="h-3.5 w-3.5 text-[#3E6B53] dark:text-[#7EB596]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedKey === 'original' ? '已复制' : '复制原文'}
              </button>
              {originalText.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => onChangeOriginalText('')}
                  className="rounded px-2 py-1 text-xs text-[#757874] transition-colors hover:bg-[#EFECE6] hover:text-[#1E1F1E] dark:text-[#838783] dark:hover:bg-[#242724] dark:hover:text-[#EAE9E4] whitespace-nowrap"
                >
                  清空
                </button>
              )}
            </div>
          </div>

          {/* Quick Sample Bar when editor is empty or anytime user wants to test */}
          <div className="flex flex-wrap items-center gap-2 border-b border-[#F1EEE7] bg-[#FAF9F5] px-4 py-2 text-[11.5px] dark:border-[#232623] dark:bg-[#171917] sm:px-5">
            <span className="text-[#7B7F7B] dark:text-[#7F837F] whitespace-nowrap">示例文稿：</span>
            {SAMPLE_ARTICLES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => onChangeOriginalText(sample.content)}
                className="rounded px-2 py-0.5 text-[#425A4C] transition-colors hover:bg-[#E6EFEA] dark:text-[#8CBFA2] dark:hover:bg-[#223228] whitespace-nowrap"
              >
                {sample.label}
              </button>
            ))}
          </div>

          <div className="relative min-h-0 flex-1">
            <textarea
              aria-label="原始文章输入框"
              value={originalText}
              onChange={(e) => onChangeOriginalText(e.target.value)}
              placeholder="在此粘贴需要自然化优化的文章，或点击上方导入 .txt / .md 文件，也可以载入示例文稿体验完整流程…"
              className="h-full w-full resize-none bg-transparent px-5 py-5 text-[15.5px] leading-[1.9] text-[#1E1F1E] placeholder-[#9B9E99] focus:outline-none dark:text-[#EAE9E4] dark:placeholder-[#5E625E] sm:px-6"
            />
          </div>
        </section>

        {/* RIGHT PANE: Optimized Result / Diff / Quality */}
        <section
          aria-label="优化结果编辑器"
          className={`flex min-h-0 flex-col bg-[#F9F8F4] dark:bg-[#161816] ${
            mobilePane === 'result' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          {/* Right Pane Row 1: Sub-View Switcher & Undo/Regenerate */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECE9E1] px-4 py-2 dark:border-[#262926] sm:px-5">
            <div className="flex items-center gap-1 rounded-md bg-[#ECE9E1] p-0.5 dark:bg-[#232623]">
              <button
                type="button"
                onClick={() => setRightTab('editor')}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  rightTab === 'editor'
                    ? 'bg-[#FCFBF8] text-[#1E1F1E] dark:bg-[#1A1C1A] dark:text-[#EAE9E4]'
                    : 'text-[#5C605C] hover:text-[#1E1F1E] dark:text-[#989C98] dark:hover:text-[#EAE9E4]'
                }`}
              >
                润色结果
              </button>
              <button
                type="button"
                onClick={() => setRightTab('diff')}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  rightTab === 'diff'
                    ? 'bg-[#FCFBF8] text-[#1E1F1E] dark:bg-[#1A1C1A] dark:text-[#EAE9E4]'
                    : 'text-[#5C605C] hover:text-[#1E1F1E] dark:text-[#989C98] dark:hover:text-[#EAE9E4]'
                }`}
              >
                修改对照
              </button>
              <button
                type="button"
                onClick={() => setRightTab('quality')}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  rightTab === 'quality'
                    ? 'bg-[#FCFBF8] text-[#1E1F1E] dark:bg-[#1A1C1A] dark:text-[#EAE9E4]'
                    : 'text-[#5C605C] hover:text-[#1E1F1E] dark:text-[#989C98] dark:hover:text-[#EAE9E4]'
                }`}
              >
                五维评价
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                title="撤销上一步"
                aria-label="撤销"
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-[#5C605C] transition-colors hover:bg-[#EAE7DF] hover:text-[#1E1F1E] disabled:opacity-35 dark:text-[#989C98] dark:hover:bg-[#242724] dark:hover:text-[#EAE9E4] whitespace-nowrap"
              >
                <Undo2 className="h-3.5 w-3.5" />
                撤销
              </button>

              <button
                type="button"
                onClick={onOptimize}
                disabled={isOptimizing || !originalText.trim()}
                title="重新生成润色"
                aria-label="重新生成"
                className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-[#5C605C] transition-colors hover:bg-[#EAE7DF] hover:text-[#1E1F1E] disabled:opacity-35 dark:text-[#989C98] dark:hover:bg-[#242724] dark:hover:text-[#EAE9E4] whitespace-nowrap"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isOptimizing ? 'animate-spin' : ''}`} />
                重新生成
              </button>
            </div>
          </div>

          {/* Right Pane Row 2: Copy, Save & Export Strip aligned with Left Sample Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F1EEE7] bg-[#F5F4EF] px-4 py-1.5 text-[11.5px] dark:border-[#232623] dark:bg-[#151715] sm:px-5">
            <span className="text-[#7B7F7B] dark:text-[#7F837F] whitespace-nowrap">
              {result ? `已完成六阶段优化${result.isLongArticle ? ` · ${result.chunkCount} 段块衔接` : ''}` : '输出操作'}
            </span>
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => handleCopy('result', optimizedText)}
                disabled={!optimizedText.trim()}
                aria-label="复制结果"
                className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs text-[#5C605C] transition-colors hover:bg-[#EAE7DF] hover:text-[#1E1F1E] disabled:opacity-35 dark:text-[#989C98] dark:hover:bg-[#242724] dark:hover:text-[#EAE9E4] whitespace-nowrap"
              >
                {copiedKey === 'result' ? (
                  <Check className="h-3.5 w-3.5 text-[#3E6B53] dark:text-[#7EB596]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedKey === 'result' ? '已复制' : '复制结果'}
              </button>

              <button
                type="button"
                onClick={onSaveToHistory}
                disabled={!result}
                aria-label="保存至本地历史记录"
                className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs text-[#3E6B53] transition-colors hover:bg-[#E6EFEA] disabled:opacity-35 dark:text-[#86BA9C] dark:hover:bg-[#223329] whitespace-nowrap"
              >
                {savedNotice ? <Check className="h-3.5 w-3.5" /> : <BookmarkPlus className="h-3.5 w-3.5" />}
                {savedNotice ? '已保存' : '保存历史'}
              </button>

              <button
                type="button"
                onClick={handleExportTxt}
                disabled={!optimizedText.trim()}
                aria-label="导出 TXT"
                className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs text-[#5C605C] transition-colors hover:bg-[#EAE7DF] hover:text-[#1E1F1E] disabled:opacity-35 dark:text-[#989C98] dark:hover:bg-[#242724] dark:hover:text-[#EAE9E4] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                TXT
              </button>

              <button
                type="button"
                onClick={handleExportMd}
                disabled={!optimizedText.trim()}
                aria-label="导出 Markdown"
                className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs text-[#5C605C] transition-colors hover:bg-[#EAE7DF] hover:text-[#1E1F1E] disabled:opacity-35 dark:text-[#989C98] dark:hover:bg-[#242724] dark:hover:text-[#EAE9E4] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                MD
              </button>
            </div>
          </div>

          {/* Right Pane Content Body */}
          <div className="min-h-0 flex-1 overflow-hidden">
            {rightTab === 'editor' && (
              <div className="h-full">
                {isOptimizing && !optimizedText ? (
                  <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                    <Loader2 className="h-5 w-5 animate-spin text-[#3E6B53] dark:text-[#7EB596]" />
                    <p className="mt-3 text-sm font-medium text-[#2F322F] dark:text-[#DCE0DB]">
                      六阶段自然化引擎正在处理…
                    </p>
                    <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#757874] dark:text-[#8A8E8A]">
                      先提取事实、数据与限定条件，再按模式与个人风格重写，最后进行反机械复核与语义一致性检查。
                    </p>
                  </div>
                ) : (
                  <textarea
                    aria-label="优化结果输入框"
                    value={optimizedText}
                    onChange={(e) => onChangeOptimizedText(e.target.value)}
                    placeholder="优化后的文章将显示在这里，你可以直接二次微调，或切换至“修改对照”逐段接受与拒绝改动。"
                    className="h-full w-full resize-none bg-transparent px-5 py-5 text-[15.5px] leading-[1.9] text-[#1E1F1E] placeholder-[#9B9E99] focus:outline-none dark:text-[#EAE9E4] dark:placeholder-[#5E625E] sm:px-6"
                  />
                )}
              </div>
            )}

            {rightTab === 'diff' && (
              <DiffViewer
                blocks={diffBlocks}
                decisions={paragraphDecisions}
                onToggleDecision={onToggleParagraphDecision}
                onAcceptAll={onAcceptAllDiffs}
                onRestoreOriginalAll={onRestoreOriginalAll}
              />
            )}

            {rightTab === 'quality' && <QualityEvaluationPanel result={result} />}
          </div>
        </section>
      </div>
    </div>
  );
}

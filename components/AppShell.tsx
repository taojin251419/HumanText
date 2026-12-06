'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { APP_LIMITS } from '@/lib/config';
import {
  applyParagraphDecisions,
  computeParagraphDiffs,
} from '@/lib/diff';
import {
  INITIAL_PIPELINE_STAGES,
  PLATFORM_PRESETS,
} from '@/lib/editorial-rules';
import {
  clearAllLocalData,
  EMPTY_USAGE_LEDGER,
  loadDraftText,
  loadHistory,
  loadStyleProfiles,
  loadThemePreference,
  loadUsageLedger,
  recordUsageEvent,
  saveDraftText,
  saveHistory,
  saveStyleProfiles,
  saveThemePreference,
} from '@/lib/storage';
import { countWordsAndChars, extractArticleTitle } from '@/lib/text-utils';
import type {
  ApiCallUsage,
  DiagnosisResult,
  HistoryRecord,
  ModelRoutingPolicy,
  NavSection,
  OptimizationMode,
  OptimizationResult,
  ParagraphDecision,
  PipelineStageId,
  PipelineStageStatus,
  PlatformId,
  PlatformOptions,
  ServerConfigInfo,
  StyleProfile,
  UsageLedger,
} from '@/lib/types';
import BottomStatusBar from './BottomStatusBar';
import DeepPolishView from './DeepPolishView';
import DiagnoseView from './DiagnoseView';
import HistoryView from './HistoryView';
import SettingsView from './SettingsView';
import Sidebar from './Sidebar';
import StyleLibraryView from './StyleLibraryView';
import WorkbenchView from './WorkbenchView';

interface UndoSnapshot {
  optimizedText: string;
  paragraphDecisions: Record<number, ParagraphDecision>;
}

export default function AppShell() {
  const [activeSection, setActiveSection] = useState<NavSection>('workbench');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  // Editor & Configuration State
  const [originalText, setOriginalText] = useState('');
  const [optimizedText, setOptimizedText] = useState('');
  const [mode, setMode] = useState<OptimizationMode>('deep');
  const [platform, setPlatform] = useState<PlatformId>('general');
  const [platformOptions, setPlatformOptions] = useState<PlatformOptions>(
    PLATFORM_PRESETS[0].defaultOptions
  );
  const [customInstruction, setCustomInstruction] = useState('');
  const [activeStyleId, setActiveStyleId] = useState<string | null>(null);

  // Results & Pipeline State
  const [diagnosis, setDiagnosis] = useState<DiagnosisResult | null>(null);
  const [optimizationResult, setOptimizationResult] =
    useState<OptimizationResult | null>(null);
  const [paragraphDecisions, setParagraphDecisions] = useState<
    Record<number, ParagraphDecision>
  >({});
  const [undoStack, setUndoStack] = useState<UndoSnapshot[]>([]);
  const [stages, setStages] = useState<PipelineStageStatus[]>(
    INITIAL_PIPELINE_STAGES
  );

  // Async Status & Active Request Cancellation Handle
  const activeAbortRef = useRef<AbortController | null>(null);
  const [isDiagnosing, setIsDiagnosing] = useState(false);
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [progressLabel, setProgressLabel] = useState('就绪');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  // Local Persisted Data & Server Config
  const [historyRecords, setHistoryRecords] = useState<HistoryRecord[]>([]);
  const [styleProfiles, setStyleProfiles] = useState<StyleProfile[]>([]);
  const [usageLedger, setUsageLedger] = useState<UsageLedger>(EMPTY_USAGE_LEDGER);
  const [serverConfig, setServerConfig] = useState<ServerConfigInfo | null>(null);

  const refreshServerConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/config', { cache: 'no-store' });
      if (res.ok) {
        const cfg = (await res.json()) as ServerConfigInfo;
        setServerConfig(cfg);
      }
    } catch {
      // Ignore non-fatal config read error
    }
  }, []);

  // Hydrate persisted client preferences & fetch non-secret server config
  useEffect(() => {
    let active = true;

    const initialTheme = loadThemePreference();
    document.documentElement.classList.toggle('dark', initialTheme === 'dark');

    queueMicrotask(() => {
      if (!active) return;
      setTheme(initialTheme);
      setHistoryRecords(loadHistory());
      setStyleProfiles(loadStyleProfiles());
      setUsageLedger(loadUsageLedger());

      const draft = loadDraftText();
      if (draft) {
        setOriginalText(draft);
      }
    });

    fetch('/api/config', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((cfg: ServerConfigInfo | null) => {
        if (active && cfg) setServerConfig(cfg);
      })
      .catch(() => {
        // Ignore non-fatal config read error on initial load
      });

    return () => {
      active = false;
      activeAbortRef.current?.abort();
    };
  }, []);

  const applyTheme = useCallback((next: 'light' | 'dark') => {
    setTheme(next);
    document.documentElement.classList.toggle('dark', next === 'dark');
    saveThemePreference(next);
  }, []);

  const handleToggleTheme = useCallback(() => {
    applyTheme(theme === 'light' ? 'dark' : 'light');
  }, [theme, applyTheme]);

  const handleChangeOriginalText = useCallback((val: string) => {
    setOriginalText(val);
    setErrorMessage(null);
    saveDraftText(val);
  }, []);

  const handleChangePlatform = useCallback((nextPlatform: PlatformId) => {
    setPlatform(nextPlatform);
    const preset = PLATFORM_PRESETS.find((p) => p.id === nextPlatform);
    if (preset) {
      setPlatformOptions((prev) => ({
        ...preset.defaultOptions,
        targetWordCount: prev.targetWordCount,
        paragraphCount: prev.paragraphCount,
      }));
    }
  }, []);

  const pushUndoSnapshot = useCallback(
    (currentText: string, currentDecisions: Record<number, ParagraphDecision>) => {
      setUndoStack((prev) => [
        ...prev.slice(-19),
        { optimizedText: currentText, paragraphDecisions: { ...currentDecisions } },
      ]);
    },
    []
  );

  const handleChangeOptimizedText = useCallback(
    (val: string) => {
      pushUndoSnapshot(optimizedText, paragraphDecisions);
      setOptimizedText(val);
    },
    [optimizedText, paragraphDecisions, pushUndoSnapshot]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setOptimizedText(last.optimizedText);
      setParagraphDecisions(last.paragraphDecisions);
      return prev.slice(0, -1);
    });
  }, []);

  const handleRecordUsage = useCallback(
    (
      action: 'diagnose' | 'optimize' | 'style_extract' | 'connection_test',
      usage: ApiCallUsage
    ) => {
      const updated = recordUsageEvent(action, usage);
      setUsageLedger(updated);
      void refreshServerConfig();
    },
    [refreshServerConfig]
  );

  const handleCancelActiveTask = useCallback(() => {
    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
      activeAbortRef.current = null;
      setIsOptimizing(false);
      setIsDiagnosing(false);
      setProgressPercent(0);
      setProgressLabel('已取消当前请求');
      setStages((prev) =>
        prev.map((s) => (s.status === 'running' ? { ...s, status: 'pending' } : s))
      );
    }
  }, []);

  const handleUpdateRoutingPolicy = useCallback(
    async (partial: Partial<ModelRoutingPolicy>) => {
      const res = await fetch('/api/config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ routingPolicy: partial }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || '更新模型路由失败。');
      }
      setServerConfig(data as ServerConfigInfo);
    },
    []
  );

  const handleResetRoutingPolicy = useCallback(async () => {
    const res = await fetch('/api/config', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reset: true }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || '恢复默认模型路由失败。');
    }
    setServerConfig(data as ServerConfigInfo);
  }, []);

  // Derived metrics & diff blocks
  const originalMetrics = useMemo(
    () => countWordsAndChars(originalText),
    [originalText]
  );
  const optimizedMetrics = useMemo(
    () => countWordsAndChars(optimizedText),
    [optimizedText]
  );

  const longThreshold =
    serverConfig?.longArticleThreshold ?? APP_LIMITS.LONG_ARTICLE_THRESHOLD;
  const maxInputChars =
    serverConfig?.maxInputChars ?? APP_LIMITS.MAX_INPUT_CHARS;
  const isLongArticle = originalText.trim().length >= longThreshold;

  const diffBlocks = useMemo(() => {
    if (!optimizationResult) return [];
    return computeParagraphDiffs(
      optimizationResult.originalText,
      optimizationResult.optimizedText,
      optimizationResult.paragraphReasons
    );
  }, [optimizationResult]);

  const changedParagraphs = useMemo(
    () => diffBlocks.filter((b) => b.changed).length,
    [diffBlocks]
  );

  const activeStyleProfile = useMemo(
    () => styleProfiles.find((s) => s.id === activeStyleId) ?? null,
    [styleProfiles, activeStyleId]
  );

  const handleToggleParagraphDecision = useCallback(
    (idx: number, decision: ParagraphDecision) => {
      pushUndoSnapshot(optimizedText, paragraphDecisions);
      const nextDecisions = { ...paragraphDecisions, [idx]: decision };
      setParagraphDecisions(nextDecisions);
      const recomposed = applyParagraphDecisions(
        diffBlocks,
        nextDecisions,
        platformOptions.blankLinesBetweenParagraphs
      );
      setOptimizedText(recomposed);
    },
    [
      optimizedText,
      paragraphDecisions,
      diffBlocks,
      platformOptions.blankLinesBetweenParagraphs,
      pushUndoSnapshot,
    ]
  );

  const handleAcceptAllDiffs = useCallback(() => {
    if (diffBlocks.length === 0) return;
    pushUndoSnapshot(optimizedText, paragraphDecisions);
    const next: Record<number, ParagraphDecision> = {};
    for (const block of diffBlocks) {
      next[block.index] = 'accepted';
    }
    setParagraphDecisions(next);
    setOptimizedText(
      applyParagraphDecisions(
        diffBlocks,
        next,
        platformOptions.blankLinesBetweenParagraphs
      )
    );
  }, [
    diffBlocks,
    optimizedText,
    paragraphDecisions,
    platformOptions.blankLinesBetweenParagraphs,
    pushUndoSnapshot,
  ]);

  const handleRestoreOriginalAll = useCallback(() => {
    if (diffBlocks.length === 0) return;
    pushUndoSnapshot(optimizedText, paragraphDecisions);
    const next: Record<number, ParagraphDecision> = {};
    for (const block of diffBlocks) {
      next[block.index] = 'rejected';
    }
    setParagraphDecisions(next);
    setOptimizedText(
      applyParagraphDecisions(
        diffBlocks,
        next,
        platformOptions.blankLinesBetweenParagraphs
      )
    );
  }, [
    diffBlocks,
    optimizedText,
    paragraphDecisions,
    platformOptions.blankLinesBetweenParagraphs,
    pushUndoSnapshot,
  ]);

  // Run AI Writing Style Diagnosis (DeepSeek Flash by default, cancellable)
  const handleRunDiagnosis = useCallback(async () => {
    setErrorMessage(null);
    const trimmed = originalText.trim();
    if (!trimmed) {
      setErrorMessage('请先在左侧输入或导入原文，再执行文风诊断。');
      return;
    }
    if (trimmed.length < APP_LIMITS.MIN_INPUT_CHARS) {
      setErrorMessage(`文章内容过短，请至少输入 ${APP_LIMITS.MIN_INPUT_CHARS} 个字符。`);
      return;
    }

    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;

    setIsDiagnosing(true);
    setProgressPercent(28);
    setProgressLabel('正在调用 DeepSeek 进行 13 维文风特征诊断…');

    try {
      const res = await fetch('/api/diagnose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed }),
        signal: controller.signal,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || '文章诊断失败，请稍后重试。');
      }

      setDiagnosis(data as DiagnosisResult);
      if (data.usage) {
        handleRecordUsage('diagnose', data.usage);
      }
      setProgressPercent(100);
      setProgressLabel(`诊断完成 · 识别 ${data.issues?.length ?? 0} 处文风特征`);
      setActiveSection('diagnose');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setProgressPercent(0);
        setProgressLabel('已取消诊断请求');
        return;
      }
      const msg = err instanceof Error ? err.message : '文章诊断请求失败，请重试。';
      setErrorMessage(msg);
      setProgressPercent(0);
      setProgressLabel('诊断未完成');
    } finally {
      if (activeAbortRef.current === controller) {
        activeAbortRef.current = null;
      }
      setIsDiagnosing(false);
    }
  }, [originalText, handleRecordUsage]);

  // Run 6-Stage Optimization Pipeline via SSE with live prose streaming & AbortController
  const handleRunOptimization = useCallback(async () => {
    setErrorMessage(null);
    const trimmed = originalText.trim();
    if (!trimmed) {
      setErrorMessage('原文不能为空，请先粘贴或导入文章后再开始润色。');
      return;
    }
    if (trimmed.length < APP_LIMITS.MIN_INPUT_CHARS) {
      setErrorMessage(`文章内容过短，请至少输入 ${APP_LIMITS.MIN_INPUT_CHARS} 个字符。`);
      return;
    }
    if (trimmed.length > maxInputChars) {
      setErrorMessage(
        `当前文章共 ${trimmed.length.toLocaleString()} 字，超出单次 ${maxInputChars.toLocaleString()} 字上限。`
      );
      return;
    }

    if (optimizedText) {
      pushUndoSnapshot(optimizedText, paragraphDecisions);
    }

    activeAbortRef.current?.abort();
    const controller = new AbortController();
    activeAbortRef.current = controller;

    setIsOptimizing(true);
    setProgressPercent(8);
    setProgressLabel('启动 DeepSeek 六阶段自然化引擎…');
    setStages(
      INITIAL_PIPELINE_STAGES.map((s, idx) => ({
        ...s,
        status: idx === 0 ? 'running' : 'pending',
        detail: undefined,
      }))
    );

    try {
      const res = await fetch('/api/optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: trimmed,
          mode,
          platform,
          platformOptions,
          customInstruction,
          styleProfile: activeStyleProfile,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        let errText = '优化请求失败，请稍后重试。';
        try {
          const errJson = await res.json();
          if (errJson?.error) errText = errJson.error;
        } catch {
          // ignore parse failure
        }
        throw new Error(errText);
      }

      if (!res.body) {
        throw new Error('服务端未返回有效数据流。');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let finalResult: OptimizationResult | null = null;
      let streamError: string | null = null;

      const processBlock = (rawBlock: string) => {
        const lines = rawBlock.split('\n');
        let eventName = 'message';
        const dataLines: string[] = [];

        for (const line of lines) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trim());
          }
        }

        if (dataLines.length === 0) return;
        const payloadStr = dataLines.join('\n');

        try {
          const payload = JSON.parse(payloadStr);
          if (eventName === 'stage') {
            const stageUpdate = payload as {
              stageId: PipelineStageId;
              status: 'running' | 'completed';
              detail: string;
              progressPercent: number;
            };
            setProgressPercent(stageUpdate.progressPercent);
            setProgressLabel(stageUpdate.detail);
            setStages((prev) =>
              prev.map((s) =>
                s.id === stageUpdate.stageId
                  ? { ...s, status: stageUpdate.status, detail: stageUpdate.detail }
                  : s
              )
            );
          } else if (eventName === 'delta') {
            const deltaEvent = payload as { delta?: string; reset?: boolean };
            if (deltaEvent.reset) {
              setOptimizedText('');
            } else if (deltaEvent.delta) {
              setOptimizedText((prev) => prev + deltaEvent.delta);
            }
          } else if (eventName === 'complete') {
            finalResult = payload as OptimizationResult;
          } else if (eventName === 'error') {
            streamError = payload?.error || '优化过程中服务端发生异常。';
          }
        } catch {
          // Ignore malformed partial frame
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let splitIdx = buffer.indexOf('\n\n');
        while (splitIdx !== -1) {
          const block = buffer.slice(0, splitIdx).trim();
          buffer = buffer.slice(splitIdx + 2);
          if (block) processBlock(block);
          splitIdx = buffer.indexOf('\n\n');
        }
      }

      if (buffer.trim()) {
        processBlock(buffer.trim());
      }

      if (streamError) {
        throw new Error(streamError);
      }

      if (!finalResult) {
        throw new Error('未收到完整优化结果，可能发生网络中断或输出截断，请重试。');
      }

      const completed: OptimizationResult = finalResult;
      setOptimizationResult(completed);
      setOptimizedText(completed.optimizedText);
      setParagraphDecisions({});
      setProgressPercent(100);
      setProgressLabel(
        `润色完成 · 调用 ${completed.usage.calls} 次 · ${completed.usage.totalTokens.toLocaleString()} tokens`
      );
      setStages((prev) => prev.map((s) => ({ ...s, status: 'completed' })));
      handleRecordUsage('optimize', completed.usage);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setProgressPercent(0);
        setProgressLabel('已取消润色任务');
        return;
      }
      const msg = err instanceof Error ? err.message : '润色失败，请稍后重试。';
      setErrorMessage(msg);
      setProgressPercent(0);
      setProgressLabel('任务中断');
      setStages((prev) =>
        prev.map((s) => (s.status === 'running' ? { ...s, status: 'error' } : s))
      );
    } finally {
      if (activeAbortRef.current === controller) {
        activeAbortRef.current = null;
      }
      setIsOptimizing(false);
    }
  }, [
    originalText,
    maxInputChars,
    optimizedText,
    paragraphDecisions,
    mode,
    platform,
    platformOptions,
    customInstruction,
    activeStyleProfile,
    pushUndoSnapshot,
    handleRecordUsage,
  ]);

  const handleSaveToHistory = useCallback(() => {
    if (!optimizationResult) return;
    const record: HistoryRecord = {
      id: `hist-${Date.now()}`,
      title: extractArticleTitle(optimizationResult.originalText),
      createdAt: new Date().toISOString(),
      mode: optimizationResult.mode,
      platform: optimizationResult.platform,
      styleProfileName: optimizationResult.styleProfileName,
      originalText: optimizationResult.originalText,
      optimizedText: optimizedText || optimizationResult.optimizedText,
      originalCharCount: countWordsAndChars(optimizationResult.originalText)
        .effectiveWordCount,
      optimizedCharCount: countWordsAndChars(
        optimizedText || optimizationResult.optimizedText
      ).effectiveWordCount,
      changedParagraphCount: changedParagraphs,
      result: {
        ...optimizationResult,
        optimizedText: optimizedText || optimizationResult.optimizedText,
      },
    };

    setHistoryRecords((prev) => {
      const next = [record, ...prev];
      saveHistory(next);
      return next;
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  }, [optimizationResult, optimizedText, changedParagraphs]);

  const handleRestoreHistoryRecord = useCallback((record: HistoryRecord) => {
    setOriginalText(record.originalText);
    saveDraftText(record.originalText);
    setOptimizedText(record.optimizedText);
    setMode(record.mode);
    setPlatform(record.platform);
    setOptimizationResult(record.result);
    setParagraphDecisions({});
    setProgressPercent(100);
    setProgressLabel('已从历史记录恢复文稿');
    setActiveSection('workbench');
  }, []);

  const handleDeleteHistoryRecord = useCallback((id: string) => {
    setHistoryRecords((prev) => {
      const next = prev.filter((r) => r.id !== id);
      saveHistory(next);
      return next;
    });
  }, []);

  const handleClearHistory = useCallback(() => {
    setHistoryRecords([]);
    saveHistory([]);
  }, []);

  const handleSaveStyleProfile = useCallback((profile: StyleProfile) => {
    setStyleProfiles((prev) => {
      const exists = prev.some((p) => p.id === profile.id);
      const next = exists
        ? prev.map((p) => (p.id === profile.id ? profile : p))
        : [profile, ...prev];
      saveStyleProfiles(next);
      return next;
    });
  }, []);

  const handleDeleteStyleProfile = useCallback(
    (id: string) => {
      setStyleProfiles((prev) => {
        const next = prev.filter((p) => p.id !== id);
        saveStyleProfiles(next);
        return next;
      });
      if (activeStyleId === id) {
        setActiveStyleId(null);
      }
    },
    [activeStyleId]
  );

  const handleClearAllData = useCallback(() => {
    clearAllLocalData();
    setHistoryRecords([]);
    setStyleProfiles([]);
    setActiveStyleId(null);
    setUsageLedger(EMPTY_USAGE_LEDGER);
    setOriginalText('');
    setOptimizedText('');
    setDiagnosis(null);
    setOptimizationResult(null);
    setParagraphDecisions({});
    setUndoStack([]);
    setStages(INITIAL_PIPELINE_STAGES);
    setProgressPercent(0);
    setProgressLabel('已清空本地数据');
    setErrorMessage(null);
  }, []);

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[#F7F6F2] text-[#1E1F1E] dark:bg-[#161716] dark:text-[#EAE9E4] lg:flex-row">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        diagnosisCount={diagnosis?.issues.length ?? 0}
        styleCount={styleProfiles.length}
        historyCount={historyRecords.length}
        mobileOpen={mobileMenuOpen}
        onSetMobileOpen={setMobileMenuOpen}
      />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <main className="min-h-0 flex-1 overflow-hidden">
          <motion.div
            key={activeSection}
            initial={{ opacity: 0.92 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="h-full"
          >
            {activeSection === 'workbench' && (
              <WorkbenchView
                originalText={originalText}
                onChangeOriginalText={handleChangeOriginalText}
                optimizedText={optimizedText}
                onChangeOptimizedText={handleChangeOptimizedText}
                mode={mode}
                onChangeMode={setMode}
                platform={platform}
                onChangePlatform={handleChangePlatform}
                customInstruction={customInstruction}
                onChangeCustomInstruction={setCustomInstruction}
                styleProfiles={styleProfiles}
                activeStyleId={activeStyleId}
                onChangeActiveStyleId={setActiveStyleId}
                result={optimizationResult}
                diffBlocks={diffBlocks}
                paragraphDecisions={paragraphDecisions}
                onToggleParagraphDecision={handleToggleParagraphDecision}
                onAcceptAllDiffs={handleAcceptAllDiffs}
                onRestoreOriginalAll={handleRestoreOriginalAll}
                canUndo={undoStack.length > 0}
                onUndo={handleUndo}
                isOptimizing={isOptimizing}
                isDiagnosing={isDiagnosing}
                error={errorMessage}
                onOptimize={handleRunOptimization}
                onDiagnose={handleRunDiagnosis}
                onCancelTask={handleCancelActiveTask}
                onSaveToHistory={handleSaveToHistory}
                savedNotice={savedNotice}
                isLongArticle={isLongArticle}
                maxInputChars={maxInputChars}
              />
            )}

            {activeSection === 'diagnose' && (
              <DiagnoseView
                originalText={originalText}
                onChangeOriginalText={handleChangeOriginalText}
                diagnosis={diagnosis}
                isDiagnosing={isDiagnosing}
                error={errorMessage}
                onRunDiagnosis={handleRunDiagnosis}
                onCancelTask={handleCancelActiveTask}
                onGoToWorkbench={() => setActiveSection('workbench')}
              />
            )}

            {activeSection === 'deep-polish' && (
              <DeepPolishView
                mode={mode}
                onChangeMode={setMode}
                platform={platform}
                onChangePlatform={handleChangePlatform}
                platformOptions={platformOptions}
                onChangePlatformOptions={setPlatformOptions}
                customInstruction={customInstruction}
                onChangeCustomInstruction={setCustomInstruction}
                styleProfiles={styleProfiles}
                activeStyleId={activeStyleId}
                onChangeActiveStyleId={setActiveStyleId}
                stages={stages}
                result={optimizationResult}
                isOptimizing={isOptimizing}
                onRunDeepPolish={() => {
                  setActiveSection('workbench');
                  handleRunOptimization();
                }}
              />
            )}

            {activeSection === 'styles' && (
              <StyleLibraryView
                profiles={styleProfiles}
                activeStyleId={activeStyleId}
                onSelectActiveStyle={setActiveStyleId}
                onSaveProfile={handleSaveStyleProfile}
                onDeleteProfile={handleDeleteStyleProfile}
                onUsageRecorded={handleRecordUsage}
              />
            )}

            {activeSection === 'history' && (
              <HistoryView
                records={historyRecords}
                onRestoreRecord={handleRestoreHistoryRecord}
                onDeleteRecord={handleDeleteHistoryRecord}
                onClearHistory={handleClearHistory}
              />
            )}

            {activeSection === 'settings' && (
              <SettingsView
                theme={theme}
                onSetTheme={applyTheme}
                serverConfig={serverConfig}
                usageLedger={usageLedger}
                historyCount={historyRecords.length}
                styleCount={styleProfiles.length}
                onUpdateRoutingPolicy={handleUpdateRoutingPolicy}
                onResetRoutingPolicy={handleResetRoutingPolicy}
                onConnectionTestUsage={(usage) =>
                  handleRecordUsage('connection_test', usage)
                }
                onClearAllData={handleClearAllData}
              />
            )}
          </motion.div>
        </main>

        <BottomStatusBar
          originalMetrics={originalMetrics}
          optimizedMetrics={optimizedMetrics}
          changedParagraphs={changedParagraphs}
          totalParagraphs={diffBlocks.length}
          isBusy={isOptimizing || isDiagnosing}
          progressPercent={progressPercent}
          progressLabel={progressLabel}
          isLongArticle={isLongArticle}
        />
      </div>
    </div>
  );
}

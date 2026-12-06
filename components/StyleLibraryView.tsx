'use client';

import React, { useRef, useState } from 'react';
import {
  Check,
  FileUp,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import { PERSONAL_STYLE_SAMPLES } from '@/lib/samples';
import type { ApiCallUsage, StyleProfile } from '@/lib/types';

interface StyleLibraryViewProps {
  profiles: StyleProfile[];
  activeStyleId: string | null;
  onSelectActiveStyle: (id: string | null) => void;
  onSaveProfile: (profile: StyleProfile) => void;
  onDeleteProfile: (id: string) => void;
  onUsageRecorded: (
    action: 'style_extract',
    usage: ApiCallUsage
  ) => void;
}

const STYLE_FIELDS: Array<{
  key: keyof Pick<
    StyleProfile,
    | 'vocabulary'
    | 'sentenceLength'
    | 'paragraphRhythm'
    | 'punctuationHabits'
    | 'narrativePerspective'
    | 'emotionalExpression'
    | 'opinionPresentation'
    | 'openingAndClosing'
    | 'logicalOrganization'
  >;
  label: string;
}> = [
  { key: 'vocabulary', label: '常用词汇与用词倾向' },
  { key: 'sentenceLength', label: '句子长度与长短句搭配' },
  { key: 'paragraphRhythm', label: '段落节奏与密度' },
  { key: 'punctuationHabits', label: '标点使用习惯' },
  { key: 'narrativePerspective', label: '叙事视角与读者距离' },
  { key: 'emotionalExpression', label: '情绪表达尺度' },
  { key: 'opinionPresentation', label: '观点呈现方式' },
  { key: 'openingAndClosing', label: '开头与结尾习惯' },
  { key: 'logicalOrganization', label: '逻辑组织方式' },
];

function createBlankDraft(): StyleProfile {
  return {
    id: `style-${Date.now()}`,
    name: '',
    description: '',
    updatedAt: new Date().toISOString(),
    sampleCount: 0,
    vocabulary: '',
    sentenceLength: '',
    paragraphRhythm: '',
    punctuationHabits: '',
    narrativePerspective: '',
    emotionalExpression: '',
    opinionPresentation: '',
    openingAndClosing: '',
    logicalOrganization: '',
  };
}

export default function StyleLibraryView({
  profiles,
  activeStyleId,
  onSelectActiveStyle,
  onSaveProfile,
  onDeleteProfile,
  onUsageRecorded,
}: StyleLibraryViewProps) {
  const [samples, setSamples] = useState<string[]>(['', '']);
  const [editingProfile, setEditingProfile] = useState<StyleProfile | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const handleCancelExtract = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsExtracting(false);
    setError('已取消本次个人风格提取。');
  };

  const handleLoadDemoSamples = () => {
    setSamples([...PERSONAL_STYLE_SAMPLES]);
    setError(null);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setError(null);

    const readers: Promise<string>[] = Array.from(files)
      .slice(0, 5)
      .map(
        (file) =>
          new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () =>
              resolve(typeof reader.result === 'string' ? reader.result.trim() : '');
            reader.onerror = () => resolve('');
            reader.readAsText(file, 'utf-8');
          })
      );

    Promise.all(readers).then((texts) => {
      const valid = texts.filter((t) => t.length > 0);
      if (valid.length > 0) {
        setSamples((prev) => {
          const nonEmpty = prev.filter((s) => s.trim().length > 0);
          return [...nonEmpty, ...valid].slice(0, 5);
        });
      }
    });
    e.target.value = '';
  };

  const handleExtractStyle = async () => {
    setError(null);
    setSavedFeedback(null);
    const validSamples = samples.map((s) => s.trim()).filter((s) => s.length >= 40);
    if (validSamples.length === 0) {
      setError('请至少输入一篇不少于 40 字的本人原创文章，再提取个人风格。');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsExtracting(true);
    try {
      const res = await fetch('/api/style/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ samples: validSamples }),
        signal: controller.signal,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || '风格提取失败，请稍后重试。');
      }

      if (data.usage) {
        onUsageRecorded('style_extract', data.usage);
      }

      const draft: StyleProfile = {
        id: `style-${Date.now()}`,
        updatedAt: new Date().toISOString(),
        ...data.profileDraft,
      };
      setEditingProfile(draft);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setError('已取消本次个人风格提取。');
      } else {
        setError(err instanceof Error ? err.message : '风格提取失败，请稍后重试。');
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsExtracting(false);
    }
  };

  const handleSaveEditing = () => {
    if (!editingProfile) return;
    if (!editingProfile.name.trim()) {
      setError('请为该个人风格档案填写名称。');
      return;
    }
    setError(null);
    const updated: StyleProfile = {
      ...editingProfile,
      name: editingProfile.name.trim(),
      updatedAt: new Date().toISOString(),
    };
    onSaveProfile(updated);
    onSelectActiveStyle(updated.id);
    setSavedFeedback(`已保存并启用风格档案「${updated.name}」`);
    setTimeout(() => setSavedFeedback(null), 2600);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E4E0D8] px-5 py-3.5 dark:border-[#2B2E2B] sm:px-6">
        <div>
          <h1 className="text-[16px] font-semibold tracking-tight text-[#1E1F1E] dark:text-[#EAE9E4]">
            个人风格库
          </h1>
          <p className="mt-0.5 text-xs text-[#6B6E6A] dark:text-[#8E928E]">
            从多篇原创文章中提取 9 维可编辑写作特征，而非直接复制参考原文；支持创建多个独立风格档案
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingProfile(createBlankDraft());
            setError(null);
          }}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#D8D4CB] bg-[#FCFBF8] px-3 py-1.5 text-xs font-medium text-[#3C3F3C] transition-colors hover:bg-[#EFECE6] dark:border-[#353935] dark:bg-[#222522] dark:text-[#D5D7D2] dark:hover:bg-[#2B2E2B] whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          新建空白档案
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-6">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left Column: Saved Profiles + Multi-Article Importer */}
          <div className="space-y-7 lg:col-span-5">
            {/* Existing Style Profiles */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-[#5C605C] dark:text-[#989C98]">
                  已保存的风格档案（{profiles.length}）
                </h2>
                {activeStyleId && (
                  <button
                    type="button"
                    onClick={() => onSelectActiveStyle(null)}
                    className="text-xs text-[#6B6E6A] underline-offset-2 hover:underline dark:text-[#8E928E]"
                  >
                    恢复默认文风
                  </button>
                )}
              </div>

              {profiles.length === 0 ? (
                <div className="rounded-md border border-[#E4E0D8] bg-[#FCFBF8] p-4 text-xs leading-relaxed text-[#6B6E6A] dark:border-[#2B2E2B] dark:bg-[#1B1D1B] dark:text-[#8E928E]">
                  尚未创建个人风格档案。在下方粘贴 1–5 篇本人原创文章并点击“提取个人风格”，即可生成可自由编辑的风格配置。
                </div>
              ) : (
                <div className="space-y-2.5">
                  {profiles.map((profile) => {
                    const isActive = activeStyleId === profile.id;
                    const isEditing = editingProfile?.id === profile.id;
                    return (
                      <div
                        key={profile.id}
                        className={`rounded-md border p-3.5 transition-colors ${
                          isActive
                            ? 'border-[#3E6B53] bg-[#EEF4F0] dark:border-[#6FA687] dark:bg-[#1E2C23]'
                            : 'border-[#E4E0D8] bg-[#FCFBF8] dark:border-[#2B2E2B] dark:bg-[#1B1D1B]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-[13.5px] font-medium text-[#1E1F1E] dark:text-[#EAE9E4]">
                              {profile.name}
                            </div>
                            <div className="mt-0.5 text-[11.5px] text-[#6B6E6A] dark:text-[#8E928E]">
                              {isActive ? '当前工作台生效中' : '未启用'} · 基于 {profile.sampleCount} 篇样本
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteProfile(profile.id);
                              if (isEditing) setEditingProfile(null);
                            }}
                            aria-label={`删除风格档案 ${profile.name}`}
                            className="rounded p-1 text-[#7B7F7B] hover:bg-[#EAE7DF] hover:text-[#8C3333] dark:hover:bg-[#2A2D2A] dark:hover:text-[#E7A8A8]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {profile.description && (
                          <p className="mt-2 text-xs leading-relaxed text-[#4E524E] dark:text-[#A9ADA9]">
                            {profile.description}
                          </p>
                        )}

                        <div className="mt-3 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectActiveStyle(isActive ? null : profile.id)}
                            className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                              isActive
                                ? 'bg-[#3E6B53] text-[#F7F6F2]'
                                : 'border border-[#D8D4CB] text-[#2A4D3A] hover:bg-[#E6EFEA] dark:border-[#353935] dark:text-[#98C8AC] dark:hover:bg-[#24352B]'
                            }`}
                          >
                            {isActive ? '已应用' : '应用到工作台'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingProfile({ ...profile })}
                            className="rounded border border-[#D8D4CB] px-2.5 py-1 text-xs text-[#4B4E4B] hover:bg-[#EFECE6] dark:border-[#353935] dark:text-[#B4B8B4] dark:hover:bg-[#262926] whitespace-nowrap"
                          >
                            编辑特征
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Sample Articles Input */}
            <section className="space-y-3 border-t border-[#E4E0D8] pt-6 dark:border-[#2B2E2B]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-semibold text-[#5C605C] dark:text-[#989C98]">
                  导入本人原创文章（1–5 篇）
                </h2>
                <div className="flex items-center gap-2">
                  <input
                    ref={fileRef}
                    type="file"
                    multiple
                    accept=".txt,.md,.markdown"
                    onChange={handleFileImport}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-1 text-xs text-[#4B4E4B] hover:text-[#1E1F1E] dark:text-[#A0A4A0] dark:hover:text-[#EAE9E4]"
                  >
                    <FileUp className="h-3.5 w-3.5" />
                    导入文件
                  </button>
                  <span className="text-[#C7C4BC] dark:text-[#3A3E3A]" aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={handleLoadDemoSamples}
                    className="text-xs text-[#3E6B53] hover:underline dark:text-[#7EB596]"
                  >
                    载入示例原创
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {samples.map((sample, idx) => (
                  <div key={idx} className="space-y-1">
                    <div className="flex items-center justify-between text-[11.5px] text-[#6B6E6A] dark:text-[#8E928E]">
                      <span>原创样本 {idx + 1}</span>
                      {samples.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSamples((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-[#8C3333] hover:underline dark:text-[#E3A0A0]"
                        >
                          移除
                        </button>
                      )}
                    </div>
                    <textarea
                      aria-label={`原创风格样本 ${idx + 1}`}
                      rows={4}
                      value={sample}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSamples((prev) => prev.map((s, i) => (i === idx ? val : s)));
                      }}
                      placeholder="粘贴你本人写的专栏、长文或思考片段（建议每篇 100 字以上）…"
                      className="w-full resize-none rounded-md border border-[#DCD8CF] bg-[#FCFBF8] p-3 text-xs leading-relaxed text-[#1E1F1E] placeholder-[#969994] focus:border-[#3E6B53] focus:outline-none dark:border-[#303430] dark:bg-[#1B1D1B] dark:text-[#EAE9E4] dark:placeholder-[#636763]"
                    />
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {samples.length < 5 ? (
                  <button
                    type="button"
                    onClick={() => setSamples((prev) => [...prev, ''])}
                    className="inline-flex items-center gap-1 rounded border border-[#D8D4CB] px-2.5 py-1.5 text-xs text-[#4B4E4B] hover:bg-[#EFECE6] dark:border-[#353935] dark:text-[#B4B8B4] dark:hover:bg-[#262926]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    添加一篇样本
                  </button>
                ) : (
                  <span className="text-[11px] text-[#7B7F7B]">已达 5 篇上限</span>
                )}

                <div className="flex items-center gap-2">
                  {isExtracting && (
                    <button
                      type="button"
                      onClick={handleCancelExtract}
                      className="inline-flex items-center gap-1 rounded-md border border-[#DFC0C0] bg-[#FAF0F0] px-2.5 py-1.5 text-xs font-medium text-[#8C3333] transition-colors hover:bg-[#F3E2E2] dark:border-[#4F2D2D] dark:bg-[#2A1B1B] dark:text-[#EAA8A8] whitespace-nowrap"
                    >
                      <Square className="h-3 w-3" />
                      取消
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleExtractStyle}
                    disabled={isExtracting}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#3E6B53] px-4 py-1.5 text-xs font-medium text-[#F7F6F2] transition-colors hover:bg-[#315743] disabled:opacity-55 whitespace-nowrap"
                  >
                    {isExtracting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {isExtracting ? '正在提取风格特征…' : '提取个人风格'}
                  </button>
                </div>
              </div>
            </section>
          </div>

          {/* Right Column: Editable 9-Dimension Style DNA Editor */}
          <div className="lg:col-span-7">
            {error && (
              <div
                role="alert"
                className="mb-4 rounded-md border border-[#DFC0C0] bg-[#FAF0F0] px-4 py-2.5 text-xs text-[#8C3333] dark:border-[#4F2D2D] dark:bg-[#2A1B1B] dark:text-[#EAA8A8]"
              >
                {error}
              </div>
            )}

            {savedFeedback && (
              <div className="mb-4 flex items-center gap-2 rounded-md border border-[#CFE0D5] bg-[#EDF5F0] px-4 py-2.5 text-xs text-[#2B523D] dark:border-[#2B4234] dark:bg-[#1B2A21] dark:text-[#98C8AC]">
                <Check className="h-3.5 w-3.5" />
                <span>{savedFeedback}</span>
              </div>
            )}

            {editingProfile ? (
              <div className="space-y-4 rounded-md border border-[#E4E0D8] bg-[#FCFBF8] p-5 dark:border-[#2B2E2B] dark:bg-[#1B1D1B]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECE9E1] pb-4 dark:border-[#272A27]">
                  <div>
                    <h2 className="text-sm font-semibold text-[#1E1F1E] dark:text-[#EAE9E4]">
                      可编辑风格配置（9 维特征）
                    </h2>
                    <p className="mt-0.5 text-xs text-[#6B6E6A] dark:text-[#8E928E]">
                      你可以微调任意一项规则；润色时系统仅参照以下风格配置，不会复述样本正文
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleSaveEditing}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#3E6B53] px-3.5 py-1.5 text-xs font-medium text-[#F7F6F2] transition-colors hover:bg-[#315743] whitespace-nowrap"
                  >
                    <Save className="h-3.5 w-3.5" />
                    保存并启用档案
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="space-y-1 text-xs">
                    <span className="block font-medium text-[#3C3F3C] dark:text-[#D5D7D2]">
                      档案名称
                    </span>
                    <input
                      type="text"
                      value={editingProfile.name}
                      onChange={(e) =>
                        setEditingProfile({ ...editingProfile, name: e.target.value })
                      }
                      placeholder="例如：克制理性专栏体"
                      className="w-full rounded-md border border-[#DCD8CF] bg-[#F7F6F2] px-3 py-1.5 text-xs text-[#1E1F1E] focus:border-[#3E6B53] focus:outline-none dark:border-[#323632] dark:bg-[#161716] dark:text-[#EAE9E4]"
                    />
                  </label>

                  <label className="space-y-1 text-xs">
                    <span className="block font-medium text-[#3C3F3C] dark:text-[#D5D7D2]">
                      一句话概括
                    </span>
                    <input
                      type="text"
                      value={editingProfile.description}
                      onChange={(e) =>
                        setEditingProfile({
                          ...editingProfile,
                          description: e.target.value,
                        })
                      }
                      placeholder="概括该风格的整体气质"
                      className="w-full rounded-md border border-[#DCD8CF] bg-[#F7F6F2] px-3 py-1.5 text-xs text-[#1E1F1E] focus:border-[#3E6B53] focus:outline-none dark:border-[#323632] dark:bg-[#161716] dark:text-[#EAE9E4]"
                    />
                  </label>
                </div>

                <div className="space-y-3.5 pt-1">
                  {STYLE_FIELDS.map((field) => (
                    <label key={field.key} className="block space-y-1 text-xs">
                      <span className="block font-medium text-[#3C3F3C] dark:text-[#D5D7D2]">
                        {field.label}
                      </span>
                      <textarea
                        rows={2}
                        value={editingProfile[field.key]}
                        onChange={(e) =>
                          setEditingProfile({
                            ...editingProfile,
                            [field.key]: e.target.value,
                          })
                        }
                        className="w-full resize-none rounded-md border border-[#DCD8CF] bg-[#F7F6F2] p-2.5 text-xs leading-relaxed text-[#1E1F1E] focus:border-[#3E6B53] focus:outline-none dark:border-[#323632] dark:bg-[#161716] dark:text-[#EAE9E4]"
                      />
                    </label>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex h-full min-h-[340px] flex-col items-center justify-center rounded-md border border-dashed border-[#D8D4CB] bg-[#FAF9F5] px-8 py-16 text-center dark:border-[#2E322E] dark:bg-[#181A18]">
                <p className="text-sm font-medium text-[#3C3F3C] dark:text-[#D5D7D2]">
                  选择已有档案编辑，或从左侧提取个人风格
                </p>
                <p className="mt-2 max-w-md text-xs leading-relaxed text-[#6B6E6A] dark:text-[#8E928E]">
                  系统将分析你文章中的常用词汇、句长变化、段落节奏、标点习惯、叙事视角、情绪浓度、观点呈现、开篇收束与逻辑组织九大维度，生成可随时修改的风格档案。
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

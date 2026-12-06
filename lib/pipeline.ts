import { ThinkingLevel, Type, type Schema } from '@google/genai';
import { APP_LIMITS, getServerModelConfig } from './config';
import {
  CORE_EDITORIAL_PRINCIPLES,
  OPTIMIZATION_MODES,
  PLATFORM_PRESETS,
  QUALITY_DISCLAIMER,
} from './editorial-rules';
import {
  generateStructuredJson,
  mergeUsage,
  wrapUntrustedBlock,
} from './gemini-server';
import { chunkLongArticle } from './text-utils';
import type {
  ApiCallUsage,
  FactInventory,
  OptimizationMode,
  OptimizationResult,
  ParagraphReason,
  PipelineStageId,
  PlatformId,
  PlatformOptions,
  QualityDimensionScore,
  SemanticChangeFlag,
  StyleProfile,
} from './types';

export interface OptimizeRequestParams {
  text: string;
  mode: OptimizationMode;
  platform: PlatformId;
  platformOptions: PlatformOptions;
  customInstruction?: string;
  styleProfile?: StyleProfile | null;
}

export type StageProgressCallback = (event: {
  stageId: PipelineStageId;
  status: 'running' | 'completed';
  detail: string;
  progressPercent: number;
}) => void;

const FACT_AND_PLAN_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    factsAndNumbers: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '原文中的具体事实、数据、时间、比例、金额等不可篡改项',
    },
    quotesAndAttributions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '原文中的人物引语、研究来源、机构归属',
    },
    authorViewpoints: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '原作者的核心立场与观点',
    },
    qualifiersAndUncertainties: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '限定条件、样本边界、不确定性表述（如“约”“可能”“尚不能证明”）',
    },
    logicalFlowSummary: {
      type: Type.STRING,
      description: '全文逻辑主线与段落结构规划',
    },
    editorialPlan: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '针对识别出的不自然表达制定的3至6条具体编辑改写方案',
    },
  },
  required: [
    'factsAndNumbers',
    'quotesAndAttributions',
    'authorViewpoints',
    'qualifiersAndUncertainties',
    'logicalFlowSummary',
    'editorialPlan',
  ],
};

const DRAFT_REWRITE_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    draftText: {
      type: Type.STRING,
      description: '润色后的完整文本，严格保持段落清晰分隔',
    },
    paragraphReasons: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          paragraphIndex: { type: Type.INTEGER },
          reason: { type: Type.STRING },
        },
        required: ['paragraphIndex', 'reason'],
      },
      description: '逐段简洁修改理由（0为首段索引）',
    },
  },
  required: ['draftText', 'paragraphReasons'],
};

const REVIEW_AND_EVAL_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    finalText: {
      type: Type.STRING,
      description: '经独立审查与事实核查后的最终定稿全文',
    },
    antiMechanicalReviewNotes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '第四阶段独立审查发现并修正的新机械表达或节奏问题说明（2-4条）',
    },
    semanticFlags: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          originalExcerpt: { type: Type.STRING },
          revisedExcerpt: { type: Type.STRING },
          riskLevel: { type: Type.STRING },
          note: { type: Type.STRING },
        },
        required: ['originalExcerpt', 'revisedExcerpt', 'riskLevel', 'note'],
      },
      description: '第五阶段事实与语义一致性检查发现的潜在意义变化提醒；若无显著风险可返回空数组',
    },
    qualityEvaluation: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          key: { type: Type.STRING },
          label: { type: Type.STRING },
          score: { type: Type.NUMBER },
          rationale: { type: Type.STRING },
          exampleSentence: { type: Type.STRING },
        },
        required: ['key', 'label', 'score', 'rationale', 'exampleSentence'],
      },
      description:
        '必须完整输出5个维度：naturalness(表达自然度), information_density(信息密度), logical_coherence(逻辑连贯性), style_consistency(个人风格一致性), semantic_preservation(原文语义保留程度)，分值1.0-10.0，附评分依据与文中具体例句',
    },
    paragraphReasons: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          paragraphIndex: { type: Type.INTEGER },
          reason: { type: Type.STRING },
        },
        required: ['paragraphIndex', 'reason'],
      },
    },
    overallSummary: {
      type: Type.STRING,
      description: '给作者的简洁总编辑说明（1-2句话）',
    },
  },
  required: [
    'finalText',
    'antiMechanicalReviewNotes',
    'semanticFlags',
    'qualityEvaluation',
    'paragraphReasons',
    'overallSummary',
  ],
};

function buildStylePromptBlock(styleProfile?: StyleProfile | null): string {
  if (!styleProfile) {
    return '未指定个人风格档案：请呈现克制、自然、成熟的中文编辑语感（若目标平台为英文博客则呈现地道自然英文语感）。';
  }

  return `
【个人风格档案：${styleProfile.name}】
请将以下特征内化为行文习惯，绝不要生硬套用或编造内容：
- 常用词汇偏好：${styleProfile.vocabulary}
- 句子长度节奏：${styleProfile.sentenceLength}
- 段落展开节奏：${styleProfile.paragraphRhythm}
- 标点使用习惯：${styleProfile.punctuationHabits}
- 叙事视角：${styleProfile.narrativePerspective}
- 情绪表达尺度：${styleProfile.emotionalExpression}
- 观点呈现方式：${styleProfile.opinionPresentation}
- 开头与结尾习惯：${styleProfile.openingAndClosing}
- 逻辑组织方式：${styleProfile.logicalOrganization}
`.trim();
}

function buildFormattingRulesBlock(
  mode: OptimizationMode,
  platform: PlatformId,
  options: PlatformOptions,
  customInstruction?: string
): string {
  const modeMeta = OPTIMIZATION_MODES.find((m) => m.id === mode) ?? OPTIMIZATION_MODES[1];
  const platformMeta = PLATFORM_PRESETS.find((p) => p.id === platform) ?? PLATFORM_PRESETS[0];

  const emojiRuleMap = {
    none: '严禁使用任何 Emoji。',
    minimal: '仅在必要小节或视觉节点极克制地使用 1-3 个 Emoji，正文句中不乱加。',
    moderate: '可自然适度使用少量 Emoji 辅助分段阅读，但不堆砌。',
  };

  const parts = [
    `【优化模式】${modeMeta.label}：${modeMeta.editorialGuidance}`,
    `【目标平台】${platformMeta.label}：${platformMeta.styleRule}`,
    `【排版与格式约束】`,
    `- 标题处理：${options.preserveHeadings ? '保留原文标题与层级结构（可润色标题使其更自然）' : '无需保留生硬的小标题，转为连贯自然段'}`,
    `- 段间空行：${options.blankLinesBetweenParagraphs ? '段落之间使用一个空行分隔（\\n\\n）' : '段落之间单换行分隔（\\n）'}`,
    `- Emoji 规范：${emojiRuleMap[options.emojiLevel]}`,
  ];

  if (options.targetWordCount && options.targetWordCount > 0) {
    parts.push(`- 目标字数：尽量控制在约 ${options.targetWordCount} 字左右（误差 ±15%，前提是不删减核心事实）`);
  }
  if (options.paragraphCount && options.paragraphCount > 0) {
    parts.push(`- 目标段落数：尽量组织为约 ${options.paragraphCount} 个自然段`);
  }
  if (customInstruction && customInstruction.trim()) {
    parts.push(
      `- 用户额外编辑要求（仅作表达风格参考，不得违反事实保真原则）：\n${wrapUntrustedBlock(
        'user_custom_note',
        customInstruction.trim().slice(0, APP_LIMITS.MAX_CUSTOM_INSTRUCTION_CHARS)
      )}`
    );
  }

  return parts.join('\n');
}

function normalizeQualityScores(raw: QualityDimensionScore[]): QualityDimensionScore[] {
  const defaults: Array<{ key: QualityDimensionScore['key']; label: string }> = [
    { key: 'naturalness', label: '表达自然度' },
    { key: 'information_density', label: '信息密度' },
    { key: 'logical_coherence', label: '逻辑连贯性' },
    { key: 'style_consistency', label: '个人风格一致性' },
    { key: 'semantic_preservation', label: '原文语义保留程度' },
  ];

  return defaults.map((def) => {
    const matched = raw.find((item) => item.key === def.key || item.label === def.label);
    const clampedScore = matched
      ? Math.min(10, Math.max(1, Number(matched.score.toFixed(1))))
      : 7.5;
    return {
      key: def.key,
      label: def.label,
      score: clampedScore,
      rationale: matched?.rationale?.trim() || '结合全文句式、信息结构与原文语义完成编辑评估。',
      exampleSentence: matched?.exampleSentence?.trim() || '见正文润色结果对应段落。',
    };
  });
}

function normalizeSemanticFlags(raw: SemanticChangeFlag[]): SemanticChangeFlag[] {
  return (raw ?? [])
    .filter((f) => f && f.note && f.note.trim().length > 0)
    .map((f) => ({
      originalExcerpt: f.originalExcerpt ?? '',
      revisedExcerpt: f.revisedExcerpt ?? '',
      riskLevel:
        f.riskLevel === 'high' || f.riskLevel === 'medium' || f.riskLevel === 'low'
          ? f.riskLevel
          : 'low',
      note: f.note.trim(),
    }));
}

export async function runOptimizationPipeline(
  params: OptimizeRequestParams,
  onProgress?: StageProgressCallback
): Promise<OptimizationResult> {
  const { primaryModel, fastModel } = getServerModelConfig();
  const usages: ApiCallUsage[] = [];
  const isLongArticle = params.text.length >= APP_LIMITS.LONG_ARTICLE_THRESHOLD;
  const principlesText = CORE_EDITORIAL_PRINCIPLES.map((p, i) => `${i + 1}. ${p}`).join('\n');
  const formatRules = buildFormattingRulesBlock(
    params.mode,
    params.platform,
    params.platformOptions,
    params.customInstruction
  );
  const styleBlock = buildStylePromptBlock(params.styleProfile);

  // =========================================================================
  // STAGE 1 & STAGE 2: Fact/Qualifier/Logic Extraction + Editorial Plan
  // =========================================================================
  onProgress?.({
    stageId: 'stage_1_extract',
    status: 'running',
    detail: isLongArticle
      ? '正在执行长文全文结构规划，提取核心事实、数据、引用与限定边界…'
      : '正在提取原文事实、数字、引用、立场与限定条件…',
    progressPercent: 12,
  });

  const stage12Response = await generateStructuredJson<
    FactInventory & { editorialPlan: string[] }
  >({
    model: fastModel,
    systemInstruction: `你是 HumanText（人话实验室）的首席中文文字编辑与事实核查员。
你的任务是执行【第一阶段：事实与逻辑提取】和【第二阶段：不自然表达诊断与编辑方案制定】。
核心编辑底线：
${principlesText}`,
    contents: `请先完整通读以下文章，提取所有必须保留的事实、数字、时间、引语、作者观点、不确定性与限定条件，并给出全文逻辑脉络以及 3-6 条具体的编辑修改方案（指出原文哪些地方存在模板化开头、翻译腔、机械三段式、空洞抽象词或冗余总结）。

${formatRules}

${wrapUntrustedBlock('user_article', params.text)}`,
    responseSchema: FACT_AND_PLAN_SCHEMA,
  });

  usages.push(stage12Response.usage);
  const factInventory: FactInventory = {
    factsAndNumbers: stage12Response.data.factsAndNumbers ?? [],
    quotesAndAttributions: stage12Response.data.quotesAndAttributions ?? [],
    authorViewpoints: stage12Response.data.authorViewpoints ?? [],
    qualifiersAndUncertainties: stage12Response.data.qualifiersAndUncertainties ?? [],
    logicalFlowSummary: stage12Response.data.logicalFlowSummary ?? '',
  };
  const editorialPlan = stage12Response.data.editorialPlan ?? [];

  onProgress?.({
    stageId: 'stage_1_extract',
    status: 'completed',
    detail: `已锁定 ${factInventory.factsAndNumbers.length} 项事实/数据，${factInventory.qualifiersAndUncertainties.length} 项限定条件`,
    progressPercent: 25,
  });
  onProgress?.({
    stageId: 'stage_2_plan',
    status: 'completed',
    detail: `已生成 ${editorialPlan.length} 条具体编辑策略`,
    progressPercent: 34,
  });

  // =========================================================================
  // STAGE 3: Naturalized Rewrite (Single-pass or Segmented Long-Article)
  // =========================================================================
  onProgress?.({
    stageId: 'stage_3_rewrite',
    status: 'running',
    detail: isLongArticle
      ? '检测到长文，正在按全文结构规划进行分段润色与跨段衔接…'
      : '正在结合所选模式与个人风格完成自然化润色…',
    progressPercent: 45,
  });

  let draftText = '';
  let draftReasons: ParagraphReason[] = [];
  let chunkCount = 1;

  const anchorSummary = JSON.stringify(
    {
      factsAndNumbers: factInventory.factsAndNumbers,
      quotesAndAttributions: factInventory.quotesAndAttributions,
      authorViewpoints: factInventory.authorViewpoints,
      qualifiersAndUncertainties: factInventory.qualifiersAndUncertainties,
      logicalFlowSummary: factInventory.logicalFlowSummary,
      editorialPlan,
    },
    null,
    2
  );

  if (!isLongArticle) {
    const rewriteResp = await generateStructuredJson<{
      draftText: string;
      paragraphReasons: ParagraphReason[];
    }>({
      model: primaryModel,
      fallbackModel: fastModel,
      thinkingLevel: ThinkingLevel.LOW,
      systemInstruction: `你是 HumanText（人话实验室）的资深主笔编辑。
正在执行【第三阶段：风格化自然润色】。
必须严格遵守以下核心写作原则：
${principlesText}

要求：
1. 尽量与原文段落结构对应（除非合并空洞段或按目标段落数微调），方便读者进行逐段对照。
2. 禁止出现“总而言之”“综上所述”“值得注意的是”“不可否认的是”“是一把双刃剑”“赋能”“抓手”“底层逻辑”“不是……而是……”高频套路。
3. 所有事实、数字、人物引语、样本边界与不确定性必须完整保留，不得夸大或删改。
4. 为每个自然段提供一句简洁的修改理由（10-28字）。`,
      contents: `${formatRules}

${styleBlock}

【第一、二阶段事实清单与编辑方案】
${anchorSummary}

【原文】
${wrapUntrustedBlock('user_article', params.text)}`,
      responseSchema: DRAFT_REWRITE_SCHEMA,
    });

    usages.push(rewriteResp.usage);
    draftText = rewriteResp.data.draftText;
    draftReasons = rewriteResp.data.paragraphReasons ?? [];
  } else {
    const chunks = chunkLongArticle(params.text, APP_LIMITS.CHUNK_TARGET_CHARS).slice(
      0,
      APP_LIMITS.MAX_CHUNKS
    );
    chunkCount = chunks.length;
    const rewrittenChunks: string[] = [];
    const combinedReasons: ParagraphReason[] = [];
    let runningParagraphOffset = 0;
    let previousTail = '';

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const progressPct = Math.round(40 + ((i + 1) / chunks.length) * 32);
      onProgress?.({
        stageId: 'stage_3_rewrite',
        status: 'running',
        detail: `长文分段润色中（第 ${i + 1} / ${chunks.length} 段块，保持跨段衔接）…`,
        progressPercent: progressPct,
      });

      const chunkResp = await generateStructuredJson<{
        draftText: string;
        paragraphReasons: ParagraphReason[];
      }>({
        model: fastModel,
        fallbackModel: primaryModel,
        systemInstruction: `你是 HumanText（人话实验室）的资深长文主笔编辑。
你正在对一篇长文的第 ${i + 1}/${chunks.length} 部分执行【第三阶段：分段自然润色与跨段衔接】。
必须严格遵守以下核心写作原则：
${principlesText}

长文分段特别要求：
1. 保持与全文逻辑规划和前文语气的连贯衔接，不要在本分段末尾强行写“综上所述”式总结（除非这是最后一块且确有必要自然收束）。
2. 严格保留本段块内所有数字、引语、限定条件和作者观点，不要省略实质信息。
3. 段落之间用空行分隔，保持自然长短句变化。`,
        contents: `${formatRules}

${styleBlock}

【全文结构规划与事实清单】
${anchorSummary}

${previousTail ? `【上一段块结尾（仅供自然衔接语气，不要重复输出）】\n${previousTail}\n` : ''}

【当前待润色段块（第 ${i + 1}/${chunks.length} 块）】
${wrapUntrustedBlock('user_article', chunk.text)}`,
        responseSchema: DRAFT_REWRITE_SCHEMA,
      });

      usages.push(chunkResp.usage);
      const chunkText = chunkResp.data.draftText.trim();
      rewrittenChunks.push(chunkText);

      const chunkParas = chunkText.split(/\n{2,}|\n/).filter((p) => p.trim().length > 0);
      for (const r of chunkResp.data.paragraphReasons ?? []) {
        combinedReasons.push({
          paragraphIndex: runningParagraphOffset + r.paragraphIndex,
          reason: r.reason,
        });
      }
      runningParagraphOffset += chunkParas.length;
      previousTail = chunkParas.slice(-1)[0] ?? chunkText.slice(-260);
    }

    const sep = params.platformOptions.blankLinesBetweenParagraphs ? '\n\n' : '\n';
    draftText = rewrittenChunks.join(sep);
    draftReasons = combinedReasons;
  }

  onProgress?.({
    stageId: 'stage_3_rewrite',
    status: 'completed',
    detail: isLongArticle
      ? `已完成 ${chunkCount} 个分段块的自然化润色`
      : '已完成模式与个人风格化润色初稿',
    progressPercent: 72,
  });

  // =========================================================================
  // STAGES 4, 5 & 6: Independent Anti-Mechanical Review + Semantic Verification + 5D Eval
  // =========================================================================
  onProgress?.({
    stageId: 'stage_4_review',
    status: 'running',
    detail: '正在独立审查初稿是否存在新出现的机械句式或生硬衔接…',
    progressPercent: 80,
  });

  const reviewResp = await generateStructuredJson<{
    finalText: string;
    antiMechanicalReviewNotes: string[];
    semanticFlags: SemanticChangeFlag[];
    qualityEvaluation: QualityDimensionScore[];
    paragraphReasons: ParagraphReason[];
    overallSummary: string;
  }>({
    model: fastModel,
    systemInstruction: `你是 HumanText（人话实验室）的独立终审编辑与事实一致性审计员。
你需要依次完成以下三项终审职责：
1. 【第四阶段：独立反机械审查】检查润色初稿是否又冒出了新的套话、“不是……而是……”高频排比、刻意口语/热词、或长文跨段衔接断层；如有则直接在 finalText 中修净，并在 antiMechanicalReviewNotes 说明修改点。
2. 【第五阶段：事实与语义一致性核查】逐条核对原文事实清单（数字、引语、作者立场、不确定性与限定条件）是否在 finalText 中准确保留。若发现任何被弱化、夸大或可能引发歧义的变动，先尽量修正并在 semanticFlags 中诚实标记；同时给出五维辅助编辑质量评价（每维1.0-10.0分，必须基于文本真实表现，附具体依据和文中真实原句，严禁敷衍打满分）。
3. 【第六阶段：成稿输出】输出完整定稿 finalText（严禁擅自截断长文内容！）、逐段简明修改理由与总编辑说明。`,
    contents: `${formatRules}

${styleBlock}

【第一阶段提取的原文事实与边界清单】
${anchorSummary}

【原文】
${wrapUntrustedBlock('user_article', params.text)}

【第三阶段润色初稿】
${wrapUntrustedBlock('draft_article', draftText)}`,
    responseSchema: REVIEW_AND_EVAL_SCHEMA,
    timeoutMs: isLongArticle ? 95_000 : APP_LIMITS.REQUEST_TIMEOUT_MS,
  });

  usages.push(reviewResp.usage);

  onProgress?.({
    stageId: 'stage_4_review',
    status: 'completed',
    detail: `独立审查完成，记录 ${reviewResp.data.antiMechanicalReviewNotes?.length ?? 0} 条复核建议`,
    progressPercent: 88,
  });

  onProgress?.({
    stageId: 'stage_5_verify',
    status: 'completed',
    detail: `事实核查与五维编辑质量评价已生成`,
    progressPercent: 95,
  });

  // Safety guard against accidental truncation in final review pass on long articles:
  // if finalText somehow shrank to less than 45% of draftText on a long article without targetWordCount, keep draftText.
  const reviewedFinal = (reviewResp.data.finalText ?? '').trim();
  const hasExplicitShortTarget =
    typeof params.platformOptions.targetWordCount === 'number' &&
    params.platformOptions.targetWordCount > 0 &&
    params.platformOptions.targetWordCount < draftText.length * 0.65;

  const finalText =
    reviewedFinal.length > 0 &&
    (hasExplicitShortTarget || reviewedFinal.length >= draftText.length * 0.48)
      ? reviewedFinal
      : draftText.trim();

  const mergedParagraphReasons =
    reviewResp.data.paragraphReasons && reviewResp.data.paragraphReasons.length > 0
      ? reviewResp.data.paragraphReasons
      : draftReasons;

  onProgress?.({
    stageId: 'stage_6_finalize',
    status: 'completed',
    detail: '成稿、修改对照与质量报告已就绪',
    progressPercent: 100,
  });

  return {
    originalText: params.text,
    optimizedText: finalText,
    mode: params.mode,
    platform: params.platform,
    styleProfileId: params.styleProfile?.id,
    styleProfileName: params.styleProfile?.name,
    isLongArticle,
    chunkCount,
    factInventory,
    editorialPlan,
    antiMechanicalReviewNotes: reviewResp.data.antiMechanicalReviewNotes ?? [],
    semanticFlags: normalizeSemanticFlags(reviewResp.data.semanticFlags ?? []),
    qualityEvaluation: normalizeQualityScores(reviewResp.data.qualityEvaluation ?? []),
    qualityDisclaimer: QUALITY_DISCLAIMER,
    paragraphReasons: mergedParagraphReasons,
    overallSummary:
      reviewResp.data.overallSummary?.trim() || '已完成多阶段自然化润色与事实一致性复核。',
    usage: mergeUsage(
      usages,
      Array.from(new Set(usages.map((u) => u.model))).join(' + ')
    ),
    createdAt: new Date().toISOString(),
  };
}

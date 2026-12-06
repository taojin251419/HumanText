import { APP_LIMITS, getActiveRoutingPolicy, resolveOptimizationModel } from './config';
import {
  CORE_EDITORIAL_PRINCIPLES,
  OPTIMIZATION_MODES,
  PLATFORM_PRESETS,
  QUALITY_DISCLAIMER,
} from './editorial-rules';
import {
  generateDeepSeekJson,
  mergeUsage,
  streamDeepSeekText,
  wrapUntrustedBlock,
} from './deepseek-server';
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
  signal?: AbortSignal;
}

export type StageProgressCallback = (event: {
  stageId: PipelineStageId;
  status: 'running' | 'completed';
  detail: string;
  progressPercent: number;
}) => void;

export type TextDeltaCallback = (event: {
  delta: string;
  reset?: boolean;
}) => void;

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
    const matched = (raw ?? []).find((item) => item?.key === def.key || item?.label === def.label);
    const numScore = typeof matched?.score === 'number' && Number.isFinite(matched.score)
      ? matched.score
      : 7.5;
    const clampedScore = Math.min(10, Math.max(1, Number(numScore.toFixed(1))));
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
    .filter((f) => f && typeof f.note === 'string' && f.note.trim().length > 0)
    .map((f) => ({
      originalExcerpt: typeof f.originalExcerpt === 'string' ? f.originalExcerpt : '',
      revisedExcerpt: typeof f.revisedExcerpt === 'string' ? f.revisedExcerpt : '',
      riskLevel:
        f.riskLevel === 'high' || f.riskLevel === 'medium' || f.riskLevel === 'low'
          ? f.riskLevel
          : 'low',
      note: f.note.trim(),
    }));
}

export async function runOptimizationPipeline(
  params: OptimizeRequestParams,
  onProgress?: StageProgressCallback,
  onTextDelta?: TextDeltaCallback
): Promise<OptimizationResult> {
  const routingPolicy = getActiveRoutingPolicy();
  const { rewriteModel, auditModel, enableThinking } = resolveOptimizationModel(
    params.mode,
    routingPolicy
  );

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
      ? `正在使用 ${auditModel} 执行长文全文结构规划，提取事实、数据与限定边界…`
      : `正在使用 ${auditModel} 提取原文事实、数字、引用、立场与限定条件…`,
    progressPercent: 12,
  });

  const stage12Response = await generateDeepSeekJson<
    FactInventory & { editorialPlan: string[] }
  >({
    model: auditModel,
    enableThinking: false,
    signal: params.signal,
    systemInstruction: `你是 HumanText（人话实验室）的首席中文文字编辑与事实核查员。
你的任务是执行【第一阶段：事实与逻辑提取】和【第二阶段：不自然表达诊断与编辑方案制定】。
核心编辑底线：
${principlesText}

请严格返回包含以下键的 JSON 对象：
{
  "factsAndNumbers": ["原文中所有具体事实、数字、时间、比例、金额"],
  "quotesAndAttributions": ["原文中的人物引语、研究来源、机构归属"],
  "authorViewpoints": ["原作者的核心立场与观点"],
  "qualifiersAndUncertainties": ["限定条件、样本边界、不确定性表述"],
  "logicalFlowSummary": "全文逻辑主线与段落结构规划",
  "editorialPlan": ["3至6条具体编辑改写方案"]
}`,
    contents: `请先完整通读以下文章，提取所有必须保留的事实、数字、时间、引语、作者观点、不确定性与限定条件，并给出全文逻辑脉络以及 3-6 条具体的编辑修改方案（指出原文哪些地方存在模板化开头、翻译腔、机械三段式、空洞抽象词或冗余总结）。

${formatRules}

${wrapUntrustedBlock('user_article', params.text)}`,
  });

  usages.push(stage12Response.usage);
  const factInventory: FactInventory = {
    factsAndNumbers: Array.isArray(stage12Response.data.factsAndNumbers)
      ? stage12Response.data.factsAndNumbers
      : [],
    quotesAndAttributions: Array.isArray(stage12Response.data.quotesAndAttributions)
      ? stage12Response.data.quotesAndAttributions
      : [],
    authorViewpoints: Array.isArray(stage12Response.data.authorViewpoints)
      ? stage12Response.data.authorViewpoints
      : [],
    qualifiersAndUncertainties: Array.isArray(stage12Response.data.qualifiersAndUncertainties)
      ? stage12Response.data.qualifiersAndUncertainties
      : [],
    logicalFlowSummary:
      typeof stage12Response.data.logicalFlowSummary === 'string'
        ? stage12Response.data.logicalFlowSummary
        : '',
  };
  const editorialPlan = Array.isArray(stage12Response.data.editorialPlan)
    ? stage12Response.data.editorialPlan
    : [];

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
  // STAGE 3: Live-Streamed Naturalized Rewrite (Single-pass or Long-Article Chunks)
  // =========================================================================
  onProgress?.({
    stageId: 'stage_3_rewrite',
    status: 'running',
    detail: isLongArticle
      ? `检测到长文，正在使用 ${rewriteModel} 分段流式润色与跨段衔接…`
      : `正在使用 ${rewriteModel} 结合所选模式与个人风格进行流式润色…`,
    progressPercent: 45,
  });

  let draftText = '';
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

  onTextDelta?.({ delta: '', reset: true });

  if (!isLongArticle) {
    const rewriteResp = await streamDeepSeekText({
      model: rewriteModel,
      enableThinking,
      signal: params.signal,
      systemInstruction: `你是 HumanText（人话实验室）的资深主笔编辑。
正在执行【第三阶段：风格化自然润色】。
必须严格遵守以下核心写作原则：
${principlesText}

输出要求：
1. 直接输出润色后的文章正文，不要附加任何“好的，以下是润色后的文章”之类的开场白、Markdown 代码块包裹或结尾说明。
2. 尽量与原文段落结构对应（除非合并空洞段或按目标段落数微调），方便读者进行逐段对照。
3. 禁止出现“总而言之”“综上所述”“值得注意的是”“不可否认的是”“是一把双刃剑”“赋能”“抓手”“底层逻辑”“不是……而是……”高频套路。
4. 所有事实、数字、人物引语、样本边界与不确定性必须完整保留，不得夸大或删改。`,
      contents: `${formatRules}

${styleBlock}

【第一、二阶段事实清单与编辑方案】
${anchorSummary}

【原文】
${wrapUntrustedBlock('user_article', params.text)}`,
      onDelta: (delta) => onTextDelta?.({ delta }),
    });

    usages.push(rewriteResp.usage);
    draftText = rewriteResp.text;
  } else {
    const chunks = chunkLongArticle(params.text, APP_LIMITS.CHUNK_TARGET_CHARS).slice(
      0,
      APP_LIMITS.MAX_CHUNKS
    );
    chunkCount = chunks.length;
    const sep = params.platformOptions.blankLinesBetweenParagraphs ? '\n\n' : '\n';
    const rewrittenChunks: string[] = [];
    let previousTail = '';

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const progressPct = Math.round(40 + ((i + 1) / chunks.length) * 32);
      onProgress?.({
        stageId: 'stage_3_rewrite',
        status: 'running',
        detail: `长文分段流式润色中（第 ${i + 1} / ${chunks.length} 段块，模型：${rewriteModel}）…`,
        progressPercent: progressPct,
      });

      if (i > 0) {
        onTextDelta?.({ delta: sep });
      }

      const chunkResp = await streamDeepSeekText({
        model: rewriteModel,
        enableThinking: false, // Keep long-article chunking crisp & low-latency
        signal: params.signal,
        systemInstruction: `你是 HumanText（人话实验室）的资深长文主笔编辑。
你正在对一篇长文的第 ${i + 1}/${chunks.length} 部分执行【第三阶段：分段自然润色与跨段衔接】。
必须严格遵守以下核心写作原则：
${principlesText}

长文分段特别要求：
1. 直接输出本段块润色后的正文，不要添加任何标题说明、序号前缀或结语解释。
2. 保持与全文逻辑规划和前文语气的连贯衔接，不要在本分段末尾强行写“综上所述”式总结（除非这是最后一块且确有必要自然收束）。
3. 严格保留本段块内所有数字、引语、限定条件和作者观点，不要省略实质信息。
4. 段落之间用空行分隔，保持自然长短句变化。`,
        contents: `${formatRules}

${styleBlock}

【全文结构规划与事实清单】
${anchorSummary}

${previousTail ? `【上一段块结尾（仅供自然衔接语气，不要重复输出）】\n${previousTail}\n` : ''}

【当前待润色段块（第 ${i + 1}/${chunks.length} 块）】
${wrapUntrustedBlock('user_article', chunk.text)}`,
        onDelta: (delta) => onTextDelta?.({ delta }),
      });

      usages.push(chunkResp.usage);
      const chunkText = chunkResp.text.trim();
      rewrittenChunks.push(chunkText);

      const chunkParas = chunkText.split(/\n{2,}|\n/).filter((p) => p.trim().length > 0);
      previousTail = chunkParas.slice(-1)[0] ?? chunkText.slice(-260);
    }

    draftText = rewrittenChunks.join(sep);
  }

  onProgress?.({
    stageId: 'stage_3_rewrite',
    status: 'completed',
    detail: isLongArticle
      ? `已完成 ${chunkCount} 个分段块的流式自然化润色`
      : '已完成模式与个人风格化润色初稿',
    progressPercent: 72,
  });

  // =========================================================================
  // STAGES 4, 5 & 6: Independent Anti-Mechanical Review + Semantic Verification + 5D Eval
  // =========================================================================
  onProgress?.({
    stageId: 'stage_4_review',
    status: 'running',
    detail: `正在使用 ${auditModel} 独立审查初稿是否存在新机械句式，并核查语义一致性…`,
    progressPercent: 80,
  });

  const reviewResp = await generateDeepSeekJson<{
    finalText?: string;
    antiMechanicalReviewNotes: string[];
    semanticFlags: SemanticChangeFlag[];
    qualityEvaluation: QualityDimensionScore[];
    paragraphReasons: ParagraphReason[];
    overallSummary: string;
  }>({
    model: auditModel,
    enableThinking: false,
    signal: params.signal,
    maxTokens: isLongArticle ? 6144 : 4096,
    timeoutMs: isLongArticle ? 95_000 : APP_LIMITS.REQUEST_TIMEOUT_MS,
    systemInstruction: `你是 HumanText（人话实验室）的独立终审编辑与事实一致性审计员。
你需要依次完成以下三项终审职责：
1. 【第四阶段：独立反机械审查】检查润色初稿是否又冒出了新的套话、“不是……而是……”高频排比、刻意口语/热词、或长文跨段衔接断层；如有则直接在 finalText 中修净，并在 antiMechanicalReviewNotes 说明修改点。
2. 【第五阶段：事实与语义一致性核查】逐条核对原文事实清单（数字、引语、作者立场、不确定性与限定条件）是否在 finalText 中准确保留。若发现任何被弱化、夸大或可能引发歧义的变动，先尽量修正并在 semanticFlags 中诚实标记；同时给出五维辅助编辑质量评价（每维1.0-10.0分，必须基于文本真实表现，附具体依据和文中真实原句，严禁敷衍打满分）。
3. 【第六阶段：成稿输出】输出完整定稿 finalText（严禁擅自截断长文内容！若长文初稿已足够自然可直接完整保留）、逐段简明修改理由（0为首段索引）与总编辑说明。

请严格返回以下 JSON 结构：
{
  "finalText": "最终定稿全文（完整不得截断）",
  "antiMechanicalReviewNotes": ["2至4条复核说明"],
  "semanticFlags": [{"originalExcerpt": "", "revisedExcerpt": "", "riskLevel": "low|medium|high", "note": ""}],
  "qualityEvaluation": [
    {"key": "naturalness", "label": "表达自然度", "score": 8.5, "rationale": "", "exampleSentence": ""},
    {"key": "information_density", "label": "信息密度", "score": 8.5, "rationale": "", "exampleSentence": ""},
    {"key": "logical_coherence", "label": "逻辑连贯性", "score": 8.5, "rationale": "", "exampleSentence": ""},
    {"key": "style_consistency", "label": "个人风格一致性", "score": 8.5, "rationale": "", "exampleSentence": ""},
    {"key": "semantic_preservation", "label": "原文语义保留程度", "score": 9.0, "rationale": "", "exampleSentence": ""}
  ],
  "paragraphReasons": [{"paragraphIndex": 0, "reason": "10-28字修改理由"}],
  "overallSummary": "1-2句给作者的总编辑说明"
}`,
    contents: `${formatRules}

${styleBlock}

【第一阶段提取的原文事实与边界清单】
${anchorSummary}

【原文】
${wrapUntrustedBlock('user_article', params.text)}

【第三阶段润色初稿】
${wrapUntrustedBlock('draft_article', draftText)}`,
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
    detail: '事实核查与五维编辑质量评价已生成',
    progressPercent: 95,
  });

  const reviewedFinal = (reviewResp.data.finalText ?? '').trim();
  const hasExplicitShortTarget =
    typeof params.platformOptions.targetWordCount === 'number' &&
    params.platformOptions.targetWordCount > 0 &&
    params.platformOptions.targetWordCount < draftText.length * 0.65;

  const finalText =
    reviewedFinal.length > 0 &&
    (hasExplicitShortTarget || reviewedFinal.length >= draftText.length * 0.55)
      ? reviewedFinal
      : draftText.trim();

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
    antiMechanicalReviewNotes: Array.isArray(reviewResp.data.antiMechanicalReviewNotes)
      ? reviewResp.data.antiMechanicalReviewNotes
      : [],
    semanticFlags: normalizeSemanticFlags(reviewResp.data.semanticFlags ?? []),
    qualityEvaluation: normalizeQualityScores(reviewResp.data.qualityEvaluation ?? []),
    qualityDisclaimer: QUALITY_DISCLAIMER,
    paragraphReasons: Array.isArray(reviewResp.data.paragraphReasons)
      ? reviewResp.data.paragraphReasons
      : [],
    overallSummary:
      reviewResp.data.overallSummary?.trim() || '已完成多阶段自然化润色与事实一致性复核。',
    usage: mergeUsage(usages),
    createdAt: new Date().toISOString(),
  };
}

export type NavSection =
  | 'workbench'
  | 'diagnose'
  | 'deep-polish'
  | 'styles'
  | 'history'
  | 'settings';

export type OptimizationMode =
  | 'light'
  | 'deep'
  | 'conversational'
  | 'editorial'
  | 'commercial'
  | 'custom';

export type PlatformId =
  | 'general'
  | 'x'
  | 'xiaohongshu'
  | 'wechat'
  | 'zhihu'
  | 'douyin'
  | 'english_blog';

export type EmojiLevel = 'none' | 'minimal' | 'moderate';

export type DeepSeekModelId = 'deepseek-v4-pro' | 'deepseek-flash';

export interface ModelRoutingPolicy {
  diagnose: DeepSeekModelId;
  standardOptimize: DeepSeekModelId;
  deepOptimize: DeepSeekModelId;
  styleExtract: DeepSeekModelId;
  enableThinkingOnDeep: boolean;
}

export interface PlatformOptions {
  targetWordCount?: number;
  paragraphCount?: number;
  preserveHeadings: boolean;
  blankLinesBetweenParagraphs: boolean;
  emojiLevel: EmojiLevel;
}

export type DiagnosticCategoryId =
  | 'templated_opening'
  | 'hollow_grand_narrative'
  | 'excessive_parallelism'
  | 'mechanical_three_part'
  | 'repetitive_expression'
  | 'unnecessary_summary'
  | 'abrupt_transition'
  | 'translationese'
  | 'excessive_abstraction'
  | 'empty_emotion'
  | 'non_chinese_punctuation'
  | 'uniform_paragraph_length'
  | 'generalized_author_stance';

export interface DiagnosticIssue {
  id: string;
  category: DiagnosticCategoryId;
  categoryLabel: string;
  severity: 'high' | 'medium' | 'low';
  excerpt: string;
  reason: string;
  suggestion: string;
}

export interface DiagnosisResult {
  summary: string;
  issues: DiagnosticIssue[];
  disclaimer: string;
  usage: ApiCallUsage;
}

export interface StyleProfile {
  id: string;
  name: string;
  description: string;
  updatedAt: string;
  sampleCount: number;
  vocabulary: string;
  sentenceLength: string;
  paragraphRhythm: string;
  punctuationHabits: string;
  narrativePerspective: string;
  emotionalExpression: string;
  opinionPresentation: string;
  openingAndClosing: string;
  logicalOrganization: string;
}

export type PipelineStageId =
  | 'stage_1_extract'
  | 'stage_2_plan'
  | 'stage_3_rewrite'
  | 'stage_4_review'
  | 'stage_5_verify'
  | 'stage_6_finalize';

export interface PipelineStageStatus {
  id: PipelineStageId;
  title: string;
  description: string;
  status: 'pending' | 'running' | 'completed' | 'error';
  detail?: string;
}

export interface FactInventory {
  factsAndNumbers: string[];
  quotesAndAttributions: string[];
  authorViewpoints: string[];
  qualifiersAndUncertainties: string[];
  logicalFlowSummary: string;
}

export interface SemanticChangeFlag {
  originalExcerpt: string;
  revisedExcerpt: string;
  riskLevel: 'low' | 'medium' | 'high';
  note: string;
}

export interface QualityDimensionScore {
  key:
    | 'naturalness'
    | 'information_density'
    | 'logical_coherence'
    | 'style_consistency'
    | 'semantic_preservation';
  label: string;
  score: number; // 1-10
  rationale: string;
  exampleSentence: string;
}

export interface ParagraphReason {
  paragraphIndex: number;
  reason: string;
}

export interface ApiCallUsage {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  model: string;
  estimatedCostUsd: number;
  estimatedCostCny: number;
  costNote: string;
}

export interface OptimizationResult {
  originalText: string;
  optimizedText: string;
  mode: OptimizationMode;
  platform: PlatformId;
  styleProfileId?: string;
  styleProfileName?: string;
  isLongArticle: boolean;
  chunkCount: number;
  factInventory: FactInventory;
  editorialPlan: string[];
  antiMechanicalReviewNotes: string[];
  semanticFlags: SemanticChangeFlag[];
  qualityEvaluation: QualityDimensionScore[];
  qualityDisclaimer: string;
  paragraphReasons: ParagraphReason[];
  overallSummary: string;
  usage: ApiCallUsage;
  createdAt: string;
}

export interface InlineDiffToken {
  type: 'equal' | 'delete' | 'insert';
  value: string;
}

export type ParagraphDecision = 'accepted' | 'rejected';

export interface ParagraphDiffBlock {
  index: number;
  original: string;
  optimized: string;
  changed: boolean;
  tokens: InlineDiffToken[];
  reason?: string;
}

export interface HistoryRecord {
  id: string;
  title: string;
  createdAt: string;
  mode: OptimizationMode;
  platform: PlatformId;
  styleProfileName?: string;
  originalText: string;
  optimizedText: string;
  originalCharCount: number;
  optimizedCharCount: number;
  changedParagraphCount: number;
  result: OptimizationResult;
}

export interface UsageLedger {
  totalCalls: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  estimatedCostCny: number;
  lastUpdatedAt: string | null;
  recentEvents: Array<{
    id: string;
    timestamp: string;
    action: 'diagnose' | 'optimize' | 'style_extract' | 'connection_test';
    model: string;
    calls: number;
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
    estimatedCostUsd: number;
    estimatedCostCny: number;
  }>;
}

export interface ServerConfigInfo {
  provider: 'DeepSeek Official API';
  baseUrl: string;
  proModel: DeepSeekModelId;
  flashModel: DeepSeekModelId;
  routingPolicy: ModelRoutingPolicy;
  maxInputChars: number;
  longArticleThreshold: number;
  rateLimitPerMinute: number;
  dailyCallLimit: number;
  dailyCallsUsed: number;
  dailyDateKey: string;
  pricingReferenceNote: string;
  apiKeyConfigured: boolean;
}

export interface ConnectionTestResult {
  ok: boolean;
  provider: string;
  baseUrl: string;
  model: DeepSeekModelId;
  latencyMs: number;
  message: string;
  usage?: ApiCallUsage;
  testedAt: string;
}

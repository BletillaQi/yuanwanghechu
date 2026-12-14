export type IndicatorValue = number | null | Record<string, number | null>

type ScenarioScores = {
  综合得分: number | null
  一级得分: Record<string, number | null>
  二级得分: Record<string, Record<string, number | null>>
  三级指标: Record<string, { 得分: number | null }>
  时序汇总: { 年份: number; 小时数: number }
}

export type EfficacyResult = {
  sceneId: string
  createdAt: string
  inputType: 'file' | 'stream'
  fileName?: string
  inputHash: string
  inputFileId?: string
  scoringVersion: string
  source: { dataset?: string; runId?: string }
  catalog: Record<string, Record<string, string[]>>
  result: {
    场景: string
    负荷口径: string
    基准方案: ScenarioScores
    待评方案: ScenarioScores
    一级得分变化: Record<string, number | null>
    综合得分变化: number | null
    三级指标变化: Record<string, {
      基准值: IndicatorValue
      待评值: IndicatorValue
      变化量: IndicatorValue
      单位: string
      变化量单位: string
      得分变化量: number | null
    }>
  }
}


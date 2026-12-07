export const marketTools = ['需求响应补偿', '市场准入政策', '收益分配机制'] as const
export const marketFields = [
  { key: 'compensation', label: '需求响应补偿', min: 0, max: 5, step: 0.1, unit: '元/kWh', initial: 0 },
  { key: 'minStorageReputation', label: '储能履约信誉门槛', min: 0, max: 1, step: 0.05, unit: '', initial: 0.35 },
  { key: 'resourceSharePercent', label: '用户补偿分成', min: 0, max: 100, step: 5, unit: '%', initial: 100 },
] as const
export const windowFields = [
  { key: 'responseStartHour', label: '开始整点', min: 0, max: 23, initial: 17 },
  { key: 'responseEndHour', label: '结束整点', min: 1, max: 24, initial: 21 },
] as const
export type Scheme = { model?: 'asset-policy'; name: string; source: string; tools: string[]; values: Record<string, number | string>; workspacePolicy?: { template: string; values: Record<string, number | string> } }
export type MarketTotals = {
  evaluationYears?:number; kind?: 'market'; demandKwh: number; peakGridKw: number; qualifiedResponseKwh: number; gridCompensationYuan: number
  resourceCompensationYuan: number; operatorProfitYuan: number; userUtilityYuan: number; storageProfitYuan: number
  userUtilitiesYuan: number[]; storageProfitsYuan: number[]
  socialWelfareYuan: number; contractKwh: number; deliveredKwh: number; shortfallKwh: number
}
type StorageHour = { reputation: number; contractKwh: number; deliveredKwh: number; endSoc: number }
export type MarketHour = {
  retailPriceYuanPerKwh: number; storagePurchasePriceYuanPerKwh: number; userRequestKwh: number[]; userDemandKwh: number[]
  storage: StorageHour[]; hour: number; demandKwh: number; gridKwh: number; deliveredKwh: number; shortfallKwh: number; qualifiedResponseKwh: number; gridCompensationYuan: number; chargeKwh: number }
type Evaluation = { intervals: MarketHour[]; scene: Record<string, unknown>; policy: Record<string, unknown> }
type RunMetadata = { sceneId: string; id: string; createdAt: string; sceneName: string; sceneHash: string; modelVersion: string; ruleVersion: string; scheme: Scheme }
export type StrategicTotals = {
  evaluationYears?:number; kind: 'strategic'; actorPayoffs: {name:string;value:number}[]; strategies: string[]
  totalPayoffYuan:number; externalTransferYuan:number; welfareYuan:number; maxRegretYuan:number; equilibriumCount:number
}
export type StrategyOutcome = { operation?: { importMw:number[];loadMw:number[];retailYuanPerMwh:number[];assets:{name:string;outputMw:number[];chargeMw:number[]}[] }; choices:number[]; payoffsYuan:number[]; basePayoffsYuan:number[]; receivedYuan:number[]; paidYuan:number[]; regretsYuan:number[]; maxRegretYuan:number; settlements:{parameter:string;quantity:number;payer:number|null;recipient:number|null;amountYuan:number}[] }
export type StrategyEvaluation = { evaluationYears?:number; inputMapping?:Record<string,string>; appliedPolicy?:Record<string,number|string>; excluded?:{choices:number[];reasons:string[]}[]; scene:{id:string;period:string;provenance:string;actors:{name:string;strategies:string[]}[]}; selected:StrategyOutcome; equilibria:StrategyOutcome[]; candidates:StrategyOutcome[]; trajectory:{choices:number[][];status:string;startReason?:string}; selectionRule:string }
export type VppRunInfo = RunMetadata & {before:MarketTotals;after:MarketTotals}
export type StrategicRunInfo = RunMetadata & {before:StrategicTotals;after:StrategicTotals}
export type MarketRunInfo = VppRunInfo | StrategicRunInfo
export type VppRun = VppRunInfo & { detail: { before: Evaluation; after: Evaluation; responseHours: number[]; ruleVersion: string } }
export type StrategicRun = StrategicRunInfo & { detail: {before:StrategyEvaluation;after:StrategyEvaluation;ruleVersion:string} }
export type MarketRun = VppRun | StrategicRun
export function isStrategic(run: MarketRun): run is StrategicRun
export function isStrategic(run: MarketRunInfo): run is StrategicRunInfo
export function isStrategic(run: MarketRunInfo) { return run.after.kind === 'strategic' }
export type MarketContext = { name: string; scene: Record<string, unknown> }
export const sampleContext: MarketContext = { name: '合成验证日', scene: { id: 'vpp', seed: 910000 } }
export function describeRun(run: MarketRunInfo) {
  return run.scheme.name + ' · ' + new Date(run.createdAt).toLocaleString('zh-CN', { hour12: false })
}
export function actorReturns(run: MarketRunInfo) {
  if (isStrategic(run)) {
    const before = run.before.actorPayoffs
    return run.after.actorPayoffs.map((a,i) => ({name:a.name,before:before[i].value,after:a.value,delta:a.value-before[i].value}))
  }
  const values = (summary: MarketTotals) => [summary.operatorProfitYuan, ...summary.userUtilitiesYuan, ...summary.storageProfitsYuan]
  const baseline = values(run.before)
  const names = ['聚合商利润', ...run.after.userUtilitiesYuan.map((_, i) => '用户 ' + (i + 1) + ' 净效用'),
    ...run.after.storageProfitsYuan.map((_, i) => '储能 ' + (i + 1) + ' 利润')]
  return values(run.after).map((after, i) => ({ name: names[i], before: baseline[i], after, delta: after - baseline[i] }))
}
export const displayNumber = (value: number) => value.toLocaleString('zh-CN', { maximumFractionDigits: 2 })

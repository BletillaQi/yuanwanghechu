const fieldLabels: Record<string, string> = {
  stepHours: '时段长度（小时）', annualCycles: '年重复次数', horizonYears: '规划年限',
  grid: '电网', assets: '资产', loads: '负荷', owner: '所属主体编号',
  importLimitMw: '外购容量（MW）', contingencyImportLimitMw: '事故外购容量（MW）',
  priceYuanPerMwh: '外购电价（元/MWh）', retailYuanPerMwh: '零售基价（元/MWh）',
  emissionTonPerMwh: '排放因子（吨/MWh）', criticalLoadFraction: '关键负荷比例',
  capacityMw: '既有容量（MW）', expansionMw: '可扩容量（MW）', capitalYuanPerMw: '单位扩容投资（元/MW）',
  fixedOpexYuanPerMwYear: '年固定运维费（元/MW·年）', variableYuanPerMwh: '变动成本（元/MWh）',
  bilateralYuanPerMwh: '双边电价（元/MWh）', availability: '可用出力比例',
  mw: '负荷时序（MW）', valueYuanPerMwh: '用能价值（元/MWh）', flexibleFraction: '可调负荷比例',
  responseCostYuanPerMwh: '响应损失成本（元/MWh）',
}

export class SceneInputError extends Error {
  fields: string[]
  constructor(message: string, fields: string[] = []) {
    super(message)
    this.fields = fields
  }
}

export function parseSceneInput(text: string, sceneId: string): Record<string, unknown> {
  let scene: unknown
  try { scene = JSON.parse(text.replace(/^\uFEFF/, '')) }
  catch { throw new SceneInputError('文件不是有效的 JSON，请检查括号、逗号和引号后重新选择文件。') }
  if (!scene || typeof scene !== 'object' || Array.isArray(scene)) throw new SceneInputError('场景文件应为 JSON 对象，请使用基础数据模板。')
  const value = scene as Record<string, unknown>
  if (value.schema !== 'asset-policy-v1') throw new SceneInputError('文件格式不适用于五类政策推演，请使用当前页面下载的基础数据模板。')
  if (value.id !== sceneId) throw new SceneInputError(`文件所属场景（${String(value.id ?? '未填写')}）与当前场景（${sceneId}）不一致，请切换到对应场景或使用当前场景的模板。`)
  const missing: string[] = []
  function visit(item: unknown, path: string, label: string) {
    // An external funding account is explicitly represented by null.
    if (path === 'fundingActor' && item === null) return
    if (item === null) missing.push(`${label}（${path}）`)
    else if (Array.isArray(item)) item.forEach((v, i) => visit(v, `${path}[${i}]`, `${label}第 ${i + 1} 项`))
    else if (typeof item === 'object') Object.entries(item as Record<string, unknown>).forEach(([key, v]) =>
      visit(v, path ? `${path}.${key}` : key, label ? `${label} / ${fieldLabels[key] ?? key}` : fieldLabels[key] ?? key))
  }
  visit(value, '', '')
  if (missing.length) throw new SceneInputError(`文件尚未导入：有 ${missing.length} 项数据仍为 null，请补齐后重新选择文件。`, missing)
  return value
}

export function sceneImportError(error: unknown): string {
  if (!(error instanceof Error)) return '导入失败，请重试。'
  if (error.name === 'TimeoutError' || error.name === 'AbortError') return '请求超时，尚未确认保存成功。请重试校验并导入。'
  if (error.message === 'unknown algorithm' || error.message === 'API 404') return '当前连接的后端未提供场景数据接口，请检查后端版本；服务恢复后可点击重试。'
  if (/^API (500|502|503|504)$/.test(error.message)) return '场景数据服务暂时无法完成请求，尚未确认保存成功。请重试校验并导入。'
  if (error instanceof TypeError) return '无法连接场景数据服务，请检查服务是否运行后重试。'
  const numberIssue = error.message.match(/^(.+) must be a number between (.+) and (.+)$/)
  return numberIssue ? `${fieldLabels[numberIssue[1]] ?? numberIssue[1]}必须填写 ${numberIssue[2]} 至 ${numberIssue[3]} 之间的数值。` : error.message
}

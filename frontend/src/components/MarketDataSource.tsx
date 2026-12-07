import { Alert, Button, Space } from 'antd'
import { useRef, useState } from 'react'
import { api } from '../api'
import type { MarketContext } from '../marketRuns'
import { initialContext, sceneExamples, sceneInputTemplate } from '../policyModels'
import { sceneProfiles } from '../sceneProfiles'
import { useSceneDocument } from '../useSceneDocument'
import { parseSceneInput, SceneInputError, sceneImportError } from '../sceneInput'

export function MarketDataSource({ sceneId, onSaved }: { sceneId: string; onSaved?: (context: MarketContext) => void }) {
  const [context, setContext] = useState(() => initialContext(sceneId))
  const [phase, setPhase] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const inFlight = useRef(false)
  const [error, setError] = useState('')
  const [missingFields, setMissingFields] = useState<string[]>([])
  const [saved, setSaved] = useState(false)
  const [ready, setReady] = useState(false)
  useSceneDocument<MarketContext>(sceneId, 'market-context', setContext, () => setReady(true))
  const busy = !!phase
  async function replace(file: File) {
    if (inFlight.current) return
    inFlight.current = true
    setSelectedFile(file); setPhase('正在读取文件…'); setError(''); setMissingFields([]); setSaved(false)
    try {
      if (file.size > 240 * 1024) throw new Error('场景文件超过 240 KiB')
      const scene = parseSceneInput(await file.text(), sceneId)
      setPhase('正在校验数据格式、数值和时序…')
      const validation = await api.algorithm<{valid: boolean}>('topic2-game', { sceneId, scene, validate: true }, AbortSignal.timeout(50_000))
      if (validation.valid !== true) throw new Error('服务未确认数据校验通过，场景数据未保存。请重试。')
      const next = {name:file.name,scene}
      setPhase('校验通过，正在保存场景数据…')
      await api.saveDocument(sceneId, 'market-context', next, AbortSignal.timeout(15_000))
      setContext(next); setSaved(true); onSaved?.(next)
    } catch (err) {
      setError(sceneImportError(err))
      setMissingFields(err instanceof SceneInputError ? err.fields : [])
    }
    finally { setPhase(''); inFlight.current = false }
  }
  function download(example: boolean) {
    const data = example ? sceneExamples[sceneId].scene : sceneInputTemplate(sceneId)
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type:'application/json'}))
    const anchor = document.createElement('a')
    anchor.href = url; anchor.download = sceneId + (example ? '-asset-example-simulated.json' : '-asset-input-blank.json'); anchor.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return <section className="scene-panel"><div className="scene-panel-title"><h3>场景基础数据</h3></div>
    <p>五类政策参数使用主页面当前方案。这里配置设备、负荷、出力和成本，模型负责生成策略收益。</p>
    {ready && context.scene.schema !== 'asset-policy-v1' && <p role="status">尚未配置资产模型所需基础数据。已有的历史推演仍可查看，请使用下方模板配置本次输入。</p>}
    <p>选择文件后自动校验并保存。可运行样例已填好 24 小时数据；空白模板用于填写自己的数据。</p>
    <Space wrap><span>当前已保存数据：{context.name}</span>
      <label>导入场景 JSON <input type="file" accept=".json" disabled={busy || !ready} onChange={e => {
        const file=e.currentTarget.files?.[0];if(file)void replace(file)
      }}/></label>
      <Button type="primary" onClick={() => download(true)}>下载可运行样例</Button>
      <Button onClick={() => download(false)}>下载空白模板</Button>
    </Space>
    <p>导入样例后关闭侧栏，点击“填入配套样例政策”，再运行主体推演。</p>
    {!ready && <p role="status">正在读取已保存的场景配置…</p>}
    {selectedFile && <p>本次选择：{selectedFile.name}</p>}
    {busy && <p role="status" aria-live="polite">{phase}</p>}
    {error && <Alert type="error" showIcon role="alert" title={error} description={missingFields.length > 0 && <>
      <ul>{missingFields.slice(0, 4).map(field => <li key={field}>{field}</li>)}</ul>
      {missingFields.length > 4 && <details><summary>查看其余 {missingFields.length - 4} 项待填数据</summary><ul>{missingFields.slice(4).map(field => <li key={field}>{field}</li>)}</ul></details>}
    </>}/>}
    {selectedFile && !saved && <Button disabled={!ready} loading={busy} onClick={() => void replace(selectedFile)}>重试校验并导入</Button>}
    {saved && <p role="status">场景数据已保存，可关闭配置栏继续推演。</p>}
    <details><summary>数据字段与计算口径</summary>
      <p>主体编号（owner，从 0 开始）：{sceneProfiles[sceneId].actors.map((name,i)=>i+' '+name).join('；')}。</p>
      <p>assets 填资产的类型、既有容量及可扩容量（MW）、单位扩容投资（元/MW）、年固定运维费（元/MW·年）、变动成本及双边电价（元/MWh），以及各时段可用出力比例。资产类型可为 renewable 新能源、dispatchable 常规机组、storage 储能。</p>
      <p>储能填写 durationHours（持续时长）及 efficiency（单程效率）；常规机组填写 fuelHours（燃料保障时长）。储能在 priceShape 小于零的谷段充电，其余时段放电，首末电量保持一致。</p>
      <p>loads 填负荷时序（MW）、基准用能价值（元/MWh）、可调比例及削减负荷的损失成本（元/MWh）。grid 填外购容量、外购价格、零售基价、排放因子（t/MWh）、关键负荷比例及事故下接口可用容量。</p>
      <p>stepHours × 时段数 × annualCycles 必须为 8760。近期、中期、远期的年数在 horizonYears 显式填写。模板两个时段仅展示数组结构，需替换为自己的 2–168 个代表时段。priceShape 为 -0.5 至 0.5 的分时价系数。</p>
      <p>baselinePolicy 可记录现行政策，留空使用零目标、零补贴、零碳价、5 元/kWh 价格上限的参考规则。基准和当前方案采用相同评价年限，投资一次计入，未作折现和残值估计。fundingActor 指定财政承担主体，null 表示外部账户。</p>
      <p>N-1 只进行供需容量筛查，潮流、灾害与保险模型须另行接入。null 表示待填数据，不能当作零。总览中的展示指标不能替代资产台账和成本数据。</p>
    </details>
  </section>
}

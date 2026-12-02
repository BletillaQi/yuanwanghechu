import { useEffect, useRef, useState } from 'react'
import { api } from './api'
import { customPolicyTemplate, policyDefaults, responseCompensation, savePolicyValues, storedPolicyTemplate, storedPolicyValues, type PolicySnapshot, type PolicyValues } from './policyParameters'

export function useScenePolicy(sceneId: string) {
  const [policy, setPolicy] = useState<PolicySnapshot>(() => ({
    values: storedPolicyValues(sceneId), template: storedPolicyTemplate(sceneId),
  }))
  const [loading, setLoading] = useState(true)
  const [saveError, setSaveError] = useState(false)
  const edited = useRef(false)
  const queue = useRef(Promise.resolve())
  useEffect(() => {
    let active = true
    async function load() {
      const saved = await api.policy(sceneId).catch(() => null)
      // Older scenes kept compensation exclusively in the load-response document.
      let compensation = saved?.values.compensation
      if (compensation === undefined) {
        const old = await api.document<{ compensation?: number }>(sceneId, 'load-response').catch(() => null)
        compensation = old?.compensation
      }
      if (!active || edited.current) return
      const values = { ...policyDefaults(), ...(saved?.values ?? storedPolicyValues(sceneId)) }
      if (typeof compensation === 'number' && compensation >= 0 && compensation <= responseCompensation.max) {
        values.compensation = compensation
      } else {
        values.compensation = storedPolicyValues(sceneId).compensation
      }
      const template = saved?.template || storedPolicyTemplate(sceneId)
      setPolicy({ values, template })
      savePolicyValues(sceneId, values, template)
    }
    void load().finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [sceneId])
  function save(values: PolicyValues, template = customPolicyTemplate) {
    edited.current = true
    setPolicy({ values, template })
    savePolicyValues(sceneId, values, template)
    queue.current = queue.current.then(() => api.savePolicy(sceneId, values, template))
      .then(() => setSaveError(false)).catch(() => setSaveError(true))
  }
  return { policy, save, loading, saveError }
}

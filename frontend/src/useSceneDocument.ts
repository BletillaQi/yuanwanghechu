import { useEffect, useRef, useState } from 'react'
import { api } from './api'

export function useSceneDocument<T>(sceneId: string, kind: string, onLoad: (value: T) => void, onReady?: () => void) {
  const [error, setError] = useState(false)
  const edited = useRef(false)
  const queue = useRef(Promise.resolve())
  const load = useRef(onLoad)
  load.current = onLoad
  const ready = useRef(onReady)
  ready.current = onReady
  useEffect(() => {
    edited.current = false
    let active = true
    void api.document<T>(sceneId, kind).then((value) => {
      if (active && !edited.current) load.current(value)
    }).catch(() => {}).finally(() => { if (active) ready.current?.() })
    return () => { active = false }
  }, [sceneId, kind])
  const save = (value: T) => {
    edited.current = true
    queue.current = queue.current.then(() => api.saveDocument(sceneId, kind, value))
      .then(() => setError(false)).catch(() => setError(true))
  }
  return { save, error }
}

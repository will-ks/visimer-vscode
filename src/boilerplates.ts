import { DIAGRAM_TYPES } from '@visimer/core'
import { SAMPLES } from './webview/samples'

export interface Boilerplate {
  id: string
  name: string
  code: string
}

// one boilerplate per diagram type (first sample wins); zenuml excluded —
// render-only and requires the external zenuml plugin we don't bundle
const NAME = new Map(DIAGRAM_TYPES.map((t) => [t.id, t.name]))
export const BOILERPLATES: Boilerplate[] = []
export const BOILERPLATE_BY_ID = new Map<string, Boilerplate>()
for (const s of SAMPLES) {
  if (s.typeId === 'zenuml' || BOILERPLATE_BY_ID.has(s.typeId)) continue
  const b: Boilerplate = { id: s.typeId, name: NAME.get(s.typeId) ?? s.typeId, code: s.code }
  BOILERPLATES.push(b)
  BOILERPLATE_BY_ID.set(s.typeId, b)
}

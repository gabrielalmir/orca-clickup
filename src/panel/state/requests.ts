import { atom, read, set } from 'orca'

export type Lane = 'account' | 'browse' | 'sprintBrowse' | 'tasks' | 'sprint' | 'detail' | 'comments' | 'status' | 'destinations' | 'targets' | 'action'
type LaneState = { busy: boolean; error: string }

export const lanes = atom<Partial<Record<Lane, LaneState>>>({})
const active = new Map<Lane, AbortController>()

function laneState(lane: Lane, state: LaneState) {
  set(lanes, { ...read(lanes), [lane]: state })
}

export function cancel(lane: Lane) {
  active.get(lane)?.abort()
  active.delete(lane)
  laneState(lane, { busy: false, error: '' })
}

export function run<T>(lane: Lane, operation: (signal: AbortSignal) => Promise<T>, publish: (result: T) => void) {
  cancel(lane)
  const controller = new AbortController()
  active.set(lane, controller)
  laneState(lane, { busy: true, error: '' })
  void (async () => {
    try {
      const result = await operation(controller.signal)
      if (active.get(lane) !== controller) return
      publish(result)
      laneState(lane, { busy: false, error: '' })
    } catch (error) {
      if (active.get(lane) !== controller) return
      laneState(lane, { busy: false, error: error instanceof Error ? error.message : 'Falha inesperada.' })
    } finally {
      if (active.get(lane) === controller) active.delete(lane)
    }
  })()
}

export function dispose() {
  for (const controller of active.values()) controller.abort()
  active.clear()
}

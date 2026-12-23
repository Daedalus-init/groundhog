import type { Register } from 'claude-code'

import { Loop } from './detect'

// Messages the user sent, as opposed to notifications, schedules or other agents.
const FROM_USER = new Set(['composer', 'bridge', 'sdk', 'unclassified'])

const TOAST = 'Groundhog: same bug again. Asking the AI to stop and rethink.'

export const register: Register = on => {
  const loop = new Loop()

  on('prompt.submit', ($, e, next) => {
    if (e.command || e.isMeta || !FROM_USER.has(e.origin.kind)) return next(e)

    const note = loop.onPrompt(e.text)
    if (note === undefined) return next(e)

    $.ui.toast(TOAST)
    return next({ ...e, context: [...(e.context ?? []), note] })
  })

  on('tool.call', async ($, e, next) => {
    const ran = await next(e)
    if (ran.deny !== undefined) return ran

    if (e.tool === 'Edit' || e.tool === 'Write') {
      if (!ran.isError) loop.onEdit(e.file_path)
      return ran
    }

    // A helper agent has not seen the history, so its errors are left alone.
    if ((e.tool !== 'Bash' && e.tool !== 'PowerShell') || e.agentId) return ran

    if (!ran.isError) {
      loop.onSuccess(e.command)
      return ran
    }

    const note = loop.onFailure(e.command, ran.text ?? '')
    if (note === undefined) return ran

    $.ui.toast(TOAST)
    return { ...ran, context: [...(ran.context ?? []), note] }
  })

  on('session.end', ($, e, next) => {
    loop.reset()
    return next(e)
  })
}

import { describe, expect, test } from 'claude-code/testing'

import { Loop, errorKey, readMood } from '../hooks/detect'

const FAIL = "Exit code 1\nTypeError: Cannot read properties of undefined (reading 'map')\n  at App.tsx:41"

describe('reading the user', () => {
  for (const text of [
    'still broken',
    "It's still not working",
    'it still doesn’t load',
    'same error',
    "that didn't work",
    'nope',
    'the menu broke again',
    'still getting the same error:\n```\nfixed now\n```',
    'the login works now but the menu is still broken',
    'still not working now',
    'it keeps crashing',
    'still doesnt work',
    'it still isnt working',
    'still dont see it',
    "it's doing it again",
    'error again',
    'its still there',
    'nothing is fixed now',
    "it's not fixed",
    'nope, still nothing works, same error',
    "I still don't know why, same error",
    `${'log line '.repeat(90)} still broken`,
  ]) {
    test(`stuck: ${text.slice(0, 40)}`, () => expect(readMood(text)).toBe('stuck'))
  }

  test('a first report is not a repeat', () =>
    expect(readMood("the button doesn't work")).toBe('broken'))

  for (const text of [
    'add a contact page',
    'I still want the blue header',
    "I'm still not sure about the colour",
    'fix the same issue in the footer',
    'run the failing tests again',
    'is it fixed now?',
    'make it so the menu is still there on scroll',
    'I still need you to handle errors',
    'add retry when the request fails again',
    'show the same error message on signup',
    'nothing changed in the db, just update the copy',
    "don't use position fixed, the nav is not fixed",
    "Nope, I don't want that",
    'it works now but the footer is missing',
    'why does this fail?\n```\nstill failing again\n```',
  ]) {
    test(`not stuck: ${text.slice(0, 40)}`, () => expect(readMood(text)).toBe('other'))
  }

  for (const text of ['it works now, thanks', "great, that's fixed", 'that worked']) {
    test(`solved: ${text}`, () => expect(readMood(text)).toBe('solved'))
  }
})

describe('the loop', () => {
  test('speaks on the third complaint, and gets firmer on the fourth', () => {
    const loop = new Loop()
    loop.onEdit('menu.js')
    loop.onEdit('menu.js')
    expect(loop.onPrompt('still broken')).toBeUndefined()
    expect(loop.onPrompt('same error')).toBeUndefined()
    const third = loop.onPrompt('nope') ?? ''
    expect(third).toContain('round 3')
    expect(third).toContain('menu.js (edited 2 times)')
    expect(third).toContain('Do not edit any code yet')
    expect(loop.onPrompt('still broken')).toContain('last rethink did not solve it')
  })

  test('one unrelated message does not hide a loop, two do', () => {
    const loop = new Loop()
    loop.onPrompt('still broken')
    loop.onPrompt('still broken')
    loop.onPrompt('try the other file')
    expect(loop.onPrompt('still broken')).toBeDefined()
    loop.onPrompt('add a footer')
    loop.onPrompt('make it blue')
    expect(loop.onPrompt('still broken')).toBeUndefined()
  })

  test('"not working" continues a count but never starts one', () => {
    const loop = new Loop()
    for (let i = 0; i < 4; i++) expect(loop.onPrompt("it's not working")).toBeUndefined()
    loop.onPrompt('still broken')
    loop.onPrompt("it's not working")
    expect(loop.onPrompt('not working')).toBeDefined()
  })

  test('moving on also forgets old errors', () => {
    const loop = new Loop()
    for (let i = 0; i < 2; i++) {
      loop.onFailure('npm test', FAIL)
      loop.onEdit('a.js')
    }
    loop.onPrompt('add a footer')
    loop.onPrompt('make it blue')
    expect(loop.onFailure('npm test', FAIL)).toBeUndefined()
  })

  test('starts over once solved', () => {
    const loop = new Loop()
    loop.onPrompt('still broken')
    loop.onPrompt('still broken')
    loop.onPrompt('it works now')
    expect(loop.onPrompt('still broken')).toBeUndefined()
  })

  test('re-running without an edit is not a new round', () => {
    const loop = new Loop()
    for (let i = 0; i < 5; i++) expect(loop.onFailure('npm test', FAIL)).toBeUndefined()
  })

  test('the same error after edits is a loop, even on another line', () => {
    const loop = new Loop()
    loop.onFailure('npm test', FAIL)
    loop.onEdit('a.js')
    loop.onFailure('npm test', FAIL.replace('41', '57'))
    loop.onEdit('a.js')
    expect(loop.onFailure('npm test', FAIL)).toContain('come back 3 times')
  })

  test('a passing run clears its error', () => {
    const loop = new Loop()
    loop.onFailure('npm test', FAIL)
    loop.onEdit('a.js')
    loop.onFailure('npm test', FAIL)
    loop.onSuccess('npm test')
    loop.onEdit('a.js')
    expect(loop.onFailure('npm test', FAIL)).toBeUndefined()
  })
})

describe('error lines', () => {
  test('nothing to compare', () => {
    expect(errorKey('')).toBeUndefined()
    expect(errorKey('Exit code 1')).toBeUndefined()
    expect(errorKey('The user refused this command')).toBeUndefined()
  })
  test('passing tests and generic lines are ignored', () => {
    expect(errorKey('Exit code 1\n✓ handles errors (2 ms)\n✕ adds numbers')).toBe('✕ adds numbers')
    expect(errorKey('Exit code 1\nnpm ERR! Test failed')).toBeUndefined()
  })
  test('times and ids do not matter', () => {
    const at = (time: string, id: string) => errorKey(`Exit code 1\n${time} ${id} Error: boom`)
    expect(at('2026-12-23T10:00:01.123Z', 'a3f9c2e1b')).toBe(at('2026-12-24T11:30:59.9Z', '9be01dd4'))
  })
  test('different errors stay different', () => {
    expect(errorKey('Exit code 1\nError: no such table')).not.toBe(errorKey(FAIL))
  })
})

for (const [kind, expected] of [
  ['composer', [0, 0, 1]],
  ['task-notification', [0, 0, 0]],
] as const) {
  test(`inside a session: three complaints from ${kind}`, async ($, on) => {
    const toasts: string[] = []
    const contexts: number[] = []
    on('ui.toast', (_, e) => {
      toasts.push(String(e.text))
      return { value: undefined }
    })
    on('prompt.submit', (_, e) => {
      contexts.push(e.context?.length ?? 0)
      return { text: e.text, context: e.context }
    })
    for (let i = 0; i < 3; i++) {
      await $.prompt.submit({ text: 'still broken', wait: false, origin: { kind } })
    }

    expect(contexts).toEqual([...expected])
    expect(toasts.length).toBe(expected[2])
  })
}

test('inside a session: a repeated command error reaches the AI', async ($, on) => {
  const toasts: string[] = []
  on('ui.toast', (_, e) => {
    toasts.push(String(e.text))
    return { value: undefined }
  })
  on('tool.call', (_, e) =>
    e.tool === 'Bash'
      ? { isError: true as const, result: FAIL, text: FAIL }
      : { result: {} },
  )
  const run = () => $.tool.call({ tool: 'Bash', command: 'npm test' })
  const edit = () =>
    $.tool.call({ tool: 'Edit', file_path: 'a.js', old_string: 'a', new_string: 'b' })

  expect((await run()).context).toBeUndefined()
  await edit()
  expect((await run()).context).toBeUndefined()
  await edit()
  const third = await run()
  expect(third.context?.[0]).toContain('come back 3 times')
  expect(third.isError).toBe(true)
  expect(toasts.length).toBe(1)
})

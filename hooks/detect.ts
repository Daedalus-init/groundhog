// Spots the loop. Nothing in this file talks to the outside world.

/** Failed rounds before Groundhog steps in. */
export const LIMIT = 3

/** Unrelated messages in a row that mean the user has moved on. */
const MOVED_ON = 2

// Each pattern needs a sign of repetition ("still", "again", "same error").
// A first report such as "the button doesn't work" must not match.
const STUCK = [
  /\bstill\b(?! (need|want|like|have) )[^.!?\n]{0,40}\b(not|\w+n't|cannot|broken|fail(s|ing|ed)?|errors?|wrong|same|crash(es|ing|ed)?|stuck|blank|missing|happen(s|ing)|bugg?(y|ed)?)\b/,
  /^(it's |it is )?still (there|here)\b/,
  /(?<!\b(if|when|whenever|unless|until|case)\b[^.!?\n]*)\b(broken?|fail(s|ed|ing)?|crash(es|ed|ing)?|happen(s|ed|ing)|errors?|it's back|(doing|did|does) (it|this|that)) again\b/,
  /(?<!\b(fix|solve|handle|address|has|have|show|display|use|return|throw|add) the )\bsame (exact )?(error|issue|problem|bug)\b/,
  /\b(that|it|this|fix|change)\b[^.!?\n]{0,15}\b(didn't|did not) (work|fix|help|solve|change)\b/,
  /\b((it's|that's|this is|(bug|issue|problem|error) is|still) not|isn't) (actually )?fixed\b/,
  /\bnothing (is|was|got) fixed\b/,
  /\bkeeps? (failing|crashing|happening|breaking|erroring)\b/,
  /^(nope|no change|no luck|nothing (has )?changed)[.! ]*($|[,.!] *(it|that|same|still|not)\b)/,
]

// Too vague to start a count, but in a short message they continue one.
const BROKEN = /\b(not|isn't|doesn't|won't|can't) (work|working|load|loading|open|opening|show|showing)\b|\bbroken\b/
const SHORT = 40

// "Still" about the user's own thoughts, not about the bug.
const UNDECIDED =
  /\bstill (not|don't|do not|haven't|can't) (sure|know|want|need|understand|decide|decided|think)\b/g

const SOLVED =
  /(?<!\bnot |n't |\bnothing is )\b(works|working|fixed) (now|great|perfectly)\b|\b(it's|that's|all) (fixed|solved|working)\b|\bthat (worked|fixed it|did it)\b|\b(bug|issue|problem|error) is (fixed|solved|gone)\b/

export type Mood = 'stuck' | 'broken' | 'solved' | 'other'

/** The user's own words: no pasted code, and only the ends of a long paste. */
function ownWords(prompt: string): string {
  const text = prompt
    .replace(/```[\s\S]*?(```|$)/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\b(does|is|do|did|was|has|have|had|would|could|should)nt\b/g, "$1n't")
    .replace(/\b(wo|ca)nt\b/g, "$1n't")
    .replace(/\b(it|that)s\b/g, "$1's")

  return text.length <= 500 ? text : `${text.slice(0, 300)}\n${text.slice(-200)}`
}

export function readMood(prompt: string): Mood {
  const words = ownWords(prompt).replace(UNDECIDED, ' ')

  if (STUCK.some(one => one.test(words))) return 'stuck'
  if (SOLVED.test(words) && !/\?|\bbut\b/.test(words)) return 'solved'

  return words.length <= SHORT && BROKEN.test(words) ? 'broken' : 'other'
}

// Passing tests, and lines that say only that something failed.
const NOISE =
  /^(✓|✔|√|PASS(ED)?\b|ok\b|npm (ERR!|error)|(error: )?exit code \d+$)/i

/**
 * Boils a failed command's output down to its main error line, without the
 * parts that vary between runs. Undefined when there is nothing to compare.
 */
export function errorKey(output: string): string | undefined {
  // Only real command failures count, not refused permissions or interruptions.
  if (!/exit code \d+/i.test(output.slice(0, 200))) return undefined

  const lines = output
    .split('\n')
    .map(line => line.replace(/\u001b\[[\d;]*m/g, '').trim())
    .filter(line => line !== '' && !NOISE.test(line))
  const main =
    lines.find(line => /^(✕|✗|×|FAIL(ED)?\b)/.test(line)) ??
    lines.find(line => /\w*(error|exception)\b\s*(\[\w+\]|\w+)?:/i.test(line)) ??
    lines.find(line => /error|exception|fail|cannot|not found|denied/i.test(line))

  return main
    ?.replace(/\b(0x[\da-f]+|(?=[a-f]*\d)[\da-f]{7,})\b/gi, '#')
    .replace(/\d+(\.\d+)?/g, '#')
    .replace(/\s+/g, ' ')
    .slice(0, 200)
}

type Failure = { command: string; rounds: number; edits: number }

/** What Groundhog remembers about the current bug. */
export class Loop {
  private complaints: string[] = []
  private others = 0
  private edits = 0
  private files = new Map<string, number>()
  private failures = new Map<string, Failure>()

  reset(): void {
    this.complaints = []
    this.others = 0
    this.edits = 0
    this.files.clear()
    this.failures.clear()
  }

  /** Returns a note for the AI when the user has hit the limit. */
  onPrompt(prompt: string): string | undefined {
    const mood = readMood(prompt)

    if (mood === 'solved') {
      this.reset()
      return undefined
    }

    if (mood === 'other') {
      this.others += 1
      if (this.others >= MOVED_ON) {
        this.complaints = []
        this.files.clear()
        this.failures.clear()
      }
      return undefined
    }

    if (mood === 'broken' && this.complaints.length === 0) return undefined

    this.others = 0
    this.complaints.push(prompt.trim().replace(/\s+/g, ' ').slice(0, 160))

    return this.complaints.length >= LIMIT
      ? this.note(this.complaints.length)
      : undefined
  }

  onEdit(file: string): void {
    this.edits += 1
    this.files.set(file, (this.files.get(file) ?? 0) + 1)
  }

  /** Returns a note for the AI when the same error has outlived enough edits. */
  onFailure(command: string, output: string): string | undefined {
    const key = errorKey(output)
    if (key === undefined) return undefined

    const seen = this.failures.get(key)
    // Running a failing command twice is not a new attempt; editing first is.
    if (seen !== undefined && seen.edits === this.edits) return undefined

    const rounds = (seen?.rounds ?? 0) + 1
    this.failures.set(key, { command, rounds, edits: this.edits })

    return rounds >= LIMIT ? this.note(rounds, key) : undefined
  }

  onSuccess(command: string): void {
    for (const [key, failure] of this.failures) {
      if (failure.command === command) this.failures.delete(key)
    }
  }

  private note(rounds: number, error?: string): string {
    const files = [...this.files]
      .filter(([, count]) => count > 1)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([file, count]) => `- ${file} (edited ${count} times)`)

    const evidence = [
      error === undefined
        ? `The user has now said ${rounds} times that the problem is not fixed:\n` +
          this.complaints.slice(-5).map(one => `- "${one}"`).join('\n')
        : `The same error has come back ${rounds} times, with edits in between:\n- ${error}`,
      files.length > 0 ? `Files edited repeatedly:\n${files.join('\n')}` : '',
    ]

    return [
      `Groundhog: this looks like a loop (round ${rounds}).`,
      ...evidence,
      rounds > LIMIT ? AGAIN : RETHINK,
      'If these are clearly separate problems, say so in one line and carry on as normal.',
    ]
      .filter(part => part !== '')
      .join('\n\n')
  }
}

const RETHINK = `Do not edit any code yet. First:
1. List each fix already tried for this problem and why it did not work.
2. Name the assumption those fixes shared. It is probably wrong.
3. Find the real cause with evidence: read the code involved again from the start, reproduce the problem, or add a log line. Check that the code being edited is the code that actually runs.
4. Tell the user in two or three plain sentences, with no jargon, what was being missed and what you will do instead.
Then make one fix for that cause, and check that it works before saying it is done.`

const AGAIN = `The last rethink did not solve it either. Do not try another variation. Choose one:
- Go back to the last version that worked and take a different approach. Ask the user before undoing anything.
- Shrink the problem to the smallest case that still fails, and work from there.
- Ask the user for the one thing you cannot see, such as a screenshot, the exact steps or the full error message.
Tell the user in plain words which one you chose and why.`

import { useCallback, useEffect, useRef, useState } from 'react'
import { useLanguage, useT } from '../i18n/index.js'
import { fetchPortfolioProjects } from '../lib/github/projects.js'
import { fetchProfileStats } from '../lib/github/stats.js'
import { completeCommand, executeCommand, runnable } from './commands.js'
import { maxScrollOffset } from './renderTerminal.js'

const HISTORY_SIZE = 30

/**
 * Terminal session state: the transcript, the line being typed, command history and scroll
 * position. Slow commands show a loading entry that is replaced in place when they settle;
 * results that arrive after unmount are dropped (and their requests aborted).
 *
 * `program` is the full-screen program a command opened ({ name, seed }), or null; closeProgram
 * gives the screen back and prints what it left.
 *
 * The editing actions return the new input text so the caller can write it to the
 * (uncontrolled) <input> directly.
 */
export function useTerminal() {
  const t = useT()
  const language = useLanguage()
  // The greeting runs `help` when tapped: the way in on a phone, without its keyboard.
  const greeting = () => runnable(t('terminal.greeting'), 'help')
  const [transcript, setTranscript] = useState(() => [greeting()])
  const [command, setCommand] = useState('')
  const [scrollOffset, setScrollOffset] = useState(0)
  const [program, setProgram] = useState(null)
  const history = useRef([])
  const historyIndex = useRef(0)
  const nextLoadingId = useRef(0)
  const session = useRef(null)

  useEffect(() => {
    const controller = new AbortController()
    session.current = controller
    return () => controller.abort()
  }, [])

  // The PT · EN switch: an untouched session greets again in the new language (adjusted while
  // rendering); once commands have run, their output stays as it was.
  const [greetedIn, setGreetedIn] = useState(language)
  if (greetedIn !== language) {
    setGreetedIn(language)
    if (transcript.length === 1) setTranscript([greeting()])
  }

  // New output scrolls back to the bottom (adjusted while rendering, not in an effect).
  const [scrolledTranscript, setScrolledTranscript] = useState(transcript)
  if (scrolledTranscript !== transcript) {
    setScrolledTranscript(transcript)
    setScrollOffset(0)
  }

  const submit = useCallback(
    (input) => {
      setCommand('')
      historyIndex.current = 0
      const { signal } = session.current
      const result = executeCommand(input, {
        t,
        language,
        fetchProjects: () => fetchPortfolioProjects({ signal }),
        fetchStats: () => fetchProfileStats({ signal }),
        openProgram: (name) => setProgram({ name, seed: Date.now() }),
      })
      if (!result) return ''
      history.current = [result.line, ...history.current.filter((item) => item !== result.line)].slice(0, HISTORY_SIZE)
      const echo = { type: 'command', text: result.line }
      if (result.entries) {
        setTranscript((items) => [...items, echo, ...result.entries])
        return ''
      }
      nextLoadingId.current += 1
      const loadingId = nextLoadingId.current
      setTranscript((items) => [...items, echo, { ...result.loading, id: loadingId }])
      result.pending.then((entries) => {
        if (signal.aborted) return
        setTranscript((items) => items.flatMap((item) => (item.id === loadingId ? entries : [item])))
      })
      return ''
    },
    [t, language],
  )

  /** Steps through history: direction 1 = older (ArrowUp), -1 = newer (ArrowDown). */
  const recall = useCallback((direction) => {
    const index = Math.min(Math.max(historyIndex.current + direction, 0), history.current.length)
    historyIndex.current = index
    const text = index === 0 ? '' : history.current[index - 1] || ''
    setCommand(text)
    return text
  }, [])

  /** Tab completion; returns the completed text, or the input unchanged when nothing matches. */
  const complete = useCallback((input) => {
    const text = completeCommand(input) ?? input
    setCommand(text)
    return text
  }, [])

  /** Ctrl+C: echoes the abandoned line with ^C and clears the input. */
  const interrupt = useCallback((input) => {
    setTranscript((items) => [...items, { type: 'command', text: `${input} ^C` }])
    setCommand('')
    return ''
  }, [])

  const closeProgram = useCallback((entries) => {
    setProgram(null)
    setTranscript((items) => [...items, ...entries])
  }, [])

  /** Scrolls by whole rows (positive = up), clamped to the transcript. */
  const scrollBy = useCallback((rows, rowCount) => {
    setScrollOffset((offset) => Math.max(0, Math.min(maxScrollOffset(rowCount), offset + rows)))
  }, [])

  return {
    transcript,
    command,
    setCommand,
    submit,
    recall,
    complete,
    interrupt,
    program,
    closeProgram,
    scrollOffset,
    setScrollOffset,
    scrollBy,
  }
}

/**
 * The real (visually hidden) <input> behind the canvas terminal, plus a live region that
 * mirrors the transcript for screen readers. Rendered by drei's <Html>, i.e. in a separate
 * React DOM root, so the input is uncontrolled: typing never waits for a cross-root
 * re-render, and programmatic edits (history, completion) write input.value directly.
 * Context does not cross that root either, so translated labels come in as props.
 */
export default function TerminalInput({ inputRef, terminal, disabled, readOnly, labels, onFocusChange }) {
  const setValue = (value) => {
    if (inputRef.current) inputRef.current.value = value
  }

  const handleKeyDown = (event) => {
    const { value } = event.currentTarget
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      setValue(terminal.recall(event.key === 'ArrowUp' ? 1 : -1))
    } else if (event.key === 'Tab' && !event.shiftKey) {
      // Shift+Tab still moves focus out of the terminal (as does Esc).
      event.preventDefault()
      setValue(terminal.complete(value))
    } else if (event.key === 'c' && event.ctrlKey) {
      event.preventDefault()
      setValue(terminal.interrupt(value))
    }
  }

  return (
    <>
      <form
        className="terminal-form"
        onSubmit={(event) => {
          event.preventDefault()
          setValue(terminal.submit(inputRef.current?.value ?? ''))
        }}
      >
        <input
          ref={inputRef}
          aria-label={labels.input}
          disabled={disabled}
          readOnly={readOnly}
          defaultValue=""
          onChange={(event) => terminal.setCommand(event.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => onFocusChange(true)}
          onBlur={() => onFocusChange(false)}
          // Commands are lowercase words: no capitals, corrections or suggestions from the phone keyboard.
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck="false"
          enterKeyHint="go"
        />
      </form>
      <div className="sr-only" aria-live="polite" aria-label={labels.output}>
        {terminal.transcript.map((item, index) => (
          <span key={`${index}-${item.text || item.name || item.label}`}>{item.text || item.name || item.label}</span>
        ))}
      </div>
    </>
  )
}

import { useId, useState } from 'react'

export function GraphNameForm({ name, label, rename, saveVersion, showLabel, commitOnBlur, onCancel, autoFocus, className, children }) {
  const [draft, setDraft] = useState(null)
  const [error, setError] = useState('')
  const errorId = useId()
  const value = draft ?? name

  const submit = action => {
    try {
      action(value)
      setDraft(null)
      setError('')
    } catch (error) {
      setError(error.message)
    }
  }

  return <form className={className} onSubmit={event => {
    event.preventDefault()
    submit(event.nativeEvent.submitter?.value === 'version' ? saveVersion : rename)
  }}>
    <label>{showLabel && label}
      <input aria-label={label} aria-invalid={Boolean(error)} aria-describedby={error ? errorId : undefined}
        autoFocus={autoFocus} data-autofocus={autoFocus || undefined} maxLength={64} value={value}
        onChange={event => { setDraft(event.target.value); setError('') }}
        onBlur={event => {
          if (draft !== null && commitOnBlur && !event.currentTarget.form?.contains(event.relatedTarget)) submit(rename)
        }}
        onKeyDown={event => {
          if (event.key !== 'Escape' || !onCancel) return
          event.preventDefault()
          event.stopPropagation()
          onCancel()
        }} />
    </label>
    {children}
    {error && <span id={errorId} className="graph-name-error error" role="alert">{error}</span>}
  </form>
}

import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { getGuidePath } from '../../constants/routeLocales.js'
import { Wrap, Trigger, Note, NoteText, NoteLink } from './TermHelp.styled.js'

// A small "?" next to a term ("Najčešća cena", "Raspon", "Medijana"): tap, click or Enter
// opens one sentence of the "how to read the prices" text and a link to that page; Esc or a
// tap outside closes it. `term`: 'common' | 'range' | 'median'.
function TermHelp({ term, align = 'left' }) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)
  const triggerRef = useRef(null)
  const id = useId()

  useEffect(() => {
    if (!open) return undefined
    const onPointer = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false)
    }
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const label = t(`termHelp.terms.${term}`)
  return (
    <Wrap ref={wrapRef}>
      <Trigger
        ref={triggerRef}
        type="button"
        aria-label={t('termHelp.open', { term: label })}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((current) => !current)}
      >
        <span aria-hidden="true">?</span>
      </Trigger>
      {open && (
        <Note id={id} role="note" $align={align}>
          <NoteText>{t(`guide.sections.${term}.body`)}</NoteText>
          <NoteLink to={{ pathname: getGuidePath(i18n.language), hash: `#${term}` }}>{t('termHelp.more')}</NoteLink>
        </Note>
      )}
    </Wrap>
  )
}

export default TermHelp

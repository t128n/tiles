import { useCallback, useEffect, useLayoutEffect, useRef } from "react"
import "rich-input"
import { attachRichInputMediator, hideRichInputSuggestions } from "@/lib/richMediator"

declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      "rich-input": React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        placeholder?: string
      }
    }
  }
}

interface RichInputElement extends HTMLElement {
  value: string
}

export interface PaletteSearchInputProps {
  id?: string
  "aria-label": string
  placeholder?: string
  /** The query. Controlled: programmatic changes replace the field text. */
  value: string
  onValueChange: (value: string) => void
  groups: string[]
  hosts: string[]
  folders: string[]
  /** Deeplink palette-request nonce: changes only on external requests, never on typing. */
  syncKey?: number
}

/**
 * The palette field: a <rich-input> (keyword autocomplete and highlighting in
 * its shadow tree) standing where cmdk's input would. cmdk's keyboard model
 * lives on the Command root and sees this field's keydowns through the shadow
 * boundary, so ArrowUp/Down/Enter keep working; richMediator arbitrates keys
 * with rich-input's own suggestion popover.
 */
export function PaletteSearchInput({
  id,
  "aria-label": ariaLabel,
  placeholder,
  value,
  onValueChange,
  groups,
  hosts,
  folders,
  syncKey,
}: PaletteSearchInputProps) {
  const elRef = useRef<RichInputElement | null>(null)
  const latest = useRef(onValueChange)
  useEffect(() => {
    latest.current = onValueChange
  })

  // rich-input's `input` event is a plain composed Event; listen directly
  // rather than rely on React's custom-element event mapping.
  const attach = useCallback((el: RichInputElement | null) => {
    elRef.current = el
    if (!el) return
    const detachMediator = attachRichInputMediator(el)
    const onInput = () => latest.current(el.value)
    el.addEventListener("input", onInput)
    return () => {
      el.removeEventListener("input", onInput)
      detachMediator()
      elRef.current = null
    }
  }, [])

  // The element owns its text; push the query in only when it differs
  // (typing already matches, so this runs for deeplinks and Escape-to-clear).
  useLayoutEffect(() => {
    const el = elRef.current
    if (el && el.value !== value) el.value = value
  }, [value])

  // An external deeplink query replaces the field text programmatically, so
  // rich-input never fires `input` for the mediator to reconcile against:
  // dismiss any suggestion popover left over from the previous query.
  useEffect(() => {
    if (syncKey === undefined || !elRef.current) return
    hideRichInputSuggestions(elRef.current)
  }, [syncKey])

  return (
    <rich-input
      ref={attach as React.Ref<HTMLElement>}
      id={id}
      aria-label={ariaLabel}
      placeholder={placeholder}
      tabIndex={-1}
      className="palette-rich-input min-w-0 flex-1"
    >
      {/* <datalist label> is rich-input config, not standard HTML. */}
      <datalist id="in" {...{ label: "Group" }}>
        {groups.map((group) => (
          <option key={group} value={group} />
        ))}
      </datalist>
      <datalist id="host" {...{ label: "Host" }}>
        {hosts.map((host) => (
          <option key={host} value={host} />
        ))}
      </datalist>
      <datalist id="folder" {...{ label: "Folder" }}>
        {folders.map((folder) => (
          <option key={folder} value={folder} />
        ))}
      </datalist>
    </rich-input>
  )
}

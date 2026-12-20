import { useRef, useState, type ChangeEvent } from "react"

import { Button } from "@/components/ui/button"
import { boardSummary, exportBoard } from "../../lib/backup"
import { useBoardStore } from "../../lib/context"
import { parseMarkdownBoard } from "../../lib/markdown"
import type { Board } from "../../lib/types"
import {
  RowActions,
  RowDescription,
  RowLabel,
  RowText,
  SettingsCard,
  SettingsRow,
} from "./rows"

/** Export, and import behind a counted preview and an explicit confirmation. */
export function DataSection({
  show,
  onReplaced,
}: {
  show: (...terms: string[]) => boolean
  /** The board was replaced; the shell closes Settings. */
  onReplaced: () => void
}) {
  const store = useBoardStore()
  const fileInput = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<{ board: Board; name: string } | null>(
    null,
  )
  const [error, setError] = useState("")

  function chooseFile() {
    setError("")
    fileInput.current?.click()
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ""
    if (!file) return
    setPreview(null)
    setError("")
    let raw: string
    try {
      raw = await file.text()
    } catch {
      setError("Couldn't read that file.")
      return
    }
    const parsed = parseMarkdownBoard(raw)
    if (!parsed.ok) {
      setError(parsed.error)
      return
    }
    setPreview({ board: parsed.board, name: file.name })
  }

  function cancel() {
    setPreview(null)
    setError("")
  }

  function replaceBoard() {
    if (!preview) return
    if (!store.replaceBoard(preview.board)) {
      setError("Couldn't write the board.")
      return
    }
    setPreview(null)
    onReplaced()
  }

  return (
    <SettingsCard>
      {show("export", "backup", "download", "markdown", "md") && (
        <SettingsRow
          label="Export board"
          description="Download every group, link and folder as Markdown."
        >
          <RowActions>
            <Button variant="outline" onClick={() => exportBoard(store)}>
              Export
            </Button>
          </RowActions>
        </SettingsRow>
      )}

      {show("import", "backup", "restore", "markdown", "md") && (
        <div className="settings-row settings-row-import flex items-start justify-between gap-4 py-3.5">
          <RowText>
            <RowLabel>Import board</RowLabel>
            <RowDescription>
              Replace this board with a Markdown file. Nothing changes until you
              confirm.
            </RowDescription>
            {preview && (
              <span className="settings-import-preview text-xs">
                {preview.name} · {boardSummary(preview.board)}
              </span>
            )}
            {error && (
              <span
                className="settings-import-error text-xs text-destructive"
                role="alert"
              >
                {error}
              </span>
            )}
          </RowText>
          <RowActions>
            <input
              ref={fileInput}
              type="file"
              accept=".md,.markdown,text/markdown"
              hidden
              onChange={importFile}
            />
            {preview ? (
              <>
                <Button variant="ghost" onClick={cancel}>
                  Cancel
                </Button>
                <Button
                  variant="destructive"
                  data-agent-confirm={`Replaces the board with ${preview.name}`}
                  onClick={replaceBoard}
                >
                  Replace board
                </Button>
              </>
            ) : (
              <Button variant="outline" onClick={chooseFile}>
                Choose file…
              </Button>
            )}
          </RowActions>
        </div>
      )}
    </SettingsCard>
  )
}

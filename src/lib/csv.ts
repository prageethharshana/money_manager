type Cell = string | number | null | undefined

function escape(v: Cell): string {
  if (v == null) return ''
  let s = String(v)
  // Stop spreadsheet apps from treating text as a formula.
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** CSV with a UTF-8 BOM so Excel opens non-English text correctly. */
export function toCsv(header: string[], rows: Cell[][]): string {
  return '\uFEFF' + [header, ...rows].map((r) => r.map(escape).join(',')).join('\r\n')
}

/**
 * Saves a file. In the installed iPhone app, a download link does nothing useful,
 * so the share sheet is used (Save to Files, Mail, …) when available.
 */
export async function saveFile(filename: string, content: string, type = 'text/csv') {
  const file = new File([content], filename, { type })
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean }
  const standalone = window.matchMedia('(display-mode: standalone)').matches
  if (standalone && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: filename })
      return
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

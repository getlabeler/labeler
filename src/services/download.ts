/**
 * Starts a browser download of `text` as `fileName`, from the side panel page.
 * Uses a Blob URL and an `<a download>` link, so the extension needs no
 * `downloads` permission (specs/05-configuration/import-export/spec.md §1.1).
 */
/** How long the Blob URL stays valid after the click. */
const REVOKE_DELAY_MS = 60_000;

export function downloadTextFile(fileName: string, text: string, type = "application/json"): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.style.display = "none";
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    // Revoke later: Chromium reads the Blob asynchronously after the click.
    setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
  }
}

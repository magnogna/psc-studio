/**
 * File download helper (FASE 4E.3).
 *
 * Triggers a browser download for a generated Blob. The file is saved through
 * the browser's normal download behavior — the user controls the save location.
 * No exported content is persisted in application storage.
 */

/**
 * Downloads a Blob as a file with the given filename.
 *
 * Creates an object URL, triggers a click on a hidden anchor element, then
 * revokes the object URL. Returns a promise that resolves when the download
 * has been initiated.
 */
export function downloadBlob(blob: Blob, filename: string): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      anchor.style.display = "none";

      anchor.addEventListener("click", () => {
        URL.revokeObjectURL(url);
        resolve();
      });

      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    } catch (err) {
      reject(
        err instanceof Error ? err : new Error("Errore durante il download del file."),
      );
    }
  });
}

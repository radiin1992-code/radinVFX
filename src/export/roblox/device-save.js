// Device file saving for the Android-first web editor.
// Prefer the native Save File picker when the host exposes it (Chrome/desktop browsers).
// Android WebViews that do not expose it use a standards-based download fallback.
export function beginDeviceSave(filename, host = globalThis) {
  if (typeof host.showSaveFilePicker !== 'function') {
    return Promise.resolve({ kind: 'download' });
  }
  let pending;
  try {
    pending = host.showSaveFilePicker({
      suggestedName: String(filename || 'radinVFX-export.rbxm'),
      types: [{
        description: 'Roblox model/place',
        accept: { 'application/octet-stream': ['.rbxm', '.rbxl'] }
      }]
    });
  } catch (error) {
    return Promise.resolve({ kind: error?.name === 'AbortError' ? 'cancelled' : 'download', error });
  }
  return Promise.resolve(pending).then(
    handle => ({ kind: 'picker', handle }),
    error => ({ kind: error?.name === 'AbortError' ? 'cancelled' : 'download', error })
  );
}

export async function saveBlobToDevice(blob, filename, request, host = globalThis) {
  if (request?.kind === 'cancelled') return { saved: false, method: 'cancelled' };
  if (request?.kind === 'picker' && request.handle) {
    const writable = await request.handle.createWritable();
    try {
      await writable.write(blob);
      await writable.close();
      return { saved: true, method: 'picker' };
    } catch (error) {
      try { await writable.abort?.(); } catch {}
      throw error;
    }
  }

  if (!host.document?.createElement || !host.URL?.createObjectURL) {
    throw new Error('This Android WebView does not expose a file picker or download interface.');
  }
  const url = host.URL.createObjectURL(blob);
  try {
    const link = host.document.createElement('a');
    link.href = url;
    link.download = String(filename || 'radinVFX-export.rbxm');
    link.style.display = 'none';
    (host.document.body || host.document.documentElement).append(link);
    link.click();
    link.remove();
    return { saved: true, method: 'download' };
  } finally {
    host.setTimeout(() => host.URL.revokeObjectURL(url), 30000);
  }
}

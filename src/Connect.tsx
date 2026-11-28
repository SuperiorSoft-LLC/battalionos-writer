// SPDX-License-Identifier: Apache-2.0
// FS-REMOTE-4: in a plain browser (`pnpm dev`, no OS frame) the page asks for a file service (bos-fs-service, e.g. the
// Docker one of tools/fs-service/try-browser.sh in BattalionOS): its url and token. The token stays in memory unless
// "Remember on this device" is ticked. "Use sample files" keeps the in-memory local backend. Under the OS this shows
// nothing: the page gets the OS client at once.
import { connect, loadRemote, saveRemote, type Bos } from "@battalionos/app-api";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";

export function Connect({ os, local, storageKey, children }: { os: Bos; local: () => Bos; storageKey: string; children: (bos: Bos) => ReactNode }) {
  const saved = typeof localStorage === "undefined" ? null : loadRemote(localStorage);
  const [bos, setBos] = useState<Bos | null>(os.backend === "os" ? os : null);
  const [url, setUrl] = useState(saved?.url ?? "");
  const [token, setToken] = useState(saved?.token ?? "");
  const [remember, setRemember] = useState(!!saved);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tryConnect = async (u: string, t: string, keep: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const client = connect({ backend: "remote", remote: { url: u, token: t, storage: localStorage, storageKey } });
      await client.fs.stat(""); // a wrong url, token or origin fails here, not in the app
      saveRemote({ url: u.trim(), token: t }, { remember: keep, storage: localStorage });
      setBos(client);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  // A remembered service is tried once on load; the form stays up (with the reason) when it fails.
  useEffect(() => {
    if (!bos && saved) void tryConnect(saved.url, saved.token, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (bos) return <>{children(bos)}</>;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void tryConnect(url, token, remember);
  };
  return (
    <form className="connect dialog" onSubmit={submit} aria-label="Connect to a file service">
      <h2>Connect to a file service</h2>
      <p>This page is not running in BattalionOS. Give it a file service (its url and token), or use sample files in the browser.</p>
      <label>
        Url
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="http://127.0.0.1:47310" required autoFocus />
      </label>
      <label>
        Token
        <input type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" required />
      </label>
      <label className="check">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Remember on this device
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="buttons">
        <button type="button" onClick={() => setBos(local())} disabled={busy}>
          Use sample files
        </button>
        <button type="submit" className="primary" disabled={busy}>
          {busy ? "Connecting…" : "Connect"}
        </button>
      </div>
    </form>
  );
}

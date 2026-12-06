"use client";

import React, { useState } from "react";
import { CheckCircle2, FileUp, History, Loader2, X } from "lucide-react";
import {
  importTakeoutEntriesToFirestore,
  parseTakeoutFile,
  type ParsedTakeoutWatch,
} from "@/lib/takeoutImport";

interface TakeoutImportModalProps {
  open: boolean;
  uid: string;
  onClose: () => void;
  onImportComplete: () => Promise<void>;
}

export function TakeoutImportModal({
  open,
  uid,
  onClose,
  onImportComplete,
}: TakeoutImportModalProps) {
  const [parsed, setParsed] = useState<ParsedTakeoutWatch[]>([]);
  const [fileName, setFileName] = useState<string>("");
  const [maxEntries, setMaxEntries] = useState<number>(250);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(
    null
  );
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setResultMsg(null);
    setFileName(file.name);
    try {
      const entries = await parseTakeoutFile(file);
      if (entries.length === 0) {
        setErrorMsg("No YouTube watch entries were found in that file.");
      }
      setParsed(entries);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not parse Takeout file."
      );
      setParsed([]);
    }
  };

  const handleImport = async () => {
    if (parsed.length === 0 || importing) return;
    setImporting(true);
    setErrorMsg(null);
    setResultMsg(null);
    try {
      const res = await importTakeoutEntriesToFirestore({
        uid,
        entries: parsed,
        maxEntries,
        onProgress: (done, total) => setProgress({ done, total }),
      });
      await onImportComplete();
      setResultMsg(
        `Imported ${res.importedCount} watch entries (${res.skippedDuplicates} duplicates skipped).`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Import failed while writing to Firestore."
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Import Google Takeout YouTube History"
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-zinc-700/80 bg-zinc-900 p-5 shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-purple-400" />
            <h2 className="text-base font-semibold text-zinc-100">
              Import Google Takeout History
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Takeout importer"
            className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          <ol className="space-y-1.5 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-xs text-zinc-400">
            <li>
              1. Visit{" "}
              <a
                href="https://takeout.google.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-purple-400 underline"
              >
                takeout.google.com
              </a>{" "}
              &rarr; Deselect all &rarr; select{" "}
              <strong className="text-zinc-200">YouTube and YouTube Music</strong>{" "}
              (History in JSON or HTML format).
            </li>
            <li>
              2. Drop the downloaded{" "}
              <code className="rounded bg-zinc-900 px-1 text-[11px] text-zinc-200">
                takeout-*.zip
              </code>{" "}
              (or extracted{" "}
              <code className="rounded bg-zinc-900 px-1 text-[11px] text-zinc-200">
                watch-history.json
              </code>{" "}
              / <code className="rounded bg-zinc-900 px-1 text-[11px]">.html</code>)
              below—no manual unzipping required.
            </li>
          </ol>

          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-700 bg-zinc-950/60 p-5 text-center transition hover:border-purple-500/60">
            <FileUp className="h-6 w-6 text-purple-400" />
            <span className="text-xs font-semibold text-zinc-200">
              {fileName || "Choose takeout-*.zip, watch-history.json, or .html"}
            </span>
            <span className="text-[11px] text-zinc-500">
              Processed locally in your browser before saving to your private Vault
            </span>
            <input
              type="file"
              accept=".zip,.json,.html,.htm"
              onChange={handleFilePick}
              className="hidden"
            />
          </label>

          {parsed.length > 0 && (
            <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/80 p-3">
              <p className="text-xs font-medium text-zinc-200">
                Found <strong className="text-purple-300">{parsed.length}</strong>{" "}
                YouTube watch entries.
              </p>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "Latest 250", val: 250 },
                  { label: "Latest 1,000", val: 1000 },
                  { label: `All (${parsed.length})`, val: 0 },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setMaxEntries(opt.val)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                      maxEntries === opt.val
                        ? "border-purple-500 bg-purple-500/20 text-purple-200"
                        : "border-zinc-800 bg-zinc-900 text-zinc-400"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {progress && importing && (
            <div className="flex items-center gap-2 text-xs text-zinc-300">
              <Loader2 className="h-4 w-4 animate-spin text-purple-400" />
              <span>
                Importing {progress.done} / {progress.total} entries...
              </span>
            </div>
          )}

          {errorMsg && (
            <p className="text-xs text-purple-400" role="alert">
              {errorMsg}
            </p>
          )}

          {resultMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>{resultMsg}</span>
            </div>
          )}

          <button
            type="button"
            disabled={parsed.length === 0 || importing}
            onClick={handleImport}
            className="w-full rounded-xl bg-purple-600 py-2.5 text-sm font-semibold text-white transition hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {importing ? "Importing..." : "Import Into My Vault"}
          </button>
        </div>
      </div>
    </div>
  );
}

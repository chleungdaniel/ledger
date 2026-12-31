import { useRef, useState } from "react";
import {
  backupCounts,
  downloadJsonBackup,
  parseLedgerBackupJson,
  type ParsedLedgerBackup,
} from "../lib/backup";
import { useLedger } from "../store/LedgerContext";

export function BackupSection() {
  const {
    exportData,
    importData,
    categories,
    transactions,
    budgets,
  } = useLedger();
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<ParsedLedgerBackup | null>(
    null,
  );
  const [importBusy, setImportBusy] = useState(false);

  async function handleExport() {
    const data = await exportData();
    downloadJsonBackup(data);
    setMessage("已匯出 JSON 備份。");
  }

  async function handleFileSelected(file: File) {
    try {
      const text = await file.text();
      const parsed = parseLedgerBackupJson(text);
      setPendingImport(parsed);
      setMessage(null);
    } catch {
      setMessage("無法讀取備份檔，請確認格式正確。");
    }
  }

  async function confirmImport() {
    if (!pendingImport || importBusy) return;
    setImportBusy(true);
    try {
      const safety = await exportData();
      downloadJsonBackup(safety, "記帳備份-匯入前安全網");
      await importData(pendingImport);
      setPendingImport(null);
      setMessage("已還原備份資料（並已下載匯入前的安全網備份）。");
    } catch {
      setMessage("還原失敗，請再試一次。");
    } finally {
      setImportBusy(false);
    }
  }

  const pendingCounts = pendingImport ? backupCounts(pendingImport) : null;
  const currentCounts = {
    categories: categories.length,
    transactions: transactions.length,
    budgets: budgets.length,
  };

  return (
    <section className="section" data-testid="backup-section">
      <h2>資料備份</h2>
      <div className="card backup-card">
        <p className="hint">
          資料儲存在此裝置的 IndexedDB。若 Safari 清除網站資料會遺失紀錄，請定期匯出備份。
        </p>
        <button
          type="button"
          className="btn-primary"
          data-testid="export-backup"
          onClick={() => void handleExport()}
        >
          匯出 JSON
        </button>
        <button
          type="button"
          className="btn-secondary"
          data-testid="import-backup"
          onClick={() => fileRef.current?.click()}
        >
          匯入 JSON
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFileSelected(f);
            e.target.value = "";
          }}
        />
        {message && (
          <p className="hint" role="status">
            {message}
          </p>
        )}
      </div>

      {pendingImport && pendingCounts && (
        <div
          className="sync-sheet"
          role="dialog"
          aria-modal="true"
          data-testid="backup-import-confirm"
        >
          <div className="sync-sheet__panel">
            <h2>確認匯入備份</h2>
            <p className="sync-sheet__preview" data-testid="backup-import-preview">
              備份檔：{pendingCounts.categories} 個分類、
              {pendingCounts.transactions} 筆交易、{pendingCounts.budgets}{" "}
              筆預算
              {pendingImport.openingBalance != null
                ? "（含期初結餘）"
                : pendingImport.openingBalance === null
                  ? "（無期初結餘）"
                  : "（舊版備份不含期初結餘，還原後會保留現有期初結餘）"}
              。
            </p>
            <p className="muted">
              現有資料：{currentCounts.categories} 個分類、
              {currentCounts.transactions} 筆交易、{currentCounts.budgets}{" "}
              筆預算。匯入會覆蓋分類、交易與預算。
            </p>
            <p className="muted">
              確認後會先自動下載一份目前資料的 JSON 安全網，再執行還原。
            </p>
            <div className="sync-sheet__actions">
              <button
                type="button"
                className="btn-text"
                disabled={importBusy}
                onClick={() => setPendingImport(null)}
              >
                取消
              </button>
              <button
                type="button"
                className="btn-primary"
                data-testid="backup-import-confirm-btn"
                disabled={importBusy}
                onClick={() => void confirmImport()}
              >
                {importBusy ? "處理中…" : "確認匯入"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
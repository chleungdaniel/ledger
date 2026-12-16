import type { BackupOpeningBalance, LedgerBackup } from "../types";
import type { OpeningBalanceSetting } from "./openingBalance";

export function isBackupOpeningBalance(
  value: unknown,
): value is BackupOpeningBalance {
  if (!value || typeof value !== "object") return false;
  const row = value as BackupOpeningBalance;
  return (
    typeof row.amount === "number" &&
    Number.isFinite(row.amount) &&
    typeof row.updatedAt === "string" &&
    row.updatedAt.length > 0
  );
}

/**
 * Old backups omit openingBalance and keep whatever is already on the device.
 * A present object restores it. An explicit null clears it.
 * An invalid object is ignored so a bad file cannot wipe the local value.
 */
export function openingBalanceAfterBackupImport(
  local: OpeningBalanceSetting | null,
  backup: Pick<LedgerBackup, "openingBalance">,
): OpeningBalanceSetting | null {
  if (!Object.prototype.hasOwnProperty.call(backup, "openingBalance")) {
    return local;
  }
  if (backup.openingBalance == null) return null;
  if (!isBackupOpeningBalance(backup.openingBalance)) return local;
  return {
    amount: backup.openingBalance.amount,
    updatedAt: backup.openingBalance.updatedAt,
  };
}

import { ACCOUNT_TYPES } from "./account.model";

export interface AccountInput {
  code: string;
  name: string;
  type: (typeof ACCOUNT_TYPES)[number];
  group: string;
  description?: string;
  parentAccountId?: string | null;
  openingBalance?: number;
  openingBalanceSide?: "debit" | "credit";
}

export interface JournalInput {
  date?: string;
  narration: string;
  reference?: string;
  source?: "manual" | "billing" | "payment" | "refund" | "purchase" | "other";
  sourceId?: string;
  lines: Array<{ accountId: string; description?: string; debit?: number; credit?: number }>;
}

export function validateAccount(body: any): { value?: AccountInput; errors: string[] } {
  const errors: string[] = [];
  const code = String(body?.code ?? "").trim().toUpperCase();
  const name = String(body?.name ?? "").trim();
  const group = String(body?.group ?? "").trim();
  if (!code) errors.push("Account code is required.");
  if (!name) errors.push("Account name is required.");
  if (!group) errors.push("Account group is required.");
  if (!ACCOUNT_TYPES.includes(body?.type)) errors.push("Account type must be asset, liability, equity, income or expense.");
  const openingBalance = Number(body?.openingBalance ?? 0);
  if (!Number.isFinite(openingBalance) || openingBalance < 0) errors.push("Opening balance must be a non-negative number.");
  const openingBalanceSide = body?.openingBalanceSide ?? "debit";
  if (!["debit", "credit"].includes(openingBalanceSide)) errors.push("Opening balance side must be debit or credit.");
  if (errors.length) return { errors };
  return { errors, value: { code, name, group, type: body.type, description: String(body.description ?? ""), parentAccountId: body.parentAccountId || null, openingBalance, openingBalanceSide } };
}

export function validateJournal(body: any): { value?: JournalInput; errors: string[] } {
  const errors: string[] = [];
  const narration = String(body?.narration ?? "").trim();
  const lines = Array.isArray(body?.lines) ? body.lines : [];
  if (!narration) errors.push("Journal narration is required.");
  if (lines.length < 2) errors.push("At least two journal lines are required.");
  let debit = 0;
  let credit = 0;
  for (const [index, line] of lines.entries()) {
    if (!line?.accountId) errors.push(`Line ${index + 1}: account is required.`);
    const d = Number(line?.debit ?? 0);
    const c = Number(line?.credit ?? 0);
    if (!Number.isFinite(d) || !Number.isFinite(c) || d < 0 || c < 0) errors.push(`Line ${index + 1}: debit and credit must be non-negative numbers.`);
    if (d > 0 && c > 0) errors.push(`Line ${index + 1}: enter either debit or credit, not both.`);
    if (d === 0 && c === 0) errors.push(`Line ${index + 1}: enter a debit or credit amount.`);
    debit += d;
    credit += c;
  }
  if (Math.abs(debit - credit) > 0.005) errors.push("Journal entry is not balanced. Total debit must equal total credit.");
  if (body?.date && Number.isNaN(new Date(body.date).getTime())) errors.push("Journal date is invalid.");
  if (errors.length) return { errors };
  return { errors, value: { date: body.date, narration, reference: String(body.reference ?? ""), source: body.source ?? "manual", sourceId: String(body.sourceId ?? ""), lines: lines.map((line: any) => ({ accountId: String(line.accountId), description: String(line.description ?? ""), debit: Number(line.debit ?? 0), credit: Number(line.credit ?? 0) })) } };
}

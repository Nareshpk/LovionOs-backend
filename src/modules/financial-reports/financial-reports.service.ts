import { Types } from "mongoose";
import Account from "../accounts/account.model";
import JournalEntry from "../accounts/journal-entry.model";
import Hospital from "../hospitals/hospital.model";

type DateRange = { fromDate?: string; toDate?: string };
type AccountType = "asset" | "liability" | "equity" | "income" | "expense";

const round2 = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
const n = (value: unknown) => Number(value || 0);

function buildDateFilter({ fromDate, toDate }: DateRange) {
  const date: Record<string, Date> = {};
  if (fromDate) {
    const d = new Date(fromDate);
    if (Number.isNaN(d.getTime())) throw new Error("Invalid fromDate");
    d.setHours(0, 0, 0, 0);
    date.$gte = d;
  }
  if (toDate) {
    const d = new Date(toDate);
    if (Number.isNaN(d.getTime())) throw new Error("Invalid toDate");
    d.setHours(23, 59, 59, 999);
    date.$lte = d;
  }
  return Object.keys(date).length ? date : undefined;
}

async function getHospitalId(ownerId: string) {
  if (!ownerId || !Types.ObjectId.isValid(ownerId)) {
    throw new Error("Authenticated owner was not found");
  }
  const hospital = await Hospital.findOne({
    ownerId: new Types.ObjectId(ownerId),
  }).select("_id");
  if (!hospital) throw new Error("Hospital not found for this account");
  return hospital._id;
}

function normalBalance(type: AccountType, debit: number, credit: number) {
  return ["asset", "expense"].includes(type) ? debit - credit : credit - debit;
}

async function loadReportData(hospitalId: Types.ObjectId, range: DateRange = {}) {
  const accounts = await Account.find({ hospitalId, status: "active" })
    .sort({ code: 1 })
    .lean();

  const dateFilter = buildDateFilter(range);
  const journalFilter: Record<string, unknown> = {
    hospitalId,
    status: "posted",
  };
  if (dateFilter) journalFilter.date = dateFilter;

  const journals = await JournalEntry.find(journalFilter)
    .select("date narration reference lines")
    .sort({ date: 1, createdAt: 1 })
    .lean();

  const movement = new Map<string, { debit: number; credit: number }>();
  for (const journal of journals as any[]) {
    for (const line of journal.lines || []) {
      const accountId = String(line.accountId?._id || line.accountId);
      const current = movement.get(accountId) || { debit: 0, credit: 0 };
      current.debit += n(line.debit);
      current.credit += n(line.credit);
      movement.set(accountId, current);
    }
  }
  return { accounts: accounts as any[], journals: journals as any[], movement };
}

export async function getFinancialReportSummary(ownerId: string, range: DateRange) {
  const hospitalId = await getHospitalId(ownerId);
  const { accounts, movement } = await loadReportData(hospitalId, range);
  let totalAssets = 0, totalLiabilities = 0, totalEquity = 0;
  let totalIncome = 0, totalExpenses = 0;
  for (const account of accounts) {
    const m = movement.get(String(account._id)) || { debit: 0, credit: 0 };
    const opening = n(account.openingBalance);
    const openingDebit = account.openingBalanceSide === "credit" ? 0 : opening;
    const openingCredit = account.openingBalanceSide === "credit" ? opening : 0;
    const balance = normalBalance(account.type, openingDebit + m.debit, openingCredit + m.credit);
    if (account.type === "asset") totalAssets += balance;
    if (account.type === "liability") totalLiabilities += balance;
    if (account.type === "equity") totalEquity += balance;
    if (account.type === "income") totalIncome += balance;
    if (account.type === "expense") totalExpenses += balance;
  }
  return {
    totalAssets: round2(totalAssets),
    totalLiabilities: round2(totalLiabilities),
    totalEquity: round2(totalEquity),
    totalIncome: round2(totalIncome),
    totalExpenses: round2(totalExpenses),
    netProfit: round2(totalIncome - totalExpenses),
    accountCount: accounts.length,
  };
}

export async function getTrialBalance(ownerId: string, range: DateRange) {
  const hospitalId = await getHospitalId(ownerId);
  const { accounts, movement } = await loadReportData(hospitalId, range);
  const rows = accounts.map((account) => {
    const m = movement.get(String(account._id)) || { debit: 0, credit: 0 };
    const opening = n(account.openingBalance);
    const openingDebit = account.openingBalanceSide === "credit" ? 0 : opening;
    const openingCredit = account.openingBalanceSide === "credit" ? opening : 0;
    const debit = openingDebit + m.debit;
    const credit = openingCredit + m.credit;
    const balance = normalBalance(account.type, debit, credit);
    return {
      accountId: account._id,
      code: account.code,
      name: account.name,
      type: account.type,
      group: account.group,
      debit: round2(debit),
      credit: round2(credit),
      closingDebit: round2(Math.max(balance, 0)),
      closingCredit: round2(Math.max(-balance, 0)),
    };
  });
  const totalDebit = round2(rows.reduce((s, r) => s + r.debit, 0));
  const totalCredit = round2(rows.reduce((s, r) => s + r.credit, 0));
  return {
    rows,
    totals: {
      debit: totalDebit,
      credit: totalCredit,
      closingDebit: round2(rows.reduce((s, r) => s + r.closingDebit, 0)),
      closingCredit: round2(rows.reduce((s, r) => s + r.closingCredit, 0)),
      difference: round2(Math.abs(totalDebit - totalCredit)),
    },
    period: range,
  };
}

export async function getProfitAndLoss(ownerId: string, range: DateRange) {
  const hospitalId = await getHospitalId(ownerId);
  const { accounts, movement } = await loadReportData(hospitalId, range);
  const rows = accounts
    .filter((a) => a.type === "income" || a.type === "expense")
    .map((account) => {
      const m = movement.get(String(account._id)) || { debit: 0, credit: 0 };
      const amount = normalBalance(account.type, m.debit, m.credit);
      return {
        accountId: account._id,
        code: account.code,
        name: account.name,
        group: account.group,
        type: account.type,
        amount: round2(amount),
      };
    });
  const income = round2(rows.filter((r) => r.type === "income").reduce((s, r) => s + r.amount, 0));
  const expenses = round2(rows.filter((r) => r.type === "expense").reduce((s, r) => s + r.amount, 0));
  return {
    income: rows.filter((r) => r.type === "income"),
    expenses: rows.filter((r) => r.type === "expense"),
    totalIncome: income,
    totalExpenses: expenses,
    netProfit: round2(income - expenses),
    period: range,
  };
}

export async function getBalanceSheet(ownerId: string, range: DateRange) {
  const hospitalId = await getHospitalId(ownerId);
  const { accounts, movement } = await loadReportData(hospitalId, range);
  const rows = accounts
    .filter((a) => ["asset", "liability", "equity"].includes(a.type))
    .map((account) => {
      const m = movement.get(String(account._id)) || { debit: 0, credit: 0 };
      const opening = n(account.openingBalance);
      const openingDebit = account.openingBalanceSide === "credit" ? 0 : opening;
      const openingCredit = account.openingBalanceSide === "credit" ? opening : 0;
      return {
        accountId: account._id,
        code: account.code,
        name: account.name,
        group: account.group,
        type: account.type,
        balance: round2(normalBalance(account.type, openingDebit + m.debit, openingCredit + m.credit)),
      };
    });
  const assets = rows.filter((r) => r.type === "asset");
  const liabilities = rows.filter((r) => r.type === "liability");
  const equityAccounts = rows.filter((r) => r.type === "equity");
  const pnl = await getProfitAndLoss(ownerId, range);
  const totalAssets = round2(assets.reduce((s, r) => s + r.balance, 0));
  const totalLiabilities = round2(liabilities.reduce((s, r) => s + r.balance, 0));
  const totalEquity = round2(equityAccounts.reduce((s, r) => s + r.balance, 0) + pnl.netProfit);
  return {
    assets,
    liabilities,
    equity: equityAccounts,
    currentPeriodProfit: pnl.netProfit,
    totalAssets,
    totalLiabilities,
    totalEquity,
    totalLiabilitiesAndEquity: round2(totalLiabilities + totalEquity),
    difference: round2(totalAssets - totalLiabilities - totalEquity),
    period: range,
  };
}

export async function getGeneralLedger(ownerId: string, accountId: string, range: DateRange) {
  if (!Types.ObjectId.isValid(accountId)) throw new Error("Invalid accountId");
  const hospitalId = await getHospitalId(ownerId);
  const account = await Account.findOne({ _id: accountId, hospitalId }).lean() as any;
  if (!account) throw new Error("Account not found");

  const dateFilter = buildDateFilter(range);
  const filter: Record<string, any> = {
    hospitalId,
    status: "posted",
    "lines.accountId": new Types.ObjectId(accountId),
  };
  if (dateFilter) filter.date = dateFilter;

  const journals = await JournalEntry.find(filter).sort({ date: 1, createdAt: 1 }).lean() as any[];
  let runningBalance = 0;
  const opening = n(account.openingBalance);
  runningBalance = account.openingBalanceSide === "credit" ? -opening : opening;

  const entries: any[] = [];
  for (const journal of journals) {
    for (const line of journal.lines || []) {
      if (String(line.accountId?._id || line.accountId) !== accountId) continue;
      const debit = n(line.debit), credit = n(line.credit);
      runningBalance += ["asset", "expense"].includes(account.type) ? debit - credit : credit - debit;
      entries.push({
        journalId: journal._id,
        date: journal.date,
        reference: journal.reference || "",
        narration: journal.narration || "",
        description: line.description || journal.narration || "",
        debit: round2(debit),
        credit: round2(credit),
        runningBalance: round2(runningBalance),
      });
    }
  }
  return {
    account: { _id: account._id, code: account.code, name: account.name, type: account.type },
    openingBalance: round2(opening),
    entries,
    closingBalance: round2(runningBalance),
    period: range,
  };
}

export async function getCashFlow(ownerId: string, range: DateRange) {
  const hospitalId = await getHospitalId(ownerId);
  const { accounts, journals } = await loadReportData(hospitalId, range);
  const cashAccounts = accounts.filter((a) =>
    /cash|bank/i.test(`${a.name} ${a.group || ""}`) && a.type === "asset"
  );
  const cashIds = new Set(cashAccounts.map((a) => String(a._id)));
  const rows = journals.map((j) => {
    let inflow = 0, outflow = 0;
    for (const line of j.lines || []) {
      const id = String(line.accountId?._id || line.accountId);
      if (!cashIds.has(id)) continue;
      inflow += n(line.debit);
      outflow += n(line.credit);
    }
    return {
      date: j.date,
      reference: j.reference || "",
      narration: j.narration || "",
      inflow: round2(inflow),
      outflow: round2(outflow),
      net: round2(inflow - outflow),
    };
  }).filter((r) => r.inflow || r.outflow);
  const totalInflow = round2(rows.reduce((s, r) => s + r.inflow, 0));
  const totalOutflow = round2(rows.reduce((s, r) => s + r.outflow, 0));
  return {
    cashAccounts: cashAccounts.map((a) => ({ _id: a._id, code: a.code, name: a.name })),
    rows,
    totalInflow,
    totalOutflow,
    netCashFlow: round2(totalInflow - totalOutflow),
    note: "Cash/bank accounts are identified by account name or group containing 'cash' or 'bank'. Review account naming for accurate classification.",
    period: range,
  };
}

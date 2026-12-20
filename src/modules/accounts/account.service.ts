import mongoose, { Types } from "mongoose";
import Account from "./account.model";
import JournalEntry from "./journal-entry.model";
import type { AccountInput, JournalInput } from "./account.validation";

const DEFAULT_ACCOUNTS: Array<{
  code: string;
  name: string;
  type: "asset" | "liability" | "equity" | "income" | "expense";
  group: string;
}> = [
  { code: "1000", name: "Cash in Hand", type: "asset", group: "Current Assets" },
  { code: "1010", name: "Bank Account", type: "asset", group: "Current Assets" },
  { code: "1100", name: "Accounts Receivable", type: "asset", group: "Current Assets" },
  { code: "1200", name: "Inventory", type: "asset", group: "Current Assets" },
  { code: "2000", name: "Accounts Payable", type: "liability", group: "Current Liabilities" },
  { code: "2100", name: "Tax Payable", type: "liability", group: "Current Liabilities" },
  { code: "3000", name: "Owner's Capital", type: "equity", group: "Capital" },
  { code: "3100", name: "Retained Earnings", type: "equity", group: "Reserves & Surplus" },
  { code: "4000", name: "Patient Service Income", type: "income", group: "Operating Income" },
  { code: "4100", name: "Pharmacy Sales Income", type: "income", group: "Operating Income" },
  { code: "5000", name: "Medicine Purchase Expense", type: "expense", group: "Operating Expenses" },
  { code: "5100", name: "Staff Salary Expense", type: "expense", group: "Operating Expenses" },
  { code: "5200", name: "Rent Expense", type: "expense", group: "Operating Expenses" },
  { code: "5300", name: "Utilities Expense", type: "expense", group: "Operating Expenses" },
];

export async function seedDefaultAccounts(hospitalId: Types.ObjectId) {
  const operations = DEFAULT_ACCOUNTS.map((item) => ({
    updateOne: {
      filter: { hospitalId, code: item.code },
      update: {
        $setOnInsert: {
          ...item,
          hospitalId,
          isSystem: true,
          status: "active",
          openingBalance: 0,
          openingBalanceSide: "debit",
        },
      },
      upsert: true,
    },
  }));
  if (operations.length) await Account.bulkWrite(operations as any);
  return Account.find({ hospitalId }).sort({ code: 1 }).lean();
}

export async function listAccounts(hospitalId: Types.ObjectId, query: any = {}) {
  const filter: any = { hospitalId };
  if (query.type) filter.type = query.type;
  if (query.status) filter.status = query.status;
  if (query.search)
    filter.$or = [
      { code: { $regex: String(query.search), $options: "i" } },
      { name: { $regex: String(query.search), $options: "i" } },
      { group: { $regex: String(query.search), $options: "i" } },
    ];
  return Account.find(filter).populate("parentAccountId", "code name").sort({ code: 1 }).lean();
}

export async function createAccount(hospitalId: Types.ObjectId, input: AccountInput) {
  if (input.parentAccountId && !Types.ObjectId.isValid(input.parentAccountId))
    throw new Error("Invalid parent account ID.");
  if (input.parentAccountId) {
    const parent = await Account.findOne({ _id: input.parentAccountId, hospitalId });
    if (!parent) throw new Error("Parent account not found.");
    if (parent.type !== input.type)
      throw new Error("Parent and child accounts must have the same account type.");
  }
  return Account.create({ ...input, hospitalId, isSystem: false });
}

export async function updateAccount(
  hospitalId: Types.ObjectId,
  accountId: string,
  input: Partial<AccountInput> & { status?: "active" | "inactive" },
) {
  if (!Types.ObjectId.isValid(accountId)) throw new Error("Invalid account ID.");
  const account = await Account.findOne({ _id: accountId, hospitalId });
  if (!account) throw new Error("Account not found.");
  if (account.isSystem && input.code && input.code !== account.code)
    throw new Error("System account code cannot be changed.");
  if (input.parentAccountId) {
    if (!Types.ObjectId.isValid(input.parentAccountId) || input.parentAccountId === accountId)
      throw new Error("Invalid parent account.");
    const parent = await Account.findOne({ _id: input.parentAccountId, hospitalId });
    if (!parent || parent.type !== (input.type ?? account.type))
      throw new Error("Parent account must exist and have the same account type.");
  }
  Object.assign(account, input);
  await account.save();
  return account;
}

export async function createJournalEntry(
  hospitalId: Types.ObjectId,
  input: JournalInput,
  createdBy?: string,
) {
  const accountIds = [...new Set(input.lines.map((line) => line.accountId))];
  if (accountIds.some((id) => !Types.ObjectId.isValid(id)))
    throw new Error("One or more account IDs are invalid.");
  const accounts = await Account.find({ _id: { $in: accountIds }, hospitalId, status: "active" })
    .select("_id")
    .lean();
  if (accounts.length !== accountIds.length)
    throw new Error("One or more accounts do not exist or are inactive.");

  const totalDebit = input.lines.reduce((sum, line) => sum + (line.debit || 0), 0);
  const totalCredit = input.lines.reduce((sum, line) => sum + (line.credit || 0), 0);
  if (Math.abs(totalDebit - totalCredit) > 0.005)
    throw new Error("Journal entry must be balanced.");

  const entryNumber = `JV-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`;
  const session = await mongoose.startSession();
  try {
    let created: any;
    await session.withTransaction(async () => {
      const docs = await JournalEntry.create(
        [
          {
            hospitalId,
            entryNumber,
            date: input.date ? new Date(input.date) : new Date(),
            narration: input.narration,
            reference: input.reference,
            source: input.source || "manual",
            sourceId: input.sourceId,
            lines: input.lines.map((line) => ({
              ...line,
              accountId: new Types.ObjectId(line.accountId),
            })),
            totalDebit,
            totalCredit,
            status: "posted",
            createdBy:
              createdBy && Types.ObjectId.isValid(createdBy)
                ? new Types.ObjectId(createdBy)
                : undefined,
          },
        ],
        { session },
      );
      created = docs[0];
    });
    return created;
  } finally {
    await session.endSession();
  }
}

export async function listJournalEntries(hospitalId: Types.ObjectId, query: any = {}) {
  const filter: any = { hospitalId };
  if (query.from || query.to) {
    filter.date = {};
    if (query.from) filter.date.$gte = new Date(query.from);
    if (query.to) filter.date.$lte = new Date(`${query.to}T23:59:59.999`);
  }
  if (query.search)
    filter.$or = [
      { entryNumber: { $regex: String(query.search), $options: "i" } },
      { narration: { $regex: String(query.search), $options: "i" } },
      { reference: { $regex: String(query.search), $options: "i" } },
    ];
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const [data, total] = await Promise.all([
    JournalEntry.find(filter)
      .populate("lines.accountId", "code name type")
      .sort({ date: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    JournalEntry.countDocuments(filter),
  ]);
  return { data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } };
}

export async function getJournalEntry(hospitalId: Types.ObjectId, entryId: string) {
  if (!Types.ObjectId.isValid(entryId)) throw new Error("Invalid journal entry ID.");
  const entry = await JournalEntry.findOne({ _id: entryId, hospitalId })
    .populate("lines.accountId", "code name type")
    .lean();
  if (!entry) throw new Error("Journal entry not found.");
  return entry;
}

function dateFilter(from?: string, to?: string) {
  const filter: any = {};
  if (from || to) {
    filter.date = {};
    if (from) filter.date.$gte = new Date(from);
    if (to) filter.date.$lte = new Date(`${to}T23:59:59.999`);
  }
  return filter;
}

export async function getLedger(
  hospitalId: Types.ObjectId,
  accountId: string,
  from?: string,
  to?: string,
) {
  if (!Types.ObjectId.isValid(accountId)) throw new Error("Invalid account ID.");
  const account: any = await Account.findOne({ _id: accountId, hospitalId }).lean();
  if (!account) throw new Error("Account not found.");
  const entries = await JournalEntry.find({
    hospitalId,
    status: "posted",
    "lines.accountId": account._id,
    ...dateFilter(from, to),
  })
    .sort({ date: 1, createdAt: 1 })
    .lean();
  let running =
    account.openingBalanceSide === "debit" ? account.openingBalance : -account.openingBalance;
  const rows: any[] = [];
  for (const entry of entries) {
    for (const line of entry.lines) {
      if (String(line.accountId) !== String(account._id)) continue;
      running += line.debit - line.credit;
      rows.push({
        entryId: entry._id,
        entryNumber: entry.entryNumber,
        date: entry.date,
        narration: entry.narration,
        reference: entry.reference,
        debit: line.debit,
        credit: line.credit,
        balance: Math.abs(running),
        balanceSide: running >= 0 ? "debit" : "credit",
      });
    }
  }
  return {
    account,
    openingBalance: account.openingBalance,
    openingBalanceSide: account.openingBalanceSide,
    rows,
    closingBalance: Math.abs(running),
    closingBalanceSide: running >= 0 ? "debit" : "credit",
  };
}

async function accountBalances(hospitalId: Types.ObjectId, from?: string, to?: string) {
  const [accounts, entries] = await Promise.all([
    Account.find({ hospitalId, status: "active" }).lean(),
    JournalEntry.find({ hospitalId, status: "posted", ...dateFilter(from, to) })
      .select("lines")
      .lean(),
  ]);
  const totals = new Map<string, { debit: number; credit: number }>();
  for (const entry of entries)
    for (const line of entry.lines) {
      const key = String(line.accountId);
      const current = totals.get(key) || { debit: 0, credit: 0 };
      current.debit += line.debit;
      current.credit += line.credit;
      totals.set(key, current);
    }
  return accounts.map((account) => {
    const movement = totals.get(String(account._id)) || { debit: 0, credit: 0 };
    const openingNet =
      account.openingBalanceSide === "debit" ? account.openingBalance : -account.openingBalance;
    const net = openingNet + movement.debit - movement.credit;
    return {
      ...account,
      debit: movement.debit,
      credit: movement.credit,
      balance: Math.abs(net),
      balanceSide: net >= 0 ? "debit" : "credit",
    };
  });
}

export async function getTrialBalance(hospitalId: Types.ObjectId, from?: string, to?: string) {
  const accounts = await accountBalances(hospitalId, from, to);
  const rows = accounts
    .filter((a: any) => a.balance > 0)
    .map((a: any) => ({
      accountId: a._id,
      code: a.code,
      name: a.name,
      type: a.type,
      debit: a.balanceSide === "debit" ? a.balance : 0,
      credit: a.balanceSide === "credit" ? a.balance : 0,
    }));
  return {
    rows,
    totalDebit: rows.reduce((s, r) => s + r.debit, 0),
    totalCredit: rows.reduce((s, r) => s + r.credit, 0),
  };
}

export async function getProfitAndLoss(hospitalId: Types.ObjectId, from?: string, to?: string) {
  const accounts = await accountBalances(hospitalId, from, to);
  const income = accounts
    .filter((a: any) => a.type === "income")
    .map((a: any) => ({ code: a.code, name: a.name, amount: Math.max(0, a.credit - a.debit) }));
  const expenses = accounts
    .filter((a: any) => a.type === "expense")
    .map((a: any) => ({ code: a.code, name: a.name, amount: Math.max(0, a.debit - a.credit) }));
  const totalIncome = income.reduce((s, a) => s + a.amount, 0);
  const totalExpenses = expenses.reduce((s, a) => s + a.amount, 0);
  return {
    income,
    expenses,
    totalIncome,
    totalExpenses,
    netProfit: totalIncome - totalExpenses,
    from: from || null,
    to: to || null,
  };
}

export async function getBalanceSheet(hospitalId: Types.ObjectId, to?: string) {
  const accounts = await accountBalances(hospitalId, undefined, to);
  const map = (type: string, normal: "debit" | "credit") =>
    accounts
      .filter((a: any) => a.type === type)
      .map((a: any) => ({
        code: a.code,
        name: a.name,
        amount: Math.max(
          0,
          normal === "debit"
            ? a.balanceSide === "debit"
              ? a.balance
              : -a.balance
            : a.balanceSide === "credit"
              ? a.balance
              : -a.balance,
        ),
      }));
  const assets = map("asset", "debit");
  const liabilities = map("liability", "credit");
  const equity = map("equity", "credit");
  const totalAssets = assets.reduce((s, a) => s + a.amount, 0);
  const totalLiabilities = liabilities.reduce((s, a) => s + a.amount, 0);
  const totalEquity = equity.reduce((s, a) => s + a.amount, 0);
  return {
    assets,
    liabilities,
    equity,
    totalAssets,
    totalLiabilities,
    totalEquity,
    liabilitiesAndEquity: totalLiabilities + totalEquity,
    asOf: to || new Date().toISOString().slice(0, 10),
  };
}

export async function getAccountsSummary(hospitalId: Types.ObjectId) {
  const [accounts, journals, recentEntries] = await Promise.all([
    Account.find({ hospitalId, status: "active" }).lean(),
    JournalEntry.aggregate([
      { $match: { hospitalId, status: "posted" } },
      {
        $group: {
          _id: null,
          count: { $sum: 1 },
          debit: { $sum: "$totalDebit" },
          credit: { $sum: "$totalCredit" },
        },
      },
    ]),
    JournalEntry.find({ hospitalId }).sort({ date: -1, createdAt: -1 }).limit(5).lean(),
  ]);
  const byType: any = { asset: 0, liability: 0, equity: 0, income: 0, expense: 0 };
  for (const account of accounts) byType[account.type] += 1;
  const journal = journals[0] || { count: 0, debit: 0, credit: 0 };
  return {
    totalAccounts: accounts.length,
    totalJournalEntries: journal.count,
    totalDebit: journal.debit,
    totalCredit: journal.credit,
    byType,
    recentEntries,
  };
}

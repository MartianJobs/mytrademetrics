import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AccountTransaction,
  AssetClass,
  DataSource,
  MarketSession,
  Trade,
  TradeSide,
} from '../types/trading';

if (typeof window !== 'undefined' && typeof pdfWorkerUrl === 'string') {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

export interface ParsedMT5AccountMeta {
  brokerName?: string;
  accountNumberMasked?: string;
  currency?: string;
  leverage?: string;
  initialDeposit?: number;
  balance?: number;
  equity?: number;
}

export interface MT5ValidationCheck {
  label: string;
  passed: boolean;
  detail: string;
}

export interface MT5ValidationSummary {
  isValid: boolean;
  hasHtmlStructure: boolean;
  hasMt5Signature: boolean;
  hasTradeColumns: boolean;
  parsedRowsCount: number;
  skippedRowsCount: number;
  checks: MT5ValidationCheck[];
}

export interface MT5ParseResult {
  trades: Trade[];
  transactions: AccountTransaction[];
  meta: ParsedMT5AccountMeta;
  errors: string[];
  warnings: string[];
  validation: MT5ValidationSummary;
  formatDetected: 'MT5 HTML Report' | 'Broker PDF Statement' | 'MT5 CSV Export' | 'Unknown';
}

interface ColumnMap {
  openTimeIdx: number;
  closeTimeIdx: number;
  ticketIdx: number;
  symbolIdx: number;
  typeIdx: number;
  directionIdx: number;
  volumeIdx: number;
  entryPriceIdx: number;
  exitPriceIdx: number;
  slIdx: number;
  tpIdx: number;
  commIdx: number;
  feeIdx: number;
  swapIdx: number;
  profitIdx: number;
  balanceIdx: number;
  commentIdx: number;
}

function cleanNumber(raw: string | undefined | null): number {
  if (!raw) return 0;
  const normalized = raw
    .replace(/\u00A0/g, '')
    .replace(/\s+/g, '')
    .replace(/,/g, '');
  if (!normalized || !/^-?\d+(\.\d+)?$/.test(normalized)) return NaN;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : NaN;
}

function cleanNumberOrZero(raw: string | undefined | null): number {
  const n = cleanNumber(raw);
  return Number.isFinite(n) ? n : 0;
}

function maskAccountNum(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length >= 4) {
    return `•••• ${digits.slice(-4)}`;
  }
  return raw ? `•••• ${raw.slice(-4)}` : '•••• 0000';
}

function inferAssetClass(symbol: string): AssetClass {
  const s = symbol.toUpperCase();
  if (/^(NQ|MNQ|ES|MES|YM|MYM|RTY|CL|GC|SI|ZB|ZN|US100|NAS100|US30|SPX500)/.test(s)) {
    return 'Futures';
  }
  if (/^(BTC|ETH|SOL|XRP|BNB|ADA|DOGE)/.test(s)) {
    return 'Crypto';
  }
  if (
    /^[A-Z]{6}(\.[A-Z]+)?$/.test(s) ||
    /^(XAUUSD|XAGUSD|EURUSD|GBPUSD|USDJPY|AUDUSD|USDCAD|USDCHF|NZDUSD)/.test(s)
  ) {
    return 'Forex';
  }
  return 'Equities';
}

function inferSession(timeStr: string): MarketSession {
  const hour = Number(timeStr.split(':')[0] ?? '9');
  if (hour >= 0 && hour < 7) return 'Asia';
  if (hour >= 7 && hour < 9) return 'London';
  if (hour >= 9 && hour < 12) return 'NY Open';
  if (hour >= 12 && hour < 15) return 'NY Midday';
  return 'NY Close';
}

function parseDateTimeStrict(raw: string): { date: string; time: string } | null {
  const cleaned = raw.trim().replace(/[./]/g, '-');
  if (!cleaned) return null;
  const parts = cleaned.split(/\s+/);
  const datePart = parts[0] ?? '';
  const rawTime = parts[1] ?? '09:30';
  const timeMatch = rawTime.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  const timePart = timeMatch
    ? `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}`
    : '09:30';

  if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    const [, m, d] = datePart.split('-').map(Number);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return { date: datePart, time: timePart };
    }
    return null;
  }
  if (/^\d{2}-\d{2}-\d{4}$/.test(datePart)) {
    const [dStr, mStr, yStr] = datePart.split('-');
    const m = Number(mStr);
    const d = Number(dStr);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return { date: `${yStr}-${mStr}-${dStr}`, time: timePart };
    }
    return null;
  }
  return null;
}

function parseDateTimeLoose(raw: string): { date: string; time: string } {
  return (
    parseDateTimeStrict(raw) ?? {
      date: new Date().toISOString().slice(0, 10),
      time: '09:30',
    }
  );
}

function buildColumnMap(headerCells: string[]): ColumnMap {
  const normalized = headerCells.map((h) => h.toLowerCase().replace(/\s+/g, ' ').trim());
  const timeIndices: number[] = [];
  const priceIndices: number[] = [];

  normalized.forEach((h, idx) => {
    if (h === 'time' || h === 'open time' || h === 'close time') {
      timeIndices.push(idx);
    }
    if (h === 'price' || h === 'open price' || h === 'close price') {
      priceIndices.push(idx);
    }
  });

  const findIdx = (patterns: RegExp[], fallback = -1) => {
    const found = normalized.findIndex((h) => patterns.some((p) => p.test(h)));
    return found >= 0 ? found : fallback;
  };

  return {
    openTimeIdx: timeIndices[0] ?? 0,
    closeTimeIdx: timeIndices[1] ?? -1,
    ticketIdx: findIdx([/^(position|deal|ticket|order)$/i, /ticket|position|deal/i], 1),
    symbolIdx: findIdx([/^symbol$/i, /symbol|instrument/i], 2),
    typeIdx: findIdx([/^type$/i, /type|side/i], 3),
    directionIdx: findIdx([/^direction$/i], -1),
    volumeIdx: findIdx([/^volume$/i, /volume|lots|size/i], -1),
    entryPriceIdx: priceIndices[0] ?? -1,
    exitPriceIdx: priceIndices[1] ?? -1,
    slIdx: findIdx([/^s\s*\/\s*l$/i, /^sl$/i, /stop/i], -1),
    tpIdx: findIdx([/^t\s*\/\s*p$/i, /^tp$/i, /take/i], -1),
    commIdx: findIdx([/^commission$/i, /comm/i], -1),
    feeIdx: findIdx([/^fee$/i, /^fees$/i], -1),
    swapIdx: findIdx([/^swap$/i, /swap/i], -1),
    profitIdx: findIdx([/^profit$/i, /net.*p|profit|pnl/i], -1),
    balanceIdx: findIdx([/^balance$/i], -1),
    commentIdx: findIdx([/^comment$/i, /comment|notes/i], -1),
  };
}

function emptyValidation(checks: MT5ValidationCheck[] = []): MT5ValidationSummary {
  return {
    isValid: false,
    hasHtmlStructure: false,
    hasMt5Signature: false,
    hasTradeColumns: false,
    parsedRowsCount: 0,
    skippedRowsCount: 0,
    checks,
  };
}

function countTagOccurrences(html: string, tag: string): { open: number; close: number } {
  const openMatches = html.match(new RegExp(`<${tag}(?:\\s|>)`, 'gi'));
  const closeMatches = html.match(new RegExp(`</${tag}\\s*>`, 'gi'));
  return {
    open: openMatches ? openMatches.length : 0,
    close: closeMatches ? closeMatches.length : 0,
  };
}

/**
 * Safely decodes HTML/CSV bytes including UTF-16LE/BE BOM files exported by MetaTrader 5.
 */
async function decodeTextStatement(
  file: File,
): Promise<{ text: string; encodingError?: string }> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  if (bytes.length === 0) {
    return { text: '', encodingError: 'The selected file is empty (0 bytes).' };
  }

  // Reject PDF or binary files uploaded with wrong extension
  const asciiPrefix = String.fromCharCode(...bytes.slice(0, 8));
  if (asciiPrefix.startsWith('%PDF-')) {
    return {
      text: '',
      encodingError:
        'This file has PDF binary content (%PDF-). Rename it to .pdf or upload an HTML MT5 Detailed Report.',
    };
  }
  if (
    bytes.slice(0, 4).join(',') === '137,80,78,71' || // PNG
    bytes.slice(0, 2).join(',') === '80,75' // ZIP/XLSX
  ) {
    return {
      text: '',
      encodingError:
        'Unsupported binary file detected. Please upload a valid MetaTrader 5 HTML Detailed Report (.html / .htm).',
    };
  }

  // Detect BOM
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: new TextDecoder('utf-16le').decode(bytes.subarray(2)) };
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { text: new TextDecoder('utf-16be').decode(bytes.subarray(2)) };
  }
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { text: new TextDecoder('utf-8').decode(bytes.subarray(3)) };
  }

  // Heuristic for BOM-less UTF-16LE (common in some MT5 builds)
  let evenNulls = 0;
  let oddNulls = 0;
  const sampleLen = Math.min(bytes.length, 200);
  for (let i = 0; i < sampleLen; i++) {
    if (bytes[i] === 0) {
      if (i % 2 === 0) evenNulls++;
      else oddNulls++;
    }
  }
  if (oddNulls > sampleLen * 0.25 && evenNulls < 3) {
    return { text: new TextDecoder('utf-16le').decode(bytes) };
  }
  if (evenNulls > sampleLen * 0.25 && oddNulls < 3) {
    return { text: new TextDecoder('utf-16be').decode(bytes) };
  }

  const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  if (text.includes('\u0000')) {
    return {
      text: '',
      encodingError:
        'Binary or corrupted character encoding detected in file. Export a clean MT5 HTML report.',
    };
  }

  return { text };
}

/**
 * Safely parses MetaTrader 5 HTML Detailed Reports ("ReportHistory-*.html" / "Statement.htm")
 * using browser DOMParser (no innerHTML injection) with strict validation and error reporting.
 */
export function parseMT5HtmlReport(
  htmlText: string,
  accountId: string,
): MT5ParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const trades: Trade[] = [];
  const dealsFallbackTrades: Trade[] = [];
  const transactions: AccountTransaction[] = [];
  const meta: ParsedMT5AccountMeta = {};

  const trimmed = htmlText.trim();
  if (!trimmed) {
    errors.push('HTML report file is empty. Select a valid MT5 Detailed Report (.html or .htm).');
    return {
      trades: [],
      transactions: [],
      meta,
      errors,
      warnings,
      validation: emptyValidation([
        { label: 'File Content', passed: false, detail: 'Empty document (0 characters)' },
      ]),
      formatDetected: 'Unknown',
    };
  }

  if (trimmed.startsWith('%PDF-') || trimmed.includes('\u0000')) {
    errors.push(
      'File contains binary data rather than HTML markup. Upload an MT5 HTML report (.html/.htm).',
    );
    return {
      trades: [],
      transactions: [],
      meta,
      errors,
      warnings,
      validation: emptyValidation([
        { label: 'HTML Structure', passed: false, detail: 'Binary bytes detected' },
      ]),
      formatDetected: 'Unknown',
    };
  }

  // Strip comments before structural tag balance checks so commented examples don't skew tag counts
  const htmlWithoutComments = trimmed.replace(/<!--[\s\S]*?-->/g, '');
  const hasHtmlTags = /<(html|body|table|tr|td|th)\b/i.test(htmlWithoutComments);
  const tableTags = countTagOccurrences(htmlWithoutComments, 'table');
  const trTags = countTagOccurrences(htmlWithoutComments, 'tr');
  const tdTags = countTagOccurrences(htmlWithoutComments, 'td');
  const thTags = countTagOccurrences(htmlWithoutComments, 'th');

  const parser = new DOMParser();
  const doc = parser.parseFromString(htmlText, 'text/html');
  const tables = Array.from(doc.querySelectorAll('table'));
  const allRows = Array.from(doc.querySelectorAll('tr'));
  const fullText = (doc.body?.textContent ?? '').trim();

  // Malformed HTML detection
  const hasUnclosedTable = tableTags.open > 0 && tableTags.open !== tableTags.close;
  const hasUnclosedRow = trTags.open > 0 && trTags.open !== trTags.close;
  const hasUnclosedCell =
    tdTags.open !== tdTags.close || thTags.open !== thTags.close;
  const hasStrayMarkupInText =
    /<\/?(table|tr|td|th|tbody|thead)\b/i.test(fullText) ||
    allRows.some((r) => /<\/?(table|tr|td|th)\b/i.test(r.textContent ?? ''));

  if (!hasHtmlTags || tables.length === 0 || allRows.length === 0) {
    errors.push(
      !hasHtmlTags
        ? 'Malformed HTML: file does not contain valid HTML <table> markup.'
        : 'Malformed HTML: no <table> or <tr> rows found in the uploaded HTML document.',
    );
    return {
      trades: [],
      transactions: [],
      meta,
      errors,
      warnings,
      validation: emptyValidation([
        {
          label: 'HTML Table Structure',
          passed: false,
          detail: !hasHtmlTags ? 'No HTML tags found' : '0 tables / rows detected',
        },
      ]),
      formatDetected: 'Unknown',
    };
  }

  if (hasUnclosedTable || hasUnclosedRow || hasUnclosedCell || hasStrayMarkupInText) {
    const mismatchParts: string[] = [];
    if (hasUnclosedTable) {
      mismatchParts.push(`<table> (${tableTags.open} open vs ${tableTags.close} close)`);
    }
    if (hasUnclosedRow) {
      mismatchParts.push(`<tr> (${trTags.open} open vs ${trTags.close} close)`);
    }
    if (hasUnclosedCell) {
      mismatchParts.push(
        `<td>/<th> (${tdTags.open + thTags.open} open vs ${tdTags.close + thTags.close} close)`,
      );
    }
    if (hasStrayMarkupInText) {
      mismatchParts.push('unparsed raw tag syntax inside table cells');
    }
    errors.push(
      `Malformed HTML detected: corrupted or truncated markup (${mismatchParts.join(', ')}). Re-export the report directly from MetaTrader 5.`,
    );
    return {
      trades: [],
      transactions: [],
      meta,
      errors,
      warnings,
      validation: {
        isValid: false,
        hasHtmlStructure: false,
        hasMt5Signature: false,
        hasTradeColumns: false,
        parsedRowsCount: 0,
        skippedRowsCount: allRows.length,
        checks: [
          {
            label: 'HTML Well-Formedness',
            passed: false,
            detail: mismatchParts.join('; '),
          },
        ],
      },
      formatDetected: 'Unknown',
    };
  }

  const hasMt5Signature =
    /metatrader|positions|deals|orders|initial deposit|trade history|account:|balance:|profit/i.test(
      fullText,
    );

  if (!hasMt5Signature) {
    errors.push(
      'Invalid MT5 HTML report: the HTML document contains tables, but lacks MetaTrader 5 sections (Account, Positions, Deals, or Profit columns).',
    );
    return {
      trades: [],
      transactions: [],
      meta,
      errors,
      warnings,
      validation: {
        isValid: false,
        hasHtmlStructure: true,
        hasMt5Signature: false,
        hasTradeColumns: false,
        parsedRowsCount: 0,
        skippedRowsCount: 0,
        checks: [
          { label: 'HTML Table Structure', passed: true, detail: `${tables.length} tables found` },
          {
            label: 'MT5 Report Signature',
            passed: false,
            detail: 'No MT5 Account / Positions / Deals markers found',
          },
        ],
      },
      formatDetected: 'Unknown',
    };
  }

  // Extract account header metadata
  for (const row of allRows) {
    if (row.classList.contains('hidden')) continue;
    const cells = Array.from(row.querySelectorAll('td, th'))
      .filter((c) => !c.classList.contains('hidden'))
      .map((c) => (c.textContent ?? '').trim());
    const joined = cells.join(' ');

    if (!meta.accountNumberMasked && /Account:/i.test(joined)) {
      const m = joined.match(/Account:\s*([0-9]+)\s*\(([A-Z]{3})[^)]*\)/i);
      if (m) {
        meta.accountNumberMasked = maskAccountNum(m[1]);
        meta.currency = m[2].toUpperCase();
      } else {
        const digitsMatch = joined.match(/([0-9]{4,})/);
        if (digitsMatch) meta.accountNumberMasked = maskAccountNum(digitsMatch[1]);
      }
    }
    if (!meta.brokerName && /Company:|Broker:/i.test(joined)) {
      const idx = cells.findIndex((c) => /Company:|Broker:/i.test(c));
      if (idx >= 0 && cells[idx + 1]) {
        meta.brokerName = cells[idx + 1];
      }
    }
    if (!meta.leverage && /1:[0-9]+/.test(joined)) {
      const lev = joined.match(/1:[0-9]+/);
      if (lev) meta.leverage = lev[0];
    }
    for (let i = 0; i < cells.length - 1; i++) {
      const label = cells[i].toLowerCase().replace(/\s+/g, ' ');
      const nextVal = cells[i + 1];
      if (label === 'balance:' && meta.balance === undefined) {
        const val = cleanNumber(nextVal);
        if (Number.isFinite(val)) meta.balance = val;
      } else if (label === 'equity:' && meta.equity === undefined) {
        const val = cleanNumber(nextVal);
        if (Number.isFinite(val)) meta.equity = val;
      } else if (label === 'initial deposit:' && meta.initialDeposit === undefined) {
        const val = cleanNumber(nextVal);
        if (Number.isFinite(val)) meta.initialDeposit = val;
      }
    }
  }

  type SectionType = 'none' | 'positions' | 'deals' | 'orders' | 'balance_ops' | 'results';
  let currentSection: SectionType = 'none';
  let positionsColMap: ColumnMap | null = null;
  let dealsColMap: ColumnMap | null = null;
  let hasTradeColumns = false;
  let skippedRowsCount = 0;

  const seenPositionTickets = new Set<string>();
  const seenDealTickets = new Set<string>();
  const seenTxTickets = new Set<string>();

  for (const row of allRows) {
    if (row.classList.contains('hidden')) continue;
    const rawStyle = (row.getAttribute('style') ?? '').toLowerCase();
    if (rawStyle.includes('display:none') || rawStyle.includes('display: none')) continue;

    const cells = Array.from(row.querySelectorAll('td, th'))
      .filter((c) => {
        if (c.classList.contains('hidden')) return false;
        const st = (c.getAttribute('style') ?? '').toLowerCase();
        return !st.includes('display:none') && !st.includes('display: none');
      })
      .map((c) => (c.textContent ?? '').replace(/\u00A0/g, ' ').trim());

    if (cells.length === 0) continue;

    const firstLower = cells[0].toLowerCase();
    const rowJoinedLower = cells.join(' ').toLowerCase();

    // Detect section headers (banner rows with 1-3 cells)
    if (cells.length <= 3) {
      if (/\bpositions\b|\bclosed transactions\b/.test(rowJoinedLower)) {
        currentSection = 'positions';
        positionsColMap = null;
        continue;
      }
      if (/\bdeals\b/.test(rowJoinedLower)) {
        currentSection = 'deals';
        dealsColMap = null;
        continue;
      }
      if (/\bbalance operations\b/.test(rowJoinedLower)) {
        currentSection = 'balance_ops';
        continue;
      }
      if (/\borders\b|\bworking orders\b/.test(rowJoinedLower)) {
        currentSection = 'orders';
        continue;
      }
      if (/\bresults\b|\bsummary\b/.test(rowJoinedLower)) {
        currentSection = 'results';
        continue;
      }
    }

    // Detect table column header rows
    if (
      (firstLower === 'time' || firstLower === 'open time' || firstLower === 'ticket') &&
      cells.length >= 6
    ) {
      const hasSymbol = cells.some((c) => /symbol|instrument/i.test(c));
      const hasProfit = cells.some((c) => /profit|pnl/i.test(c));
      if (hasSymbol || hasProfit) {
        hasTradeColumns = true;
      }
      const mapped = buildColumnMap(cells);
      if (currentSection === 'deals' || cells.some((c) => /^deal$/i.test(c))) {
        currentSection = 'deals';
        dealsColMap = mapped;
      } else if (currentSection === 'orders' || cells.some((c) => /^order$/i.test(c) && !cells.some((x) => /^deal$/i.test(x)))) {
        currentSection = 'orders';
      } else {
        currentSection = 'positions';
        positionsColMap = mapped;
      }
      continue;
    }

    // Never parse Orders or Results summary rows into closed trades
    if (currentSection === 'orders' || currentSection === 'results') {
      continue;
    }

    // Skip footer summary rows like "Total Profit" or single-label total rows
    if (/^(total|gross|net profit|balance:)/i.test(firstLower)) {
      continue;
    }

    // 1. Balance / Deposit / Withdrawal / Credit rows (valid in balance_ops, deals, or standalone)
    const balTypeIdx = cells.findIndex((c) =>
      /^(balance|deposit|withdrawal|credit)$/i.test(c),
    );
    if (cells.length >= 4 && balTypeIdx >= 0) {
      const dt = parseDateTimeStrict(cells[0]);
      if (!dt) {
        skippedRowsCount++;
        warnings.push(`Skipped balance row with invalid timestamp: "${cells[0]}".`);
        continue;
      }

      const rawTicket = cells[1] && /^[0-9]+$/.test(cells[1]) ? cells[1] : `BAL-${dt.date}-${dt.time}`;
      if (seenTxTickets.has(rawTicket)) continue;

      const typeCell = cells[balTypeIdx];
      const commentCell =
        (dealsColMap && dealsColMap.commentIdx >= 0 ? cells[dealsColMap.commentIdx] : undefined) ||
        cells.find((c) => /deposit|withdraw|credit|transfer|payout|wire/i.test(c)) ||
        'MT5 Balance Operation';

      // Extract exact deposit/withdrawal amount: prefer mapped profit column, never trailing Balance column
      let amount = NaN;
      if (currentSection === 'deals' && dealsColMap && dealsColMap.profitIdx >= 0) {
        amount = cleanNumber(cells[dealsColMap.profitIdx]);
      }
      if (!Number.isFinite(amount)) {
        // Fallback: in Balance Operations table [Time, Ticket, Type, Comment, Fee?, Amount], pick last numeric cell before trailing Balance if Deals
        const numericCandidates = cells
          .slice(balTypeIdx + 1)
          .map((c, offset) => ({ idx: balTypeIdx + 1 + offset, raw: c, val: cleanNumber(c) }))
          .filter((x) => x.raw !== '' && Number.isFinite(x.val));
        if (currentSection === 'deals' && numericCandidates.length >= 2) {
          // Deals rows end with [Profit, Balance]
          amount = numericCandidates[numericCandidates.length - 2].val;
        } else if (numericCandidates.length >= 1) {
          amount = numericCandidates[numericCandidates.length - 1].val;
        }
      }

      if (Number.isFinite(amount) && amount !== 0) {
        seenTxTickets.add(rawTicket);
        const txType: AccountTransaction['type'] =
          typeCell.toLowerCase() === 'credit'
            ? 'Credit'
            : amount < 0 || /withdraw|payout/i.test(commentCell)
            ? 'Withdrawal'
            : 'Deposit';

        transactions.push({
          id: `txn-${accountId}-${rawTicket}`,
          accountId,
          ticketId: rawTicket,
          date: dt.date,
          time: dt.time,
          type: txType,
          amount: txType === 'Withdrawal' ? -Math.abs(amount) : amount,
          comment: commentCell,
          dataSource: 'MT5 HTML Import',
        });
      }
      continue;
    }

    // 2. Positions section rows (never match Deals rows!)
    if (currentSection === 'positions' || (currentSection === 'none' && cells.length >= 11)) {
      const col = positionsColMap;
      const typeIdx = col ? col.typeIdx : 3;
      const rawSide = (cells[typeIdx] ?? '').toLowerCase();

      if (rawSide !== 'buy' && rawSide !== 'sell') {
        continue;
      }

      hasTradeColumns = true;
      const openDt = parseDateTimeStrict(cells[col ? col.openTimeIdx : 0] ?? '');
      if (!openDt) {
        skippedRowsCount++;
        warnings.push(
          `Skipped position row "${cells[col ? col.ticketIdx : 1] ?? '?'}" due to invalid open timestamp.`,
        );
        continue;
      }

      const rawTicket = cells[col ? col.ticketIdx : 1] || `${openDt.date}-${openDt.time}-${cells[2]}`;
      const symbol = (cells[col ? col.symbolIdx : 2] ?? '').toUpperCase();
      if (!symbol || symbol === 'TOTAL') {
        skippedRowsCount++;
        continue;
      }

      const side: TradeSide = rawSide === 'buy' ? 'Long' : 'Short';
      const volRaw = cells[col && col.volumeIdx >= 0 ? col.volumeIdx : 4];
      const volume = cleanNumber(volRaw);
      const entryRaw = cells[col && col.entryPriceIdx >= 0 ? col.entryPriceIdx : 5];
      const entryPrice = cleanNumber(entryRaw);

      if (!Number.isFinite(volume) || volume <= 0 || !Number.isFinite(entryPrice)) {
        skippedRowsCount++;
        warnings.push(`Skipped row #${rawTicket} (${symbol}): invalid volume or entry price.`);
        continue;
      }

      const slIdx = col && col.slIdx >= 0 ? col.slIdx : 6;
      const tpIdx = col && col.tpIdx >= 0 ? col.tpIdx : 7;
      const stopLoss = cleanNumberOrZero(cells[slIdx]);
      const takeProfit = cleanNumberOrZero(cells[tpIdx]);

      // Determine close time & exit price using header map or standard MT5 13-col positions layout
      let closeDt = openDt;
      let exitPrice = entryPrice;
      let commission = 0;
      let swap = 0;
      let profit = NaN;

      if (col && col.closeTimeIdx >= 0) {
        const parsedClose = parseDateTimeStrict(cells[col.closeTimeIdx] ?? '');
        if (parsedClose) closeDt = parsedClose;
        exitPrice = cleanNumber(cells[col.exitPriceIdx >= 0 ? col.exitPriceIdx : col.closeTimeIdx + 1]);
        const commVal = col.commIdx >= 0 ? Math.abs(cleanNumberOrZero(cells[col.commIdx])) : 0;
        const feeVal = col.feeIdx >= 0 ? Math.abs(cleanNumberOrZero(cells[col.feeIdx])) : 0;
        commission = Number((commVal + feeVal).toFixed(2));
        swap = col.swapIdx >= 0 ? cleanNumberOrZero(cells[col.swapIdx]) : 0;
        profit = cleanNumber(cells[col.profitIdx >= 0 ? col.profitIdx : cells.length - 1]);
      } else {
        const hasCloseTime =
          cells.length >= 12 && /\d{4}[./-]\d{2}[./-]\d{2}/.test(cells[8] ?? '');
        if (hasCloseTime) {
          closeDt = parseDateTimeStrict(cells[8]) ?? openDt;
          exitPrice = cleanNumber(cells[9]);
          commission = Math.abs(cleanNumberOrZero(cells[10]));
          if (cells.length >= 14) {
            const feeVal = Math.abs(cleanNumberOrZero(cells[11]));
            commission = Number((commission + feeVal).toFixed(2));
            swap = cleanNumberOrZero(cells[12]);
            profit = cleanNumber(cells[13]);
          } else {
            swap = cleanNumberOrZero(cells[11]);
            profit = cleanNumber(cells[12] ?? cells[cells.length - 1]);
          }
        } else {
          exitPrice = cleanNumber(cells[8]);
          commission = Math.abs(cleanNumberOrZero(cells[9]));
          swap = cleanNumberOrZero(cells[10]);
          profit = cleanNumber(cells[11] ?? cells[cells.length - 1]);
        }
      }

      if (!Number.isFinite(exitPrice) || !Number.isFinite(profit)) {
        skippedRowsCount++;
        warnings.push(`Skipped row #${rawTicket} (${symbol}): invalid exit price or profit value.`);
        continue;
      }

      // Deduplicate repeated tickets within the same HTML file
      let ticketId = rawTicket;
      if (seenPositionTickets.has(ticketId)) {
        skippedRowsCount++;
        warnings.push(`Duplicate ticket #${ticketId} inside uploaded HTML file was skipped.`);
        continue;
      }
      seenPositionTickets.add(ticketId);

      const totalFees = Number((commission + Math.abs(swap)).toFixed(2));
      const grossPnl = Number(profit.toFixed(2));
      const netPnl = Number((profit - commission + swap).toFixed(2));

      const assetClass = inferAssetClass(symbol);
      const priceDiff = Math.abs(entryPrice - exitPrice);
      const estMult =
        priceDiff > 0 && volume > 0 ? Math.abs(grossPnl) / (priceDiff * volume) : 1;
      const riskUnits = stopLoss > 0 ? Math.abs(entryPrice - stopLoss) : priceDiff;
      const riskAmount =
        riskUnits > 0 && volume > 0
          ? Number((riskUnits * volume * (estMult > 0 ? estMult : 1)).toFixed(2))
          : Math.max(Math.abs(netPnl), 100);
      const rMultiple = riskAmount > 0 ? Number((netPnl / riskAmount).toFixed(2)) : 0;

      trades.push({
        id: `trd-${accountId}-${ticketId}`,
        accountId,
        ticketId,
        dataSource: 'MT5 HTML Import',
        date: closeDt.date,
        time: closeDt.time,
        symbol,
        assetClass,
        side,
        session: inferSession(closeDt.time),
        setup: 'Opening Range Breakout',
        entryPrice,
        exitPrice,
        stopLoss: stopLoss > 0 ? stopLoss : entryPrice,
        takeProfit: takeProfit > 0 ? takeProfit : undefined,
        quantity: volume,
        multiplier: Number((estMult > 0 ? estMult : 1).toFixed(2)),
        commission,
        swap,
        fees: totalFees,
        grossPnl,
        netPnl,
        riskAmount,
        rMultiple,
        grade: netPnl >= 0 ? 'A' : 'B',
        mistake: 'None',
        notes: `Imported from MT5 HTML Report (Ticket #${ticketId}).`,
        lessons: '',
      });
      continue;
    }

    // 3. Deals fallback section (only used if the report had NO Positions section)
    if (currentSection === 'deals' && cells.length >= 10) {
      const col = dealsColMap;
      const typeIdx = col ? col.typeIdx : 3;
      const rawType = (cells[typeIdx] ?? '').toLowerCase();
      if (rawType !== 'buy' && rawType !== 'sell') continue;

      hasTradeColumns = true;
      const dirIdx = col && col.directionIdx >= 0 ? col.directionIdx : 4;
      const direction = (cells[dirIdx] ?? '').toLowerCase();
      const profitIdx = col && col.profitIdx >= 0 ? col.profitIdx : cells.length - 3;
      const profit = cleanNumberOrZero(cells[profitIdx]);

      // Skip opening 'in' deals or rows with unknown direction and 0 profit; preserve breakeven closing 'out' deals
      if (direction === 'in' || (!direction && profit === 0)) continue;

      const dt = parseDateTimeStrict(cells[col ? col.openTimeIdx : 0] ?? '');
      if (!dt) {
        skippedRowsCount++;
        continue;
      }

      const ticketId = cells[col ? col.ticketIdx : 1] || `${dt.date}-${dt.time}-${cells[2]}`;
      if (seenDealTickets.has(ticketId)) continue;
      seenDealTickets.add(ticketId);

      const symbol = (cells[col ? col.symbolIdx : 2] ?? 'UNKNOWN').toUpperCase();
      // Closing deal 'sell' closes a Long position; closing deal 'buy' closes a Short position
      const side: TradeSide = rawType === 'buy' ? 'Short' : 'Long';
      const volume = cleanNumberOrZero(cells[col && col.volumeIdx >= 0 ? col.volumeIdx : 5]) || 1;
      const price = cleanNumberOrZero(cells[col && col.entryPriceIdx >= 0 ? col.entryPriceIdx : 6]);
      const commVal = Math.abs(cleanNumberOrZero(cells[col && col.commIdx >= 0 ? col.commIdx : 8]));
      const feeVal = col && col.feeIdx >= 0 ? Math.abs(cleanNumberOrZero(cells[col.feeIdx])) : 0;
      const commission = Number((commVal + feeVal).toFixed(2));
      const swap = cleanNumberOrZero(cells[col && col.swapIdx >= 0 ? col.swapIdx : 10]);
      const netPnl = Number((profit - commission + swap).toFixed(2));

      dealsFallbackTrades.push({
        id: `trd-${accountId}-${ticketId}`,
        accountId,
        ticketId,
        dataSource: 'MT5 HTML Import',
        date: dt.date,
        time: dt.time,
        symbol,
        assetClass: inferAssetClass(symbol),
        side,
        session: inferSession(dt.time),
        setup: 'Liquidity Sweep',
        entryPrice: price,
        exitPrice: price,
        stopLoss: price,
        quantity: volume,
        multiplier: 1,
        commission,
        swap,
        fees: Number((commission + Math.abs(swap)).toFixed(2)),
        grossPnl: profit,
        netPnl,
        riskAmount: Math.max(Math.abs(netPnl), 100),
        rMultiple: netPnl >= 0 ? 1 : -1,
        grade: netPnl >= 0 ? 'A' : 'B',
        mistake: 'None',
        notes: `Imported from MT5 Deal #${ticketId}.`,
        lessons: '',
      });
    }
  }

  // Only fall back to Deals trades if Positions table yielded 0 closed trades
  const finalTrades = trades.length > 0 ? trades : dealsFallbackTrades;

  if (finalTrades.length === 0 && transactions.length === 0) {
    errors.push(
      'No valid closed positions or balance operations could be parsed from this HTML report. Verify it is an MT5 Trade History Detailed Report with Positions or Deals tables.',
    );
  }

  const checks: MT5ValidationCheck[] = [
    {
      label: 'HTML Well-Formedness',
      passed: true,
      detail: `${tables.length} tables, ${allRows.length} rows verified`,
    },
    {
      label: 'MT5 Report Signature',
      passed: hasMt5Signature,
      detail: meta.accountNumberMasked
        ? `Account ${meta.accountNumberMasked}${meta.brokerName ? ` · ${meta.brokerName}` : ''}`
        : 'MT5 report headers detected',
    },
    {
      label: 'Column Schema Mapping',
      passed: hasTradeColumns || transactions.length > 0,
      detail: hasTradeColumns
        ? 'Positions / Deals trade columns mapped'
        : transactions.length > 0
        ? 'Balance operations mapped'
        : 'Missing expected MT5 trade columns',
    },
    {
      label: 'Record Integrity',
      passed: finalTrades.length + transactions.length > 0,
      detail: `${finalTrades.length} trades, ${transactions.length} balance ops${
        skippedRowsCount > 0 ? ` (${skippedRowsCount} skipped)` : ''
      }`,
    },
  ];

  return {
    trades: finalTrades,
    transactions,
    meta,
    errors,
    warnings,
    validation: {
      isValid: errors.length === 0 && (finalTrades.length > 0 || transactions.length > 0),
      hasHtmlStructure: true,
      hasMt5Signature,
      hasTradeColumns,
      parsedRowsCount: finalTrades.length + transactions.length,
      skippedRowsCount,
      checks,
    },
    formatDetected: errors.length === 0 ? 'MT5 HTML Report' : 'Unknown',
  };
}

/**
 * Extracts text lines by Y-coordinate from a broker PDF statement using pdfjs-dist
 * and parses metadata, closed positions, and deposits/withdrawals.
 */
export async function parseMT5PdfReport(
  file: File,
  accountId: string,
): Promise<MT5ParseResult> {
  try {
    const buffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;

    const lines: string[] = [];
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();

      const rowBuckets = new Map<number, { x: number; str: string }[]>();
      for (const item of content.items) {
        if (!('str' in item) || !item.str.trim()) continue;
        const y = Math.round((item.transform?.[5] ?? 0) / 3) * 3;
        const x = item.transform?.[4] ?? 0;
        const arr = rowBuckets.get(y) ?? [];
        arr.push({ x, str: item.str.trim() });
        rowBuckets.set(y, arr);
      }

      const sortedYs = Array.from(rowBuckets.keys()).sort((a, b) => b - a);
      for (const y of sortedYs) {
        const cols = rowBuckets.get(y)!.sort((a, b) => a.x - b.x);
        lines.push(cols.map((c) => c.str).join(' '));
      }
    }

    const meta: ParsedMT5AccountMeta = {};
    const trades: Trade[] = [];
    const transactions: AccountTransaction[] = [];
    const errors: string[] = [];
    const warnings: string[] = [];

    for (const line of lines) {
      if (!meta.accountNumberMasked && /Account[:\s]+([0-9]{4,})/i.test(line)) {
        const m = line.match(/Account[:\s]+([0-9]{4,})(?:\s*\(([A-Z]{3}))?/i);
        if (m) {
          meta.accountNumberMasked = maskAccountNum(m[1]);
          if (m[2]) meta.currency = m[2].toUpperCase();
        }
      }
      if (!meta.brokerName && /(Company|Broker)[:\s]+(.+)$/i.test(line)) {
        const m = line.match(/(?:Company|Broker)[:\s]+(.+?)(?:\s{2,}|Account|Currency|$)/i);
        if (m?.[1]) meta.brokerName = m[1].trim();
      }
      if (!meta.leverage && /1:[0-9]+/.test(line)) {
        const lev = line.match(/1:[0-9]+/);
        if (lev) meta.leverage = lev[0];
      }
      if (meta.initialDeposit === undefined && /Initial Deposit[:\s]+([\d\s,.]+)/i.test(line)) {
        const m = line.match(/Initial Deposit[:\s]+([\d\s,.]+)/i);
        if (m) meta.initialDeposit = cleanNumberOrZero(m[1]);
      }
      if (meta.balance === undefined && /\bBalance[:\s]+([\d\s,.]+)/i.test(line)) {
        const m = line.match(/\bBalance[:\s]+([\d\s,.]+)/i);
        if (m) meta.balance = cleanNumberOrZero(m[1]);
      }
      if (meta.equity === undefined && /\bEquity[:\s]+([\d\s,.]+)/i.test(line)) {
        const m = line.match(/\bEquity[:\s]+([\d\s,.]+)/i);
        if (m) meta.equity = cleanNumberOrZero(m[1]);
      }

      const balMatch = line.match(
        /^(\d{4}[.-]\d{2}[.-]\d{2}(?:\s+\d{2}:\d{2}(?::\d{2})?)?)\s+(\d+)\s+(?:balance|deposit|withdrawal|credit)\b.*?(-?[\d,]+\.\d{2})\s*$/i,
      );
      if (balMatch) {
        const { date, time } = parseDateTimeLoose(balMatch[1]);
        const ticket = balMatch[2];
        const amount = cleanNumberOrZero(balMatch[3]);
        if (amount !== 0) {
          const isWithdraw = amount < 0 || /withdraw|payout/i.test(line);
          transactions.push({
            id: `txn-${accountId}-${ticket}`,
            accountId,
            ticketId: ticket,
            date,
            time,
            type: isWithdraw ? 'Withdrawal' : 'Deposit',
            amount: isWithdraw ? -Math.abs(amount) : amount,
            comment: 'Imported from Broker PDF Statement',
            dataSource: 'MT5 PDF Import',
          });
        }
        continue;
      }

      const tradeMatch = line.match(
        /^(\d{4}[.-]\d{2}[.-]\d{2}\s+\d{2}:\d{2}(?::\d{2})?)\s+(\d+)\s+([A-Za-z0-9._-]+)\s+(buy|sell)\s+([\d.]+)\s+([\d.,]+)(.*)$/i,
      );
      if (tradeMatch) {
        const dt = parseDateTimeLoose(tradeMatch[1]);
        const ticketId = tradeMatch[2];
        const symbol = tradeMatch[3].toUpperCase();
        const side: TradeSide = tradeMatch[4].toLowerCase() === 'buy' ? 'Long' : 'Short';
        const volume = cleanNumberOrZero(tradeMatch[5]) || 1;
        const entryPrice = cleanNumberOrZero(tradeMatch[6]);
        const tailTokens = tradeMatch[7].trim().split(/\s+/);
        const numericTail = tailTokens
          .filter((tok) => /^-?[\d,]+\.\d+$/.test(tok))
          .map((tok) => cleanNumberOrZero(tok));

        const profit = numericTail.length >= 1 ? numericTail[numericTail.length - 1] : 0;
        const swap = numericTail.length >= 2 ? numericTail[numericTail.length - 2] : 0;
        const commission =
          numericTail.length >= 3 ? Math.abs(numericTail[numericTail.length - 3]) : 0;
        const exitPrice =
          numericTail.length >= 4 ? numericTail[numericTail.length - 4] : entryPrice;
        const stopLoss = numericTail.length >= 6 ? numericTail[0] : entryPrice;
        const netPnl = Number((profit - commission + swap).toFixed(2));
        const totalFees = Number((commission + Math.abs(swap)).toFixed(2));
        const priceDiff = Math.abs(entryPrice - exitPrice);
        const estMult =
          priceDiff > 0 && volume > 0 ? Math.abs(profit) / (priceDiff * volume) : 1;
        const riskUnits = stopLoss > 0 ? Math.abs(entryPrice - stopLoss) : priceDiff;
        const riskAmount =
          riskUnits > 0 && volume > 0
            ? Number((riskUnits * volume * (estMult > 0 ? estMult : 1)).toFixed(2))
            : Math.max(Math.abs(netPnl), 100);

        trades.push({
          id: `trd-${accountId}-${ticketId}`,
          accountId,
          ticketId,
          dataSource: 'MT5 PDF Import',
          date: dt.date,
          time: dt.time,
          symbol,
          assetClass: inferAssetClass(symbol),
          side,
          session: inferSession(dt.time),
          setup: 'Opening Range Breakout',
          entryPrice,
          exitPrice,
          stopLoss,
          quantity: volume,
          multiplier: Number((estMult > 0 ? estMult : 1).toFixed(2)),
          commission,
          swap,
          fees: totalFees,
          grossPnl: profit,
          netPnl,
          riskAmount: Number(riskAmount.toFixed(2)),
          rMultiple: riskAmount > 0 ? Number((netPnl / riskAmount).toFixed(2)) : 0,
          grade: netPnl >= 0 ? 'A' : 'B',
          mistake: 'None',
          notes: `Imported from Broker PDF Statement (Ticket #${ticketId}).`,
          lessons: '',
        });
      }
    }

    if (trades.length === 0 && transactions.length === 0) {
      errors.push(
        'No closed position rows or balance entries could be extracted from this PDF. If your broker exports HTML, MT5 HTML Detailed Reports provide higher table fidelity.',
      );
    }

    return {
      trades,
      transactions,
      meta,
      errors,
      warnings,
      validation: {
        isValid: errors.length === 0,
        hasHtmlStructure: true,
        hasMt5Signature: trades.length > 0 || transactions.length > 0,
        hasTradeColumns: trades.length > 0,
        parsedRowsCount: trades.length + transactions.length,
        skippedRowsCount: 0,
        checks: [
          {
            label: 'PDF Document Read',
            passed: true,
            detail: `${pdf.numPages} page(s) extracted`,
          },
          {
            label: 'Record Extraction',
            passed: trades.length + transactions.length > 0,
            detail: `${trades.length} trades, ${transactions.length} balance ops`,
          },
        ],
      },
      formatDetected: errors.length === 0 ? 'Broker PDF Statement' : 'Unknown',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Corrupted or encrypted PDF file.';
    return {
      trades: [],
      transactions: [],
      meta: {},
      errors: [`Failed to read PDF statement: ${msg}`],
      warnings: [],
      validation: emptyValidation([
        { label: 'PDF Document Read', passed: false, detail: msg },
      ]),
      formatDetected: 'Unknown',
    };
  }
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseMT5CsvReport(
  csvText: string,
  accountId: string,
  source: DataSource = 'MT5 CSV Import',
): MT5ParseResult {
  const cleanCsv = csvText.replace(/^\uFEFF/, '');
  const lines = cleanCsv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return {
      trades: [],
      transactions: [],
      meta: {},
      errors: ['CSV file has fewer than 2 rows.'],
      warnings: [],
      validation: emptyValidation([
        { label: 'CSV Structure', passed: false, detail: 'Missing data rows' },
      ]),
      formatDetected: 'Unknown',
    };
  }

  const headerLine = lines[0];
  const delimiter = headerLine.includes(';')
    ? ';'
    : headerLine.includes('\t')
    ? '\t'
    : ',';

  const headers = splitCsvLine(headerLine, delimiter).map((h) => h.toLowerCase());
  const findCol = (patterns: RegExp[], excludeIdx = -1) => {
    for (const p of patterns) {
      const idx = headers.findIndex((h, i) => i !== excludeIdx && p.test(h));
      if (idx >= 0) return idx;
    }
    return -1;
  };

  const idxTime = findCol([/close.*time/, /time/, /date/]);
  const idxTicket = findCol([/ticket/, /position/, /deal/, /order/, /id/]);
  const idxSymbol = findCol([/symbol/, /instrument/, /ticker/]);
  const idxType = findCol([/type/, /side/, /direction/]);
  const idxVol = findCol([/volume/, /lots/, /qty/, /quantity/, /size/]);
  const idxEntry = findCol([/open.*price/, /entry/]);
  const idxExit = findCol([/close.*price/, /exit/, /price/], idxEntry);
  const idxSl = findCol([/s\/?l/, /stop/]);
  const idxComm = findCol([/comm/]);
  const idxSwap = findCol([/swap/]);
  const idxProfit = findCol([/net.*p/, /profit/, /pnl/]);

  if (idxSymbol < 0 || idxProfit < 0) {
    return {
      trades: [],
      transactions: [],
      meta: {},
      errors: [
        'CSV header is missing required Symbol or Profit/PnL columns. Export a standard MT5 CSV report with Symbol and Profit columns.',
      ],
      warnings: [],
      validation: emptyValidation([
        {
          label: 'CSV Header Mapping',
          passed: false,
          detail: 'Missing Symbol or Profit/PnL column',
        },
      ]),
      formatDetected: 'Unknown',
    };
  }

  const trades: Trade[] = [];
  const transactions: AccountTransaction[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  const seenTickets = new Set<string>();
  let skippedRowsCount = 0;
  let duplicateRowsCount = 0;
  let warnedMissingTime = false;

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], delimiter);
    if (cols.length < 3) {
      skippedRowsCount++;
      continue;
    }

    const rawType = (idxType >= 0 ? cols[idxType] : '').toLowerCase();
    let date = new Date().toISOString().slice(0, 10);
    let time = '09:30';
    if (idxTime >= 0) {
      const parsedDt = parseDateTimeStrict(cols[idxTime] ?? '');
      if (!parsedDt) {
        skippedRowsCount++;
        continue;
      }
      date = parsedDt.date;
      time = parsedDt.time;
    } else if (!warnedMissingTime) {
      warnedMissingTime = true;
      warnings.push('CSV header lacked a Date/Time column; today’s date was used.');
    }

    const ticketId =
      idxTicket >= 0 && cols[idxTicket]?.trim()
        ? cols[idxTicket].trim()
        : `CSV-${i}-${date}`;

    if (/balance|deposit|withdrawal|credit/.test(rawType)) {
      const rawAmount = cleanNumber(cols[idxProfit]);
      if (!Number.isFinite(rawAmount) || rawAmount === 0) {
        skippedRowsCount++;
        continue;
      }
      if (seenTickets.has(`TX:${ticketId}`)) {
        duplicateRowsCount++;
        skippedRowsCount++;
        continue;
      }
      seenTickets.add(`TX:${ticketId}`);

      const isWithdraw = rawAmount < 0 || rawType.includes('withdraw');
      transactions.push({
        id: `txn-${accountId}-${ticketId}`,
        accountId,
        ticketId,
        date,
        time,
        type: isWithdraw ? 'Withdrawal' : 'Deposit',
        amount: isWithdraw ? -Math.abs(rawAmount) : rawAmount,
        comment: `Imported CSV ${rawType}`,
        dataSource: source,
      });
      continue;
    }

    const symbol = (cols[idxSymbol] ?? '').trim().toUpperCase();
    if (!symbol || symbol === 'TOTAL' || symbol === 'SUMMARY') {
      skippedRowsCount++;
      continue;
    }

    const profit = cleanNumber(cols[idxProfit]);
    if (!Number.isFinite(profit)) {
      skippedRowsCount++;
      continue;
    }

    let quantity = 1;
    if (idxVol >= 0) {
      const rawVol = cleanNumber(cols[idxVol]);
      if (!Number.isFinite(rawVol) || rawVol <= 0) {
        skippedRowsCount++;
        continue;
      }
      quantity = rawVol;
    }

    if (seenTickets.has(`TRD:${ticketId}`)) {
      duplicateRowsCount++;
      skippedRowsCount++;
      continue;
    }
    seenTickets.add(`TRD:${ticketId}`);

    const side: TradeSide =
      rawType.includes('sell') || rawType.includes('short') ? 'Short' : 'Long';
    const entryPrice = idxEntry >= 0 ? cleanNumberOrZero(cols[idxEntry]) : 0;
    const exitPrice = idxExit >= 0 ? cleanNumberOrZero(cols[idxExit]) : entryPrice;
    const stopLoss = idxSl >= 0 ? cleanNumberOrZero(cols[idxSl]) : entryPrice;
    const commission = idxComm >= 0 ? Math.abs(cleanNumberOrZero(cols[idxComm])) : 0;
    const swap = idxSwap >= 0 ? cleanNumberOrZero(cols[idxSwap]) : 0;
    const netPnl = Number((profit - commission + swap).toFixed(2));
    const totalFees = Number((commission + Math.abs(swap)).toFixed(2));

    const priceDiff = Math.abs(entryPrice - exitPrice);
    const estMult =
      priceDiff > 0 && quantity > 0 ? Math.abs(profit) / (priceDiff * quantity) : 1;
    const riskUnits =
      stopLoss > 0 && stopLoss !== entryPrice ? Math.abs(entryPrice - stopLoss) : priceDiff;
    const estRisk =
      riskUnits > 0 && quantity > 0
        ? Number((riskUnits * quantity * (estMult > 0 ? estMult : 1)).toFixed(2))
        : Math.max(Math.abs(netPnl), 100);
    const rMultiple = estRisk > 0 ? Number((netPnl / estRisk).toFixed(2)) : 0;

    trades.push({
      id: `trd-${accountId}-${ticketId}`,
      accountId,
      ticketId,
      dataSource: source,
      date,
      time,
      symbol,
      assetClass: inferAssetClass(symbol),
      side,
      session: inferSession(time),
      setup: 'Opening Range Breakout',
      entryPrice,
      exitPrice,
      stopLoss: stopLoss > 0 ? stopLoss : entryPrice,
      quantity,
      multiplier: Number((estMult > 0 ? estMult : 1).toFixed(2)),
      commission,
      swap,
      fees: totalFees,
      grossPnl: profit,
      netPnl,
      riskAmount: Number(estRisk.toFixed(2)),
      rMultiple,
      grade: netPnl >= 0 ? 'A' : 'B',
      mistake: 'None',
      notes: `Imported from MT5 CSV (Ticket #${ticketId}).`,
      lessons: '',
    });
  }

  if (duplicateRowsCount > 0) {
    warnings.push(`Skipped ${duplicateRowsCount} duplicate ticket row(s) inside CSV.`);
  }
  if (skippedRowsCount - duplicateRowsCount > 0) {
    warnings.push(
      `Skipped ${skippedRowsCount - duplicateRowsCount} malformed or incomplete CSV row(s).`,
    );
  }

  if (trades.length === 0 && transactions.length === 0) {
    errors.push('No valid trade rows detected in CSV.');
  }

  return {
    trades,
    transactions,
    meta: {},
    errors,
    warnings,
    validation: {
      isValid: errors.length === 0,
      hasHtmlStructure: true,
      hasMt5Signature: trades.length > 0 || transactions.length > 0,
      hasTradeColumns: idxSymbol >= 0 && idxProfit >= 0,
      parsedRowsCount: trades.length + transactions.length,
      skippedRowsCount,
      checks: [
        {
          label: 'CSV Header Mapping',
          passed: idxSymbol >= 0 && idxProfit >= 0,
          detail: `Delimiter "${delimiter === '\t' ? 'TAB' : delimiter}"`,
        },
        {
          label: 'Record Extraction',
          passed: trades.length + transactions.length > 0,
          detail: `${trades.length} trades, ${transactions.length} balance ops${
            skippedRowsCount > 0 ? ` (${skippedRowsCount} skipped)` : ''
          }`,
        },
      ],
    },
    formatDetected: errors.length === 0 ? 'MT5 CSV Export' : 'Unknown',
  };
}

export async function parseBrokerStatementFile(
  file: File,
  accountId: string,
): Promise<MT5ParseResult> {
  const lower = file.name.toLowerCase();
  const isPdf = lower.endsWith('.pdf') || file.type === 'application/pdf';
  const isHtml =
    lower.endsWith('.html') || lower.endsWith('.htm') || file.type === 'text/html';
  const isCsv = lower.endsWith('.csv') || lower.endsWith('.txt') || file.type === 'text/csv';

  if (!isPdf && !isHtml && !isCsv) {
    return {
      trades: [],
      transactions: [],
      meta: {},
      errors: [
        `Unsupported file extension for "${file.name}". Please upload an MT5 HTML report (.html / .htm) or broker PDF statement (.pdf).`,
      ],
      warnings: [],
      validation: emptyValidation([
        { label: 'File Extension', passed: false, detail: `Unsupported file: ${file.name}` },
      ]),
      formatDetected: 'Unknown',
    };
  }

  if (isPdf) {
    return parseMT5PdfReport(file, accountId);
  }

  const { text, encodingError } = await decodeTextStatement(file);
  if (encodingError) {
    return {
      trades: [],
      transactions: [],
      meta: {},
      errors: [encodingError],
      warnings: [],
      validation: emptyValidation([
        { label: 'File Encoding', passed: false, detail: encodingError },
      ]),
      formatDetected: 'Unknown',
    };
  }

  if (isCsv) {
    return parseMT5CsvReport(text, accountId);
  }

  return parseMT5HtmlReport(text, accountId);
}

/**
 * Synthetic MetaTrader 5 HTML Detailed Report mirroring real MT5 exports
 * (Account header + Positions + Orders + Deals + Balance Operations + Results).
 */
export function buildSampleMT5HtmlReport(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>MetaTrader 5 Trade History Report - Synthetic Test</title>
</head>
<body>
<table>
  <tr><td>Name:</td><td>Trader Desk (Synthetic Demo)</td></tr>
  <tr><td>Account:</td><td>55819204 (USD, IC Markets Raw, 1:100, Hedge)</td></tr>
  <tr><td>Company:</td><td>IC Markets Raw</td></tr>
  <tr><td>Initial Deposit:</td><td>100 000.00</td></tr>
  <tr><td>Balance:</td><td>103 121.70</td></tr>
  <tr><td>Equity:</td><td>103 121.70</td></tr>
</table>

<table>
  <tr><th colspan="13">Positions</th></tr>
  <tr>
    <td>Time</td><td>Position</td><td>Symbol</td><td>Type</td><td>Volume</td>
    <td>Price</td><td>S / L</td><td>T / P</td><td>Time</td><td>Price</td>
    <td>Commission</td><td>Swap</td><td>Profit</td>
  </tr>
  <tr>
    <td>2026.12.01 08:15:10</td><td>60911201</td><td>EURUSD</td><td>buy</td><td>1.50</td>
    <td>1.0522</td><td>1.0504</td><td>1.0560</td><td>2026.12.01 09:12:40</td><td>1.0558</td>
    <td>-10.50</td><td>0.00</td><td>540.00</td>
  </tr>
  <tr>
    <td>2026.12.01 10:04:00</td><td>60911244</td><td>XAUUSD</td><td>sell</td><td>1.00</td>
    <td>2648.50</td><td>2654.00</td><td>2636.00</td><td>2026.12.01 11:22:18</td><td>2637.20</td>
    <td>-7.00</td><td>-3.20</td><td>1130.00</td>
  </tr>
  <tr>
    <td>2026.12.02 13:30:05</td><td>60911289</td><td>US100</td><td>buy</td><td>1.00</td>
    <td>21110.00</td><td>21085.00</td><td>21165.00</td><td>2026.12.02 14:05:11</td><td>21085.00</td>
    <td>-4.80</td><td>0.00</td><td>-250.00</td>
  </tr>
  <tr>
    <td>2026.12.02 15:10:00</td><td>60911312</td><td>GBPUSD</td><td>sell</td><td>2.00</td>
    <td>1.2740</td><td>1.2762</td><td>1.2690</td><td>2026.12.02 16:40:22</td><td>1.2695</td>
    <td>-14.00</td><td>-1.80</td><td>900.00</td>
  </tr>
  <tr>
    <td>2026.12.03 08:45:12</td><td>60911340</td><td>EURUSD</td><td>buy</td><td>1.00</td>
    <td>1.0565</td><td>1.0550</td><td>1.0595</td><td>2026.12.03 09:38:05</td><td>1.0550</td>
    <td>-7.00</td><td>0.00</td><td>-150.00</td>
  </tr>
</table>

<table>
  <tr><th colspan="10">Orders</th></tr>
  <tr>
    <td>Open Time</td><td>Order</td><td>Symbol</td><td>Type</td><td>Volume</td>
    <td>Price</td><td>S / L</td><td>T / P</td><td>Time</td><td>State</td>
  </tr>
  <tr>
    <td>2026.12.01 08:15:10</td><td>70911201</td><td>EURUSD</td><td>buy</td><td>1.50 / 1.50</td>
    <td>1.0522</td><td>1.0504</td><td>1.0560</td><td>2026.12.01 08:15:10</td><td>filled</td>
  </tr>
</table>

<table>
  <tr><th colspan="14">Deals</th></tr>
  <tr>
    <td>Time</td><td>Deal</td><td>Symbol</td><td>Type</td><td>Direction</td><td>Volume</td>
    <td>Price</td><td>Order</td><td>Commission</td><td>Fee</td><td>Swap</td><td>Profit</td><td>Balance</td><td>Comment</td>
  </tr>
  <tr>
    <td>2026.12.01 08:15:10</td><td>80911201</td><td>EURUSD</td><td>buy</td><td>in</td><td>1.50</td>
    <td>1.0522</td><td>70911201</td><td>-5.25</td><td>0.00</td><td>0.00</td><td>0.00</td><td>99994.75</td><td></td>
  </tr>
  <tr>
    <td>2026.12.01 09:12:40</td><td>80911202</td><td>EURUSD</td><td>sell</td><td>out</td><td>1.50</td>
    <td>1.0558</td><td>70911202</td><td>-5.25</td><td>0.00</td><td>0.00</td><td>540.00</td><td>100529.50</td><td></td>
  </tr>
  <tr>
    <td>2026.12.03 10:15:00</td><td>60911350</td><td></td><td>balance</td><td></td><td></td>
    <td></td><td></td><td>0.00</td><td>0.00</td><td>0.00</td><td>1000.00</td><td>103121.70</td><td>Deposit Wire #60911350</td>
  </tr>
</table>

<table>
  <tr><th colspan="4">Results</th></tr>
  <tr><td>Total Net Profit:</td><td>2121.70</td><td>Gross Profit:</td><td>2570.00</td></tr>
  <tr><td>Gross Loss:</td><td>-448.30</td><td>Profit Factor:</td><td>5.73</td></tr>
</table>
</body>
</html>`;
}

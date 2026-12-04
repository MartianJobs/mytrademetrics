/**
 * Generates a read-only MetaTrader 5 Expert Advisor (.mq5) template.
 * Uses only read-only AccountInfoDouble / HistoryDealsTotal functions and
 * never accesses or transmits any MT5 master password.
 */
export function buildReadOnlyMql5EA(
  endpointUrl: string,
  accountId: string,
  bridgeToken: string,
): string {
  return `//+------------------------------------------------------------------+
//| MyTradeMetrics_ReadOnly_Bridge.mq5                               |
//| Read-only account & closed history sync for MyTradeMetrics       |
//| Note: Add endpoint URL to MT5 Tools -> Options -> Expert Advisors|
//+------------------------------------------------------------------+
#property copyright "MyTradeMetrics"
#property version   "1.00"
#property strict

input string InpEndpointUrl = "${endpointUrl}";
input string InpAccountId   = "${accountId}";
input string InpBridgeToken = "${bridgeToken}";
input int    InpSyncSeconds = 60;

datetime g_lastSync = 0;

int OnInit()
{
   EventSetTimer(InpSyncSeconds);
   SyncClosedHistory();
   return(INIT_SUCCEEDED);
}

void OnDeinit(const int reason)
{
   EventKillTimer();
}

void OnTimer()
{
   SyncClosedHistory();
}

void SyncClosedHistory()
{
   double balance = AccountInfoDouble(ACCOUNT_BALANCE);
   double equity  = AccountInfoDouble(ACCOUNT_EQUITY);
   string currency = AccountInfoString(ACCOUNT_CURRENCY);
   long   leverage = AccountInfoInteger(ACCOUNT_LEVERAGE);

   HistorySelect(TimeCurrent() - 86400 * 30, TimeCurrent());
   int total = HistoryDealsTotal();

   string dealsJson = "[";
   int added = 0;
   for(int i = 0; i < total; i++)
   {
      ulong ticket = HistoryDealGetTicket(i);
      if(ticket == 0) continue;

      long entryType = HistoryDealGetInteger(ticket, DEAL_ENTRY);
      long dealType  = HistoryDealGetInteger(ticket, DEAL_TYPE);
      if(entryType != DEAL_ENTRY_OUT && dealType != DEAL_TYPE_BALANCE) continue;

      string sym    = HistoryDealGetString(ticket, DEAL_SYMBOL);
      double vol    = HistoryDealGetDouble(ticket, DEAL_VOLUME);
      double price  = HistoryDealGetDouble(ticket, DEAL_PRICE);
      double comm   = HistoryDealGetDouble(ticket, DEAL_COMMISSION);
      double swap   = HistoryDealGetDouble(ticket, DEAL_SWAP);
      double profit = HistoryDealGetDouble(ticket, DEAL_PROFIT);
      datetime dt   = (datetime)HistoryDealGetInteger(ticket, DEAL_TIME);
      string dtStr  = TimeToString(dt, TIME_DATE|TIME_MINUTES);

      if(added > 0) dealsJson += ",";
      dealsJson += StringFormat(
         "{\\"ticket\\":\\"%I64u\\",\\"time\\":\\"%s\\",\\"symbol\\":\\"%s\\",\\"type\\":%d,\\"volume\\":%.2f,\\"price\\":%.5f,\\"commission\\":%.2f,\\"swap\\":%.2f,\\"profit\\":%.2f}",
         ticket, dtStr, sym, (int)dealType, vol, price, comm, swap, profit
      );
      added++;
   }
   dealsJson += "]";

   string payload = StringFormat(
      "{\\"accountId\\":\\"%s\\",\\"balance\\":%.2f,\\"equity\\":%.2f,\\"currency\\":\\"%s\\",\\"leverage\\":\\"1:%I64d\\",\\"deals\\":%s}",
      InpAccountId, balance, equity, currency, leverage, dealsJson
   );

   char postData[];
   char resultData[];
   string resultHeaders;
   StringToCharArray(payload, postData, 0, StringLen(payload));

   string headers = "Content-Type: application/json\\r\\nAuthorization: Bearer " + InpBridgeToken + "\\r\\n";
   int res = WebRequest("POST", InpEndpointUrl, headers, 5000, postData, resultData, resultHeaders);
   if(res == 200)
   {
      g_lastSync = TimeCurrent();
   }
}
`;
}

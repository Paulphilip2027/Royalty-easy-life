(() => {
  const $ = id => document.getElementById(id);
  const money = value => new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN",maximumFractionDigits:2}).format(Number(value||0)/100);
  function updateActivity() {
    const root=$("admin-metrics"), chart=$("activity-chart");
    if(!root||!chart) return;
    const cards=[...root.querySelectorAll(".admin-metric")];
    if(!cards.length) return;
    const values={customers:0,orders:0,transactions:0};
    cards.forEach(card=>{
      const label=(card.querySelector("small")?.textContent||"").toLowerCase();
      const raw=card.querySelector("strong")?.textContent||"0";
      const number=Number.parseInt(raw.replace(/[^0-9]/g,""),10)||0;
      if(label==="customers") values.customers=number;
      if(label==="service orders") values.orders=number;
      if(label==="transactions") values.transactions=number;
    });
    const rows=[["Service orders",values.orders],["Financial transactions",values.transactions],["Customers",values.customers]];
    const max=Math.max(1,...rows.map(x=>x[1]));
    chart.replaceChildren(...rows.map(([label,value])=>{
      const row=document.createElement("div");row.className="activity-row";
      const name=document.createElement("span");name.textContent=label;
      const track=document.createElement("div");track.className="activity-track";
      const fill=document.createElement("div");fill.className="activity-fill";fill.style.width=(value/max*100)+"%";track.append(fill);
      const count=document.createElement("strong");count.className="activity-count";count.textContent=String(value);
      row.append(name,track,count);return row;
    }));
  }
  function renderFinance(finance) {
    const count=$("ledger-entry-count"),copy=$("ledger-status-copy");
    const cash=$("finance-company-cash"),profit=$("finance-net-profit"),liability=$("finance-wallet-liability");
    if(!finance) {
      if(count) count.textContent="Finance records unavailable";
      if(copy) copy.textContent="The secure finance summary could not be loaded. Please refresh the administrator dashboard.";
      return;
    }
    if(count) count.textContent=String(finance.ledger_entry_count??0)+" ledger entries · "+String(finance.balanced_transactions??0)+" balanced transactions";
    if(!finance.ready) {
      if(cash) cash.textContent="Not yet available";
      if(profit) profit.textContent="Not yet available";
      if(liability) liability.textContent="Not yet available";
      if(copy) copy.textContent=finance.note||"Verified financial totals are withheld until complete, balanced postings exist.";
      return;
    }
    if(cash) cash.textContent=money(finance.company_cash_kobo);
    if(profit) profit.textContent=money(finance.net_profit_kobo);
    if(liability) liability.textContent=money(finance.customer_wallet_liability_kobo);
    if(copy) copy.textContent=finance.note||"Figures are calculated from balanced postings linked to successful transactions.";
  }
  function renderProviderBalance(value) {
    const node=$("finance-provider-balance");
    if(node) node.textContent=Number.isFinite(Number(value))?money(Number(value)*100):"Check provider";
  }
  window.addEventListener("royalty:finance-data",event=>renderFinance(event.detail));
  window.addEventListener("royalty:provider-balance",event=>renderProviderBalance(event.detail));
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",updateActivity);
  else updateActivity();
  const metrics=$("admin-metrics");
  if(metrics&&"MutationObserver" in window) new MutationObserver(updateActivity).observe(metrics,{childList:true,subtree:true,characterData:true});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)updateActivity();});
})();
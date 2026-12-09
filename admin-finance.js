(() => {
  const $ = id => document.getElementById(id);
  const money = value => new Intl.NumberFormat("en-NG",{style:"currency",currency:"NGN",maximumFractionDigits:2}).format(Number(value||0));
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
    const rows=[["Service orders",values.orders,"orders"],["Financial transactions",values.transactions,"transactions"],["Customers",values.customers,"customers"]];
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
  function showLedgerEmpty(){
    const count=$("ledger-entry-count"),copy=$("ledger-status-copy");
    if(count) count.textContent="No verified ledger entries yet";
    if(copy) copy.textContent="The ledger currently has no debit or credit postings. Company cash, revenue, expenses and profit are therefore not calculated or displayed as zero.";
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",()=>{updateActivity();showLedgerEmpty();});
  else {updateActivity();showLedgerEmpty();}
  const metrics=$("admin-metrics");
  if(metrics&&"MutationObserver" in window) new MutationObserver(updateActivity).observe(metrics,{childList:true,subtree:true,characterData:true});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)updateActivity();});
})();
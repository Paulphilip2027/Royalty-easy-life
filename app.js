(() => {
  const $ = (id) => document.getElementById(id);
  const splash = $("splash"), app = $("app"), authCard = $("auth-card"), customerArea = $("customer-area");
  const message = $("auth-message"), submit = $("auth-submit");
  let mode = "login", client = null, adminViewActive = false;

  function toast(text) {
    const node = $("toast"); node.textContent = text; node.classList.add("show");
    window.setTimeout(() => node.classList.remove("show"), 2800);
  }
  function showMessage(text) { message.textContent = text || ""; }
  function loadSupabaseLibrary() {
    if (window.supabase?.createClient) return Promise.resolve(true);
    return new Promise(resolve => {
      let finished = false, attempt = 0;
      const sources = [
        "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2",
        "https://unpkg.com/@supabase/supabase-js@2"
      ];
      const finish = value => {
        if (finished) return;
        finished = true;
        resolve(!!value);
      };
      const tryNext = () => {
        if (window.supabase?.createClient) return finish(true);
        if (attempt >= sources.length) return finish(false);
        const script = document.createElement("script");
        script.src = sources[attempt++];
        script.async = true;
        script.onload = () => finish(!!window.supabase?.createClient);
        script.onerror = tryNext;
        document.head.appendChild(script);
      };
      window.setTimeout(() => finish(!!window.supabase?.createClient), 9000);
      tryNext();
    });
  }
  function showPage(target) {
    const valid = ["home", "history", "account"].includes(target) ? target : "home";
    document.querySelectorAll(".app-page").forEach(page => {
      const active = page.dataset.page === valid;
      page.hidden = !active;
      page.classList.toggle("active", active);
    });
    document.querySelectorAll(".nav-item").forEach(item => item.classList.toggle("active", item.dataset.target === valid));
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  function money(kobo, currency = "NGN") {
    return new Intl.NumberFormat("en-NG", { style: "currency", currency }).format(Number(kobo || 0) / 100);
  }
  function setMode(next) {
    mode = next;
    document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b.dataset.mode === mode));
    submit.textContent = mode === "login" ? "Log In" : "Sign Up";
    $("password").autocomplete = mode === "login" ? "current-password" : "new-password";
    const nameField = $("full-name-field");
    const nameInput = $("full-name");
    const phoneField = $("phone-field");
    const phoneInput = $("phone");
    if (nameField && nameInput) {
      nameField.hidden = mode !== "signup";
      nameInput.required = mode === "signup";
      if (mode !== "signup") nameInput.value = "";
    }
    if (phoneField && phoneInput) {
      phoneField.hidden = mode !== "signup";
      phoneInput.required = mode === "signup";
      if (mode !== "signup") phoneInput.value = "";
    }
    showMessage("");
  }
  function firstName(fullName) {
    return String(fullName || "").trim().split(/\s+/).filter(Boolean)[0] || "";
  }
  function renderGreeting(fullName) {
    const name = firstName(fullName);
    $("welcome-title").textContent = name ? "Hi " + name : "Welcome to Easy Life";
  }
  function renderSession(session) {
    authCard.hidden = !!session;
    $("auth-welcome").hidden = !!session;
    customerArea.hidden = !session;
    // The former standalone account-row email element was removed when the Account Centre was introduced.
    $("account-profile-email").textContent = session?.user?.email || "Your account";
    $("profile-email-input").value = session?.user?.email || "";
    $("profile-full-name-input").value = session?.user?.user_metadata?.full_name || "";
    $("profile-phone-input").value = session?.user?.user_metadata?.phone || "";
    $("account-profile-created").textContent = session?.user?.created_at ? "Member since " + new Date(session.user.created_at).toLocaleDateString("en-NG", { year: "numeric", month: "long" }) : "Easy Life customer";
    renderGreeting(session?.user?.user_metadata?.full_name || "");
    if (!session) {
      showPage("home");
      $("wallet-balance").textContent = "₦0.00";
      $("wallet-status").textContent = "Sign in to view your wallet.";
      $("transaction-list").replaceChildren(Object.assign(document.createElement("p"), { className: "empty-state", textContent: "Sign in to view your transactions." }));
    }
  }
  function renderTransactions(rows) {
    const list = $("transaction-list");
    list.replaceChildren();
    if (!rows?.length) {
      list.append(Object.assign(document.createElement("p"), { className: "empty-state", textContent: "No transactions yet." }));
      return;
    }
    rows.forEach(tx => {
      const item = document.createElement("article"); item.className = "transaction-item";
      const details = document.createElement("div"); details.className = "transaction-details";
      const title = document.createElement("strong");
      title.textContent = tx.description || String(tx.transaction_type || "Wallet transaction").replaceAll("_", " ");
      const meta = document.createElement("small");
      const date = tx.created_at ? new Date(tx.created_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }) : "";
      meta.textContent = [date, tx.reference].filter(Boolean).join(" · ");
      details.append(title, meta);
      const amount = document.createElement("strong"); amount.className = "transaction-amount";
      amount.textContent = money(tx.amount_kobo, tx.currency || "NGN");
      const status = document.createElement("small"); status.className = "transaction-status";
      status.textContent = String(tx.status || "pending").replaceAll("_", " ");
      const value = document.createElement("div"); value.className = "transaction-value";
      value.append(amount, status); item.append(details, value); list.append(item);
    });
  }
  async function loadDashboard(session) {
    if (!session?.user?.id || !client) return;
    $("wallet-status").textContent = "Refreshing securely…";
    const [walletResult, txResult, profileResult, accountResult] = await Promise.all([
      client.rpc("get_my_wallet_balance"),
      client.from("financial_transactions")
        .select("id,reference,transaction_type,amount_kobo,currency,status,description,created_at")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: false }).limit(10),
      client.from("profiles").select("full_name,phone,customer_id").eq("id", session.user.id).maybeSingle(),
      client.from("wallet_accounts").select("account_number").eq("user_id", session.user.id).eq("currency", "NGN").maybeSingle()
    ]);
    if (!profileResult.error && profileResult.data) {
      if (profileResult.data.full_name) $("profile-full-name-input").value = profileResult.data.full_name;
      renderGreeting(profileResult.data.full_name || session.user.user_metadata?.full_name || "");
      $("profile-phone-input").value = profileResult.data.phone || "";
    }
    const customerId = profileResult?.data?.customer_id || "";
    $("wallet-account-number-text").textContent = customerId ? "Customer ID: " + customerId : "Customer ID is being assigned…";
    if (walletResult.error) {
      $("wallet-balance").textContent = "Unavailable";
      $("wallet-status").textContent = "Wallet temporarily unavailable. Please try again.";
    } else {
      const wallet = Array.isArray(walletResult.data) ? walletResult.data[0] : walletResult.data;
      $("wallet-balance").textContent = wallet ? money(wallet.balance_kobo, wallet.currency || "NGN") : "₦0.00";
      $("wallet-status").textContent = wallet ? (wallet.wallet_status === "active" ? "Your wallet is active." : "Wallet status: " + wallet.wallet_status) : "No wallet account is linked to this profile yet.";
    }
    if (txResult.error) {
      renderTransactions([]);
      $("transaction-list").firstChild.textContent = "Transaction history is temporarily unavailable.";
    } else renderTransactions(txResult.data);
  }


  async function checkProviderStatus() {
    const button = $("vtugate-check");
    const resultNode = $("vtugate-check-result");
    if (!button || !resultNode || !client) return;
    button.disabled = true;
    button.textContent = "Checking…";
    resultNode.textContent = "Contacting VTUGATE securely…";
    try {
      const { data, error } = await client.functions.invoke("vtugate-test", { body: {} });
      if (error || !data?.success) throw new Error(data?.error || error?.message || "Connection check failed.");
      const account = data.account || {};
      if (typeof account.wallet_balance === "number" && Number.isFinite(account.wallet_balance)) {
        window.dispatchEvent(new CustomEvent("royalty:provider-balance", { detail: account.wallet_balance }));
      }
      resultNode.textContent = [
        "Connected",
        account.account_status ? "Account: " + account.account_status : "",
        account.kyc_status ? "KYC: " + account.kyc_status : "",
        typeof account.wallet_balance === "number" ? "Provider wallet: " + money(account.wallet_balance * 100) : "",
        data.checked_at ? "Checked " + new Date(data.checked_at).toLocaleString("en-NG") : ""
      ].filter(Boolean).join(" · ");
    } catch (error) {
      resultNode.textContent = error?.message || "Unable to verify VTUGATE connection.";
    } finally {
      button.disabled = false;
      button.textContent = "Check VTUGATE connection";
    }
  }

    $("admin-detail-close")?.addEventListener("click", () => { $("admin-detail-panel").hidden = true; });
    $("admin-return-services")?.addEventListener("click", (event) => {
      event.preventDefault();
      adminViewActive = false;
      const panel = $("admin-panel");
      if (panel) panel.hidden = true;
      customerArea.classList.remove("admin-mode");
      document.querySelectorAll(".app-page").forEach(page => { page.hidden = page.dataset.page !== "home"; });
      const nav = $("bottom-nav"); if (nav) nav.hidden = false;
      showPage("home");
      window.scrollTo({ top: 0, behavior: "auto" });
    });
    $("admin-open-control")?.addEventListener("click", (event) => {
      event.preventDefault();
      adminViewActive = true;
      $("admin-panel").hidden = false;
      customerArea.classList.add("admin-mode");
      document.querySelectorAll(".app-page").forEach(page => { page.hidden = true; });
      const nav = $("bottom-nav"); if (nav) nav.hidden = true;
      window.scrollTo({ top: 0, behavior: "auto" });
    });
  async function checkDataResellSandbox() {
    const button = $("dataresell-check");
    const resultNode = $("dataresell-check-result");
    if (!button || !resultNode || !client) return;
    button.disabled = true;
    button.textContent = "Testing Sandbox…";
    resultNode.textContent = "Checking DataResell authentication and Sandbox wallet balance. No purchase or payout will be made.";
    try {
      const { data, error } = await client.functions.invoke("dataresell-sandbox-check", { body: {} });
      if (error || !data?.success) {
        const detail = data?.error || error?.message || "Sandbox connection check failed.";
        throw new Error(detail);
      }
      const balance = data.wallet_balance;
      const balanceText = balance === undefined ? "" : " · Wallet response: " + JSON.stringify(balance).slice(0, 350);
      resultNode.textContent = "Sandbox API connected successfully" + balanceText + " · No purchase or payout was initiated.";
    } catch (error) {
      resultNode.textContent = error?.message || "Unable to verify DataResell Sandbox connection.";
    } finally {
      button.disabled = false;
      button.textContent = "Test DataResell Sandbox";
    }
  }

  async function loadAdminDashboard() {
    const panel = $("admin-panel");
    if (!panel || !client) return;
    const providerButton = $("vtugate-check");
    const adminSignOut = $("admin-sign-out");
    if (adminSignOut && !adminSignOut.dataset.bound) {
      adminSignOut.addEventListener("click", async () => {
        adminSignOut.disabled = true;
        const { error } = await client.auth.signOut();
        if (error) { adminSignOut.disabled = false; toast("Sign out failed. Please try again."); }
      });
      adminSignOut.dataset.bound = "true";
    }
    if (providerButton && !providerButton.dataset.bound) { providerButton.addEventListener("click", checkProviderStatus); providerButton.dataset.bound = "true"; }
    const dataresellButton = $("dataresell-check");
    if (dataresellButton && !dataresellButton.dataset.bound) { dataresellButton.addEventListener("click", checkDataResellSandbox); dataresellButton.dataset.bound = "true"; }
    const { data, error } = await client.functions.invoke("admin-overview", { body: { limit: 25 } });
    if (error || !data?.success) {
      const statusCode = error?.context?.status;
      if (statusCode === 401 || statusCode === 403 || data?.code === "NOT_ADMIN") {
        panel.hidden = true;
        const adminShortcut = $("admin-open-control"); if (adminShortcut) adminShortcut.hidden = true;
        customerArea.classList.remove("admin-mode");
        const nav = $("bottom-nav"); if (nav) nav.hidden = false;
        return;
      }
      customerArea.classList.add("admin-mode");
      document.querySelectorAll(".app-page").forEach(page => { page.hidden = true; });
      const nav = $("bottom-nav"); if (nav) nav.hidden = true;
      panel.hidden = false;
      window.scrollTo({ top: 0, behavior: "auto" });
      if (providerButton) providerButton.hidden = true;
      const reason = data?.error || error?.message || "The administrator service did not return a valid response.";
      $("admin-status").textContent = "Administrator dashboard could not load: " + reason + " · Please refresh and try again.";
      $("admin-metrics").replaceChildren();
      $("admin-orders").replaceChildren(Object.assign(document.createElement("p"), { className: "empty-state", textContent: "Administrator data is unavailable until the dashboard connection is restored." }));
      $("admin-transactions").replaceChildren(Object.assign(document.createElement("p"), { className: "empty-state", textContent: "Administrator data is unavailable until the dashboard connection is restored." }));
      return;
    }
    const adminShortcut = $("admin-open-control"); if (adminShortcut) adminShortcut.hidden = false;
    if (adminViewActive) {
      customerArea.classList.add("admin-mode");
      document.querySelectorAll(".app-page").forEach(page => { page.hidden = true; });
      const nav = $("bottom-nav"); if (nav) nav.hidden = true;
      panel.hidden = false;
      window.scrollTo({ top: 0, behavior: "auto" });
    }
    if (providerButton) providerButton.hidden = false;
    $("admin-status").textContent = "Super administrator · Secure overview updated " + new Date(data.generated_at).toLocaleString("en-NG");
    const summary = data.summary || {};
    window.dispatchEvent(new CustomEvent("royalty:finance-data", { detail: data.finance || null }));
    const metrics = [
      ["Customers", summary.customers], ["Wallets", summary.wallets],
      ["Service orders", summary.service_orders], ["Pending orders", summary.pending_service_orders],
      ["Transactions", summary.financial_transactions], ["Pending transactions", summary.pending_financial_transactions],
      ["Airtime-to-Cash review", summary.airtime_to_cash_needs_review],
      ["Active products", String(summary.active_products ?? 0) + " / " + String(summary.catalogue_products ?? 0)]
    ];
    const detailSets = {
      customers: { title: "Registered customers", rows: data.recent_customers || [], empty: "No customer records were returned." },
      wallets: { title: "Customer wallets", rows: data.wallet_accounts || [], empty: "No wallet records were returned." },
      service_orders: { title: "All recent service orders", rows: data.recent_service_orders || [], empty: "No service orders have been recorded." },
      pending_service_orders: { title: "Pending service orders", rows: data.pending_service_orders || [], empty: "There are no pending service orders." },
      financial_transactions: { title: "Financial transactions", rows: data.recent_transactions || [], empty: "No financial transactions have been recorded." },
      pending_financial_transactions: { title: "Pending transactions", rows: data.pending_transactions || [], empty: "There are no pending financial transactions." },
      airtime_to_cash_needs_review: { title: "Airtime-to-Cash requests for review", rows: data.pending_airtime_to_cash || [], empty: "There are no Airtime-to-Cash requests awaiting review." },
      active_products: { title: "Service catalogue", rows: data.service_catalogue || [], empty: "No catalogue records were returned." }
    };
    const metricKeys = ["customers","wallets","service_orders","pending_service_orders","financial_transactions","pending_financial_transactions","airtime_to_cash_needs_review","active_products"];
    $("admin-metrics").replaceChildren(...metrics.map(([label, value], index) => {
      const card = document.createElement("button"); card.type = "button"; card.className = "admin-metric admin-metric-button";
      card.setAttribute("aria-label", "Open " + label + " details");
      const name = document.createElement("small"); name.textContent = label;
      const count = document.createElement("strong"); count.textContent = String(value ?? 0);
      const hint = document.createElement("span"); hint.className = "admin-metric-hint"; hint.textContent = "View details →";
      card.append(name, count, hint);
      card.addEventListener("click", () => {
        const detail = detailSets[metricKeys[index]];
        $("admin-detail-title").textContent = detail.title;
        const target = $("admin-detail-content"); target.replaceChildren();
        if (!detail.rows.length) target.append(Object.assign(document.createElement("p"), { className: "empty-state", textContent: detail.empty }));
        detail.rows.forEach(row => {
          const item = document.createElement("div"); item.className = "admin-row";
          const main = document.createElement("strong");
          const meta = document.createElement("small");
          const labelText = row.full_name || row.order_reference || row.reference || row.service_type || row.provider || row.currency || "Record";
          main.textContent = labelText;
          const pieces = [row.phone, row.currency, row.status, row.network, row.service_type, row.created_at ? new Date(row.created_at).toLocaleString("en-NG") : ""].filter(Boolean);
          meta.textContent = pieces.join(" · ") || "Record details";
          item.append(main, meta); target.append(item);
        });
        $("admin-detail-panel").hidden = false;
        $("admin-detail-panel").scrollIntoView({behavior:"smooth",block:"start"});
      });
      return card;
    }));
    const customerRows = data.recent_customers || [];
    const customerCount = $("customer-record-count");
    if (customerCount) customerCount.textContent = customerRows.length + " shown";
    const customerList = $("admin-customers");
    if (customerList) {
      customerList.replaceChildren();
      if (!customerRows.length) {
        customerList.append(Object.assign(document.createElement("p"), { className: "empty-state", textContent: "No registered customer profiles have been created yet." }));
      } else customerRows.forEach((customer, index) => {
        const card = document.createElement("article"); card.className = "customer-record";
        const top = document.createElement("div"); top.className = "customer-record-top";
        const identity = document.createElement("div");
        const name = document.createElement("strong"); name.textContent = customer.full_name || ("Customer " + (index + 1));
        const email = document.createElement("small"); email.textContent = customer.email || "Email not available";
        identity.append(name, email);
        const status = document.createElement("span"); status.className = "customer-status"; status.textContent = customer.account_status || "active";
        top.append(identity, status);
        const walletLine = document.createElement("p"); walletLine.className = "customer-wallet-line";
        const wallets = customer.wallets || [];
        walletLine.textContent = wallets.length ? wallets.map(wallet => wallet.currency + " " + money(wallet.balance_kobo, wallet.currency || "NGN") + " · " + wallet.status).join(" | ") : "No wallet account linked";
        const meta = document.createElement("small");
        meta.textContent = [
          customer.phone || "Phone not provided",
          customer.created_at ? "Joined " + new Date(customer.created_at).toLocaleDateString("en-NG") : "",
          (customer.transaction_count || 0) + " transactions",
          (customer.successful_transactions || 0) + " successful",
          (customer.failed_transactions || 0) + " failed"
        ].filter(Boolean).join(" · ");
        card.append(top, walletLine, meta); customerList.append(card);
      });
    }
    function renderRows(targetId, rows, fields) {
      const target = $(targetId); target.replaceChildren();
      if (!rows?.length) {
        target.append(Object.assign(document.createElement("p"), { className: "empty-state", textContent: "No records yet." }));
        return;
      }
      rows.forEach(row => {
        const item = document.createElement("div"); item.className = "admin-row";
        const main = document.createElement("strong"); main.textContent = fields(row);
        const meta = document.createElement("small");
        meta.textContent = [row.status, row.created_at ? new Date(row.created_at).toLocaleString("en-NG") : ""].filter(Boolean).join(" · ");
        item.append(main, meta); target.append(item);
      });
    }
    renderRows("admin-orders", data.recent_service_orders, row =>
      [row.order_reference, row.service_type, row.network, money(row.customer_price_kobo)].filter(Boolean).join(" · "));
    renderRows("admin-transactions", data.recent_transactions, row =>
      [row.reference, row.transaction_type, money(row.amount_kobo, row.currency || "NGN")].filter(Boolean).join(" · "));
  }

  async function init() {
    $("year").textContent = new Date().getFullYear();
    const cfg = window.ROYALTY_CONFIG || {};
    // Bind local interface controls before checking any remote service.
    // This keeps navigation and service information sheets responsive offline.
    $("auth-form").addEventListener("submit", async (event) => {
      event.preventDefault(); showMessage("");
      if (!client) { showMessage("Sign-in is temporarily unavailable because the secure connection has not loaded. Please try again shortly."); return; }
      const email = $("email").value.trim(), password = $("password").value;
      submit.disabled = true; submit.textContent = "Please wait…";
      try {
        const fullName = $("full-name").value.trim();
        const phone = $("phone").value.trim().replace(/[\s()-]/g, "");
        if (mode === "signup" && fullName.length < 2) {
          showMessage("Enter your full name to create your account.");
          return;
        }
        if (mode === "signup" && !/^\+?[0-9]{10,15}$/.test(phone)) {
          showMessage("Enter a valid mobile number, including your country code (for example, +234…).");
          return;
        }
        const result = mode === "login"
          ? await client.auth.signInWithPassword({ email, password })
          : await client.auth.signUp({ email, password, options: { data: { full_name: fullName, phone } } });
        if (result.error) throw result.error;
        if (mode === "signup" && !result.data.session) {
          showMessage("Account created. Check your email to confirm your address, then sign in.");
        } else if (result.data.session) {
          toast(mode === "login" ? "Signed in successfully." : "Account created.");
        }
      } catch (err) {
        showMessage(err?.message || "Authentication could not be completed.");
      } finally {
        submit.disabled = false; submit.textContent = mode === "login" ? "Sign in" : "Create account";
      }
    });
    $("reset-password").addEventListener("click", async () => {
      const email = $("email").value.trim();
      if (!client) return showMessage("Password reset is temporarily unavailable. Please try again shortly.");
      if (!email) return showMessage("Enter your email address first.");
      const { error } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + window.location.pathname
      });
      showMessage(error ? error.message : "If the email is registered, a password reset link will be sent.");
    });
    $("sign-out").addEventListener("click", async () => {
      if (!client) return toast("Secure sign-out is unavailable while the connection is offline.");
      const { error } = await client.auth.signOut();
      if (error) toast("Sign out failed. Please try again."); else toast("You have signed out.");
    });
    const themeToggle = $("theme-toggle");
    const savedTheme = localStorage.getItem("easy-life-theme");
    document.documentElement.dataset.theme = savedTheme === "dark" ? "dark" : "light";
    if (themeToggle) {
      const syncThemeButton = () => {
        const dark = document.documentElement.dataset.theme === "dark";
        const label = themeToggle.querySelector(".theme-label");
        if (label) label.textContent = dark ? "Turn off" : "Turn on";
        themeToggle.setAttribute("aria-label", dark ? "Turn off dark mode" : "Turn on dark mode");
        themeToggle.title = dark ? "Turn off dark mode" : "Turn on dark mode";
      };
      syncThemeButton();
      themeToggle.addEventListener("click", () => {
        document.documentElement.dataset.theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
        localStorage.setItem("easy-life-theme", document.documentElement.dataset.theme);
        syncThemeButton();
      });
    }
    const preferenceKeys = ["transaction-notifications", "promotion-notifications"];
    preferenceKeys.forEach(id => {
      const control = $(id);
      control.checked = localStorage.getItem("royalty-" + id) === "true";
      control.addEventListener("change", () => {
        localStorage.setItem("royalty-" + id, String(control.checked));
        toast("Preference saved on this device.");
      });
    });
    function openSettingsDialog(id) {
      document.querySelectorAll(".settings-dialog").forEach(dialog => { dialog.hidden = dialog.id !== id; });
    }
    document.querySelectorAll("[data-close-dialog]").forEach(button => button.addEventListener("click", () => {
      button.closest(".settings-dialog").hidden = true;
    }));
    const openPhoneEditor = () => {
      $("phone-update-message").textContent = "";
      $("full-name-update-message").textContent = "";
      openSettingsDialog("profile-dialog");
      window.setTimeout(() => $("profile-full-name-input").focus(), 80);
    };
    $("open-profile-settings").addEventListener("click", openPhoneEditor);
    $("save-full-name").addEventListener("click", async () => {
      if (!client) return;
      const sessionResult = await client.auth.getSession();
      const session = sessionResult.data?.session;
      const userId = session?.user?.id;
      const fullName = $("profile-full-name-input").value.trim().replace(/\s+/g, " ");
      if (!userId) { $("full-name-update-message").textContent = "Please sign in again."; return; }
      if (fullName.length < 2 || fullName.length > 80) {
        $("full-name-update-message").textContent = "Enter your full name (2–80 characters).";
        return;
      }
      const saveButton = $("save-full-name");
      saveButton.disabled = true; saveButton.textContent = "Saving…";
      try {
        const { error } = await client.from("profiles").update({ full_name: fullName }).eq("id", userId);
        if (error) throw error;
        const { error: metadataError } = await client.auth.updateUser({ data: { full_name: fullName } });
        if (metadataError) console.warn("Profile name saved; auth metadata sync will refresh on next sign-in.", metadataError);
        renderGreeting(fullName);
        $("full-name-update-message").textContent = "Your full name has been saved.";
        toast("Your name has been updated.");
      } catch (error) {
        $("full-name-update-message").textContent = error?.message || "Your name could not be saved.";
      } finally { saveButton.disabled = false; saveButton.textContent = "Save full name"; }
    });
    $("save-phone-number").addEventListener("click", async () => {
      if (!client) return;
      const sessionResult = await client.auth.getSession();
      const userId = sessionResult.data?.session?.user?.id;
      const phone = $("profile-phone-input").value.trim().replace(/[\s()-]/g, "");
      if (!userId) { $("phone-update-message").textContent = "Please sign in again."; return; }
      if (!/^\+?[0-9]{10,15}$/.test(phone)) { $("phone-update-message").textContent = "Enter a valid mobile number with country code."; return; }
      const saveButton = $("save-phone-number"); saveButton.disabled = true; saveButton.textContent = "Saving…";
      try {
        const { error } = await client.from("profiles").update({ phone }).eq("id", userId);
        if (error) throw error;
        await loadDashboard(sessionResult.data.session);
        $("phone-update-message").textContent = "Your phone number and wallet account identifier have been updated.";
        toast("Wallet account number updated.");
      } catch (error) {
        $("phone-update-message").textContent = error?.message || "Phone number could not be saved.";
      } finally { saveButton.disabled = false; saveButton.textContent = "Save phone number"; }
    });
    $("open-security-settings").addEventListener("click", () => {
      $("password-update-form").reset();
      $("password-update-message").textContent = "";
      openSettingsDialog("security-dialog");
    });
    $("help-menu-button").addEventListener("click", () => openSettingsDialog("help-menu-dialog"));
    $("help-contact-support").addEventListener("click", () => openSettingsDialog("support-dialog"));
    $("help-about-app").addEventListener("click", () => openSettingsDialog("about-dialog"));
    $("about-app").addEventListener("click", () => openSettingsDialog("about-dialog"));
    $("contact-support").addEventListener("click", () => openSettingsDialog("support-dialog"));
    document.querySelectorAll(".settings-dialog").forEach(dialog => dialog.addEventListener("click", event => {
      if (event.target === dialog) dialog.hidden = true;
    }));
    $("refresh-account").addEventListener("click", async () => {
      if (!client) return toast("Wallet refresh is temporarily unavailable.");
      const { data } = await client.auth.getSession();
      if (data?.session) { await loadDashboard(data.session); toast("Wallet information refreshed."); }
      else toast("Please sign in again to refresh your wallet.");
    });
    const fundButton = $("fund-wallet-button");
    if (fundButton) fundButton.addEventListener("click", async () => {
      if (!client) return toast("Secure payment connection is unavailable. Please refresh.");
      const amountInput = $("wallet-fund-amount");
      const amountNaira = Number(amountInput?.value);
      if (!Number.isFinite(amountNaira) || amountNaira < 1 || amountNaira > 5000000) {
        if (amountInput) { amountInput.setCustomValidity("Enter an amount from ₦1 to ₦5,000,000."); amountInput.reportValidity(); }
        return;
      }
      amountInput?.setCustomValidity("");
      const { data: sessionData, error: sessionError } = await client.auth.getSession();
      const session = sessionData?.session;
      if (sessionError || !session?.access_token) return toast("Your session has expired. Please sign in again.");
      fundButton.disabled = true;
      fundButton.textContent = "Connecting to Paystack…";
      try {
        const { data, error } = await client.functions.invoke("paystack-initialize", {
          body: { amount_kobo: Math.round(amountNaira * 100), callback_url: window.location.href.split("#")[0] }
        });
        if (error || !data?.success || !data?.authorization_url) {
          throw new Error(data?.error || error?.message || "Payment could not be started.");
        }
        window.location.assign(data.authorization_url);
      } catch (error) {
        toast(error?.message || "Unable to start wallet funding.");
        fundButton.disabled = false;
        fundButton.textContent = "Fund Wallet";
      }
    });
    const paymentReference = new URLSearchParams(window.location.search).get("reference");
    if (paymentReference) {
      toast("Payment returned. Confirming your wallet credit…");
      window.history.replaceState({}, document.title, window.location.pathname + window.location.hash);
      const { data: returnedSession } = await client?.auth.getSession?.() || { data: {} };
      if (returnedSession?.session) {
        for (let attempt = 0; attempt < 8; attempt++) {
          await loadDashboard(returnedSession.session);
          await new Promise(resolve => window.setTimeout(resolve, 2500));
        }
        toast("Wallet refreshed. Check your balance and transaction history.");
      }
    }
    $("password-update-form").addEventListener("submit", async event => {
      event.preventDefault();
      if (!client) { $("password-update-message").textContent = "Password update is temporarily unavailable. Please try again shortly."; return; }
      const password = $("new-password").value;
      if (password !== $("confirm-password").value) {
        $("password-update-message").textContent = "The passwords do not match.";
        return;
      }
      const button = $("password-update-submit");
      button.disabled = true; button.textContent = "Updating…";
      $("password-update-message").textContent = "";
      try {
        const { error } = await client.auth.updateUser({ password });
        if (error) throw error;
        $("password-update-form").reset();
        $("password-update-message").textContent = "Your password has been updated successfully.";
        toast("Password updated.");
      } catch (error) {
        $("password-update-message").textContent = error?.message || "Password could not be updated. Please try again.";
      } finally {
        button.disabled = false; button.textContent = "Update password";
      }
    });
    document.querySelectorAll(".tab").forEach(b => b.addEventListener("click", () => setMode(b.dataset.mode)));
    const sheet = $("service-sheet"), backdrop = $("sheet-backdrop");
    function closeServiceSheet() { if (sheet) sheet.hidden = true; if (backdrop) backdrop.hidden = true; }
    function openServiceSheet(name) {
      const descriptions = {
        "Airtime":"Choose your mobile network and top-up amount. This purchase flow will open when provider pricing and live purchase verification are complete.",
        "Data":"Browse verified data plans and select a recipient. Plan IDs, pricing and purchase processing are still being checked before launch.",
        "TV Subscription":"TV provider selection, smart-card verification and package payment will be enabled after the provider workflow is tested.",
        "Electricity":"Choose your distribution company, verify your meter and pay securely once the electricity provider connection is approved.",
        "Call Credit":"Customer-funded voice bundles are part of the current service plan. Internet voice calling (VoIP) is reserved for a future version.",
        "Airtime-to-Cash":"Choose your supported mobile network and submit an eligible airtime conversion request. Wallet credit will happen only after matching cash settlement is independently confirmed.",
        "Education PIN":"Education PIN is being prepared for a future release. It is not available for purchase yet.",
        "Gift Cards":"Prepare to buy supported gift cards or submit eligible cards for sale. The Gift Card catalogue, live rates and settlement checks are being connected with VTUGATE; purchases and sales are not enabled yet."
      };
      $("service-sheet-title").textContent = name;
      $("service-sheet-copy").textContent = descriptions[name] || "This service is being prepared for a secure launch.";
      $("sheet-orb").textContent = ({Airtime:"SIM",Data:"4G","TV Subscription":"TV",Electricity:"ϟ","Call Credit":"CALL","Airtime-to-Cash":"⇄","Education PIN":"PIN","Gift Cards":"GIFT"})[name] || "✦";
      sheet.hidden = false; backdrop.hidden = false;
    }
    document.querySelectorAll(".service-tile").forEach(b => b.addEventListener("click", () => { if (b.dataset.service === "Loans") { window.open("https://www.easemoni.com/", "_blank", "noopener,noreferrer"); return; } openServiceSheet(b.dataset.service); }));
    $("service-sheet-close")?.addEventListener("click", closeServiceSheet);
    $("service-sheet-ok")?.addEventListener("click", closeServiceSheet);
    backdrop?.addEventListener("click", closeServiceSheet);
    document.querySelectorAll(".nav-item").forEach(button => button.addEventListener("click", () => {
      document.querySelectorAll(".nav-item").forEach(item => item.classList.toggle("active", item === button));
      const target = button.dataset.target;
      showPage(target);
    }));

    // Load the backend SDK only after local buttons and navigation are already active.
    const sdkLoaded = await loadSupabaseLibrary();
    if (!sdkLoaded || !cfg.supabaseUrl || !cfg.supabasePublishableKey) {
      renderSession(null);
      showMessage("Secure sign-in is temporarily unavailable. The app interface is still available; please retry the connection later.");
      return;
    }
    try {
      client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabasePublishableKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
      const { data, error } = await client.auth.getSession();
      if (error) showMessage("Could not restore your session. Please sign in again.");
      renderSession(data?.session || null);
      if (data?.session) { loadDashboard(data.session); loadAdminDashboard(); }
      client.auth.onAuthStateChange((_event, session) => {
        renderSession(session);
        Promise.resolve().then(() => { if (session) { loadDashboard(session); loadAdminDashboard(); } else { const panel = $("admin-panel"); if (panel) panel.hidden = true; customerArea.classList.remove("admin-mode"); const nav = $("bottom-nav"); if (nav) nav.hidden = false; } });
      });
    } catch (error) {
      client = null;
      renderSession(null);
      showMessage("Secure connection could not be started. Please refresh and try again.");
    }
  }
  if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
  window.addEventListener("load", () => {
    splash.hidden = true;
    app.hidden = false;
    init();
  });
})();
(() => {
  const $ = (id) => document.getElementById(id);
  const splash = $("splash"), app = $("app"), authCard = $("auth-card"), customerArea = $("customer-area");
  const message = $("auth-message"), submit = $("auth-submit");
  let mode = "login", client = null;

  function toast(text) {
    const node = $("toast"); node.textContent = text; node.classList.add("show");
    window.setTimeout(() => node.classList.remove("show"), 2800);
  }
  function showMessage(text) { message.textContent = text || ""; }
  function setMode(next) {
    mode = next;
    document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b.dataset.mode === mode));
    submit.textContent = mode === "login" ? "Sign in" : "Create account";
    $("password").autocomplete = mode === "login" ? "current-password" : "new-password";
    showMessage("");
  }
  function renderSession(session) {
    authCard.hidden = !!session;
    customerArea.hidden = !session;
    $("signed-in-email").textContent = session?.user?.email || "";
    $("welcome-title").textContent = session ? "Your account is ready" : "Welcome to Royalty Easy Life";
  }
  async function init() {
    $("year").textContent = new Date().getFullYear();
    const cfg = window.ROYALTY_CONFIG || {};
    if (!window.supabase || !cfg.supabaseUrl || !cfg.supabasePublishableKey) {
      showMessage("App configuration is missing. Please contact support.");
      return;
    }
    client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabasePublishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    const { data, error } = await client.auth.getSession();
    if (error) showMessage("Could not restore your session. Please sign in again.");
    renderSession(data?.session || null);
    client.auth.onAuthStateChange((_event, session) => renderSession(session));
    $("auth-form").addEventListener("submit", async (event) => {
      event.preventDefault(); showMessage("");
      const email = $("email").value.trim(), password = $("password").value;
      submit.disabled = true; submit.textContent = "Please wait…";
      try {
        const result = mode === "login"
          ? await client.auth.signInWithPassword({ email, password })
          : await client.auth.signUp({ email, password });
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
      if (!email) return showMessage("Enter your email address first.");
      const { error } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + window.location.pathname
      });
      showMessage(error ? error.message : "If the email is registered, a password reset link will be sent.");
    });
    $("sign-out").addEventListener("click", async () => {
      const { error } = await client.auth.signOut();
      if (error) toast("Sign out failed. Please try again."); else toast("You have signed out.");
    });
    $("account-button").addEventListener("click", () => {
      if (customerArea.hidden) $("email").focus(); else toast("Your account is signed in.");
    });
    document.querySelectorAll(".tab").forEach(b => b.addEventListener("click", () => setMode(b.dataset.mode)));
    document.querySelectorAll(".service-tile").forEach(b => b.addEventListener("click", () => {
      toast(b.dataset.service + " is not enabled for live transactions yet.");
    }));
  }
  if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
  window.addEventListener("load", () => {
    window.setTimeout(() => { splash.hidden = true; app.hidden = false; init(); }, 850);
  });
})();
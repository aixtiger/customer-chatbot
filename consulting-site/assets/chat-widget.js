/*
 * Embeddable chat widget. Add one tag to any page:
 *
 *   <script src="/assets/chat-widget.js" defer
 *     data-endpoint="/api/chat"
 *     data-title="Shiraz Advisory"
 *     data-subtitle="Ask about services and engagements"
 *     data-greeting="Hi! ..."
 *     data-color="#1f6feb"
 *     data-privacy="Short privacy note shown under the input"></script>
 *
 * Styles live in a shadow root so they never clash with the host page.
 * The conversation is kept in sessionStorage so it survives page reloads.
 */
(function () {
  const script = document.currentScript;
  const cfg = {
    endpoint: script.dataset.endpoint || "/api/chat",
    title: script.dataset.title || "Chat with us",
    subtitle: script.dataset.subtitle || "",
    greeting: script.dataset.greeting || "Hi! How can I help?",
    color: script.dataset.color || "#1f6feb",
    privacy: script.dataset.privacy || "",
    maxChars: Number(script.dataset.maxChars || 1000),
  };
  const STORE = "chatWidget:" + cfg.endpoint;

  // Transcript sent to the server: alternating user/assistant, starting with user.
  // The greeting is shown in the UI only.
  let state = { messages: [], open: false };
  try {
    state = Object.assign(state, JSON.parse(sessionStorage.getItem(STORE) || "{}"));
  } catch {}
  const save = () => {
    try { sessionStorage.setItem(STORE, JSON.stringify(state)); } catch {}
  };

  const host = document.createElement("div");
  host.id = "chat-widget";
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = `
<style>
  :host { all: initial; }
  * { box-sizing: border-box; font-family: "Inter", system-ui, -apple-system, "Segoe UI", sans-serif; }
  .launcher {
    position: fixed; right: 20px; bottom: 20px; z-index: 2147483000;
    width: 60px; height: 60px; border-radius: 50%; border: 0; cursor: pointer;
    background: ${cfg.color}; color: #fff; box-shadow: 0 8px 24px rgba(11,31,58,.25);
    display: grid; place-items: center; transition: transform .15s;
  }
  .launcher:hover { transform: scale(1.06); }
  .launcher svg { width: 28px; height: 28px; }
  .panel {
    position: fixed; right: 20px; bottom: 92px; z-index: 2147483000;
    width: 370px; max-width: calc(100vw - 24px); height: 560px; max-height: calc(100vh - 120px);
    background: #fff; border-radius: 16px; overflow: hidden;
    box-shadow: 0 16px 48px rgba(11,31,58,.28); display: none; flex-direction: column;
    border: 1px solid #e3e8ef;
  }
  .panel.open { display: flex; }
  .head { background: #0b1f3a; color: #fff; padding: 14px 16px; display: flex; align-items: center; gap: 10px; }
  .head .t { font-weight: 700; font-size: 15px; line-height: 1.2; }
  .head .s { font-size: 12px; opacity: .8; margin-top: 2px; }
  .head .x { margin-left: auto; background: none; border: 0; color: #fff; font-size: 22px; cursor: pointer; line-height: 1; padding: 4px 6px; }
  .dot { width: 9px; height: 9px; border-radius: 50%; background: #34d399; flex: none; }
  .log { flex: 1; overflow-y: auto; padding: 16px; background: #f5f7fb; display: flex; flex-direction: column; gap: 10px; }
  .msg { max-width: 85%; padding: 10px 13px; border-radius: 14px; font-size: 14px; line-height: 1.5; white-space: pre-wrap; word-wrap: break-word; }
  .bot { background: #fff; color: #1c2737; border: 1px solid #e3e8ef; border-bottom-left-radius: 4px; align-self: flex-start; }
  .me { background: ${cfg.color}; color: #fff; border-bottom-right-radius: 4px; align-self: flex-end; }
  .me a { color: #fff; }
  .bot a { color: ${cfg.color}; }
  .err { background: #fdecec; color: #8a1c1c; border: 1px solid #f5c2c2; align-self: center; font-size: 13px; }
  .typing { display: inline-flex; gap: 4px; }
  .typing i { width: 6px; height: 6px; border-radius: 50%; background: #9aa5b5; animation: b 1s infinite; }
  .typing i:nth-child(2) { animation-delay: .15s; } .typing i:nth-child(3) { animation-delay: .3s; }
  @keyframes b { 0%,80%,100% { opacity: .3; } 40% { opacity: 1; } }
  form { display: flex; gap: 8px; padding: 10px; border-top: 1px solid #e3e8ef; background: #fff; }
  textarea { flex: 1; resize: none; border: 1px solid #d5dce6; border-radius: 10px; padding: 9px 11px; font-size: 14px; height: 42px; max-height: 120px; outline: none; color: #1c2737; }
  textarea:focus { border-color: ${cfg.color}; }
  button.send { border: 0; border-radius: 10px; background: ${cfg.color}; color: #fff; padding: 0 14px; font-weight: 600; font-size: 14px; cursor: pointer; }
  button.send:disabled { opacity: .5; cursor: default; }
  .foot { font-size: 11px; color: #5b6678; padding: 0 12px 10px; background: #fff; }
  .foot button { background: none; border: 0; color: #5b6678; text-decoration: underline; cursor: pointer; font-size: 11px; padding: 0; }
  @media (max-width: 480px) {
    .panel { right: 0; bottom: 0; width: 100vw; max-width: 100vw; height: 100%; max-height: 100%; border-radius: 0; }
  }
</style>
<button class="launcher" aria-label="Open chat" aria-expanded="false">
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
</button>
<section class="panel" role="dialog" aria-label="${escapeAttr(cfg.title)} chat">
  <div class="head">
    <span class="dot" aria-hidden="true"></span>
    <div><div class="t"></div><div class="s"></div></div>
    <button class="x" aria-label="Close chat">&times;</button>
  </div>
  <div class="log" aria-live="polite"></div>
  <form>
    <textarea rows="1" placeholder="Type your message…" aria-label="Message"></textarea>
    <button class="send" type="submit">Send</button>
  </form>
  <div class="foot"><span class="p"></span> <button type="button" class="reset">New chat</button></div>
</section>`;

  const $ = (s) => root.querySelector(s);
  const launcher = $(".launcher"), panel = $(".panel"), log = $(".log");
  const form = $("form"), input = $("textarea"), send = $(".send");
  $(".t").textContent = cfg.title;
  $(".s").textContent = cfg.subtitle;
  $(".p").textContent = cfg.privacy;
  input.maxLength = cfg.maxChars;
  let busy = false;

  function escapeAttr(s) { return String(s).replace(/[&"<>]/g, (c) => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" })[c]); }

  // Render text safely, turning URLs and emails into links.
  function addBubble(text, cls) {
    const el = document.createElement("div");
    el.className = "msg " + cls;
    const re = /(https?:\/\/[^\s<]+[^\s<.,;:!?)"'])|([\w.+-]+@[\w-]+\.[\w.-]*\w)|\b((?:www\.)?[a-z0-9-]+\.(?:ca|com)\/[^\s<]*[^\s<.,;:!?)"'])/gi;
    let last = 0, m;
    while ((m = re.exec(text))) {
      el.append(text.slice(last, m.index));
      const a = document.createElement("a");
      const v = m[0];
      a.href = m[2] ? "mailto:" + v : m[3] ? "https://" + v : v;
      a.textContent = v;
      a.target = "_blank";
      a.rel = "noopener";
      el.append(a);
      last = m.index + v.length;
    }
    el.append(text.slice(last));
    log.append(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }

  function render() {
    log.textContent = "";
    addBubble(cfg.greeting, "bot");
    for (const m of state.messages) addBubble(m.content, m.role === "user" ? "me" : "bot");
  }

  function setOpen(open) {
    state.open = open;
    panel.classList.toggle("open", open);
    launcher.setAttribute("aria-expanded", String(open));
    launcher.setAttribute("aria-label", open ? "Close chat" : "Open chat");
    save();
    if (open) { log.scrollTop = log.scrollHeight; input.focus(); }
  }

  async function submit() {
    const text = input.value.trim();
    if (!text || busy) return;
    busy = true;
    send.disabled = true;
    input.value = "";
    state.messages.push({ role: "user", content: text });
    save();
    addBubble(text, "me");
    const typing = addBubble("", "bot");
    typing.innerHTML = '<span class="typing" aria-label="Assistant is typing"><i></i><i></i><i></i></span>';
    try {
      const res = await fetch(cfg.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: state.messages }),
      });
      const data = await res.json().catch(() => ({}));
      typing.remove();
      if (!res.ok || !data.reply) throw new Error(data.error || "Something went wrong. Please try again.");
      state.messages.push({ role: "assistant", content: data.reply });
      save();
      addBubble(data.reply, "bot");
    } catch (e) {
      typing.remove();
      // Drop the unanswered message so the transcript keeps alternating, and let the visitor retry.
      state.messages.pop();
      save();
      input.value = text;
      addBubble(e.message || "Network error. Please try again.", "err");
    } finally {
      busy = false;
      send.disabled = false;
      input.focus();
    }
  }

  launcher.addEventListener("click", () => setOpen(!state.open));
  $(".x").addEventListener("click", () => setOpen(false));
  $(".reset").addEventListener("click", () => { state.messages = []; save(); render(); input.focus(); });
  form.addEventListener("submit", (e) => { e.preventDefault(); submit(); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); }
  });
  root.addEventListener("keydown", (e) => { if (e.key === "Escape") setOpen(false); });

  render();
  document.body.append(host);
  if (state.open) setOpen(true);
})();

// Echo safety controls: block a DM contact or submit a user report.
(function () {
  if (typeof S === "undefined" || !S.db) return;
  const $ = id => document.getElementById(id);
  const header = document.querySelector(".echo-dm-header-actions");
  const feedback = $("dm-feedback");
  const input = $("dm-message-input");
  const send = $("dm-send");
  if (!header || !feedback) return;

  let userId = null;
  let peer = null;
  let blocked = false;

  const blockButton = document.createElement("button");
  blockButton.type = "button";
  blockButton.className = "echo-safety-button";
  blockButton.textContent = "Block";
  blockButton.disabled = true;
  blockButton.setAttribute("aria-label", "Block this user");

  const reportButton = document.createElement("button");
  reportButton.type = "button";
  reportButton.className = "echo-safety-button echo-safety-report";
  reportButton.textContent = "Report";
  reportButton.disabled = true;
  reportButton.setAttribute("aria-label", "Report this user");

  header.prepend(reportButton);
  header.prepend(blockButton);

  function note(message, error) {
    feedback.textContent = message;
    feedback.classList.toggle("error", !!error);
  }

  function applyBlockedState() {
    if (input) {
      input.disabled = !peer || blocked;
      input.placeholder = blocked ? "Unblock this user to resume messaging." : "Message privately…";
    }
    if (send) send.disabled = !peer || blocked;
    blockButton.textContent = blocked ? "Unblock" : "Block";
    blockButton.setAttribute("aria-label", blocked ? "Unblock this user" : "Block this user");
  }

  async function refreshBlockState() {
    if (!userId || !peer) {
      blocked = false;
      blockButton.disabled = true;
      reportButton.disabled = true;
      applyBlockedState();
      return;
    }
    blockButton.disabled = true;
    reportButton.disabled = false;
    const result = await S.db.from("user_blocks")
      .select("blocked_id")
      .eq("blocker_id", userId)
      .eq("blocked_id", peer.id)
      .maybeSingle();
    if (result.error) {
      note("Safety tools need the Supabase safety migration before they can be used.", true);
      blockButton.disabled = true;
      return;
    }
    blocked = !!result.data;
    blockButton.disabled = false;
    applyBlockedState();
  }

  window.addEventListener("echo:dm-peer", event => {
    peer = event.detail || null;
    refreshBlockState().catch(error => note(error.message || String(error), true));
  });

  window.addEventListener("echo:dm-block-state", event => {
    blocked = !!event.detail?.blocked;
    applyBlockedState();
  });

  blockButton.addEventListener("click", async () => {
    if (!userId || !peer) return;
    blockButton.disabled = true;
    try {
      if (blocked) {
        const result = await S.db.from("user_blocks").delete()
          .eq("blocker_id", userId).eq("blocked_id", peer.id);
        if (result.error) throw result.error;
        blocked = false;
        note("User unblocked. You can send a new friend request if needed.", false);
      } else {
        if (!window.confirm("Block @" + (peer.username || "this user") + "? They will no longer be able to exchange direct messages with you.")) return;
        const result = await S.db.from("user_blocks").insert({ blocker_id: userId, blocked_id: peer.id });
        if (result.error) throw result.error;
        blocked = true;
        const friendship = await S.db.from("friendships").delete()
          .or("and(requester_id.eq." + userId + ",addressee_id.eq." + peer.id + "),and(requester_id.eq." + peer.id + ",addressee_id.eq." + userId + ")");
        if (friendship.error) note("User blocked, but the old friend connection could not be removed: " + friendship.error.message, true);
        note("User blocked. Direct messaging is disabled.", false);
      }
      applyBlockedState();
      window.dispatchEvent(new CustomEvent("echo:dm-block-state", { detail: { blocked } }));
    } catch (error) {
      note(error.message || "The block action failed.", true);
    } finally {
      blockButton.disabled = false;
    }
  });

  reportButton.addEventListener("click", async () => {
    if (!userId || !peer) return;
    const category = window.prompt("Report category: harassment, spam, threats, impersonation, inappropriate_content, or other", "other");
    if (category === null) return;
    const normalized = category.trim().toLowerCase();
    const allowed = ["harassment", "spam", "threats", "impersonation", "inappropriate_content", "other"];
    if (!allowed.includes(normalized)) {
      note("Choose one of the listed report categories.", true);
      return;
    }
    const details = window.prompt("Briefly describe what happened. Do not include passwords or private information.", "") || "";
    reportButton.disabled = true;
    try {
      const result = await S.db.from("user_reports").insert({
        reporter_id: userId,
        reported_user_id: peer.id,
        category: normalized,
        details: details.slice(0, 2000)
      });
      if (result.error) throw result.error;
      note("Report submitted. Keep any relevant evidence. Reports are not yet connected to an admin review dashboard.", false);
    } catch (error) {
      note(error.message || "The report could not be submitted.", true);
    } finally {
      reportButton.disabled = false;
    }
  });

  S.db.auth.onAuthStateChange((_event, session) => {
    userId = session?.user?.id || null;
    if (!userId) {
      peer = null;
      blocked = false;
      refreshBlockState().catch(() => {});
    } else {
      refreshBlockState().catch(() => {});
    }
  });
  S.db.auth.getSession().then(({ data }) => {
    userId = data?.session?.user?.id || null;
    refreshBlockState().catch(() => {});
  });
})();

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
  let stateRequest = 0;
  let actionBusy = false;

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
      input.disabled = !peer || blocked || actionBusy;
      input.placeholder = blocked
        ? "Unblock this user to resume messaging."
        : "Message privately…";
    }
    if (send) send.disabled = !peer || blocked || actionBusy;
    blockButton.textContent = blocked ? "Unblock" : "Block";
    blockButton.setAttribute("aria-label", blocked ? "Unblock this user" : "Block this user");
    blockButton.disabled = !userId || !peer || actionBusy;
    reportButton.disabled = !userId || !peer || actionBusy;
  }

  async function refreshBlockState() {
    const request = ++stateRequest;
    const viewerId = userId;
    const targetId = peer?.id || null;
    if (!viewerId || !targetId) {
      blocked = false;
      applyBlockedState();
      return;
    }

    blockButton.disabled = true;
    reportButton.disabled = true;
    try {
      const result = await S.db.from("user_blocks")
        .select("blocked_id")
        .eq("blocker_id", viewerId)
        .eq("blocked_id", targetId)
        .maybeSingle();
      if (result.error) throw result.error;
      // Ignore stale responses if the user or DM changed while the query ran.
      if (request !== stateRequest || viewerId !== userId || targetId !== peer?.id) return;
      blocked = !!result.data;
      applyBlockedState();
    } catch (error) {
      if (request !== stateRequest || viewerId !== userId || targetId !== peer?.id) return;
      blocked = false;
      applyBlockedState();
      note("Safety tools need the Supabase safety migration before they can be used. " +
        (error.message || ""), true);
    }
  }

  window.addEventListener("echo:dm-peer", event => {
    peer = event.detail || null;
    blocked = false;
    refreshBlockState();
  });

  window.addEventListener("echo:dm-block-state", event => {
    blocked = !!event.detail?.blocked;
    applyBlockedState();
  });

  blockButton.addEventListener("click", async () => {
    if (!userId || !peer || actionBusy) return;
    const viewerId = userId;
    const target = { id: peer.id, username: peer.username || "this user" };
    const wasBlocked = blocked;
    if (!wasBlocked &&
        !window.confirm("Block @" + target.username +
          "? They will no longer be able to exchange direct messages with you.")) return;

    actionBusy = true;
    applyBlockedState();
    try {
      if (wasBlocked) {
        const result = await S.db.from("user_blocks").delete()
          .eq("blocker_id", viewerId).eq("blocked_id", target.id);
        if (result.error) throw result.error;
      } else {
        const result = await S.db.from("user_blocks").insert({
          blocker_id: viewerId,
          blocked_id: target.id
        });
        if (result.error) throw result.error;

        // The block itself is the security boundary. Removing the friendship is
        // cleanup; report a cleanup failure honestly without undoing the block.
        const friendship = await S.db.from("friendships").delete()
          .or("and(requester_id.eq." + viewerId + ",addressee_id.eq." + target.id +
            "),and(requester_id.eq." + target.id + ",addressee_id.eq." + viewerId + ")");
        if (friendship.error) {
          note("User blocked. The friend connection could not be removed: " +
            friendship.error.message, true);
        }
      }

      if (viewerId !== userId || target.id !== peer?.id) return;
      blocked = !wasBlocked;
      applyBlockedState();
      if (wasBlocked) {
        note("User unblocked. You can send a new friend request if needed.");
      } else if (!feedback.classList.contains("error")) {
        note("User blocked. Direct messaging is disabled.");
      }
      window.dispatchEvent(new CustomEvent("echo:dm-block-state", {
        detail: { blocked }
      }));
    } catch (error) {
      if (viewerId === userId && target.id === peer?.id) {
        note(error.message || "The block action failed.", true);
      }
    } finally {
      actionBusy = false;
      applyBlockedState();
    }
  });

  reportButton.addEventListener("click", async () => {
    if (!userId || !peer || actionBusy) return;
    const viewerId = userId;
    const targetId = peer.id;
    const category = window.prompt(
      "Report category: harassment, spam, threats, impersonation, inappropriate_content, or other",
      "other"
    );
    if (category === null) return;
    const normalized = category.trim().toLowerCase();
    const allowed = [
      "harassment", "spam", "threats", "impersonation",
      "inappropriate_content", "other"
    ];
    if (!allowed.includes(normalized)) {
      note("Choose one of the listed report categories.", true);
      return;
    }
    const details = window.prompt(
      "Briefly describe what happened. Do not include passwords or private information.",
      ""
    );
    if (details === null) return;

    actionBusy = true;
    applyBlockedState();
    try {
      const result = await S.db.from("user_reports").insert({
        reporter_id: viewerId,
        reported_user_id: targetId,
        category: normalized,
        details: details.slice(0, 2000)
      });
      if (result.error) throw result.error;
      if (viewerId === userId && targetId === peer?.id) {
        note("Report submitted. Keep any relevant evidence. Reports are not yet connected to an admin review dashboard.");
      }
    } catch (error) {
      if (viewerId === userId && targetId === peer?.id) {
        note(error.message || "The report could not be submitted.", true);
      }
    } finally {
      actionBusy = false;
      applyBlockedState();
    }
  });

  S.db.auth.onAuthStateChange((_event, session) => {
    userId = session?.user?.id || null;
    stateRequest++;
    if (!userId) {
      peer = null;
      blocked = false;
    }
    refreshBlockState();
  });

  S.db.auth.getSession().then(({ data, error }) => {
    if (error) {
      note(error.message || "Could not load your session.", true);
      return;
    }
    userId = data?.session?.user?.id || null;
    refreshBlockState();
  }).catch(error => note(error.message || String(error), true));
})();
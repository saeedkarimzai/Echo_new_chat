// Echo private direct messages for accepted friends.
(function () {
  if (typeof S === "undefined" || !S.db) return;

  const $ = id => document.getElementById(id);
  const el = {
    modal: $("dm-modal"),
    openButton: $("open-dms"),
    openForm: $("dm-open-form"),
    username: $("dm-username"),
    openChat: $("dm-open-button"),
    feedback: $("dm-feedback"),
    friends: $("dm-friends-list"),
    title: $("dm-active-title"),
    peerAvatar: $("dm-peer-avatar"),
    messages: $("dm-messages"),
    messageForm: $("dm-message-form"),
    input: $("dm-message-input"),
    send: $("dm-send")
  };

  if (!el.modal || !el.openForm || !el.messageForm || !el.messages || !el.input || !el.send) {
    console.error("Echo DMs could not start: required DM elements are missing.");
    return;
  }

  let userId = null;
  let peerId = null;
  let peerName = "";
  let subscription = null;
  let chatVersion = 0;
  let sending = false;

  function note(message, isError = false) {
    if (!el.feedback) return;
    el.feedback.textContent = message || "";
    el.feedback.classList.toggle("error", isError);
    el.feedback.setAttribute("role", isError ? "alert" : "status");
  }

  function initials(name) {
    return String(name || "?").trim().charAt(0).toUpperCase() || "?";
  }

  function paintPeerAvatar(profile) {
    if (!el.peerAvatar) return;
    el.peerAvatar.replaceChildren();
    if (profile?.avatar_url) {
      const image = document.createElement("img");
      image.src = profile.avatar_url;
      image.alt = "";
      image.loading = "lazy";
      image.onerror = () => {
        el.peerAvatar.replaceChildren();
        el.peerAvatar.textContent = initials(peerName);
      };
      el.peerAvatar.append(image);
    } else {
      el.peerAvatar.textContent = initials(peerName);
    }
  }

  function stopSubscription() {
    if (subscription) S.db.removeChannel(subscription);
    subscription = null;
  }

  function resetChat(message = "No direct message selected") {
    chatVersion++;
    stopSubscription();
    if (window.yapperDmTypingLeave) window.yapperDmTypingLeave();
    peerId = null;
    peerName = "";
    if (el.title) el.title.textContent = message;
    if (el.peerAvatar) el.peerAvatar.textContent = "?";
    el.messages.replaceChildren();
    el.input.value = "";
    el.input.disabled = true;
    el.send.disabled = true;
  }

  async function renderMessages(rows, version, append = false) {
    if (version !== chatVersion || !peerId) return;
    const list = Array.isArray(rows) ? rows : [];
    const ids = [...new Set(list.flatMap(message => [message.sender_id, message.recipient_id]).filter(Boolean))];
    const profiles = {};

    if (ids.length) {
      const result = await S.db.from("profiles")
        .select("id,username,avatar_url")
        .in("id", ids);
      if (result.error) throw result.error;
      (result.data || []).forEach(profile => { profiles[profile.id] = profile; });
    }
    if (version !== chatVersion || !peerId) return;
    if (!append) el.messages.replaceChildren();

    for (const message of list) {
      if (!message?.id || el.messages.querySelector('[data-id="' + CSS.escape(String(message.id)) + '"]')) continue;

      const profile = profiles[message.sender_id] || {};
      const name = profile.username || (message.sender_id === userId ? (S.profile?.username || "You") : "Friend");
      const row = document.createElement("article");
      row.className = "social-message dm-message-row";
      row.dataset.id = message.id;
      row.dataset.userId = message.sender_id || "";

      const avatar = document.createElement("div");
      avatar.className = "dm-message-avatar";
      if (profile.avatar_url) {
        const image = document.createElement("img");
        image.src = profile.avatar_url;
        image.alt = "";
        image.loading = "lazy";
        image.onerror = () => { avatar.replaceChildren(); avatar.textContent = initials(name); };
        avatar.append(image);
      } else {
        avatar.textContent = initials(name);
      }

      const main = document.createElement("div");
      main.className = "dm-message-main";
      const meta = document.createElement("div");
      meta.className = "social-message-meta";
      const author = document.createElement("b");
      author.textContent = name;
      const time = document.createElement("time");
      const date = new Date(message.created_at);
      time.textContent = Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
      const body = document.createElement("div");
      body.className = "dm-message-content";
      if (typeof window.yapperRenderContent === "function") {
        window.yapperRenderContent(body, message.content, "dm");
      } else {
        body.textContent = message.content || "";
      }

      meta.append(author, time);
      main.append(meta, body);
      row.append(avatar, main);
      el.messages.append(row);
    }

    if (version === chatVersion) el.messages.scrollTop = el.messages.scrollHeight;
  }

  async function sendMessage(content) {
    if (!userId || !peerId) throw new Error("Open a private chat first.");
    const result = await S.db.from("direct_messages")
      .insert({ sender_id: userId, recipient_id: peerId, content })
      .select("id,sender_id,recipient_id,content,created_at")
      .single();
    if (result.error) throw result.error;
    await renderMessages([result.data], chatVersion, true);
  }

  window.yapperDmSendGif = async function (url) {
    if (typeof url !== "string" || !/^https:\/\//i.test(url)) throw new Error("That GIF link is not valid.");
    await sendMessage("[[GIF:" + url + "]]");
  };

  async function openChat(event) {
    if (event?.preventDefault) event.preventDefault();
    if (!userId) {
      note("Sign in first to use direct messages.", true);
      return;
    }

    const username = String(el.username.value || "").trim();
    if (!/^[a-z0-9_]{2,24}$/i.test(username)) {
      note("Enter a valid Echo username (2–24 letters, numbers, or underscores).", true);
      el.username.focus();
      return;
    }

    el.openChat.disabled = true;
    note("Finding friend…");
    try {
      const lookup = await S.db.from("profiles")
        .select("id,username,avatar_url")
        .ilike("username", username)
        .limit(1)
        .maybeSingle();
      if (lookup.error) throw lookup.error;
      if (!lookup.data) throw new Error("No Echo user has that username.");
      if (lookup.data.id === userId) throw new Error("You can't DM yourself.");

      const friendship = await S.db.from("friendships")
        .select("id")
        .eq("status", "accepted")
        .or(
          "and(requester_id.eq." + userId + ",addressee_id.eq." + lookup.data.id + ")," +
          "and(requester_id.eq." + lookup.data.id + ",addressee_id.eq." + userId + ")"
        )
        .limit(1)
        .maybeSingle();
      if (friendship.error) throw friendship.error;
      if (!friendship.data) throw new Error("You can only message accepted friends. Add them as a friend first.");

      chatVersion++;
      const version = chatVersion;
      stopSubscription();
      if (window.yapperDmTypingLeave) window.yapperDmTypingLeave();
      peerId = lookup.data.id;
      peerName = lookup.data.username || username;
      el.title.textContent = "@" + peerName;
      paintPeerAvatar(lookup.data);
      el.input.disabled = false;
      el.send.disabled = false;
      el.input.placeholder = "Message @" + peerName + "…";
      el.input.focus();
      note("Loading conversation…");

      const filter =
        "and(sender_id.eq." + userId + ",recipient_id.eq." + peerId + ")," +
        "and(sender_id.eq." + peerId + ",recipient_id.eq." + userId + ")";
      const history = await S.db.from("direct_messages")
        .select("id,sender_id,recipient_id,content,created_at")
        .or(filter)
        .order("created_at", { ascending: true })
        .limit(100);
      if (history.error) throw history.error;
      if (version !== chatVersion) return;
      await renderMessages(history.data || [], version);

      const accept = payload => {
        const message = payload?.new;
        if (!message || version !== chatVersion || !peerId) return;
        if (message.sender_id !== peerId && message.recipient_id !== peerId) return;
        renderMessages([message], version, true).catch(error => note(error.message || String(error), true));
        if (message.sender_id === peerId && typeof window.yapperNotifyIncoming === "function") {
          window.yapperNotifyIncoming(message, { direct: true, senderName: peerName });
        }
      };

      subscription = S.db.channel("echo-dm-" + userId + "-" + peerId + "-" + version)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "direct_messages", filter: "sender_id=eq." + userId }, accept)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "direct_messages", filter: "recipient_id=eq." + userId }, accept)
        .subscribe(status => {
          if (version !== chatVersion) return;
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            note("Chat loaded, but live updates are unavailable. Try reopening the conversation.", true);
          } else if (status === "SUBSCRIBED") {
            note("Private chat with @" + peerName);
          }
        });

      if (window.yapperDmTypingJoin) window.yapperDmTypingJoin(peerId, peerName);
    } catch (error) {
      note(error?.message || String(error), true);
    } finally {
      el.openChat.disabled = false;
    }
  }

  async function loadDmFriends() {
    if (!el.friends) return;
    if (!userId) { el.friends.textContent = "Sign in to see your friends."; return; }
    el.friends.textContent = "Loading friends…";
    try {
      const { data: rows, error } = await S.db.from("friendships")
        .select("requester_id,addressee_id").eq("status", "accepted")
        .or("requester_id.eq." + userId + ",addressee_id.eq." + userId);
      if (error) throw error;
      const ids = [...new Set((rows || []).map(row => row.requester_id === userId ? row.addressee_id : row.requester_id).filter(Boolean))];
      if (!ids.length) { el.friends.textContent = "No friends yet. Add someone as a friend to start chatting."; return; }
      const result = await S.db.from("profiles").select("id,username,avatar_url").in("id", ids).order("username");
      if (result.error) throw result.error;
      el.friends.replaceChildren();
      (result.data || []).forEach(profile => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "friend-row dm-contact-row";
        const avatar = document.createElement("span");
        avatar.className = "avatar";
        if (profile.avatar_url) {
          const image = document.createElement("img");
          image.src = profile.avatar_url; image.alt = ""; avatar.append(image);
        } else avatar.textContent = initials(profile.username);
        const name = document.createElement("span");
        name.className = "friend-name"; name.textContent = "@" + (profile.username || "friend");
        const action = document.createElement("span");
        action.className = "friend-action"; action.textContent = "Message →";
        button.append(avatar, name, action);
        button.addEventListener("click", () => {
          el.username.value = profile.username || "";
          el.openForm.requestSubmit();
        });
        el.friends.append(button);
      });
      if (!el.friends.children.length) el.friends.textContent = "No friend profiles found.";
    } catch (error) {
      el.friends.textContent = "Couldn't load friends: " + (error?.message || String(error));
    }
  }

  if (el.openButton) {
    el.openButton.addEventListener("click", () => {
      $("rail-apps-menu")?.classList.add("hidden");
      $("apps-nav")?.setAttribute("aria-expanded", "false");
      if (!userId) { note("Sign in first to use direct messages.", true); return; }
      if (!el.modal.open) el.modal.showModal();
      loadDmFriends();
    });
  }

  el.openForm.addEventListener("submit", openChat);

  el.messageForm.addEventListener("submit", async event => {
    event.preventDefault();
    const content = String(el.input.value || "").trim();
    if (!content || !peerId || !userId || sending) return;

    sending = true;
    el.send.disabled = true;
    try {
      await sendMessage(content);
      el.input.value = "";
    } catch (error) {
      note(error?.message || String(error), true);
    } finally {
      sending = false;
      el.send.disabled = !peerId;
      if (peerId) el.input.focus();
    }
  });

  function setUser(id) {
    const nextId = id || null;
    if (nextId === userId) return;
    userId = nextId;
    resetChat(nextId ? "Choose a friend to start chatting" : "Sign in to use direct messages");
    if (!nextId) note("Sign in to start a private conversation.");
    else { note(""); loadDmFriends(); }
  }

  S.db.auth.onAuthStateChange((_event, session) => {
    setUser(session?.user?.id || null);
  });
  S.db.auth.getSession().then(({ data, error }) => {
    if (error) note(error.message, true);
    setUser(data?.session?.user?.id || null);
  }).catch(error => note(error?.message || String(error), true));

  window.addEventListener("beforeunload", stopSubscription);
})();

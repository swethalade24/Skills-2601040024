(function () {
  "use strict";

  const cfg = window.SKILLSWAP_CONFIG || {};
  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) {
    alert("Missing Supabase configuration in config.js.");
    return;
  }

  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

  const STORAGE_MEMBER_KEY = "skillswap_active_member";
  const STORAGE_TAB_KEY = "skillswap_active_tab";

  const state = {
    members: [],
    offers: [],
    slots: [],
    bookings: [],
    ledger: [],
    serverNowMs: Date.now(),
    activeMemberId: Number(localStorage.getItem(STORAGE_MEMBER_KEY)) || 1,
    activeTab: localStorage.getItem(STORAGE_TAB_KEY) || "marketplace",
    busy: false
  };

  // DOM References
  const el = {
    memberSelect: document.getElementById("memberSelect"),
    headerBalanceValue: document.getElementById("headerBalanceValue"),
    resetDemoBtn: document.getElementById("resetDemoBtn"),
    navTabs: Array.from(document.querySelectorAll(".nav-tab")),
    views: Array.from(document.querySelectorAll(".view")),
    statusBanner: document.getElementById("statusBanner"),
    statusMessage: document.getElementById("statusMessage"),
    dismissStatusBtn: document.getElementById("dismissStatusBtn"),

    // Marketplace
    offerCountChip: document.getElementById("offerCountChip"),
    searchInput: document.getElementById("searchInput"),
    categoryFilter: document.getElementById("categoryFilter"),
    levelFilter: document.getElementById("levelFilter"),
    sortSelect: document.getElementById("sortSelect"),
    marketplaceGrid: document.getElementById("marketplaceGrid"),

    // Wallet
    walletNetValue: document.getElementById("walletNetValue"),
    walletBalanceValue: document.getElementById("walletBalanceValue"),
    ledgerCountChip: document.getElementById("ledgerCountChip"),
    walletLedgerContainer: document.getElementById("walletLedgerContainer"),

    // My Sessions
    sessionsCountChip: document.getElementById("sessionsCountChip"),
    mySessionsContainer: document.getElementById("mySessionsContainer"),

    // Mentor Desk
    createOfferForm: document.getElementById("createOfferForm"),
    offerTitle: document.getElementById("offerTitle"),
    offerCategory: document.getElementById("offerCategory"),
    offerLevel: document.getElementById("offerLevel"),
    offerDuration: document.getElementById("offerDuration"),
    offerCost: document.getElementById("offerCost"),
    slotInputsContainer: document.getElementById("slotInputsContainer"),
    addSlotInputBtn: document.getElementById("addSlotInputBtn"),
    mentorBookingsCountChip: document.getElementById("mentorBookingsCountChip"),
    mentorBookingsContainer: document.getElementById("mentorBookingsContainer"),
    mentorOffersCountChip: document.getElementById("mentorOffersCountChip"),
    mentorOffersContainer: document.getElementById("mentorOffersContainer")
  };

  // Helpers
  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showStatus(type, message) {
    el.statusBanner.className = `status-banner ${type}`;
    el.statusMessage.textContent = message;
    el.statusBanner.classList.remove("hidden");
  }

  function hideStatus() {
    el.statusBanner.classList.add("hidden");
  }

  function formatDateTime(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit"
    });
  }

  function formatRelativeFromServer(iso) {
    const diffMs = new Date(iso).getTime() - state.serverNowMs;
    const absMin = Math.round(Math.abs(diffMs) / 60000);
    if (absMin < 60) {
      return diffMs >= 0 ? `In ${absMin}m` : `${absMin}m ago`;
    }
    const hrs = Math.floor(absMin / 60);
    const mins = absMin % 60;
    if (hrs < 24) {
      const label = mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
      return diffMs >= 0 ? `In ${label}` : `${label} ago`;
    }
    const days = Math.round(hrs / 24);
    return diffMs >= 0 ? `In ${days}d` : `${days}d ago`;
  }

  function toDatetimeLocalValue(date) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  function getMemberBalance(memberId) {
    const net = state.ledger
      .filter((entry) => entry.member_id === memberId)
      .reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
    return 10 + net;
  }

  function getMemberName(memberId) {
    const m = state.members.find((item) => item.id === memberId);
    return m ? m.name : `Member #${memberId}`;
  }

  function getOfferRatingStats(offerId) {
    const rated = state.bookings.filter(
      (b) => b.offer_id === offerId && b.rating !== null && b.rating !== undefined
    );
    if (rated.length === 0) {
      return { avg: null, count: 0 };
    }
    const total = rated.reduce((sum, b) => sum + Number(b.rating), 0);
    return { avg: total / rated.length, count: rated.length };
  }

  function formatRatingBadge(stats) {
    if (stats.avg === null) return "No ratings yet";
    return `${stats.avg.toFixed(1)} ★ (${stats.count})`;
  }

  // Data loading
  async function loadAllData() {
    const [
      membersRes,
      offersRes,
      slotsRes,
      bookingsRes,
      ledgerRes,
      nowRes
    ] = await Promise.all([
      sb.from("members").select("*").order("id", { ascending: true }),
      sb.from("offers").select("*").order("id", { ascending: true }),
      sb.from("slots").select("*").order("starts_at", { ascending: true }),
      sb.from("bookings").select("*").order("created_at", { ascending: false }),
      sb.from("ledger").select("*").order("created_at", { ascending: false }).order("id", { ascending: false }),
      sb.rpc("get_server_now")
    ]);

    const firstError =
      membersRes.error ||
      offersRes.error ||
      slotsRes.error ||
      bookingsRes.error ||
      ledgerRes.error ||
      nowRes.error;

    if (firstError) {
      throw new Error(firstError.message || "Failed to load data from Supabase.");
    }

    state.members = membersRes.data || [];
    state.offers = offersRes.data || [];
    state.slots = slotsRes.data || [];
    state.bookings = bookingsRes.data || [];
    state.ledger = ledgerRes.data || [];
    state.serverNowMs = nowRes.data ? new Date(nowRes.data).getTime() : Date.now();

    if (!state.members.some((m) => m.id === state.activeMemberId) && state.members.length > 0) {
      state.activeMemberId = state.members[0].id;
      localStorage.setItem(STORAGE_MEMBER_KEY, String(state.activeMemberId));
    }

    renderAll();
  }

  // Rendering
  function renderHeader() {
    el.memberSelect.innerHTML = state.members
      .map((m) => {
        const bal = getMemberBalance(m.id);
        return `<option value="${m.id}">${escapeHtml(m.name)} (${bal} cr)</option>`;
      })
      .join("");
    el.memberSelect.value = String(state.activeMemberId);
    el.headerBalanceValue.textContent = String(getMemberBalance(state.activeMemberId));
  }

  function populateCategoryFilter() {
    const previous = el.categoryFilter.value || "all";
    const categories = Array.from(new Set(state.offers.map((o) => o.category))).sort();
    el.categoryFilter.innerHTML =
      `<option value="all">All Categories</option>` +
      categories.map((cat) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`).join("");
    if (previous === "all" || categories.includes(previous)) {
      el.categoryFilter.value = previous;
    } else {
      el.categoryFilter.value = "all";
    }
  }

  function renderMarketplace() {
    populateCategoryFilter();

    const search = el.searchInput.value.trim().toLowerCase();
    const category = el.categoryFilter.value;
    const level = el.levelFilter.value;
    const sortBy = el.sortSelect.value;

    const enriched = state.offers.map((offer) => {
      const mentorName = getMemberName(offer.mentor_id);
      const ratingStats = getOfferRatingStats(offer.id);
      const offerSlots = state.slots
        .filter((s) => s.offer_id === offer.id)
        .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at));
      const openFutureSlots = offerSlots.filter(
        (s) => !s.is_booked && new Date(s.starts_at).getTime() > state.serverNowMs
      );
      return {
        ...offer,
        mentorName,
        ratingStats,
        offerSlots,
        openFutureSlots,
        isFullyBooked: openFutureSlots.length === 0
      };
    });

    const filtered = enriched.filter((offer) => {
      if (search) {
        const matchesSearch =
          offer.title.toLowerCase().includes(search) ||
          offer.mentorName.toLowerCase().includes(search);
        if (!matchesSearch) return false;
      }
      if (category !== "all" && offer.category !== category) return false;
      if (level !== "all" && offer.level !== level) return false;
      return true;
    });

    filtered.sort((a, b) => {
      if (sortBy === "cost-asc") {
        return a.cost - b.cost || a.id - b.id;
      }
      if (sortBy === "cost-desc") {
        return b.cost - a.cost || a.id - b.id;
      }
      if (sortBy === "rating-desc") {
        const ra = a.ratingStats.avg === null ? -1 : a.ratingStats.avg;
        const rb = b.ratingStats.avg === null ? -1 : b.ratingStats.avg;
        return rb - ra || b.ratingStats.count - a.ratingStats.count || a.cost - b.cost;
      }
      return a.id - b.id;
    });

    el.offerCountChip.textContent = `${filtered.length} offer${filtered.length === 1 ? "" : "s"}`;

    if (filtered.length === 0) {
      el.marketplaceGrid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <p>No skill offers match your current search and filters.</p>
          <button type="button" id="clearFiltersBtn" class="btn btn-secondary btn-sm">Clear Filters</button>
        </div>
      `;
      const clearBtn = document.getElementById("clearFiltersBtn");
      if (clearBtn) {
        clearBtn.addEventListener("click", () => {
          el.searchInput.value = "";
          el.categoryFilter.value = "all";
          el.levelFilter.value = "all";
          renderMarketplace();
        });
      }
      return;
    }

    el.marketplaceGrid.innerHTML = filtered
      .map((offer) => {
        const isOwn = offer.mentor_id === state.activeMemberId;
        const statusBadge = offer.isFullyBooked
          ? `<span class="badge badge-full">Fully Booked</span>`
          : `<span class="badge badge-open">${offer.openFutureSlots.length} Open Slot${offer.openFutureSlots.length === 1 ? "" : "s"}</span>`;

        const slotRowsHtml =
          offer.offerSlots.length === 0
            ? `<div class="empty-state"><p>No slots scheduled.</p></div>`
            : offer.offerSlots
                .map((slot) => {
                  const isPast = new Date(slot.starts_at).getTime() <= state.serverNowMs;
                  let tagText = "Open";
                  let tagClass = "slot-tag-open";
                  let rowClass = "slot-row";

                  if (isPast) {
                    tagText = slot.is_booked ? "Past · Taken" : "Past";
                    tagClass = "slot-tag-past";
                    rowClass = "slot-row slot-muted";
                  } else if (slot.is_booked) {
                    tagText = "Taken";
                    tagClass = "slot-tag-taken";
                    rowClass = "slot-row slot-muted";
                  }

                  const btnLabel = isOwn
                    ? "Book (Own)"
                    : offer.isFullyBooked
                      ? "Book"
                      : "Book";

                  return `
                    <div class="${rowClass}">
                      <div class="slot-info">
                        <span class="slot-time">${escapeHtml(formatDateTime(slot.starts_at))}</span>
                        <span class="slot-tag ${tagClass}">${escapeHtml(formatRelativeFromServer(slot.starts_at))} · ${tagText}</span>
                      </div>
                      <button
                        type="button"
                        class="btn btn-sm ${!isPast && !slot.is_booked && !isOwn ? "btn-primary" : "btn-secondary"} book-slot-btn"
                        data-slot-id="${slot.id}"
                      >${btnLabel}</button>
                    </div>
                  `;
                })
                .join("");

        return `
          <article class="card offer-card">
            <div class="offer-top">
              <div class="offer-badges">
                <div class="badge-group">
                  <span class="badge badge-category">${escapeHtml(offer.category)}</span>
                  <span class="badge badge-level">${escapeHtml(offer.level)}</span>
                  ${isOwn ? `<span class="badge badge-warning">Your Offer</span>` : ""}
                </div>
                ${statusBadge}
              </div>

              <div>
                <h3 class="offer-title">${escapeHtml(offer.title)}</h3>
                <p class="offer-mentor">Mentor: <strong>${escapeHtml(offer.mentorName)}</strong></p>
              </div>

              <div class="offer-meta-grid">
                <div class="meta-item">
                  <span>Duration</span>
                  <strong>${offer.duration} min</strong>
                </div>
                <div class="meta-item">
                  <span>Cost</span>
                  <strong>${offer.cost} credit${offer.cost === 1 ? "" : "s"}</strong>
                </div>
                <div class="meta-item">
                  <span>Rating</span>
                  <strong>${escapeHtml(formatRatingBadge(offer.ratingStats))}</strong>
                </div>
              </div>
            </div>

            <div class="slots-section">
              <p class="slots-heading">Time Slots (Open / Taken / Past)</p>
              <div class="slot-list">${slotRowsHtml}</div>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function renderWallet() {
    const memberLedger = state.ledger.filter((entry) => entry.member_id === state.activeMemberId);
    const net = memberLedger.reduce((sum, entry) => sum + Number(entry.amount || 0), 0);
    const balance = 10 + net;

    el.walletNetValue.textContent = net > 0 ? `+${net}` : String(net);
    el.walletBalanceValue.textContent = String(balance);
    el.ledgerCountChip.textContent = `${memberLedger.length} entr${memberLedger.length === 1 ? "y" : "ies"}`;

    if (memberLedger.length === 0) {
      el.walletLedgerContainer.innerHTML = `
        <div class="empty-state">
          <p>No ledger transactions yet for ${escapeHtml(getMemberName(state.activeMemberId))}.</p>
          <p>You start with 10 credits. Book a session or complete a mentored session to record activity.</p>
        </div>
      `;
      return;
    }

    const rowsHtml = memberLedger
      .map((entry) => {
        const amt = Number(entry.amount);
        const amtClass = amt > 0 ? "amount-pos" : amt < 0 ? "amount-neg" : "amount-zero";
        const amtText = amt > 0 ? `+${amt}` : String(amt);
        return `
          <tr>
            <td>${escapeHtml(formatDateTime(entry.created_at))}</td>
            <td><span class="badge badge-level">${escapeHtml(entry.type)}</span></td>
            <td class="${amtClass}">${amtText}</td>
            <td class="mono">${escapeHtml(entry.booking_id || "—")}</td>
            <td>${escapeHtml(entry.skill_title)}</td>
          </tr>
        `;
      })
      .join("");

    el.walletLedgerContainer.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Type</th>
              <th>Amount</th>
              <th>Booking ID</th>
              <th>Skill</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
  }

  function renderMySessions() {
    const slotMap = new Map(state.slots.map((s) => [s.id, s]));
    const offerMap = new Map(state.offers.map((o) => [o.id, o]));

    const myBookings = state.bookings
      .filter((b) => b.learner_id === state.activeMemberId)
      .sort((a, b) => {
        const sa = slotMap.get(a.slot_id);
        const sbSlot = slotMap.get(b.slot_id);
        return new Date(sbSlot?.starts_at || 0) - new Date(sa?.starts_at || 0);
      });

    el.sessionsCountChip.textContent = `${myBookings.length} booking${myBookings.length === 1 ? "" : "s"}`;

    if (myBookings.length === 0) {
      el.mySessionsContainer.innerHTML = `
        <div class="empty-state">
          <p>No sessions booked yet for ${escapeHtml(getMemberName(state.activeMemberId))}.</p>
          <p>Visit the Marketplace to book an open slot.</p>
        </div>
      `;
      return;
    }

    const rowsHtml = myBookings
      .map((booking) => {
        const offer = offerMap.get(booking.offer_id);
        const slot = slotMap.get(booking.slot_id);
        const mentorName = offer ? getMemberName(offer.mentor_id) : "—";
        const statusClass =
          booking.status === "Booked"
            ? "badge-booked"
            : booking.status === "Completed"
              ? "badge-completed"
              : "badge-cancelled";

        const ratedNote =
          booking.rating !== null && booking.rating !== undefined
            ? `<span class="badge badge-warning">Rated ${booking.rating}/5 ★</span>`
            : "";

        return `
          <tr>
            <td class="mono">${escapeHtml(booking.id)}</td>
            <td><strong>${escapeHtml(offer ? offer.title : "—")}</strong></td>
            <td>${escapeHtml(mentorName)}</td>
            <td>
              <div>${escapeHtml(formatDateTime(slot?.starts_at))}</div>
              <small style="color: var(--text-muted);">${offer ? offer.duration : "—"} min · ${escapeHtml(formatRelativeFromServer(slot?.starts_at))}</small>
            </td>
            <td>${booking.cost} cr</td>
            <td><span class="badge ${statusClass}">${escapeHtml(booking.status)}</span></td>
            <td>
              <div class="action-cell">
                <button
                  type="button"
                  class="btn btn-sm btn-danger-outline cancel-booking-btn"
                  data-booking-id="${escapeHtml(booking.id)}"
                >Cancel</button>
                <div class="rate-group">
                  <select class="rate-select" id="rate-select-${escapeHtml(booking.id)}" aria-label="Rating for ${escapeHtml(booking.id)}">
                    <option value="5" selected>5 ★</option>
                    <option value="4">4 ★</option>
                    <option value="3">3 ★</option>
                    <option value="2">2 ★</option>
                    <option value="1">1 ★</option>
                  </select>
                  <button
                    type="button"
                    class="btn btn-sm btn-secondary rate-booking-btn"
                    data-booking-id="${escapeHtml(booking.id)}"
                  >Rate</button>
                </div>
                ${ratedNote}
              </div>
            </td>
          </tr>
        `;
      })
      .join("");

    el.mySessionsContainer.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Booking ID</th>
              <th>Skill</th>
              <th>Mentor</th>
              <th>Time</th>
              <th>Credits</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
  }

  function renderMentorDesk() {
    const slotMap = new Map(state.slots.map((s) => [s.id, s]));
    const ownOffers = state.offers
      .filter((o) => o.mentor_id === state.activeMemberId)
      .sort((a, b) => a.id - b.id);
    const ownOfferMap = new Map(ownOffers.map((o) => [o.id, o]));

    const mentorBookings = state.bookings
      .filter((b) => ownOfferMap.has(b.offer_id))
      .sort((a, b) => {
        const sa = slotMap.get(a.slot_id);
        const sbSlot = slotMap.get(b.slot_id);
        return new Date(sa?.starts_at || 0) - new Date(sbSlot?.starts_at || 0);
      });

    el.mentorBookingsCountChip.textContent = `${mentorBookings.length} booking${mentorBookings.length === 1 ? "" : "s"}`;
    el.mentorOffersCountChip.textContent = `${ownOffers.length} offer${ownOffers.length === 1 ? "" : "s"}`;

    if (mentorBookings.length === 0) {
      el.mentorBookingsContainer.innerHTML = `
        <div class="empty-state">
          <p>No bookings on ${escapeHtml(getMemberName(state.activeMemberId))}'s offers yet.</p>
          <p>Once peers book your slots, they will appear here sorted by start time.</p>
        </div>
      `;
    } else {
      const rowsHtml = mentorBookings
        .map((booking) => {
          const offer = ownOfferMap.get(booking.offer_id);
          const slot = slotMap.get(booking.slot_id);
          const statusClass =
            booking.status === "Booked"
              ? "badge-booked"
              : booking.status === "Completed"
                ? "badge-completed"
                : "badge-cancelled";
          const hasStarted = slot ? new Date(slot.starts_at).getTime() <= state.serverNowMs : false;

          return `
            <tr>
              <td class="mono">${escapeHtml(booking.id)}</td>
              <td><strong>${escapeHtml(offer ? offer.title : "—")}</strong></td>
              <td>${escapeHtml(getMemberName(booking.learner_id))}</td>
              <td>
                <div>${escapeHtml(formatDateTime(slot?.starts_at))}</div>
                <small style="color: var(--text-muted);">${escapeHtml(formatRelativeFromServer(slot?.starts_at))}</small>
              </td>
              <td>${booking.cost} cr</td>
              <td><span class="badge ${statusClass}">${escapeHtml(booking.status)}</span></td>
              <td>${booking.rating ? `${booking.rating}/5 ★` : "—"}</td>
              <td>
                <button
                  type="button"
                  class="btn btn-sm ${booking.status === "Booked" && hasStarted ? "btn-success-outline" : "btn-secondary"} complete-booking-btn"
                  data-booking-id="${escapeHtml(booking.id)}"
                >Complete</button>
              </td>
            </tr>
          `;
        })
        .join("");

      el.mentorBookingsContainer.innerHTML = `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Booking ID</th>
                <th>Skill</th>
                <th>Learner</th>
                <th>Start Time</th>
                <th>Credits</th>
                <th>Status</th>
                <th>Rating</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      `;
    }

    if (ownOffers.length === 0) {
      el.mentorOffersContainer.innerHTML = `
        <div class="empty-state">
          <p>You have not published any skill offers yet.</p>
        </div>
      `;
    } else {
      const offerRows = ownOffers
        .map((offer) => {
          const offerSlots = state.slots.filter((s) => s.offer_id === offer.id);
          const openCount = offerSlots.filter(
            (s) => !s.is_booked && new Date(s.starts_at).getTime() > state.serverNowMs
          ).length;
          return `
            <tr>
              <td><strong>${escapeHtml(offer.title)}</strong></td>
              <td>${escapeHtml(offer.category)}</td>
              <td>${escapeHtml(offer.level)}</td>
              <td>${offer.duration} min</td>
              <td>${offer.cost} cr</td>
              <td>${openCount} open / ${offerSlots.length} total</td>
            </tr>
          `;
        })
        .join("");

      el.mentorOffersContainer.innerHTML = `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Title</th>
                <th>Category</th>
                <th>Level</th>
                <th>Duration</th>
                <th>Cost</th>
                <th>Slots</th>
              </tr>
            </thead>
            <tbody>${offerRows}</tbody>
          </table>
        </div>
      `;
    }
  }

  function renderAll() {
    renderHeader();
    renderMarketplace();
    renderWallet();
    renderMySessions();
    renderMentorDesk();
  }

  function setActiveTab(tabName) {
    const validTabs = ["marketplace", "wallet", "sessions", "mentor"];
    state.activeTab = validTabs.includes(tabName) ? tabName : "marketplace";
    localStorage.setItem(STORAGE_TAB_KEY, state.activeTab);

    el.navTabs.forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === state.activeTab);
    });
    el.views.forEach((view) => {
      view.classList.toggle("active", view.id === `view-${state.activeTab}`);
    });
  }

  // Slot input management on Mentor Desk
  function addSlotInputRow(defaultDate = null) {
    const row = document.createElement("div");
    row.className = "slot-input-row";

    const input = document.createElement("input");
    input.type = "datetime-local";
    input.className = "offer-slot-input";
    if (defaultDate) {
      input.value = toDatetimeLocalValue(defaultDate);
    }

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "btn btn-sm btn-secondary";
    removeBtn.textContent = "Remove";
    removeBtn.addEventListener("click", () => {
      if (el.slotInputsContainer.children.length > 1) {
        row.remove();
      } else {
        input.value = "";
      }
    });

    row.appendChild(input);
    row.appendChild(removeBtn);
    el.slotInputsContainer.appendChild(row);
  }

  function resetCreateOfferForm() {
    el.createOfferForm.reset();
    el.offerDuration.value = "60";
    el.offerCost.value = "2";
    el.slotInputsContainer.innerHTML = "";
    const tomorrow = new Date(state.serverNowMs + 24 * 60 * 60 * 1000);
    addSlotInputRow(tomorrow);
  }

  // RPC Action Wrapper
  async function runRpcAction(fnName, params, onSuccessMessage) {
    if (state.busy) return;
    state.busy = true;
    try {
      const { data, error } = await sb.rpc(fnName, params);
      if (error) {
        showStatus("error", error.message || "Action failed.");
        return;
      }
      await loadAllData();
      showStatus("success", onSuccessMessage(data));
    } catch (err) {
      showStatus("error", err.message || "Unexpected error.");
    } finally {
      state.busy = false;
    }
  }

  // Event Listeners
  el.dismissStatusBtn.addEventListener("click", hideStatus);

  el.memberSelect.addEventListener("change", () => {
    state.activeMemberId = Number(el.memberSelect.value);
    localStorage.setItem(STORAGE_MEMBER_KEY, String(state.activeMemberId));
    hideStatus();
    renderAll();
  });

  el.navTabs.forEach((btn) => {
    btn.addEventListener("click", () => {
      setActiveTab(btn.dataset.tab);
    });
  });

  el.resetDemoBtn.addEventListener("click", () => {
    runRpcAction("reset_demo", {}, () => "Demo data reset to initial state.");
  });

  // Marketplace Filters
  el.searchInput.addEventListener("input", renderMarketplace);
  el.categoryFilter.addEventListener("change", renderMarketplace);
  el.levelFilter.addEventListener("change", renderMarketplace);
  el.sortSelect.addEventListener("change", renderMarketplace);

  // Delegated Marketplace Book click
  el.marketplaceGrid.addEventListener("click", (event) => {
    const btn = event.target.closest(".book-slot-btn");
    if (!btn) return;
    const slotId = Number(btn.dataset.slotId);
    runRpcAction(
      "book_slot",
      { p_member_id: state.activeMemberId, p_slot_id: slotId },
      (data) =>
        `Booked! Booking ID: ${data.booking_id} — ${data.skill} (${data.cost} credit${data.cost === 1 ? "" : "s"} deducted). New balance: ${data.new_balance}.`
    );
  });

  // Delegated My Sessions Cancel & Rate clicks
  el.mySessionsContainer.addEventListener("click", (event) => {
    const cancelBtn = event.target.closest(".cancel-booking-btn");
    if (cancelBtn) {
      const bookingId = cancelBtn.dataset.bookingId;
      runRpcAction(
        "cancel_booking",
        { p_member_id: state.activeMemberId, p_booking_id: bookingId },
        (data) =>
          `Cancelled ${data.booking_id}. ${data.full_refund ? "Full" : "Partial"} refund of ${data.refund} credit${data.refund === 1 ? "" : "s"} issued and slot reopened.`
      );
      return;
    }

    const rateBtn = event.target.closest(".rate-booking-btn");
    if (rateBtn) {
      const bookingId = rateBtn.dataset.bookingId;
      const selectEl = document.getElementById(`rate-select-${bookingId}`);
      const rating = selectEl ? Number(selectEl.value) : 5;
      runRpcAction(
        "rate_booking",
        { p_member_id: state.activeMemberId, p_booking_id: bookingId, p_rating: rating },
        (data) => `Rated ${data.booking_id} with ${data.rating}/5 stars. Marketplace average updated.`
      );
    }
  });

  // Delegated Mentor Desk Complete click
  el.mentorBookingsContainer.addEventListener("click", (event) => {
    const completeBtn = event.target.closest(".complete-booking-btn");
    if (!completeBtn) return;
    const bookingId = completeBtn.dataset.bookingId;
    runRpcAction(
      "complete_booking",
      { p_member_id: state.activeMemberId, p_booking_id: bookingId },
      (data) => `Completed ${data.booking_id}! +${data.earned} credit${data.earned === 1 ? "" : "s"} added to your wallet.`
    );
  });

  // Mentor Desk Create Offer
  el.addSlotInputBtn.addEventListener("click", () => {
    const defaultNext = new Date(state.serverNowMs + (el.slotInputsContainer.children.length + 2) * 24 * 60 * 60 * 1000);
    addSlotInputRow(defaultNext);
  });

  el.createOfferForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const title = el.offerTitle.value.trim();
    const category = el.offerCategory.value.trim();
    const level = el.offerLevel.value;
    const durationRaw = el.offerDuration.value;
    const costRaw = el.offerCost.value.trim();

    if (title.length < 3) {
      showStatus("error", "Offer title must be at least 3 characters.");
      return;
    }
    if (category.length < 2) {
      showStatus("error", "Category is required.");
      return;
    }
    if (!["Beginner", "Intermediate", "Advanced"].includes(level)) {
      showStatus("error", "Please select a valid level (Beginner, Intermediate, or Advanced).");
      return;
    }
    const duration = Number(durationRaw);
    if (![30, 60].includes(duration)) {
      showStatus("error", "Duration must be 30 or 60 minutes.");
      return;
    }
    const cost = Number(costRaw);
    if (!costRaw || !Number.isInteger(cost) || cost < 1 || cost > 5) {
      showStatus("error", "Cost must be a whole number between 1 and 5 credits.");
      return;
    }

    const slotInputs = Array.from(el.slotInputsContainer.querySelectorAll(".offer-slot-input"));
    const slotValues = slotInputs.map((inp) => inp.value.trim()).filter(Boolean);
    if (slotValues.length === 0) {
      showStatus("error", "Please provide at least one future time slot.");
      return;
    }

    const slotTimesIso = [];
    for (const val of slotValues) {
      const parsed = new Date(val);
      if (Number.isNaN(parsed.getTime())) {
        showStatus("error", "One or more slot dates are invalid.");
        return;
      }
      slotTimesIso.push(parsed.toISOString());
    }

    await runRpcAction(
      "create_offer",
      {
        p_member_id: state.activeMemberId,
        p_title: title,
        p_category: category,
        p_level: level,
        p_duration: duration,
        p_cost: cost,
        p_slot_times: slotTimesIso
      },
      (data) => {
        resetCreateOfferForm();
        return `Published "${data.title}" with ${data.slots_created} slot${data.slots_created === 1 ? "" : "s"}.`;
      }
    );
  });

  // Boot
  (async function init() {
    setActiveTab(state.activeTab);
    try {
      await loadAllData();
      resetCreateOfferForm();
    } catch (err) {
      showStatus("error", err.message || "Unable to connect to Supabase.");
    }
  })();
})();

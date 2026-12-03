/**
 * bookings.js — bookings list, details, status changes, payments.
 */

async function loadBookings() {
    const container = document.getElementById("pageBookings");
    const isManager = currentUser && (currentUser.role === "manager" || currentUser.role === "admin");
    const title = isManager ? "Усі бронювання" : "Мої бронювання";

    container.innerHTML = `
        <h2 class="mb-4"><i class="bi bi-journal-text"></i> ${title}</h2>
        <div class="row g-2 mb-3">
            <div class="col-auto">
                <select class="form-select form-select-sm" id="bookingStatusFilter">
                    <option value="">Усі статуси</option>
                    <option value="new">Нове</option>
                    <option value="confirmed">Підтверджене</option>
                    <option value="paid">Оплачене</option>
                    <option value="completed">Завершене</option>
                    <option value="cancelled">Скасоване</option>
                </select>
            </div>
            <div class="col-auto">
                <button class="btn btn-primary btn-sm" id="btnFilterBookings">Фільтрувати</button>
            </div>
        </div>
        <div id="bookingsTable">
            <div class="text-center py-5"><div class="spinner-border text-primary"></div></div>
        </div>
    `;

    document.getElementById("btnFilterBookings").addEventListener("click", fetchBookings);
    await fetchBookings();
}

async function fetchBookings() {
    const status = document.getElementById("bookingStatusFilter").value;
    const params = new URLSearchParams();
    if (status) params.set("status", status);

    const div = document.getElementById("bookingsTable");
    try {
        const bookings = await API.get("/api/bookings?" + params.toString());
        if (!bookings.length) {
            div.innerHTML = `<div class="alert alert-info">Бронювань не знайдено.</div>`;
            return;
        }
        renderBookingsTable(div, bookings);
    } catch (err) {
        div.innerHTML = `<div class="alert alert-warning">${esc(err.message)}</div>`;
    }
}

function renderBookingsTable(container, bookings) {
    const isManager = currentUser && (currentUser.role === "manager" || currentUser.role === "admin");
    let html = `
    <div class="table-responsive">
        <table class="table table-hover">
            <thead>
                <tr>
                    <th>#</th>
                    ${isManager ? "<th>Клієнт</th>" : ""}
                    <th>Статус</th>
                    <th>Сума</th>
                    <th>Дата</th>
                    <th>Дії</th>
                </tr>
            </thead>
            <tbody>`;

    for (const b of bookings) {
        html += `
            <tr>
                <td>${b.id}</td>
                ${isManager ? `<td>${esc(b.customer_name)}</td>` : ""}
                <td>${statusBadge(b.status)}</td>
                <td>${formatPrice(b.total_price)}</td>
                <td>${formatDate(b.created_at)}</td>
                <td>
                    <button class="btn btn-sm btn-outline-primary" data-booking-detail="${b.id}">
                        <i class="bi bi-eye"></i> Деталі
                    </button>
                </td>
            </tr>`;
    }
    html += `</tbody></table></div>`;
    container.innerHTML = html;

    container.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-booking-detail]");
        if (btn) showBookingDetail(parseInt(btn.dataset.bookingDetail));
    });
}

async function showBookingDetail(bookingId) {
    let existing = document.getElementById("bookingDetailModal");
    if (existing) existing.remove();

    const isManager = currentUser && (currentUser.role === "manager" || currentUser.role === "admin");

    document.body.insertAdjacentHTML("beforeend", `
    <div class="modal fade" id="bookingDetailModal" tabindex="-1">
        <div class="modal-dialog modal-lg">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">Бронювання #${bookingId}</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body" id="bookingDetailBody">
                    <div class="text-center py-3"><div class="spinner-border text-primary"></div></div>
                </div>
            </div>
        </div>
    </div>
    `);
    const modal = new bootstrap.Modal(document.getElementById("bookingDetailModal"));
    modal.show();

    try {
        const b = await API.get(`/api/bookings/${bookingId}`);
        const balance = await API.get(`/api/bookings/${bookingId}/balance`);

        let itemsHtml = b.items.map(i => `
            <tr>
                <td>${esc(i.service_name)}</td>
                <td>${serviceTypeLabel(i.service_type)}</td>
                <td>${esc(i.destination)}</td>
                <td>${i.persons_count}</td>
                <td>${formatPrice(i.unit_price)}</td>
                <td>${formatPrice(i.item_price)}</td>
            </tr>
        `).join("");

        let paymentsHtml = b.payments.length ? b.payments.map(p => `
            <tr>
                <td>${formatDate(p.payment_date)}</td>
                <td>${formatPrice(p.amount)}</td>
                <td>${paymentMethodLabel(p.payment_method)}</td>
            </tr>
        `).join("") : `<tr><td colspan="3" class="text-muted">Платежів немає</td></tr>`;

        const canCancel = (currentUser.role === "customer" && ["new","confirmed","paid"].includes(b.status))
                          || isManager;
        const canChangeStatus = isManager && !["cancelled","completed"].includes(b.status);

        let actionsHtml = "";
        if (canCancel && b.status !== "cancelled" && b.status !== "completed") {
            actionsHtml += `<button class="btn btn-danger btn-sm me-2" id="btnCancelBooking">Скасувати</button>`;
        }
        if (canChangeStatus) {
            const statuses = ["new","confirmed","completed"].filter(s => s !== b.status);
            actionsHtml += `
                <select class="form-select form-select-sm d-inline-block" style="width:auto" id="newStatusSelect">
                    <option value="">Змінити статус...</option>
                    ${statuses.map(s => `<option value="${s}">${statusLabel(s)}</option>`).join("")}
                </select>
                <button class="btn btn-primary btn-sm ms-1" id="btnChangeStatus">Застосувати</button>
            `;
        }

        let paymentFormHtml = "";
        if (isManager && !["cancelled","completed"].includes(b.status)) {
            paymentFormHtml = `
                <h6 class="mt-3">Внести платіж</h6>
                <div class="row g-2">
                    <div class="col-auto">
                        <input type="number" class="form-control form-control-sm" id="paymentAmount"
                               placeholder="Сума" step="0.01" min="0.01">
                    </div>
                    <div class="col-auto">
                        <select class="form-select form-select-sm" id="paymentMethod">
                            <option value="card">Картка</option>
                            <option value="cash">Готівка</option>
                            <option value="bank_transfer">Переказ</option>
                        </select>
                    </div>
                    <div class="col-auto">
                        <button class="btn btn-success btn-sm" id="btnAddPayment">Додати</button>
                    </div>
                </div>
            `;
        }

        document.getElementById("bookingDetailBody").innerHTML = `
            <div class="row mb-3">
                <div class="col-md-6">
                    <p><strong>Клієнт:</strong> ${esc(b.customer_name)}</p>
                    <p><strong>Статус:</strong> ${statusBadge(b.status)}</p>
                    <p><strong>Коментар:</strong> ${esc(b.comment || "—")}</p>
                </div>
                <div class="col-md-6">
                    <p><strong>Сума:</strong> ${formatPrice(balance.total_price)}</p>
                    <p><strong>Сплачено:</strong> ${formatPrice(balance.paid_amount)}</p>
                    <p><strong>Залишок:</strong> <span class="text-${parseFloat(balance.balance) > 0 ? 'danger' : 'success'}">${formatPrice(balance.balance)}</span></p>
                </div>
            </div>
            <h6>Послуги</h6>
            <div class="table-responsive">
                <table class="table table-sm">
                    <thead><tr><th>Послуга</th><th>Тип</th><th>Напрямок</th><th>Осіб</th><th>Ціна</th><th>Сума</th></tr></thead>
                    <tbody>${itemsHtml}</tbody>
                </table>
            </div>
            <h6>Платежі</h6>
            <div class="table-responsive">
                <table class="table table-sm">
                    <thead><tr><th>Дата</th><th>Сума</th><th>Метод</th></tr></thead>
                    <tbody>${paymentsHtml}</tbody>
                </table>
            </div>
            ${paymentFormHtml}
            <div class="mt-3">${actionsHtml}</div>
        `;

        // Cancel
        const cancelBtn = document.getElementById("btnCancelBooking");
        if (cancelBtn) {
            cancelBtn.addEventListener("click", async () => {
                try {
                    await API.patch(`/api/bookings/${bookingId}`, { status: "cancelled" });
                    showToast("Бронювання скасовано", "success");
                    modal.hide();
                    fetchBookings();
                } catch (err) { showToast(err.message, "danger"); }
            });
        }

        // Change status
        const statusBtn = document.getElementById("btnChangeStatus");
        if (statusBtn) {
            statusBtn.addEventListener("click", async () => {
                const ns = document.getElementById("newStatusSelect").value;
                if (!ns) return;
                try {
                    await API.patch(`/api/bookings/${bookingId}`, { status: ns });
                    showToast("Статус оновлено", "success");
                    modal.hide();
                    fetchBookings();
                } catch (err) { showToast(err.message, "danger"); }
            });
        }

        // Add payment
        const payBtn = document.getElementById("btnAddPayment");
        if (payBtn) {
            payBtn.addEventListener("click", async () => {
                const amount = parseFloat(document.getElementById("paymentAmount").value);
                const method = document.getElementById("paymentMethod").value;
                if (!amount || amount <= 0) { showToast("Вкажіть суму", "warning"); return; }
                try {
                    await API.post(`/api/bookings/${bookingId}/payments`, { amount, payment_method: method });
                    showToast("Платіж додано", "success");
                    modal.hide();
                    showBookingDetail(bookingId); // Refresh
                    fetchBookings();
                } catch (err) { showToast(err.message, "danger"); }
            });
        }

    } catch (err) {
        document.getElementById("bookingDetailBody").innerHTML =
            `<div class="alert alert-danger">${esc(err.message)}</div>`;
    }
}

function statusLabel(s) {
    return { new: "Нове", confirmed: "Підтверджене", paid: "Оплачене", cancelled: "Скасоване", completed: "Завершене" }[s] || s;
}

function paymentMethodLabel(m) {
    return { card: "Картка", cash: "Готівка", bank_transfer: "Переказ" }[m] || m;
}

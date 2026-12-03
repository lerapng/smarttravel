/**
 * catalog.js — catalog page with filters, cart, and booking form.
 */

let cart = [];

async function loadCatalog() {
    const container = document.getElementById("pageCatalog");

    // Build filter panel + results area
    container.innerHTML = `
        <h2 class="mb-4"><i class="bi bi-compass"></i> Каталог послуг</h2>
        <div class="filter-panel">
            <div class="row g-2 align-items-end">
                <div class="col-md-3">
                    <label class="form-label small">Пошук</label>
                    <input type="text" class="form-control form-control-sm" id="filterQ" placeholder="Назва, опис, місто...">
                </div>
                <div class="col-md-2">
                    <label class="form-label small">Напрямок</label>
                    <select class="form-select form-select-sm" id="filterDest"><option value="">Усі</option></select>
                </div>
                <div class="col-md-2">
                    <label class="form-label small">Тип</label>
                    <select class="form-select form-select-sm" id="filterType">
                        <option value="">Усі</option>
                        <option value="tour">Тур</option>
                        <option value="accommodation">Проживання</option>
                        <option value="transfer">Трансфер</option>
                        <option value="excursion">Екскурсія</option>
                        <option value="insurance">Страхування</option>
                    </select>
                </div>
                <div class="col-md-1">
                    <label class="form-label small">Від</label>
                    <input type="number" class="form-control form-control-sm" id="filterPriceMin" placeholder="грн">
                </div>
                <div class="col-md-1">
                    <label class="form-label small">До</label>
                    <input type="number" class="form-control form-control-sm" id="filterPriceMax" placeholder="грн">
                </div>
                <div class="col-md-2">
                    <label class="form-label small">Сортування</label>
                    <select class="form-select form-select-sm" id="filterSort">
                        <option value="price_asc">Ціна ↑</option>
                        <option value="price_desc">Ціна ↓</option>
                        <option value="date_asc">Дата ↑</option>
                        <option value="date_desc">Дата ↓</option>
                    </select>
                </div>
                <div class="col-md-1">
                    <button class="btn btn-primary btn-sm w-100" id="btnFilter">Знайти</button>
                </div>
            </div>
        </div>
        ${currentUser ? `
        <div class="mb-3">
            <button class="btn btn-success btn-sm" id="btnShowCart">
                <i class="bi bi-cart3"></i> Кошик <span class="badge bg-light text-dark cart-badge" id="cartCount">${cart.length}</span>
            </button>
        </div>` : ""}
        <div id="catalogResults">
            <div class="text-center py-5"><div class="spinner-border text-primary"></div></div>
        </div>
    `;

    // Load destinations for filter
    try {
        if (currentUser) {
            const dests = await API.get("/api/destinations");
            const sel = document.getElementById("filterDest");
            dests.forEach(d => {
                sel.insertAdjacentHTML("beforeend",
                    `<option value="${d.id}">${esc(d.country)}, ${esc(d.city)}</option>`);
            });
        }
    } catch { /* guest can't load destinations */ }

    // Filter button
    document.getElementById("btnFilter").addEventListener("click", fetchCatalog);

    // Cart button
    const cartBtn = document.getElementById("btnShowCart");
    if (cartBtn) cartBtn.addEventListener("click", showCartModal);

    // Initial load
    await fetchCatalog();
}

async function fetchCatalog() {
    const params = new URLSearchParams();
    const q = document.getElementById("filterQ").value.trim();
    const dest = document.getElementById("filterDest").value;
    const type = document.getElementById("filterType").value;
    const pmin = document.getElementById("filterPriceMin").value;
    const pmax = document.getElementById("filterPriceMax").value;
    const sort = document.getElementById("filterSort").value;

    if (q) params.set("q", q);
    if (dest) params.set("destination_id", dest);
    if (type) params.set("service_type", type);
    if (pmin) params.set("price_min", pmin);
    if (pmax) params.set("price_max", pmax);
    if (sort) params.set("sort", sort);

    const resultsDiv = document.getElementById("catalogResults");
    resultsDiv.innerHTML = `<div class="text-center py-5"><div class="spinner-border text-primary"></div></div>`;

    try {
        const services = await API.get("/api/services?" + params.toString());
        if (!services.length) {
            resultsDiv.innerHTML = `<div class="alert alert-info">Послуг не знайдено.</div>`;
            return;
        }
        renderCatalogCards(resultsDiv, services);
    } catch {
        resultsDiv.innerHTML = `<div class="alert alert-warning">Не вдалося завантажити каталог.</div>`;
    }
}

function renderCatalogCards(container, services) {
    let html = `<div class="row g-4">`;
    for (const s of services) {
        const inCart = cart.some(c => c.service_id === s.id);
        html += `
        <div class="col-md-6 col-lg-4">
            <div class="card service-card h-100">
                <div class="card-body d-flex flex-column">
                    <h5 class="card-title">${esc(s.name)}</h5>
                    <span class="badge bg-secondary mb-2">${serviceTypeLabel(s.service_type)}</span>
                    <p class="card-text text-muted small flex-grow-1">${esc(s.description || "")}</p>
                    <p class="mb-1"><strong>${formatPrice(s.price)}</strong> / особа</p>
                    <p class="mb-1 small"><i class="bi bi-geo-alt"></i> ${esc(s.destination || "")}</p>
                    <p class="mb-1 small"><i class="bi bi-calendar"></i> ${formatDate(s.start_date)} — ${formatDate(s.end_date)}</p>
                    <p class="mb-2 small"><i class="bi bi-people"></i> Вільних місць: ${s.available_seats}</p>
                    <div class="d-flex gap-2">
                        <button class="btn btn-sm btn-outline-info flex-grow-1" data-reviews="${s.id}">
                            <i class="bi bi-chat-dots"></i> Відгуки
                        </button>
                        ${currentUser ? `
                        <button class="btn btn-sm ${inCart ? "btn-warning" : "btn-primary"} flex-grow-1"
                                data-add-cart="${s.id}" data-name="${esc(s.name)}"
                                data-price="${s.price}" data-seats="${s.available_seats}">
                            <i class="bi ${inCart ? "bi-cart-check" : "bi-cart-plus"}"></i>
                            ${inCart ? "У кошику" : "Додати"}
                        </button>` : ""}
                    </div>
                </div>
            </div>
        </div>`;
    }
    html += `</div>`;
    container.innerHTML = html;

    // Event delegation
    container.addEventListener("click", (e) => {
        const addBtn = e.target.closest("[data-add-cart]");
        if (addBtn) {
            const sid = parseInt(addBtn.dataset.addCart);
            if (!cart.some(c => c.service_id === sid)) {
                cart.push({
                    service_id: sid,
                    name: addBtn.dataset.name,
                    price: parseFloat(addBtn.dataset.price),
                    persons_count: 1,
                    max_seats: parseInt(addBtn.dataset.seats),
                });
                updateCartCount();
                addBtn.className = "btn btn-sm btn-warning flex-grow-1";
                addBtn.innerHTML = `<i class="bi bi-cart-check"></i> У кошику`;
                showToast("Додано до кошика", "success");
            }
        }
        const revBtn = e.target.closest("[data-reviews]");
        if (revBtn) {
            showReviewsModal(parseInt(revBtn.dataset.reviews));
        }
    });
}

function updateCartCount() {
    const el = document.getElementById("cartCount");
    if (el) el.textContent = cart.length;
}

function showCartModal() {
    // Remove existing modal
    let existing = document.getElementById("cartModal");
    if (existing) existing.remove();

    if (!cart.length) {
        showToast("Кошик порожній", "info");
        return;
    }

    let itemsHtml = "";
    cart.forEach((item, idx) => {
        itemsHtml += `
        <tr>
            <td>${esc(item.name)}</td>
            <td>${formatPrice(item.price)}</td>
            <td>
                <input type="number" class="form-control form-control-sm" style="width:70px"
                       value="${item.persons_count}" min="1" max="${item.max_seats}"
                       data-cart-idx="${idx}">
            </td>
            <td>${formatPrice(item.price * item.persons_count)}</td>
            <td><button class="btn btn-sm btn-outline-danger" data-remove-cart="${idx}"><i class="bi bi-trash"></i></button></td>
        </tr>`;
    });

    const total = cart.reduce((s, i) => s + i.price * i.persons_count, 0);

    const html = `
    <div class="modal fade" id="cartModal" tabindex="-1">
        <div class="modal-dialog modal-lg">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title"><i class="bi bi-cart3"></i> Кошик</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body">
                    <table class="table">
                        <thead><tr><th>Послуга</th><th>Ціна</th><th>Осіб</th><th>Сума</th><th></th></tr></thead>
                        <tbody>${itemsHtml}</tbody>
                    </table>
                    <p class="text-end"><strong>Орієнтовна сума: ${formatPrice(total)}</strong></p>
                    <p class="text-muted small">Остаточну ціну розрахує система при бронюванні.</p>
                    <div class="mb-3">
                        <label class="form-label">Коментар (необов'язково)</label>
                        <textarea class="form-control" id="cartComment" rows="2"></textarea>
                    </div>
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Закрити</button>
                    <button type="button" class="btn btn-success" id="btnSubmitBooking">
                        <i class="bi bi-check-lg"></i> Оформити бронювання
                    </button>
                </div>
            </div>
        </div>
    </div>`;

    document.body.insertAdjacentHTML("beforeend", html);
    const modal = new bootstrap.Modal(document.getElementById("cartModal"));
    modal.show();

    // Persons count change
    document.getElementById("cartModal").addEventListener("input", (e) => {
        if (e.target.matches("[data-cart-idx]")) {
            const idx = parseInt(e.target.dataset.cartIdx);
            cart[idx].persons_count = Math.max(1, parseInt(e.target.value) || 1);
        }
    });

    // Remove item
    document.getElementById("cartModal").addEventListener("click", (e) => {
        const btn = e.target.closest("[data-remove-cart]");
        if (btn) {
            cart.splice(parseInt(btn.dataset.removeCart), 1);
            modal.hide();
            updateCartCount();
            if (cart.length) showCartModal();
        }
    });

    // Submit booking
    document.getElementById("btnSubmitBooking").addEventListener("click", async () => {
        const comment = document.getElementById("cartComment").value.trim();
        try {
            const result = await API.post("/api/bookings", {
                items: cart.map(i => ({ service_id: i.service_id, persons_count: i.persons_count })),
                comment: comment || null,
            });
            cart = [];
            updateCartCount();
            modal.hide();
            showToast(`Бронювання #${result.booking.id} створено! Сума: ${formatPrice(result.booking.total_price)}`, "success");
            fetchCatalog();
        } catch (err) {
            showToast(err.message, "danger");
        }
    });
}

// Reviews modal
async function showReviewsModal(serviceId) {
    let existing = document.getElementById("reviewsModal");
    if (existing) existing.remove();

    let reviewsHtml = `<div class="text-center"><div class="spinner-border spinner-border-sm"></div></div>`;
    const html = `
    <div class="modal fade" id="reviewsModal" tabindex="-1">
        <div class="modal-dialog">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title"><i class="bi bi-chat-dots"></i> Відгуки</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                </div>
                <div class="modal-body" id="reviewsList">${reviewsHtml}</div>
                ${currentUser ? `
                <div class="modal-footer flex-column align-items-stretch">
                    <h6>Залишити відгук</h6>
                    <div class="d-flex gap-1 mb-2" id="ratingStars">
                        ${[1,2,3,4,5].map(n => `<span class="rating-star" data-star="${n}">★</span>`).join("")}
                    </div>
                    <textarea class="form-control mb-2" id="reviewComment" rows="2" placeholder="Коментар..."></textarea>
                    <button class="btn btn-primary btn-sm" id="btnSubmitReview" data-service="${serviceId}">Надіслати</button>
                </div>` : ""}
            </div>
        </div>
    </div>`;

    document.body.insertAdjacentHTML("beforeend", html);
    const modal = new bootstrap.Modal(document.getElementById("reviewsModal"));
    modal.show();

    // Load reviews
    try {
        const reviews = await API.get(`/api/services/${serviceId}/reviews`);
        const list = document.getElementById("reviewsList");
        if (!reviews.length) {
            list.innerHTML = `<p class="text-muted">Відгуків поки немає.</p>`;
        } else {
            list.innerHTML = reviews.map(r => `
                <div class="border-bottom pb-2 mb-2">
                    <div class="d-flex justify-content-between">
                        <strong>${esc(r.author)}</strong>
                        <span class="text-warning">${"★".repeat(r.rating)}${"☆".repeat(5-r.rating)}</span>
                    </div>
                    <p class="mb-0 small">${esc(r.comment || "")}</p>
                    <small class="text-muted">${formatDate(r.created_at)}</small>
                </div>
            `).join("");
        }
    } catch {
        document.getElementById("reviewsList").innerHTML = `<p class="text-danger">Помилка завантаження.</p>`;
    }

    // Rating stars
    let selectedRating = 0;
    const starsContainer = document.getElementById("ratingStars");
    if (starsContainer) {
        starsContainer.addEventListener("click", (e) => {
            if (e.target.matches("[data-star]")) {
                selectedRating = parseInt(e.target.dataset.star);
                starsContainer.querySelectorAll("[data-star]").forEach(s => {
                    s.classList.toggle("active", parseInt(s.dataset.star) <= selectedRating);
                });
            }
        });

        document.getElementById("btnSubmitReview").addEventListener("click", async () => {
            if (!selectedRating) {
                showToast("Оберіть оцінку", "warning");
                return;
            }
            try {
                await API.post(`/api/services/${serviceId}/reviews`, {
                    rating: selectedRating,
                    comment: document.getElementById("reviewComment").value.trim(),
                });
                showToast("Відгук додано", "success");
                modal.hide();
            } catch (err) {
                showToast(err.message, "danger");
            }
        });
    }
}

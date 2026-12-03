/**
 * reports.js — summary reports page.
 */

async function loadReports() {
    const container = document.getElementById("pageReports");
    container.innerHTML = `
        <h2 class="mb-4"><i class="bi bi-bar-chart"></i> Звіти</h2>
        <div class="row g-2 mb-3">
            <div class="col-auto">
                <label class="form-label small">Від</label>
                <input type="date" class="form-control form-control-sm" id="reportFrom">
            </div>
            <div class="col-auto">
                <label class="form-label small">До</label>
                <input type="date" class="form-control form-control-sm" id="reportTo">
            </div>
            <div class="col-auto d-flex align-items-end">
                <button class="btn btn-primary btn-sm" id="btnReport">Сформувати</button>
            </div>
        </div>
        <div id="reportResults"></div>
    `;
    document.getElementById("btnReport").addEventListener("click", fetchReport);
}

async function fetchReport() {
    const from = document.getElementById("reportFrom").value;
    const to = document.getElementById("reportTo").value;
    const params = new URLSearchParams();
    if (from) params.set("date_from", from);
    if (to) params.set("date_to", to);

    const div = document.getElementById("reportResults");
    div.innerHTML = `<div class="text-center py-3"><div class="spinner-border text-primary"></div></div>`;

    try {
        const r = await API.get("/api/reports/summary?" + params.toString());

        let statusHtml = r.by_status.map(s =>
            `<tr><td>${statusBadge(s.status)}</td><td>${s.count}</td></tr>`
        ).join("") || `<tr><td colspan="2" class="text-muted">Немає даних</td></tr>`;

        let destHtml = r.top_destinations.map(d =>
            `<tr><td>${esc(d.destination)}</td><td>${d.bookings_count}</td></tr>`
        ).join("") || `<tr><td colspan="2" class="text-muted">Немає даних</td></tr>`;

        let servHtml = r.top_services.map(s =>
            `<tr><td>${esc(s.name)}</td><td>${serviceTypeLabel(s.service_type)}</td><td>${s.bookings_count}</td><td>${formatPrice(s.total_amount)}</td></tr>`
        ).join("") || `<tr><td colspan="4" class="text-muted">Немає даних</td></tr>`;

        div.innerHTML = `
            <div class="row">
                <div class="col-md-4 mb-3">
                    <div class="card">
                        <div class="card-body text-center">
                            <h6 class="card-title">Загальна виручка</h6>
                            <h3 class="text-success">${formatPrice(r.total_revenue)}</h3>
                        </div>
                    </div>
                </div>
            </div>
            <div class="row">
                <div class="col-md-4 mb-3">
                    <h6>Бронювання за статусами</h6>
                    <table class="table table-sm"><thead><tr><th>Статус</th><th>Кількість</th></tr></thead>
                    <tbody>${statusHtml}</tbody></table>
                </div>
                <div class="col-md-4 mb-3">
                    <h6>Топ напрямків</h6>
                    <table class="table table-sm"><thead><tr><th>Напрямок</th><th>Бронювань</th></tr></thead>
                    <tbody>${destHtml}</tbody></table>
                </div>
                <div class="col-md-4 mb-3">
                    <h6>Топ послуг</h6>
                    <table class="table table-sm"><thead><tr><th>Послуга</th><th>Тип</th><th>Кількість</th><th>Сума</th></tr></thead>
                    <tbody>${servHtml}</tbody></table>
                </div>
            </div>
        `;
    } catch (err) {
        div.innerHTML = `<div class="alert alert-danger">${esc(err.message)}</div>`;
    }
}

/**
 * admin.js — admin panel for services, destinations, providers, customers, users.
 */

let adminTab = "services";

async function loadAdmin() {
    const container = document.getElementById("pageAdmin");
    container.innerHTML = `
        <h2 class="mb-4"><i class="bi bi-gear"></i> Адміністрування</h2>
        <ul class="nav nav-tabs mb-3" id="adminTabs">
            <li class="nav-item"><a class="nav-link active" href="#" data-admin-tab="services">Послуги</a></li>
            <li class="nav-item"><a class="nav-link" href="#" data-admin-tab="destinations">Напрямки</a></li>
            <li class="nav-item"><a class="nav-link" href="#" data-admin-tab="providers">Постачальники</a></li>
            <li class="nav-item"><a class="nav-link" href="#" data-admin-tab="customers">Клієнти</a></li>
            <li class="nav-item"><a class="nav-link" href="#" data-admin-tab="users">Користувачі</a></li>
        </ul>
        <div id="adminContent"></div>
    `;
    document.getElementById("adminTabs").addEventListener("click", (e) => {
        if (e.target.matches("[data-admin-tab]")) {
            e.preventDefault();
            adminTab = e.target.dataset.adminTab;
            document.querySelectorAll("#adminTabs .nav-link").forEach(l =>
                l.classList.toggle("active", l.dataset.adminTab === adminTab));
            loadAdminTab();
        }
    });
    loadAdminTab();
}

async function loadAdminTab() {
    const c = document.getElementById("adminContent");
    c.innerHTML = `<div class="text-center py-3"><div class="spinner-border text-primary"></div></div>`;
    switch (adminTab) {
        case "services": await loadAdminServices(c); break;
        case "destinations": await loadAdminDestinations(c); break;
        case "providers": await loadAdminProviders(c); break;
        case "customers": await loadAdminCustomers(c); break;
        case "users": await loadAdminUsers(c); break;
    }
}

// ============ Services ============
async function loadAdminServices(c) {
    try {
        // Also load for inactive: admin sees all
        const services = await API.get("/api/services?show_all=1");
        let html = `<button class="btn btn-success btn-sm mb-3" id="btnAddService"><i class="bi bi-plus"></i> Додати послугу</button>`;
        html += `<div class="table-responsive"><table class="table table-sm table-hover">
            <thead><tr><th>ID</th><th>Назва</th><th>Тип</th><th>Ціна</th><th>Місця</th><th>Активна</th><th>Дії</th></tr></thead><tbody>`;
        for (const s of services) {
            html += `<tr>
                <td>${s.id}</td><td>${esc(s.name)}</td>
                <td>${serviceTypeLabel(s.service_type)}</td>
                <td>${formatPrice(s.price)}</td>
                <td>${s.available_seats}/${s.total_seats}</td>
                <td>${s.is_active ? '<i class="bi bi-check-circle text-success"></i>' : '<i class="bi bi-x-circle text-danger"></i>'}</td>
                <td>
                    <button class="btn btn-sm btn-outline-primary" data-edit-service="${s.id}"><i class="bi bi-pencil"></i></button>
                    <button class="btn btn-sm btn-outline-danger" data-del-service="${s.id}"><i class="bi bi-trash"></i></button>
                </td>
            </tr>`;
        }
        html += `</tbody></table></div>`;
        c.innerHTML = html;

        document.getElementById("btnAddService").addEventListener("click", () => showServiceForm());
        c.addEventListener("click", (e) => {
            const editBtn = e.target.closest("[data-edit-service]");
            if (editBtn) showServiceForm(parseInt(editBtn.dataset.editService));
            const delBtn = e.target.closest("[data-del-service]");
            if (delBtn) deleteService(parseInt(delBtn.dataset.delService));
        });
    } catch (err) { c.innerHTML = `<div class="alert alert-danger">${esc(err.message)}</div>`; }
}

async function showServiceForm(serviceId) {
    let existing = document.getElementById("serviceFormModal");
    if (existing) existing.remove();

    let service = { name:"", service_type:"tour", description:"", price:0, start_date:"", end_date:"",
                    total_seats:0, available_seats:0, destination_id:"", provider_id:"", is_active:true };
    if (serviceId) {
        service = await API.get(`/api/services/${serviceId}`);
        if (service.start_date) service.start_date = service.start_date.split("T")[0];
        if (service.end_date) service.end_date = service.end_date.split("T")[0];
    }

    let dests = [], provs = [];
    try { dests = await API.get("/api/destinations"); } catch {}
    try { provs = await API.get("/api/providers"); } catch {}

    const html = `
    <div class="modal fade" id="serviceFormModal" tabindex="-1">
        <div class="modal-dialog">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">${serviceId ? "Редагувати" : "Додати"} послугу</h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                </div>
                <form id="serviceForm">
                    <div class="modal-body">
                        <div class="mb-2"><label class="form-label">Назва</label><input class="form-control" name="name" value="${esc(service.name)}" required></div>
                        <div class="mb-2"><label class="form-label">Тип</label>
                            <select class="form-select" name="service_type">
                                ${["tour","accommodation","transfer","excursion","insurance"].map(t =>
                                    `<option value="${t}" ${service.service_type===t?"selected":""}>${serviceTypeLabel(t)}</option>`).join("")}
                            </select>
                        </div>
                        <div class="mb-2"><label class="form-label">Опис</label><textarea class="form-control" name="description" rows="2">${esc(service.description||"")}</textarea></div>
                        <div class="row">
                            <div class="col-md-6 mb-2"><label class="form-label">Ціна</label><input class="form-control" name="price" type="number" step="0.01" value="${service.price}" required></div>
                            <div class="col-md-6 mb-2"><label class="form-label">Напрямок</label>
                                <select class="form-select" name="destination_id" required>
                                    <option value="">Оберіть</option>
                                    ${dests.map(d => `<option value="${d.id}" ${service.destination_id==d.id?"selected":""}>${esc(d.country)}, ${esc(d.city)}</option>`).join("")}
                                </select>
                            </div>
                        </div>
                        <div class="row">
                            <div class="col-md-6 mb-2"><label class="form-label">Дата початку</label><input class="form-control" name="start_date" type="date" value="${service.start_date||""}"></div>
                            <div class="col-md-6 mb-2"><label class="form-label">Дата кінця</label><input class="form-control" name="end_date" type="date" value="${service.end_date||""}"></div>
                        </div>
                        <div class="row">
                            <div class="col-md-4 mb-2"><label class="form-label">Усього місць</label><input class="form-control" name="total_seats" type="number" value="${service.total_seats}" required></div>
                            <div class="col-md-4 mb-2"><label class="form-label">Вільних</label><input class="form-control" name="available_seats" type="number" value="${service.available_seats}" required></div>
                            <div class="col-md-4 mb-2"><label class="form-label">Постачальник</label>
                                <select class="form-select" name="provider_id" required>
                                    <option value="">Оберіть</option>
                                    ${provs.map(p => `<option value="${p.id}" ${service.provider_id==p.id?"selected":""}>${esc(p.name)}</option>`).join("")}
                                </select>
                            </div>
                        </div>
                        <div class="form-check mb-2">
                            <input class="form-check-input" type="checkbox" name="is_active" ${service.is_active?"checked":""}>
                            <label class="form-check-label">Активна</label>
                        </div>
                    </div>
                    <div class="modal-footer">
                        <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Скасувати</button>
                        <button type="submit" class="btn btn-primary">Зберегти</button>
                    </div>
                </form>
            </div>
        </div>
    </div>`;
    document.body.insertAdjacentHTML("beforeend", html);
    const modal = new bootstrap.Modal(document.getElementById("serviceFormModal"));
    modal.show();

    document.getElementById("serviceForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const body = {
            name: fd.get("name"), service_type: fd.get("service_type"),
            description: fd.get("description") || null, price: parseFloat(fd.get("price")),
            start_date: fd.get("start_date") || null, end_date: fd.get("end_date") || null,
            total_seats: parseInt(fd.get("total_seats")), available_seats: parseInt(fd.get("available_seats")),
            destination_id: parseInt(fd.get("destination_id")), provider_id: parseInt(fd.get("provider_id")),
            is_active: !!fd.get("is_active"),
        };
        try {
            if (serviceId) await API.put(`/api/services/${serviceId}`, body);
            else await API.post("/api/services", body);
            showToast(serviceId ? "Послугу оновлено" : "Послугу створено", "success");
            modal.hide();
            loadAdminTab();
        } catch (err) { showToast(err.message, "danger"); }
    });
}

async function deleteService(id) {
    if (!confirm("Видалити цю послугу?")) return;
    try {
        await API.del(`/api/services/${id}`);
        showToast("Послугу видалено/деактивовано", "success");
        loadAdminTab();
    } catch (err) { showToast(err.message, "danger"); }
}

// ============ Destinations ============
async function loadAdminDestinations(c) {
    try {
        const items = await API.get("/api/destinations");
        let html = `<button class="btn btn-success btn-sm mb-3" id="btnAddDest"><i class="bi bi-plus"></i> Додати</button>`;
        html += `<div class="table-responsive"><table class="table table-sm"><thead><tr><th>ID</th><th>Країна</th><th>Місто</th><th>Опис</th><th>Дії</th></tr></thead><tbody>`;
        for (const d of items) {
            html += `<tr><td>${d.id}</td><td>${esc(d.country)}</td><td>${esc(d.city)}</td><td>${esc(d.description||"")}</td>
                <td>
                    <button class="btn btn-sm btn-outline-primary" data-edit-dest='${JSON.stringify(d).replace(/'/g,"&#39;")}'><i class="bi bi-pencil"></i></button>
                    <button class="btn btn-sm btn-outline-danger" data-del-dest="${d.id}"><i class="bi bi-trash"></i></button>
                </td></tr>`;
        }
        html += `</tbody></table></div>`;
        c.innerHTML = html;

        document.getElementById("btnAddDest").addEventListener("click", () => showSimpleForm("destination"));
        c.addEventListener("click", (e) => {
            const eb = e.target.closest("[data-edit-dest]");
            if (eb) showSimpleForm("destination", JSON.parse(eb.dataset.editDest));
            const db = e.target.closest("[data-del-dest]");
            if (db) deleteItem("/api/destinations/" + db.dataset.delDest);
        });
    } catch (err) { c.innerHTML = `<div class="alert alert-danger">${esc(err.message)}</div>`; }
}

// ============ Providers ============
async function loadAdminProviders(c) {
    try {
        const items = await API.get("/api/providers");
        let html = `<button class="btn btn-success btn-sm mb-3" id="btnAddProv"><i class="bi bi-plus"></i> Додати</button>`;
        html += `<div class="table-responsive"><table class="table table-sm"><thead><tr><th>ID</th><th>Назва</th><th>Контакт</th><th>Телефон</th><th>Email</th><th>Дії</th></tr></thead><tbody>`;
        for (const p of items) {
            html += `<tr><td>${p.id}</td><td>${esc(p.name)}</td><td>${esc(p.contact_person||"")}</td><td>${esc(p.phone||"")}</td><td>${esc(p.email||"")}</td>
                <td>
                    <button class="btn btn-sm btn-outline-primary" data-edit-prov='${JSON.stringify(p).replace(/'/g,"&#39;")}'><i class="bi bi-pencil"></i></button>
                    <button class="btn btn-sm btn-outline-danger" data-del-prov="${p.id}"><i class="bi bi-trash"></i></button>
                </td></tr>`;
        }
        html += `</tbody></table></div>`;
        c.innerHTML = html;

        document.getElementById("btnAddProv").addEventListener("click", () => showSimpleForm("provider"));
        c.addEventListener("click", (e) => {
            const eb = e.target.closest("[data-edit-prov]");
            if (eb) showSimpleForm("provider", JSON.parse(eb.dataset.editProv));
            const db = e.target.closest("[data-del-prov]");
            if (db) deleteItem("/api/providers/" + db.dataset.delProv);
        });
    } catch (err) { c.innerHTML = `<div class="alert alert-danger">${esc(err.message)}</div>`; }
}

// ============ Customers ============
async function loadAdminCustomers(c) {
    try {
        const items = await API.get("/api/customers");
        let html = `<button class="btn btn-success btn-sm mb-3" id="btnAddCust"><i class="bi bi-plus"></i> Додати</button>`;
        html += `<div class="table-responsive"><table class="table table-sm"><thead><tr><th>ID</th><th>Ім'я</th><th>Прізвище</th><th>Телефон</th><th>Email</th><th>Логін</th><th>Дії</th></tr></thead><tbody>`;
        for (const cu of items) {
            html += `<tr><td>${cu.id}</td><td>${esc(cu.first_name)}</td><td>${esc(cu.last_name)}</td><td>${esc(cu.phone)}</td><td>${esc(cu.email||"")}</td><td>${esc(cu.username||"—")}</td>
                <td><button class="btn btn-sm btn-outline-primary" data-edit-cust='${JSON.stringify(cu).replace(/'/g,"&#39;")}'><i class="bi bi-pencil"></i></button></td></tr>`;
        }
        html += `</tbody></table></div>`;
        c.innerHTML = html;

        document.getElementById("btnAddCust").addEventListener("click", () => showCustomerForm());
        c.addEventListener("click", (e) => {
            const eb = e.target.closest("[data-edit-cust]");
            if (eb) showCustomerForm(JSON.parse(eb.dataset.editCust));
        });
    } catch (err) { c.innerHTML = `<div class="alert alert-danger">${esc(err.message)}</div>`; }
}

// ============ Users ============
async function loadAdminUsers(c) {
    try {
        const items = await API.get("/api/users");
        let html = `<div class="table-responsive"><table class="table table-sm"><thead><tr><th>ID</th><th>Логін</th><th>Роль</th><th>Активний</th><th>Клієнт</th><th>Дії</th></tr></thead><tbody>`;
        for (const u of items) {
            html += `<tr><td>${u.id}</td><td>${esc(u.username)}</td>
                <td>${roleLabel(u.role)}</td>
                <td>${u.is_active ? '<i class="bi bi-check-circle text-success"></i>' : '<i class="bi bi-x-circle text-danger"></i>'}</td>
                <td>${u.first_name ? esc(u.first_name + " " + u.last_name) : "—"}</td>
                <td><button class="btn btn-sm btn-outline-primary" data-edit-user='${JSON.stringify(u).replace(/'/g,"&#39;")}'><i class="bi bi-pencil"></i></button></td></tr>`;
        }
        html += `</tbody></table></div>`;
        c.innerHTML = html;

        c.addEventListener("click", (e) => {
            const eb = e.target.closest("[data-edit-user]");
            if (eb) showUserForm(JSON.parse(eb.dataset.editUser));
        });
    } catch (err) { c.innerHTML = `<div class="alert alert-danger">${esc(err.message)}</div>`; }
}

// ============ Generic forms ============
function showSimpleForm(type, data) {
    let existing = document.getElementById("simpleFormModal");
    if (existing) existing.remove();

    const isEdit = !!data;
    let fieldsHtml = "", title = "", url = "", method = "POST";

    if (type === "destination") {
        title = isEdit ? "Редагувати напрямок" : "Додати напрямок";
        url = isEdit ? `/api/destinations/${data.id}` : "/api/destinations";
        method = isEdit ? "PUT" : "POST";
        fieldsHtml = `
            <div class="mb-2"><label class="form-label">Країна</label><input class="form-control" name="country" value="${esc(data?.country||"")}" required></div>
            <div class="mb-2"><label class="form-label">Місто</label><input class="form-control" name="city" value="${esc(data?.city||"")}" required></div>
            <div class="mb-2"><label class="form-label">Опис</label><textarea class="form-control" name="description" rows="2">${esc(data?.description||"")}</textarea></div>
        `;
    } else if (type === "provider") {
        title = isEdit ? "Редагувати постачальника" : "Додати постачальника";
        url = isEdit ? `/api/providers/${data.id}` : "/api/providers";
        method = isEdit ? "PUT" : "POST";
        fieldsHtml = `
            <div class="mb-2"><label class="form-label">Назва</label><input class="form-control" name="name" value="${esc(data?.name||"")}" required></div>
            <div class="mb-2"><label class="form-label">Контактна особа</label><input class="form-control" name="contact_person" value="${esc(data?.contact_person||"")}"></div>
            <div class="mb-2"><label class="form-label">Телефон</label><input class="form-control" name="phone" value="${esc(data?.phone||"")}"></div>
            <div class="mb-2"><label class="form-label">Email</label><input class="form-control" name="email" type="email" value="${esc(data?.email||"")}"></div>
        `;
    }

    const html = `
    <div class="modal fade" id="simpleFormModal" tabindex="-1">
        <div class="modal-dialog"><div class="modal-content">
            <div class="modal-header"><h5 class="modal-title">${title}</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="simpleForm"><div class="modal-body">${fieldsHtml}</div>
            <div class="modal-footer">
                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Скасувати</button>
                <button type="submit" class="btn btn-primary">Зберегти</button>
            </div></form>
        </div></div>
    </div>`;
    document.body.insertAdjacentHTML("beforeend", html);
    const modal = new bootstrap.Modal(document.getElementById("simpleFormModal"));
    modal.show();

    document.getElementById("simpleForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const body = Object.fromEntries(fd.entries());
        try {
            if (method === "PUT") await API.put(url, body);
            else await API.post(url, body);
            showToast("Збережено", "success");
            modal.hide();
            loadAdminTab();
        } catch (err) { showToast(err.message, "danger"); }
    });
}

function showCustomerForm(data) {
    let existing = document.getElementById("simpleFormModal");
    if (existing) existing.remove();

    const isEdit = !!data;
    const html = `
    <div class="modal fade" id="simpleFormModal" tabindex="-1">
        <div class="modal-dialog"><div class="modal-content">
            <div class="modal-header"><h5 class="modal-title">${isEdit?"Редагувати":"Додати"} клієнта</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="simpleForm"><div class="modal-body">
                <div class="mb-2"><label class="form-label">Ім'я</label><input class="form-control" name="first_name" value="${esc(data?.first_name||"")}" required></div>
                <div class="mb-2"><label class="form-label">Прізвище</label><input class="form-control" name="last_name" value="${esc(data?.last_name||"")}" required></div>
                <div class="mb-2"><label class="form-label">Телефон</label><input class="form-control" name="phone" value="${esc(data?.phone||"")}" required></div>
                <div class="mb-2"><label class="form-label">Email</label><input class="form-control" name="email" type="email" value="${esc(data?.email||"")}"></div>
                <div class="mb-2"><label class="form-label">Дата народження</label><input class="form-control" name="date_of_birth" type="date" value="${data?.date_of_birth?.split("T")[0]||""}"></div>
                <div class="mb-2"><label class="form-label">Паспорт</label><input class="form-control" name="passport_number" value="${esc(data?.passport_number||"")}"></div>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Скасувати</button>
                <button type="submit" class="btn btn-primary">Зберегти</button>
            </div></form>
        </div></div>
    </div>`;
    document.body.insertAdjacentHTML("beforeend", html);
    const modal = new bootstrap.Modal(document.getElementById("simpleFormModal"));
    modal.show();

    document.getElementById("simpleForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const body = Object.fromEntries(fd.entries());
        if (!body.email) body.email = null;
        if (!body.date_of_birth) body.date_of_birth = null;
        if (!body.passport_number) body.passport_number = null;
        try {
            if (isEdit) await API.put(`/api/customers/${data.id}`, body);
            else await API.post("/api/customers", body);
            showToast("Збережено", "success");
            modal.hide();
            loadAdminTab();
        } catch (err) { showToast(err.message, "danger"); }
    });
}

function showUserForm(u) {
    let existing = document.getElementById("simpleFormModal");
    if (existing) existing.remove();

    const html = `
    <div class="modal fade" id="simpleFormModal" tabindex="-1">
        <div class="modal-dialog"><div class="modal-content">
            <div class="modal-header"><h5 class="modal-title">Редагувати користувача: ${esc(u.username)}</h5><button type="button" class="btn-close" data-bs-dismiss="modal"></button></div>
            <form id="simpleForm"><div class="modal-body">
                <div class="mb-2"><label class="form-label">Роль</label>
                    <select class="form-select" name="role">
                        <option value="customer" ${u.role==="customer"?"selected":""}>Клієнт</option>
                        <option value="manager" ${u.role==="manager"?"selected":""}>Менеджер</option>
                        <option value="admin" ${u.role==="admin"?"selected":""}>Адміністратор</option>
                    </select>
                </div>
                <div class="form-check mb-2">
                    <input class="form-check-input" type="checkbox" name="is_active" ${u.is_active?"checked":""}>
                    <label class="form-check-label">Активний</label>
                </div>
            </div>
            <div class="modal-footer">
                <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Скасувати</button>
                <button type="submit" class="btn btn-primary">Зберегти</button>
            </div></form>
        </div></div>
    </div>`;
    document.body.insertAdjacentHTML("beforeend", html);
    const modal = new bootstrap.Modal(document.getElementById("simpleFormModal"));
    modal.show();

    document.getElementById("simpleForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
            await API.put(`/api/users/${u.id}`, {
                role: fd.get("role"),
                is_active: !!fd.get("is_active"),
            });
            showToast("Збережено", "success");
            modal.hide();
            loadAdminTab();
        } catch (err) { showToast(err.message, "danger"); }
    });
}

async function deleteItem(url) {
    if (!confirm("Видалити цей запис?")) return;
    try {
        await API.del(url);
        showToast("Видалено", "success");
        loadAdminTab();
    } catch (err) { showToast(err.message, "danger"); }
}

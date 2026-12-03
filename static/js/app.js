/**
 * app.js — main SPA controller: auth, navigation, catalog.
 */

let currentUser = null;
let currentPage = "catalog";

// ============ Init ============
document.addEventListener("DOMContentLoaded", async () => {
    await checkAuth();
    setupNavigation();
    setupAuthForms();
    showPage("catalog");
});

// ============ Auth ============

async function checkAuth() {
    try {
        const data = await API.get("/api/auth/me");
        setUser(data.user);
    } catch {
        setUser(null);
    }
}

function setUser(user) {
    currentUser = user;
    const navAuth = document.getElementById("navAuth");
    const navUser = document.getElementById("navUser");
    const navLinks = document.getElementById("navLinks");

    if (user) {
        navAuth.classList.add("d-none");
        navUser.classList.remove("d-none");
        document.getElementById("navUsername").textContent =
            `${user.first_name || user.username} (${roleLabel(user.role)})`;
        renderNavLinks(user.role);
    } else {
        navAuth.classList.remove("d-none");
        navUser.classList.add("d-none");
        renderNavLinks(null);
    }
}

function roleLabel(role) {
    return { customer: "Клієнт", manager: "Менеджер", admin: "Адміністратор" }[role] || role;
}

function renderNavLinks(role) {
    const nav = document.getElementById("navLinks");
    let html = `<li class="nav-item"><a class="nav-link" href="#" data-page="catalog">Каталог</a></li>`;

    if (role === "customer" || role === "manager" || role === "admin") {
        html += `<li class="nav-item"><a class="nav-link" href="#" data-page="bookings">${role === "customer" ? "Мої бронювання" : "Бронювання"}</a></li>`;
    }
    if (role === "manager" || role === "admin") {
        html += `<li class="nav-item"><a class="nav-link" href="#" data-page="reports">Звіти</a></li>`;
    }
    if (role === "admin") {
        html += `<li class="nav-item"><a class="nav-link" href="#" data-page="admin">Адміністрування</a></li>`;
    }

    nav.innerHTML = html;
}

function setupAuthForms() {
    document.getElementById("loginForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            const data = await API.post("/api/auth/login", {
                username: document.getElementById("loginUsername").value,
                password: document.getElementById("loginPassword").value,
            });
            setUser(data.user);
            bootstrap.Modal.getInstance(document.getElementById("loginModal")).hide();
            document.getElementById("loginForm").reset();
            showToast("Вхід успішний", "success");
            showPage("catalog");
        } catch (err) {
            showToast(err.message, "danger");
        }
    });

    document.getElementById("registerForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await API.post("/api/auth/register", {
                username: document.getElementById("regUsername").value,
                password: document.getElementById("regPassword").value,
                first_name: document.getElementById("regFirstName").value,
                last_name: document.getElementById("regLastName").value,
                phone: document.getElementById("regPhone").value,
                email: document.getElementById("regEmail").value || null,
            });
            await checkAuth();
            bootstrap.Modal.getInstance(document.getElementById("registerModal")).hide();
            document.getElementById("registerForm").reset();
            showToast("Реєстрація успішна", "success");
            showPage("catalog");
        } catch (err) {
            showToast(err.message, "danger");
        }
    });

    document.getElementById("btnLogout").addEventListener("click", async () => {
        await API.post("/api/auth/logout");
        setUser(null);
        showToast("Ви вийшли з системи", "info");
        showPage("catalog");
    });
}

// ============ Navigation ============

function setupNavigation() {
    document.getElementById("navLinks").addEventListener("click", (e) => {
        if (e.target.matches("[data-page]")) {
            e.preventDefault();
            showPage(e.target.dataset.page);
        }
    });
}

function showPage(page) {
    currentPage = page;
    // Hide all pages
    document.querySelectorAll("#mainContent > div").forEach(el => el.classList.add("d-none"));

    // Update active nav link
    document.querySelectorAll("#navLinks .nav-link").forEach(el => {
        el.classList.toggle("active", el.dataset.page === page);
    });

    const container = document.getElementById("page" + page.charAt(0).toUpperCase() + page.slice(1));
    if (container) {
        container.classList.remove("d-none");
    }

    // Load page content
    switch (page) {
        case "catalog":
            loadCatalog();
            break;
        case "bookings":
            if (typeof loadBookings === "function") loadBookings();
            break;
        case "admin":
            if (typeof loadAdmin === "function") loadAdmin();
            break;
        case "reports":
            if (typeof loadReports === "function") loadReports();
            break;
    }
}

// Catalog is implemented in catalog.js (loadCatalog + renderCatalogCards).

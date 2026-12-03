/**
 * api.js — shared fetch wrapper with error handling and XSS escaping.
 */

const API = {
    /** Send a JSON request and return parsed response. */
    async request(url, options = {}) {
        const defaults = {
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
        };
        const opts = { ...defaults, ...options };
        if (opts.body && typeof opts.body === "object") {
            opts.body = JSON.stringify(opts.body);
        }
        try {
            const resp = await fetch(url, opts);
            const data = await resp.json().catch(() => null);
            if (!resp.ok) {
                const msg = (data && data.error) || `Помилка ${resp.status}`;
                throw new ApiError(msg, resp.status, data);
            }
            return data;
        } catch (err) {
            if (err instanceof ApiError) throw err;
            throw new ApiError("Помилка з'єднання з сервером", 0);
        }
    },

    get(url)          { return this.request(url); },
    post(url, body)   { return this.request(url, { method: "POST", body }); },
    put(url, body)    { return this.request(url, { method: "PUT", body }); },
    patch(url, body)  { return this.request(url, { method: "PATCH", body }); },
    del(url)          { return this.request(url, { method: "DELETE" }); },
};

class ApiError extends Error {
    constructor(message, status, data) {
        super(message);
        this.status = status;
        this.data = data;
    }
}

/** Escape HTML to prevent XSS. */
function esc(str) {
    if (str == null) return "";
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

/** Show a Bootstrap toast. type: 'success' | 'danger' | 'warning' | 'info' */
function showToast(message, type = "info") {
    const container = document.getElementById("toastContainer");
    const id = "toast-" + Date.now();
    const bgClass = {
        success: "text-bg-success",
        danger: "text-bg-danger",
        warning: "text-bg-warning",
        info: "text-bg-info",
    }[type] || "text-bg-info";

    container.insertAdjacentHTML("beforeend", `
        <div id="${id}" class="toast align-items-center ${bgClass} border-0" role="alert">
            <div class="d-flex">
                <div class="toast-body">${esc(message)}</div>
                <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
            </div>
        </div>
    `);
    const el = document.getElementById(id);
    const toast = new bootstrap.Toast(el, { delay: 4000 });
    toast.show();
    el.addEventListener("hidden.bs.toast", () => el.remove());
}

/** Format number as price. */
function formatPrice(n) {
    return Number(n).toLocaleString("uk-UA", { minimumFractionDigits: 2 }) + " грн";
}

/** Return Bootstrap badge class for booking status. */
function statusBadge(status) {
    const labels = {
        new: "Нове",
        confirmed: "Підтверджене",
        paid: "Оплачене",
        cancelled: "Скасоване",
        completed: "Завершене",
    };
    return `<span class="badge badge-${status}">${labels[status] || status}</span>`;
}

/** Service type label in Ukrainian. */
function serviceTypeLabel(t) {
    const m = {
        tour: "Тур",
        accommodation: "Проживання",
        transfer: "Трансфер",
        excursion: "Екскурсія",
        insurance: "Страхування",
    };
    return m[t] || t;
}

/** Format date/datetime to DD.MM.YYYY; never return undefined. */
function formatDate(d) {
    if (d == null || d === "") return "-";

    if (d instanceof Date) {
        if (isNaN(d.getTime())) return "-";
        return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
    }

    const s = String(d).trim();
    if (!s || s === "null" || s === "undefined") return "-";

    // ISO: 2026-12-03 or 2026-12-03T10:00:00
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return `${iso[3]}.${iso[2]}.${iso[1]}`;

    // RFC 2822 / HTTP date fallback for older responses.
    const parsed = new Date(s);
    if (!isNaN(parsed.getTime())) {
        return `${String(parsed.getDate()).padStart(2, "0")}.${String(parsed.getMonth() + 1).padStart(2, "0")}.${parsed.getFullYear()}`;
    }

    return s;
}

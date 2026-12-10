const loginPanel = document.querySelector("#admin-login-panel");
const loginForm = document.querySelector("#admin-login-form");
const loginStatus = document.querySelector("#login-status");
const dashboard = document.querySelector("#admin-dashboard");
const adminStatus = document.querySelector("#admin-status");
const catalogInitNotice = document.querySelector("#catalog-init-notice");
const catalogEditor = document.querySelector("#catalog-editor");
const initializeButton = document.querySelector("#initialize-button");
const logoutButton = document.querySelector("#logout-button");
const productForm = document.querySelector("#product-form");
const productFormTitle = document.querySelector("#product-form-title");
const productName = document.querySelector("#product-name");
const productDescription = document.querySelector("#product-description");
const productPrice = document.querySelector("#product-price");
const productImage = document.querySelector("#product-image");
const productImageUrl = document.querySelector("#product-image-url");
const currentImageLabel = document.querySelector("#current-image-label");
const formStatus = document.querySelector("#form-status");
const saveProductButton = document.querySelector("#save-product-button");
const cancelEditButton = document.querySelector("#cancel-edit-button");
const newProductButton = document.querySelector("#new-product-button");
const showProductsButton = document.querySelector("#show-products-button");
const productsSection = document.querySelector("#products-section");
const adminProducts = document.querySelector("#admin-products");
const adminEmpty = document.querySelector("#admin-empty");

let products = [];
let editingId = null;

function setStatus(element, message, isError = false) {
    element.textContent = message;
    element.classList.toggle("is-error", isError);
}

async function request(action, options = {}) {
    const response = await window.fetch(`/api/index?action=${encodeURIComponent(action)}`, {
        cache: "no-store",
        credentials: "same-origin",
        ...options
    });

    let data;
    try {
        data = await response.json();
    } catch {
        throw new Error("El servidor devolvió una respuesta no válida.");
    }

    if (!response.ok) {
        throw new Error(data.error || `El servidor respondió con el estado ${response.status}.`);
    }
    return data;
}

function showLogin() {
    loginPanel.hidden = false;
    dashboard.hidden = true;
}

function showDashboard() {
    loginPanel.hidden = true;
    dashboard.hidden = false;
}

function setEditorMode(mode) {
    const showForm = mode === "new";
    productForm.hidden = !showForm;
    productsSection.hidden = showForm;
    newProductButton.classList.toggle("is-active", showForm);
    showProductsButton.classList.toggle("is-active", !showForm);
}

function resetProductForm() {
    editingId = null;
    productForm.reset();
    productImageUrl.value = "";
    productFormTitle.textContent = "Nuevo producto";
    saveProductButton.innerHTML = '<i class="bi bi-cloud-arrow-up" aria-hidden="true"></i> Guardar producto';
    cancelEditButton.hidden = true;
    currentImageLabel.textContent = "Se aceptan JPG, PNG y WebP. La imagen se guardará en Vercel Blob.";
    setStatus(formStatus, "");
}

function formatPrice(price) {
    return new Intl.NumberFormat("es-UY", {
        style: "currency",
        currency: "UYU"
    }).format(price);
}

function createProductCard(product) {
    const card = document.createElement("article");
    card.className = "admin-product";

    if (product.image) {
        const image = document.createElement("img");
        image.className = "admin-product-image";
        image.src = product.image;
        image.alt = product.name;
        image.loading = "lazy";
        image.addEventListener("error", () => {
            const placeholder = document.createElement("div");
            placeholder.className = "admin-product-placeholder";
            placeholder.textContent = "Imagen no disponible";
            image.replaceWith(placeholder);
        }, { once: true });
        card.append(image);
    } else {
        const placeholder = document.createElement("div");
        placeholder.className = "admin-product-placeholder";
        placeholder.textContent = "Sin imagen";
        card.append(placeholder);
    }

    const info = document.createElement("div");
    info.className = "admin-product-info";
    const title = document.createElement("h3");
    title.textContent = product.name;
    const description = document.createElement("p");
    description.textContent = product.description;
    info.append(title, description);
    if (typeof product.price === "number") {
        const price = document.createElement("p");
        price.className = "product-price";
        price.textContent = formatPrice(product.price);
        info.append(price);
    }
    card.append(info);

    const actions = document.createElement("div");
    actions.className = "admin-product-actions";
    const editButton = document.createElement("button");
    editButton.className = "admin-action";
    editButton.type = "button";
    editButton.dataset.action = "edit";
    editButton.dataset.productId = product.id;
    editButton.innerHTML = '<i class="bi bi-pencil" aria-hidden="true"></i> Editar';

    const deleteButton = document.createElement("button");
    deleteButton.className = "admin-action admin-action--delete";
    deleteButton.type = "button";
    deleteButton.dataset.action = "delete";
    deleteButton.dataset.productId = product.id;
    deleteButton.innerHTML = '<i class="bi bi-trash" aria-hidden="true"></i> Eliminar';
    actions.append(editButton, deleteButton);
    card.append(actions);
    return card;
}

function renderProducts() {
    adminProducts.replaceChildren();
    adminEmpty.hidden = products.length > 0;
    products.forEach((product) => adminProducts.append(createProductCard(product)));
}

async function loadAdminCatalog() {
    const catalog = await request("admin-catalog");
    products = catalog.products;
    catalogInitNotice.hidden = !catalog.needsInitialization;
    catalogEditor.hidden = catalog.needsInitialization;
    renderProducts();
    if (catalog.needsInitialization) {
        setStatus(adminStatus, "Inicia la migración para empezar a guardar cambios.");
    } else {
        setStatus(adminStatus, "Catálogo conectado.");
    }
}

function beginEdit(product) {
    editingId = product.id;
    productName.value = product.name;
    productDescription.value = product.description;
    productPrice.value = typeof product.price === "number" ? String(product.price) : "";
    productImage.value = "";
    productImageUrl.value = product.image || "";
    productFormTitle.textContent = "Editar producto";
    saveProductButton.innerHTML = '<i class="bi bi-cloud-arrow-up" aria-hidden="true"></i> Guardar cambios';
    cancelEditButton.hidden = false;
    currentImageLabel.textContent = product.image
        ? "Si no eliges otra imagen, se conservará la imagen actual."
        : "Este producto aún no tiene imagen.";
    setEditorMode("new");
    productName.focus();
}

async function uploadSelectedImage(file) {
    if (file.size > 4 * 1024 * 1024) {
        throw new Error("La imagen debe pesar 4 MB o menos.");
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        throw new Error("Usa una imagen JPG, PNG o WebP.");
    }

    const result = await request("upload", {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file
    });
    return result.url;
}

async function saveProduct(event) {
    event.preventDefault();
    setStatus(formStatus, "");
    saveProductButton.disabled = true;

    try {
        let image = productImageUrl.value;
        if (productImage.files[0]) {
            setStatus(formStatus, "Subiendo imagen...");
            image = await uploadSelectedImage(productImage.files[0]);
        }

        const product = {
            id: editingId || window.crypto.randomUUID(),
            name: productName.value.trim(),
            description: productDescription.value.trim(),
            image
        };
        if (productPrice.value !== "") {
            product.price = Number(productPrice.value);
        }

        const nextProducts = editingId
            ? products.map((current) => current.id === editingId ? product : current)
            : [...products, product];
        setStatus(formStatus, "Guardando catálogo...");
        const result = await request("admin-catalog", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ products: nextProducts })
        });
        products = result.products;
        renderProducts();
        resetProductForm();
        setStatus(adminStatus, "Producto guardado correctamente.");
        if (Array.isArray(result.warnings) && result.warnings.length) {
            setStatus(adminStatus, result.warnings.join(" "), true);
        }
    } catch (error) {
        setStatus(formStatus, error.message, true);
    } finally {
        saveProductButton.disabled = false;
    }
}

async function handleProductAction(event) {
    const button = event.target.closest("button[data-action]");
    if (!button) return;

    const product = products.find((item) => item.id === button.dataset.productId);
    if (!product) return;

    if (button.dataset.action === "edit") {
        beginEdit(product);
        return;
    }

    if (button.dataset.action !== "delete"
        || !window.confirm(`¿Eliminar "${product.name}" del catálogo?`)) {
        return;
    }

    button.disabled = true;
    try {
        const nextProducts = products.filter((item) => item.id !== product.id);
        const result = await request("admin-catalog", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ products: nextProducts })
        });
        products = result.products;
        renderProducts();
        setStatus(adminStatus, "Producto eliminado del catálogo.");
        if (Array.isArray(result.warnings) && result.warnings.length) {
            setStatus(adminStatus, result.warnings.join(" "), true);
        }
    } catch (error) {
        button.disabled = false;
        setStatus(adminStatus, error.message, true);
    }
}

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    setStatus(loginStatus, "");
    const submitButton = loginForm.querySelector('button[type="submit"]');
    submitButton.disabled = true;

    try {
        await request("login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                username: loginForm.elements.username.value,
                password: loginForm.elements.password.value
            })
        });
        loginForm.reset();
        showDashboard();
        await loadAdminCatalog();
    } catch (error) {
        setStatus(dashboard.hidden ? loginStatus : adminStatus, error.message, true);
    } finally {
        submitButton.disabled = false;
    }
});

logoutButton.addEventListener("click", async () => {
    try {
        await request("logout", { method: "POST" });
        showLogin();
        setStatus(loginStatus, "Sesión cerrada.");
    } catch (error) {
        setStatus(adminStatus, error.message, true);
    }
});

initializeButton.addEventListener("click", async () => {
    initializeButton.disabled = true;
    setStatus(adminStatus, "Migrando productos e imágenes a Vercel Blob...");
    try {
        await request("initialize", { method: "POST" });
        await loadAdminCatalog();
        setStatus(adminStatus, "Catálogo e imágenes migrados correctamente.");
    } catch (error) {
        setStatus(adminStatus, error.message, true);
    } finally {
        initializeButton.disabled = false;
    }
});

productForm.addEventListener("submit", saveProduct);
adminProducts.addEventListener("click", handleProductAction);
newProductButton.addEventListener("click", () => {
    if (editingId) resetProductForm();
    setEditorMode("new");
});
showProductsButton.addEventListener("click", () => setEditorMode("products"));
cancelEditButton.addEventListener("click", () => resetProductForm());

async function startAdmin() {
    showLogin();
    try {
        const session = await request("session");
        if (!session.configured) {
            setStatus(loginStatus, "El panel necesita las variables de administración configuradas en Vercel.", true);
            return;
        }
        if (session.authenticated) {
            showDashboard();
            await loadAdminCatalog();
        }
    } catch (error) {
        setStatus(dashboard.hidden ? loginStatus : adminStatus, error.message, true);
    }
}

void startAdmin();

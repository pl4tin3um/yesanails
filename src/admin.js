import { upload } from "@vercel/blob/client";

const loginPanel = document.querySelector("#admin-login-panel");
const loginForm = document.querySelector("#admin-login-form");
const loginStatus = document.querySelector("#login-status");
const dashboard = document.querySelector("#admin-dashboard");
const adminStatus = document.querySelector("#admin-status");
const homeButton = document.querySelector("#admin-home-button");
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
const productsTab = document.querySelector("#products-tab");
const galleryTab = document.querySelector("#gallery-tab");
const productsPanel = document.querySelector("#products-panel");
const galleryPanel = document.querySelector("#gallery-panel");
const galleryFiles = document.querySelector("#gallery-files");
const galleryUploadButton = document.querySelector("#gallery-upload-button");
const galleryUploadStatus = document.querySelector("#gallery-upload-status");
const adminGalleryList = document.querySelector("#admin-gallery-list");
const adminGalleryEmpty = document.querySelector("#admin-gallery-empty");

let products = [];
let galleryItems = [];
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
    homeButton.hidden = false;
    logoutButton.hidden = true;
}

function showDashboard() {
    loginPanel.hidden = true;
    dashboard.hidden = false;
    homeButton.hidden = true;
    logoutButton.hidden = false;
}

function setEditorMode(mode) {
    const showForm = mode === "new";
    productForm.hidden = !showForm;
    productsSection.hidden = showForm;
    newProductButton.classList.toggle("is-active", showForm);
    showProductsButton.classList.toggle("is-active", !showForm);
}

function setAdminSection(section) {
    const showGallery = section === "gallery";
    productsPanel.hidden = showGallery;
    galleryPanel.hidden = !showGallery;
    productsTab.classList.toggle("is-active", !showGallery);
    galleryTab.classList.toggle("is-active", showGallery);
    productsTab.setAttribute("aria-pressed", String(!showGallery));
    galleryTab.setAttribute("aria-pressed", String(showGallery));
}

function resetProductForm() {
    editingId = null;
    productForm.reset();
    productImageUrl.value = "";
    productFormTitle.textContent = "Nuevo producto";
    saveProductButton.innerHTML = '<i class="bi bi-cloud-arrow-up" aria-hidden="true"></i> Guardar producto';
    cancelEditButton.hidden = true;
    currentImageLabel.textContent = "La imagen se optimizará automáticamente para ocupar menos espacio.";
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

function createAdminGalleryCard(item) {
    const card = document.createElement("article");
    card.className = "admin-gallery-item";

    if (item.type === "video") {
        const video = document.createElement("video");
        video.controls = true;
        video.playsInline = true;
        video.preload = "metadata";
        const source = document.createElement("source");
        source.src = item.url;
        source.type = item.url.toLowerCase().endsWith(".webm") ? "video/webm" : "video/mp4";
        video.append(source);
        card.append(video);
    } else {
        const image = document.createElement("img");
        image.src = item.url;
        image.alt = item.title || "Foto publicada en la galería";
        image.loading = "lazy";
        card.append(image);
    }

    const info = document.createElement("div");
    info.className = "admin-gallery-item-info";
    const title = document.createElement("p");
    title.textContent = item.title || (item.type === "video" ? "Video" : "Foto");
    const deleteButton = document.createElement("button");
    deleteButton.className = "admin-action admin-action--delete";
    deleteButton.type = "button";
    deleteButton.dataset.galleryAction = "delete";
    deleteButton.dataset.galleryId = item.id;
    deleteButton.innerHTML = '<i class="bi bi-trash" aria-hidden="true"></i> Eliminar';
    info.append(title, deleteButton);
    card.append(info);
    return card;
}

function renderAdminGallery() {
    adminGalleryList.replaceChildren(...galleryItems.map(createAdminGalleryCard));
    adminGalleryEmpty.hidden = galleryItems.length > 0;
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

async function loadAdminGallery() {
    const result = await request("admin-gallery");
    galleryItems = result.items;
    renderAdminGallery();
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

async function convertImageToWebp(file) {
    if (!file.type.startsWith("image/")) {
        throw new Error("Selecciona un archivo de imagen válido.");
    }
    if (file.size > 20 * 1024 * 1024) {
        throw new Error("La imagen original debe pesar 20 MB o menos.");
    }

    const objectUrl = URL.createObjectURL(file);
    try {
        const image = new Image();
        image.src = objectUrl;
        try {
            await image.decode();
        } catch {
            throw new Error("No se pudo abrir la imagen. Prueba con otra imagen.");
        }

        const scale = Math.min(1, 2400 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext("2d");
        if (!context) throw new Error("No se pudo optimizar la imagen. Inténtalo de nuevo con otra imagen.");
        context.drawImage(image, 0, 0, canvas.width, canvas.height);

        const webpBlob = await new Promise((resolve) => {
            canvas.toBlob(resolve, "image/webp", 0.82);
        });
        if (!webpBlob) throw new Error("No se pudo optimizar la imagen. Inténtalo de nuevo con otra imagen.");
        if (webpBlob.size > 10 * 1024 * 1024) {
            throw new Error("La imagen optimizada supera el límite de 10 MB. Selecciona una imagen más pequeña.");
        }

        const filename = file.name.replace(/\.[^.]+$/, "") || "imagen";
        return new File([webpBlob], `${filename}.webp`, { type: "image/webp" });
    } finally {
        URL.revokeObjectURL(objectUrl);
    }
}

async function uploadAsset(file, pathname, clientPayload, onUploadProgress) {
    const blob = await upload(pathname, file, {
        access: "public",
        handleUploadUrl: "/api/index?action=upload-token",
        clientPayload,
        contentType: file.type,
        multipart: file.size > 5 * 1024 * 1024,
        onUploadProgress
    });
    return blob.url;
}

async function uploadSelectedImage(file) {
    const webpFile = await convertImageToWebp(file);
    return uploadAsset(
        webpFile,
        `products/${window.crypto.randomUUID()}.webp`,
        "product-image",
        ({ percentage }) => setStatus(formStatus, `Subiendo imagen: ${Math.round(percentage)}%`)
    );
}

function validateGalleryFile(file) {
    if (file.type.startsWith("image/")) {
        if (file.size > 20 * 1024 * 1024) {
            throw new Error(`La imagen "${file.name}" supera el límite original de 20 MB.`);
        }
        return;
    }
    if (!["video/mp4", "video/webm"].includes(file.type)) {
        throw new Error(`"${file.name}" no es compatible. Usa una imagen o un video MP4/WebM.`);
    }
    if (file.size > 100 * 1024 * 1024) {
        throw new Error(`El video "${file.name}" supera el límite de 100 MB.`);
    }
}

async function uploadGalleryFiles() {
    const files = Array.from(galleryFiles.files || []);
    if (!files.length) {
        setStatus(galleryUploadStatus, "Selecciona al menos un archivo.", true);
        return;
    }
    if (files.length > 5) {
        setStatus(galleryUploadStatus, "Puedes subir hasta 5 archivos por vez.", true);
        return;
    }
    if (galleryItems.length + files.length > 500) {
        setStatus(galleryUploadStatus, "La galería llegó al límite de 500 archivos.", true);
        return;
    }

    try {
        files.forEach(validateGalleryFile);
    } catch (error) {
        setStatus(galleryUploadStatus, error.message, true);
        return;
    }

    galleryUploadButton.disabled = true;
    galleryFiles.disabled = true;
    galleryFiles.value = "";
    let completed = 0;
    try {
        for (let index = 0; index < files.length; index += 1) {
            const originalFile = files[index];
            const id = window.crypto.randomUUID();
            const isImage = originalFile.type.startsWith("image/");
            const file = isImage ? await convertImageToWebp(originalFile) : originalFile;
            const extension = isImage ? "webp" : (file.type === "video/webm" ? "webm" : "mp4");
            const clientPayload = isImage ? "gallery-image" : "gallery-video";
            setStatus(galleryUploadStatus, `Subiendo ${index + 1} de ${files.length}: ${originalFile.name}`);
            const url = await uploadAsset(
                file,
                `gallery/${id}.${extension}`,
                clientPayload,
                ({ percentage }) => setStatus(
                    galleryUploadStatus,
                    `Subiendo ${index + 1} de ${files.length}: ${Math.round(percentage)}%`
                )
            );
            const title = originalFile.name.replace(/\.[^.]+$/, "").trim().slice(0, 120);
            const result = await request("admin-gallery", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    items: [{ id, type: isImage ? "image" : "video", url, title }, ...galleryItems]
                })
            });
            galleryItems = result.items;
            renderAdminGallery();
            completed += 1;
            if (Array.isArray(result.warnings) && result.warnings.length) {
                setStatus(galleryUploadStatus, result.warnings.join(" "), true);
            }
        }
        setStatus(galleryUploadStatus, `${files.length} archivo${files.length === 1 ? "" : "s"} publicado${files.length === 1 ? "" : "s"}.`);
    } catch (error) {
        const partialMessage = completed
            ? `Se publicaron ${completed} de ${files.length}. Selecciona de nuevo los archivos pendientes. `
            : "";
        setStatus(galleryUploadStatus, `${partialMessage}${error.message || "No se pudo completar la carga."}`, true);
    } finally {
        galleryUploadButton.disabled = false;
        galleryFiles.disabled = false;
    }
}

async function handleGalleryAction(event) {
    const button = event.target.closest("button[data-gallery-action]");
    if (!button) return;

    const item = galleryItems.find((current) => current.id === button.dataset.galleryId);
    if (!item || !window.confirm("¿Eliminar este medio de la galería?")) return;

    button.disabled = true;
    try {
        const result = await request("admin-gallery", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ items: galleryItems.filter((current) => current.id !== item.id) })
        });
        galleryItems = result.items;
        renderAdminGallery();
        setStatus(galleryUploadStatus, "Medio eliminado de la galería.");
        if (Array.isArray(result.warnings) && result.warnings.length) {
            setStatus(galleryUploadStatus, result.warnings.join(" "), true);
        }
    } catch (error) {
        button.disabled = false;
        setStatus(galleryUploadStatus, error.message, true);
    }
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
        await Promise.all([loadAdminCatalog(), loadAdminGallery()]);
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
    setStatus(adminStatus, "Preparando el catálogo y optimizando las imágenes...");
    try {
        await request("initialize", { method: "POST" });
        await loadAdminCatalog();
        setStatus(adminStatus, "El catálogo está listo para editar.");
    } catch (error) {
        setStatus(adminStatus, error.message, true);
    } finally {
        initializeButton.disabled = false;
    }
});

productForm.addEventListener("submit", saveProduct);
adminProducts.addEventListener("click", handleProductAction);
adminGalleryList.addEventListener("click", handleGalleryAction);
galleryUploadButton.addEventListener("click", uploadGalleryFiles);
productsTab.addEventListener("click", () => setAdminSection("products"));
galleryTab.addEventListener("click", () => setAdminSection("gallery"));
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
            setStatus(loginStatus, "No se pudo abrir el panel. Inténtalo más tarde o contacta al administrador del sitio.", true);
            return;
        }
        if (session.authenticated) {
            showDashboard();
            await Promise.all([loadAdminCatalog(), loadAdminGallery()]);
        }
    } catch (error) {
        setStatus(dashboard.hidden ? loginStatus : adminStatus, error.message, true);
    }
}

void startAdmin();

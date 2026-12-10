const galleryGrid = document.querySelector("#gallery-grid");
const galleryStatus = document.querySelector("#gallery-status");
const galleryEmpty = document.querySelector("#gallery-empty");
const galleryPagination = document.querySelector("#gallery-pagination");
const galleryPageCount = document.querySelector("#gallery-page-count");
const previousPageButton = document.querySelector("#gallery-previous");
const nextPageButton = document.querySelector("#gallery-next");
const itemsPerPage = 5;

let galleryItems = [];
let currentPage = 1;

function createGalleryCard(item) {
    const card = document.createElement("article");
    card.className = "gallery-card";

    if (item.type === "video") {
        const video = document.createElement("video");
        video.controls = true;
        video.playsInline = true;
        video.preload = "metadata";
        video.setAttribute("aria-label", item.title || "Video de Yesá Nails");
        const source = document.createElement("source");
        source.src = item.url;
        source.type = item.url.toLowerCase().endsWith(".webm") ? "video/webm" : "video/mp4";
        video.append(source);
        card.append(video);
    } else {
        const image = document.createElement("img");
        image.src = item.url;
        image.alt = item.title || "Trabajo de Yesá Nails";
        image.loading = "lazy";
        card.append(image);
    }

    if (item.title) {
        const caption = document.createElement("p");
        caption.className = "gallery-caption";
        caption.textContent = item.title;
        card.append(caption);
    }
    return card;
}

function renderGallery() {
    const pageCount = Math.ceil(galleryItems.length / itemsPerPage);
    currentPage = Math.min(currentPage, Math.max(pageCount, 1));
    const start = (currentPage - 1) * itemsPerPage;
    const pageItems = galleryItems.slice(start, start + itemsPerPage);

    galleryGrid.replaceChildren(...pageItems.map(createGalleryCard));
    galleryEmpty.hidden = galleryItems.length > 0;
    galleryPagination.hidden = pageCount <= 1;
    galleryPageCount.textContent = `Página ${currentPage} de ${pageCount}`;
    previousPageButton.disabled = currentPage <= 1;
    nextPageButton.disabled = currentPage >= pageCount;
}

previousPageButton.addEventListener("click", () => {
    if (currentPage <= 1) return;
    currentPage -= 1;
    renderGallery();
});

nextPageButton.addEventListener("click", () => {
    if (currentPage >= Math.ceil(galleryItems.length / itemsPerPage)) return;
    currentPage += 1;
    renderGallery();
});

async function loadGallery() {
    try {
        const response = await window.fetch("/api/index?action=gallery", {
            cache: "no-store"
        });
        if (!response.headers.get("content-type")?.includes("application/json")) {
            throw new Error("La galería no está disponible en este momento.");
        }
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.error || "No se pudo cargar la galería.");
        }
        galleryItems = Array.isArray(data.items) ? data.items : [];
        renderGallery();
    } catch (error) {
        galleryStatus.textContent = error.message || "No se pudo cargar la galería.";
        galleryStatus.classList.add("is-error");
        galleryEmpty.hidden = true;
    }
}

void loadGallery();

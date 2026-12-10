const storeProducts = document.querySelector("#store-products");
const storeEmpty = document.querySelector("#store-empty");
const storeStatus = document.querySelector("#store-status");

function setStoreStatus(message, isError) {
    storeStatus.textContent = message;
    storeStatus.classList.toggle("is-error", isError);
}

function createStoreImage(product) {
    if (product.image) {
        const image = document.createElement("img");
        image.className = "store-product-image";
        image.src = product.image;
        image.alt = product.name;
        image.loading = "lazy";
        image.decoding = "async";
        image.addEventListener("error", () => {
            const placeholder = document.createElement("div");
            placeholder.className = "store-product-image store-product-placeholder";
            placeholder.textContent = "No se pudo cargar la imagen";
            image.replaceWith(placeholder);
        }, { once: true });

        return image;
    }

    const placeholder = document.createElement("div");
    placeholder.className = "store-product-image store-product-placeholder";
    placeholder.textContent = "Foto pendiente";
    placeholder.setAttribute("role", "img");
    placeholder.setAttribute("aria-label", `Foto pendiente de ${product.name}`);

    return placeholder;
}

function createStoreCard(product) {
    const card = document.createElement("article");
    card.className = "store-card";
    card.append(createStoreImage(product));

    const title = document.createElement("h2");
    title.textContent = product.name;
    card.append(title);

    const description = document.createElement("p");
    description.textContent = product.description;
    card.append(description);

    if (typeof product.price === "number") {
        const price = document.createElement("p");
        price.className = "product-price";
        price.textContent = new Intl.NumberFormat("es-UY", {
            style: "currency",
            currency: "UYU"
        }).format(product.price);
        card.append(price);
    }

    const contactLink = document.createElement("a");
    contactLink.className = "button";
    contactLink.href = `https://wa.me/59899026476?text=${encodeURIComponent(`Hola, quiero consultar por ${product.name}`)}`;
    contactLink.target = "_blank";
    contactLink.rel = "noopener noreferrer";

    const icon = document.createElement("i");
    icon.className = "bi bi-whatsapp";
    icon.setAttribute("aria-hidden", "true");
    contactLink.append(icon, document.createTextNode(" Consultar"));
    card.append(contactLink);

    return card;
}

async function renderStore() {
    storeProducts.replaceChildren();

    try {
        const products = await window.yesaNailsCatalog.loadProducts();
        storeEmpty.hidden = products.length > 0;
        products.forEach((product) => storeProducts.append(createStoreCard(product)));
        setStoreStatus("", false);
    } catch (error) {
        storeEmpty.hidden = true;
        setStoreStatus(`No se pudo cargar el catálogo: ${error.message}`, true);
    }
}

void renderStore();

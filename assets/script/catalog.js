(() => {
    function isProduct(value) {
        return value !== null
            && typeof value === "object"
            && typeof value.name === "string"
            && typeof value.description === "string"
            && (value.price === undefined
                || value.price === null
                || (typeof value.price === "number"
                    && Number.isFinite(value.price)
                    && value.price >= 0))
            && (value.image === undefined || typeof value.image === "string");
    }

    async function loadProducts() {
        const response = await window.fetch("/api/index?action=products", { cache: "no-store" });
        if (!response.ok) {
            throw new Error(`El servidor respondió con el estado ${response.status}.`);
        }

        const catalog = await response.json();

        if (catalog === null
            || typeof catalog !== "object"
            || !Array.isArray(catalog.products)
            || !catalog.products.every(isProduct)) {
            throw new Error("El catálogo publicado tiene un formato inesperado.");
        }

        return catalog.products.map((product) => ({
            ...product,
            image: product.image || ""
        }));
    }

    window.yesaNailsCatalog = Object.freeze({
        loadProducts
    });
})();

const shareButton = document.querySelector("#share-button");
const shareStatus = document.querySelector("#share-status");

shareButton.addEventListener("click", async () => {
    const shareData = {
        title: document.title,
        text: "yesa Nails",
        url: window.location.href
    };

    if (navigator.share) {
        try {
            await navigator.share(shareData);
            shareStatus.textContent = "Página compartida.";
        } catch (error) {
            if (error.name !== "AbortError") {
                shareStatus.textContent = "No se pudo compartir la página.";
            }
        }
        return;
    }

    try {
        if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(shareData.url);
        } else {
            const urlField = document.createElement("textarea");
            urlField.value = shareData.url;
            urlField.setAttribute("readonly", "");
            urlField.style.position = "fixed";
            urlField.style.opacity = "0";
            document.body.appendChild(urlField);
            urlField.select();
            const copied = document.execCommand("copy");
            urlField.remove();

            if (!copied) {
                throw new Error("No se pudo copiar el enlace.");
            }
        }

        shareStatus.textContent = "Enlace copiado al portapapeles.";
    } catch (error) {
        shareStatus.textContent = "No se pudo copiar el enlace.";
    }
});

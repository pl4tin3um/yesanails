import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { createRequire } from "node:module";
import { del, get, put, putImage } from "@vercel/blob";
import { handleUpload } from "@vercel/blob/client";

const require = createRequire(import.meta.url);
const seedCatalog = require("../data/products.json");
const SESSION_COOKIE = "yesa_admin_session";
const SESSION_TTL_SECONDS = 8 * 60 * 60;
const CATALOG_PATH = "catalog/products.json";
const GALLERY_PATH = "catalog/gallery.json";
const MAX_JSON_BYTES = 1024 * 1024;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_GALLERY_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_GALLERY_VIDEO_BYTES = 100 * 1024 * 1024;
const MAX_GALLERY_ITEMS = 500;
const UUID_PATTERN = "[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";

export const config = {
    api: {
        bodyParser: false
    }
};

class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function sendJson(res, status, value, headers = {}) {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    for (const [name, content] of Object.entries(headers)) {
        res.setHeader(name, content);
    }
    res.end(JSON.stringify(value));
}

function requireEnvironment(names) {
    const missing = names.filter((name) => !process.env[name]);
    if (missing.length) {
        throw new HttpError(503, "El panel aún no está configurado. Revisa las variables de entorno de Vercel.");
    }
}

function adminConfigurationReady() {
    return Boolean(
        process.env.ADMIN_USERNAME
        && process.env.ADMIN_PASSWORD?.length >= 8
        && process.env.ADMIN_SESSION_SECRET?.length >= 32
    );
}

function requireBlobStore() {
    if (!process.env.BLOB_STORE_ID && !process.env.BLOB_READ_WRITE_TOKEN) {
        throw new HttpError(503, "Conecta un almacenamiento Vercel Blob al proyecto antes de usar el catálogo.");
    }
}

function requireUploadToken() {
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
        throw new HttpError(503, "Activa BLOB_READ_WRITE_TOKEN en la conexión de Vercel Blob para permitir cargas grandes.");
    }
}

function sameOrigin(req) {
    const origin = req.headers.origin;
    const hostHeader = req.headers["x-forwarded-host"] || req.headers.host;
    if (!origin || !hostHeader) return false;

    try {
        const originUrl = new URL(origin);
        const requestHost = String(hostHeader).split(",")[0].trim();
        return (originUrl.protocol === "https:" || originUrl.protocol === "http:")
            && originUrl.host.toLowerCase() === requestHost.toLowerCase();
    } catch {
        return false;
    }
}

function requireSameOrigin(req) {
    if (!sameOrigin(req)) {
        throw new HttpError(403, "Solicitud no permitida.");
    }
}

function constantTimeEqual(left, right) {
    const leftHash = createHash("sha256").update(String(left)).digest();
    const rightHash = createHash("sha256").update(String(right)).digest();
    return timingSafeEqual(leftHash, rightHash);
}

function createSessionToken(email) {
    const payload = Buffer.from(JSON.stringify({
        sub: email,
        exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS
    })).toString("base64url");
    const signature = createHmac("sha256", process.env.ADMIN_SESSION_SECRET)
        .update(payload)
        .digest("base64url");
    return `${payload}.${signature}`;
}

function sessionUsername(req) {
    if (!adminConfigurationReady()) return null;

    const cookieHeader = req.headers.cookie || "";
    const cookie = cookieHeader.split(";").map((part) => part.trim())
        .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
    if (!cookie) return null;

    const token = cookie.slice(SESSION_COOKIE.length + 1);
    const [payload, signature, extra] = token.split(".");
    if (!payload || !signature || extra) return null;

    const expected = createHmac("sha256", process.env.ADMIN_SESSION_SECRET)
        .update(payload)
        .digest("base64url");
    if (!constantTimeEqual(signature, expected)) return null;

    try {
        const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
        if (session.sub !== process.env.ADMIN_USERNAME.trim().toLowerCase()
            || session.exp <= Math.floor(Date.now() / 1000)) {
            return null;
        }
        return session.sub;
    } catch {
        return null;
    }
}

function setSessionCookie(res, token, maxAge = SESSION_TTL_SECONDS) {
    const secure = process.env.VERCEL === "1" ? "; Secure" : "";
    res.setHeader(
        "Set-Cookie",
        `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`
    );
}

function requireAdmin(req) {
    if (!sessionUsername(req)) {
        throw new HttpError(401, "Inicia sesión para continuar.");
    }
}

async function readBody(req, maxBytes) {
    const chunks = [];
    let length = 0;

    for await (const chunk of req) {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        length += buffer.length;
        if (length > maxBytes) {
            throw new HttpError(413, "El archivo o la solicitud supera el tamaño permitido.");
        }
        chunks.push(buffer);
    }

    return Buffer.concat(chunks);
}

async function readJsonBody(req, maxBytes = MAX_JSON_BYTES) {
    const contentType = String(req.headers["content-type"] || "").toLowerCase();
    if (!contentType.includes("application/json")) {
        throw new HttpError(415, "Se esperaba una solicitud JSON.");
    }

    const body = await readBody(req, maxBytes);
    try {
        return JSON.parse(body.toString("utf8"));
    } catch {
        throw new HttpError(400, "El contenido JSON no es válido.");
    }
}

function isPublicBlobUrl(value) {
    try {
        const url = new URL(value);
        return url.protocol === "https:"
            && url.hostname.endsWith(".public.blob.vercel-storage.com");
    } catch {
        return false;
    }
}

function normalizeGallery(value) {
    if (!Array.isArray(value) || value.length > MAX_GALLERY_ITEMS) {
        throw new HttpError(400, "La galería debe contener hasta 500 fotos y videos.");
    }

    const ids = new Set();
    return value.map((item) => {
        if (!item || typeof item !== "object" || Array.isArray(item)) {
            throw new HttpError(400, "Hay un elemento de galería con datos no válidos.");
        }

        const id = typeof item.id === "string" ? item.id.trim() : "";
        const type = item.type;
        const urlValue = typeof item.url === "string" ? item.url.trim() : "";
        const title = typeof item.title === "string" ? item.title.trim() : "";
        if (!new RegExp(`^${UUID_PATTERN}$`).test(id) || ids.has(id)) {
            throw new HttpError(400, "Cada elemento de la galería debe tener un identificador único.");
        }
        if (!isPublicBlobUrl(urlValue) || title.length > 120) {
            throw new HttpError(400, "La galería solo admite medios públicos de Vercel Blob.");
        }

        const url = new URL(urlValue);
        const imagePath = new RegExp(`^/gallery/${UUID_PATTERN}\\.webp$`);
        const videoPath = new RegExp(`^/gallery/${UUID_PATTERN}\\.(mp4|webm)$`);
        const isImage = type === "image" && imagePath.test(url.pathname);
        const isVideo = type === "video" && videoPath.test(url.pathname);
        if (url.search || url.hash || (!isImage && !isVideo) || !url.pathname.includes(`/${id}.`)) {
            throw new HttpError(400, "El formato o la ruta de un medio de la galería no es válido.");
        }

        ids.add(id);
        return { id, type, url: urlValue, title };
    });
}

function normalizeProducts(value, allowSeedImages = false) {
    if (!Array.isArray(value) || value.length > 200) {
        throw new HttpError(400, "El catálogo debe ser una lista de hasta 200 productos.");
    }

    const ids = new Set();
    return value.map((product) => {
        if (!product || typeof product !== "object" || Array.isArray(product)) {
            throw new HttpError(400, "Hay un producto con datos no válidos.");
        }

        const id = typeof product.id === "string" ? product.id.trim() : "";
        const name = typeof product.name === "string" ? product.name.trim() : "";
        const description = typeof product.description === "string" ? product.description.trim() : "";
        const image = typeof product.image === "string" ? product.image.trim() : "";
        const isSeedPath = allowSeedImages
            && /^\/assets\/imgs\/products\/[A-Za-z0-9._-]+$/.test(image);

        if (!id || id.length > 100 || ids.has(id)) {
            throw new HttpError(400, "Cada producto debe tener un identificador único.");
        }
        if (!name || name.length > 120 || !description || description.length > 1000) {
            throw new HttpError(400, "Revisa el nombre y la descripción de cada producto.");
        }
        if (image && !isPublicBlobUrl(image) && !isSeedPath) {
            throw new HttpError(400, "Las imágenes deben cargarse en Vercel Blob.");
        }

        ids.add(id);
        const normalized = { id, name, description, image };
        if (product.price !== undefined && product.price !== null && product.price !== "") {
            if (!Number.isSafeInteger(product.price) || product.price < 0) {
                throw new HttpError(400, "El precio debe ser un número entero mayor o igual a cero.");
            }
            normalized.price = product.price;
        }
        return normalized;
    });
}

function getSeedProducts() {
    return normalizeProducts(seedCatalog.products, true);
}

async function readStoredCatalog() {
    requireBlobStore();
    const blob = await get(CATALOG_PATH, { access: "public", useCache: false });
    if (!blob) return null;

    const text = await new Response(blob.stream).text();
    try {
        const catalog = JSON.parse(text);
        return normalizeProducts(catalog?.products, false);
    } catch {
        throw new HttpError(500, "El catálogo guardado no tiene un formato válido.");
    }
}

async function saveCatalog(products) {
    requireBlobStore();
    const normalized = normalizeProducts(products, false);
    await put(CATALOG_PATH, JSON.stringify({ products: normalized }), {
        access: "public",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json; charset=utf-8",
        cacheControlMaxAge: 60
    });
    return normalized;
}

async function readStoredGallery() {
    requireBlobStore();
    const blob = await get(GALLERY_PATH, { access: "public", useCache: false });
    if (!blob) return null;

    const text = await new Response(blob.stream).text();
    try {
        return normalizeGallery(JSON.parse(text)?.items);
    } catch {
        throw new HttpError(500, "La galería guardada no tiene un formato válido.");
    }
}

async function saveGallery(items) {
    requireBlobStore();
    const normalized = normalizeGallery(items);
    await put(GALLERY_PATH, JSON.stringify({ items: normalized }), {
        access: "public",
        addRandomSuffix: false,
        allowOverwrite: true,
        contentType: "application/json; charset=utf-8",
        cacheControlMaxAge: 60
    });
    return normalized;
}

function detectImageType(buffer) {
    if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
        return "image/jpeg";
    }
    if (buffer.length >= 8
        && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
        return "image/png";
    }
    if (buffer.length >= 12
        && buffer.toString("ascii", 0, 4) === "RIFF"
        && buffer.toString("ascii", 8, 12) === "WEBP") {
        return "image/webp";
    }
    return null;
}

function extensionForImageType(imageType) {
    return {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp"
    }[imageType];
}

async function handleLogin(req, res) {
    requireSameOrigin(req);
    requireEnvironment(["ADMIN_USERNAME", "ADMIN_PASSWORD", "ADMIN_SESSION_SECRET"]);
    if (!adminConfigurationReady()) {
        throw new HttpError(503, "Configura una contraseña de al menos 8 caracteres y un secreto de sesión de 32 caracteres o más.");
    }
    const body = await readJsonBody(req, 16 * 1024);
    const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const expectedUsername = process.env.ADMIN_USERNAME.trim().toLowerCase();

    if (!constantTimeEqual(username, expectedUsername) || !constantTimeEqual(password, process.env.ADMIN_PASSWORD)) {
        throw new HttpError(401, "Usuario o contraseña incorrectos.");
    }

    setSessionCookie(res, createSessionToken(expectedUsername));
    sendJson(res, 200, { authenticated: true });
}

async function handleUploadToken(req, res) {
    requireAdmin(req);
    requireSameOrigin(req);
    requireBlobStore();
    requireUploadToken();

    const body = await readJsonBody(req, 16 * 1024);
    const result = await handleUpload({
        request: req,
        body,
        token: process.env.BLOB_READ_WRITE_TOKEN,
        onBeforeGenerateToken: async (pathname, clientPayload) => {
            const productImage = clientPayload === "product-image"
                && new RegExp(`^products/${UUID_PATTERN}\\.webp$`).test(pathname);
            const galleryImage = clientPayload === "gallery-image"
                && new RegExp(`^gallery/${UUID_PATTERN}\\.webp$`).test(pathname);
            const galleryVideo = clientPayload === "gallery-video"
                && new RegExp(`^gallery/${UUID_PATTERN}\\.(mp4|webm)$`).test(pathname);

            if (productImage || galleryImage) {
                return {
                    allowedContentTypes: ["image/webp"],
                    maximumSizeInBytes: MAX_GALLERY_IMAGE_BYTES
                };
            }
            if (galleryVideo) {
                return {
                    allowedContentTypes: ["video/mp4", "video/webm"],
                    maximumSizeInBytes: MAX_GALLERY_VIDEO_BYTES
                };
            }
            throw new HttpError(400, "La ruta o el tipo de archivo no está permitido.");
        }
    });
    sendJson(res, 200, result);
}

async function handleInitialize(req, res) {
    requireAdmin(req);
    requireSameOrigin(req);
    requireBlobStore();

    if (await readStoredCatalog()) {
        throw new HttpError(409, "El catálogo ya está inicializado en Vercel Blob.");
    }

    const protocol = req.headers["x-forwarded-proto"] || "https";
    const host = String(req.headers["x-forwarded-host"] || req.headers.host).split(",")[0].trim();
    const origin = `${protocol}://${host}`;
    const products = getSeedProducts();
    for (const product of products) {
        if (!product.image) continue;
        if (!product.image.startsWith("/assets/imgs/products/")) {
            throw new HttpError(400, "La ruta de una imagen inicial no es válida.");
        }

        const source = new URL(product.image, origin);
        const response = await fetch(source, { cache: "no-store" });
        if (!response.ok) {
            throw new HttpError(502, "No se pudo leer una imagen inicial del sitio.");
        }
        const sourceBuffer = Buffer.from(await response.arrayBuffer());
        if (sourceBuffer.length > MAX_IMAGE_BYTES) {
            throw new HttpError(413, "Una imagen inicial supera el límite de 4 MB.");
        }
        if (!detectImageType(sourceBuffer)) {
            throw new HttpError(415, "Una imagen inicial no tiene un formato permitido.");
        }
        const blob = await putImage(`products/seed-${product.id}.webp`, sourceBuffer, {
            access: "public",
            addRandomSuffix: false,
            allowOverwrite: true,
            optimizeImage: { width: 2400, quality: 82, format: "webp" }
        });
        product.image = blob.url;
    }

    const saved = await saveCatalog(products);
    sendJson(res, 200, { products: saved, initialized: true });
}

export default async function handler(req, res) {
    try {
        const url = new URL(req.url, "http://localhost");
        const action = url.searchParams.get("action");

        if (action === "session" && req.method === "GET") {
            const configured = adminConfigurationReady();
            sendJson(res, 200, { configured, authenticated: Boolean(sessionUsername(req)) });
            return;
        }

        if (action === "login" && req.method === "POST") {
            await handleLogin(req, res);
            return;
        }

        if (action === "logout" && req.method === "POST") {
            requireSameOrigin(req);
            setSessionCookie(res, "", 0);
            sendJson(res, 200, { authenticated: false });
            return;
        }

        if (action === "products" && req.method === "GET") {
            const products = await readStoredCatalog() || getSeedProducts();
            sendJson(res, 200, { products });
            return;
        }

        if (action === "gallery" && req.method === "GET") {
            const items = await readStoredGallery() || [];
            sendJson(res, 200, { items });
            return;
        }

        if (action === "admin-catalog") {
            requireAdmin(req);
            if (req.method === "GET") {
                const products = await readStoredCatalog();
                sendJson(res, 200, {
                    products: products || getSeedProducts(),
                    needsInitialization: products === null
                });
                return;
            }
            if (req.method === "PUT") {
                requireSameOrigin(req);
                const current = await readStoredCatalog();
                if (!current) {
                    throw new HttpError(409, "Migra primero el catálogo inicial a Vercel Blob.");
                }
                const body = await readJsonBody(req);
                const products = await saveCatalog(body.products);
                const retainedImages = new Set(products.map((product) => product.image).filter(Boolean));
                const removedImages = [...new Set(current.map((product) => product.image).filter(Boolean))]
                    .filter((image) => !retainedImages.has(image));
                const warnings = [];
                for (const image of removedImages) {
                    try {
                        await del(image, { access: "public" });
                    } catch (error) {
                        console.error("No se pudo eliminar una imagen sin referencias:", error);
                        warnings.push("El producto se guardó, pero no se pudo borrar una imagen antigua.");
                    }
                }
                sendJson(res, 200, { products, warnings });
                return;
            }
        }

        if (action === "admin-gallery") {
            requireAdmin(req);
            if (req.method === "GET") {
                const items = await readStoredGallery() || [];
                sendJson(res, 200, { items });
                return;
            }
            if (req.method === "PUT") {
                requireSameOrigin(req);
                const current = await readStoredGallery() || [];
                const body = await readJsonBody(req);
                const items = await saveGallery(body.items);
                const retainedUrls = new Set(items.map((item) => item.url));
                const removedUrls = [...new Set(current.map((item) => item.url))]
                    .filter((urlValue) => !retainedUrls.has(urlValue));
                const warnings = [];
                for (const mediaUrl of removedUrls) {
                    try {
                        await del(mediaUrl, { access: "public" });
                    } catch (error) {
                        console.error("No se pudo eliminar un medio sin referencias:", error);
                        warnings.push("La galería se guardó, pero no se pudo borrar un archivo antiguo.");
                    }
                }
                sendJson(res, 200, { items, warnings });
                return;
            }
        }

        if (action === "initialize" && req.method === "POST") {
            await handleInitialize(req, res);
            return;
        }

        if (action === "upload-token" && req.method === "POST") {
            await handleUploadToken(req, res);
            return;
        }

        if (action === "upload" && req.method === "POST") {
            requireAdmin(req);
            requireSameOrigin(req);
            requireBlobStore();

            const buffer = await readBody(req, MAX_IMAGE_BYTES);
            const imageType = detectImageType(buffer);
            if (!imageType) {
                throw new HttpError(415, "Usa una imagen JPG, PNG o WebP válida.");
            }
            if (String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase() !== imageType) {
                throw new HttpError(415, "El tipo de archivo no coincide con el contenido de la imagen.");
            }

            const blob = await put(`products/${randomUUID()}.${extensionForImageType(imageType)}`, buffer, {
                access: "public",
                addRandomSuffix: false,
                contentType: imageType
            });
            sendJson(res, 201, { url: blob.url });
            return;
        }

        sendJson(res, 404, { error: "Ruta no encontrada." });
    } catch (error) {
        if (error instanceof HttpError) {
            sendJson(res, error.status, { error: error.message });
            return;
        }

        console.error("Error en la API de yesa Nails:", error);
        sendJson(res, 500, { error: "No se pudo completar la solicitud. Revisa la configuración y los logs de Vercel." });
    }
}

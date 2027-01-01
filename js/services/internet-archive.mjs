const ARCHIVE_SEARCH =
    "https://archive.org/advancedsearch.php";

const ARCHIVE_METADATA =
    "https://archive.org/metadata/";

// ==========================================
// SEARCH INTERNET ARCHIVE
// ==========================================

export async function searchInternetArchive(title, author) {
    if (!title || !author) return [];

    const clean = (value) =>
        String(value)
            .replace(/\\/g, " ")
            .replace(/"/g, " ")
            .trim();

    const query =
        `title:"${clean(title)}" AND ` +
        `creator:"${clean(author)}" AND mediatype:texts`;

    const url = new URL(ARCHIVE_SEARCH);

    url.searchParams.set("q", query);
    url.searchParams.append("fl[]", "identifier");
    url.searchParams.append("fl[]", "title");
    url.searchParams.append("fl[]", "creator");
    url.searchParams.set("rows", "5");
    url.searchParams.set("output", "json");

    const response = await fetch(url);

    if (!response.ok) {
        throw new Error("Internet Archive search failed.");
    }

    const data = await response.json();

    return data.response?.docs || [];
}

// ==========================================
// CHECK READING AVAILABILITY
// ==========================================

export async function checkArchiveAccess(identifier) {
    if (!/^[a-zA-Z0-9._-]+$/.test(identifier)) {
        return false;
    }

    const response = await fetch(
        `${ARCHIVE_METADATA}${encodeURIComponent(identifier)}`
    );

    if (!response.ok) return false;

    const data = await response.json();
    const metadata = data.metadata || {};
    const files = data.files || [];

    // Reject explicitly restricted items.
    if (
        String(metadata["access-restricted-item"]).toLowerCase() === "true" ||
        files.some((file) =>
            String(file.private).toLowerCase() === "true"
        )
    ) {
        return false;
    }

    // Require an explicit public-domain or Creative Commons licence.
    const license = Array.isArray(metadata.licenseurl)
        ? metadata.licenseurl[0]
        : metadata.licenseurl;

    let hasOpenLicense = false;

    if (typeof license === "string") {
        try {
            const licenseUrl = new URL(license);

            hasOpenLicense =
                licenseUrl.protocol === "https:" &&
                licenseUrl.hostname === "creativecommons.org" &&
                (
                    licenseUrl.pathname.startsWith("/licenses/") ||
                    licenseUrl.pathname.startsWith("/publicdomain/")
                );
        } catch {
            hasOpenLicense = false;
        }
    }

    const rights = Array.isArray(metadata.rights)
        ? metadata.rights.join(" ")
        : String(metadata.rights || "");

    hasOpenLicense ||= /public domain/i.test(rights);

    if (!hasOpenLicense) return false;

    // Check for files commonly used by the BookReader.
    const hasReadingFiles = files.some((file) => {
        const name = String(file.name || "").toLowerCase();

        return (
            name === "scandata.xml" ||
            name.endsWith("_jp2.zip") ||
            name.endsWith("_djvu.xml")
        );
    });

    return hasReadingFiles;
}

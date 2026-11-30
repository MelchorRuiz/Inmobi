import React, { createContext, useState } from "react";

export const UserContext = createContext(null);

const USER_STORAGE_KEY = "inmobi_user";
const PHOTOS_STORAGE_KEY = "inmobi_user_photos_v1";

const INVALID_URL_VALUES = new Set(["", "string", "null", "undefined", "none"]);

const isValidPhotoUrl = (val) => {
    if (!val || typeof val !== "string") return false;
    const clean = val.trim();
    if (!clean || INVALID_URL_VALUES.has(clean.toLowerCase())) return false;
    return (
        clean.startsWith("http://") ||
        clean.startsWith("https://") ||
        clean.startsWith("data:image/") ||
        clean.startsWith("/")
    );
};

const getUserPhotoKey = (userData) => {
    if (!userData) return null;
    const rawKey =
        userData.email ||
        userData.user_id ||
        userData.id ||
        "";
    const normalized = String(rawKey).trim().toLowerCase();
    return normalized || null;
};

const readStoredPhoto = (userData) => {
    const key = getUserPhotoKey(userData);
    if (!key) return "";
    try {
        const photosMap = JSON.parse(
            localStorage.getItem(PHOTOS_STORAGE_KEY) || "{}"
        );
        const saved = photosMap[key] || "";
        return isValidPhotoUrl(saved) ? saved : "";
    } catch {
        return "";
    }
};

const writeStoredPhoto = (userData, photoUrl) => {
    const key = getUserPhotoKey(userData);
    if (!key) return;
    try {
        const photosMap = JSON.parse(
            localStorage.getItem(PHOTOS_STORAGE_KEY) || "{}"
        );
        if (isValidPhotoUrl(photoUrl)) {
            photosMap[key] = photoUrl.trim();
        } else {
            delete photosMap[key];
        }
        localStorage.setItem(PHOTOS_STORAGE_KEY, JSON.stringify(photosMap));
    } catch {
        // Ignorar errores de almacenamiento
    }
};

const extractValidPhoto = (userData) => {
    if (!userData) return "";
    const candidates = [
        userData.avatar_url,
        userData.photo_url,
        userData.picture,
        userData.photoURL,
        userData.google_photo_url,
    ];
    for (const c of candidates) {
        if (isValidPhotoUrl(c)) return c.trim();
    }
    return "";
};

const enrichUserWithPersistedPhoto = (userData) => {
    if (!userData) return null;

    const googleCandidate =
        userData.google_photo_url ||
        userData.googlePicture ||
        (userData.auth_provider === "google"
            ? userData.picture || userData.photoURL || ""
            : "");
    const googlePhoto = isValidPhotoUrl(googleCandidate)
        ? googleCandidate.trim()
        : "";

    const explicitPhoto = extractValidPhoto(userData);
    const storedPhoto = readStoredPhoto(userData);
    const resolvedPhoto = explicitPhoto || storedPhoto || googlePhoto || "";

    if (resolvedPhoto) {
        writeStoredPhoto(userData, resolvedPhoto);
    }

    const endUser = userData.end_user || {};

    return {
        ...userData,
        phone: userData.phone ?? endUser.phone ?? "",
        privacy_accepted:
            userData.privacy_accepted ?? endUser.privacy_accepted ?? false,
        preference: userData.preference ?? endUser.preference ?? "rent",
        google_photo_url: googlePhoto || "",
        avatar_url: resolvedPhoto,
        photo_url: resolvedPhoto,
    };
};

export const UserProvider = ({ children }) => {
    const [user, setUser] = useState(() => {
        try {
            const savedUser = localStorage.getItem(USER_STORAGE_KEY);
            if (!savedUser) return null;
            return enrichUserWithPersistedPhoto(JSON.parse(savedUser));
        } catch {
            return null;
        }
    });

    const saveUser = (userData) => {
        if (!userData) {
            setUser(null);
            localStorage.removeItem(USER_STORAGE_KEY);
            return;
        }

        const hasExplicitPhotoField =
            "avatar_url" in userData ||
            "photo_url" in userData ||
            "picture" in userData ||
            "photoURL" in userData;

        const nextExplicitPhoto = extractValidPhoto(userData);

        if (hasExplicitPhotoField) {
            writeStoredPhoto(userData, nextExplicitPhoto);
        }

        const endUser = userData.end_user || {};
        const finalUser = {
            ...userData,
            phone: userData.phone ?? endUser.phone ?? "",
            privacy_accepted:
                userData.privacy_accepted ?? endUser.privacy_accepted ?? false,
            preference: userData.preference ?? endUser.preference ?? "rent",
            avatar_url: nextExplicitPhoto || (hasExplicitPhotoField ? "" : readStoredPhoto(userData)),
            photo_url: nextExplicitPhoto || (hasExplicitPhotoField ? "" : readStoredPhoto(userData)),
        };

        setUser(finalUser);
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(finalUser));
    };

    return (
        <UserContext.Provider value={{ user, setUser: saveUser }}>
            {children}
        </UserContext.Provider>
    );
};
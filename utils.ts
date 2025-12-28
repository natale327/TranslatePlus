/*
 * Vencord, a modification for Discord's desktop app
 * Copyright (c) 2023 Vendicated and contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

import { classNameFactory } from "@api/Styles";
import { onlyOnce } from "@utils/onlyOnce";
import { PluginNative } from "@utils/types";
import { showToast, Toasts } from "@webpack/common";

import { DeeplLanguages, deeplLanguageToGoogleLanguage, GoogleLanguages } from "./languages";
import { resetLanguageDefaults, settings } from "./settings";

export const cl = classNameFactory("vc-transplus-");

const Native = VencordNative.pluginHelpers.TranslatePlus as PluginNative<typeof import("./native")>;

interface GoogleData {
    translation: string;
    sourceLanguage: string;
}

interface DeeplData {
    translations: {
        detected_source_language: string;
        text: string;
    }[];
}

export interface TranslationValue {
    sourceLanguage: string;
    text: string;
}

export const getLanguages = () => IS_WEB || settings.store.service === "google"
    ? GoogleLanguages
    : DeeplLanguages;

// Translation cache management
function getCacheKey(text: string, sourceLang: string, targetLang: string): string {
    return `${sourceLang}:${targetLang}:${text}`;
}

function getCachedTranslation(text: string, sourceLang: string, targetLang: string): TranslationValue | null {
    if (!settings.store.enableTranslationCache) return null;

    const cache = settings.store.translationCache || {};
    const key = getCacheKey(text, sourceLang, targetLang);
    const cached = cache[key];

    if (!cached) return null;

    // Check if cache is expired
    const expirationMs = settings.store.cacheExpiration * 60 * 60 * 1000;
    if (Date.now() - cached.timestamp > expirationMs) {
        delete cache[key];
        settings.store.translationCache = cache;
        return null;
    }

    return {
        text: cached.text,
        sourceLanguage: cached.sourceLanguage
    };
}

function setCachedTranslation(text: string, sourceLang: string, targetLang: string, result: TranslationValue) {
    if (!settings.store.enableTranslationCache) return;

    const cache = settings.store.translationCache || {};
    const key = getCacheKey(text, sourceLang, targetLang);

    cache[key] = {
        text: result.text,
        sourceLanguage: result.sourceLanguage,
        timestamp: Date.now()
    };

    settings.store.translationCache = cache;
}

// Translation history management
function addToHistory(original: string, translated: string, sourceLanguage: string, targetLanguage: string) {
    if (!settings.store.enableTranslationHistory) return;

    const history = settings.store.translationHistory || [];
    history.unshift({
        original,
        translated,
        sourceLanguage,
        targetLanguage,
        timestamp: Date.now()
    });

    // Keep only the latest entries
    if (history.length > settings.store.historyMaxEntries) {
        history.length = settings.store.historyMaxEntries;
    }

    settings.store.translationHistory = history;
}

export async function translate(kind: "received" | "sent", text: string): Promise<TranslationValue> {
    const sourceLang = settings.store[`${kind}Input`];
    const targetLang = settings.store[`${kind}Output`];

    // Check cache first
    const cached = getCachedTranslation(text, sourceLang, targetLang);
    if (cached) return cached;

    const translate = IS_WEB || settings.store.service === "google"
        ? googleTranslate
        : deeplTranslate;

    try {
        const result = await translate(text, sourceLang, targetLang);

        // Cache the result
        setCachedTranslation(text, sourceLang, targetLang, result);

        // Add to history
        addToHistory(text, result.text, result.sourceLanguage, targetLang);

        return result;
    } catch (e) {
        const userMessage = typeof e === "string"
            ? e
            : "Something went wrong. If this issue persists, please check the console or ask for help in the support server.";

        showToast(userMessage, Toasts.Type.FAILURE);

        throw e instanceof Error
            ? e
            : new Error(userMessage);
    }
}

async function googleTranslate(text: string, sourceLang: string, targetLang: string): Promise<TranslationValue> {
    const url = "https://translate-pa.googleapis.com/v1/translate?" + new URLSearchParams({
        "params.client": "gtx",
        "dataTypes": "TRANSLATION",
        "key": "AIzaSyDLEeFI5OtFBwYBIoK_jj5m32rZK5CkCXA",
        "query.sourceLanguage": sourceLang,
        "query.targetLanguage": targetLang,
        "query.text": text,
    });

    const res = await fetch(url);
    if (!res.ok)
        throw new Error(
            `Failed to translate "${text}" (${sourceLang} -> ${targetLang})`
            + `\n${res.status} ${res.statusText}`
        );

    const { sourceLanguage, translation }: GoogleData = await res.json();

    return {
        sourceLanguage: GoogleLanguages[sourceLanguage] ?? sourceLanguage,
        text: translation
    };
}

function fallbackToGoogle(text: string, sourceLang: string, targetLang: string): Promise<TranslationValue> {
    return googleTranslate(
        text,
        deeplLanguageToGoogleLanguage(sourceLang),
        deeplLanguageToGoogleLanguage(targetLang)
    );
}

const showDeeplApiQuotaToast = onlyOnce(
    () => showToast("Deepl API quota exceeded. Falling back to Google Translate", Toasts.Type.FAILURE)
);

async function deeplTranslate(text: string, sourceLang: string, targetLang: string): Promise<TranslationValue> {
    if (!settings.store.deeplApiKey) {
        showToast("DeepL API key is not set. Resetting to Google", Toasts.Type.FAILURE);

        settings.store.service = "google";
        resetLanguageDefaults();

        return fallbackToGoogle(text, sourceLang, targetLang);
    }

    const { status, data } = await Native.makeDeeplTranslateRequest(
        settings.store.service === "deepl-pro",
        settings.store.deeplApiKey,
        JSON.stringify({
            text: [text],
            target_lang: targetLang,
            source_lang: sourceLang.split("-")[0]
        })
    );

    switch (status) {
        case 200:
            break;
        case -1:
            throw "Failed to connect to DeepL API: " + data;
        case 403:
            throw "Invalid DeepL API key or version";
        case 456:
            showDeeplApiQuotaToast();
            return fallbackToGoogle(text, sourceLang, targetLang);
        default:
            throw new Error(`Failed to translate "${text}" (${sourceLang} -> ${targetLang})\n${status} ${data}`);
    }

    const { translations }: DeeplData = JSON.parse(data);
    const src = translations[0].detected_source_language;

    return {
        sourceLanguage: DeeplLanguages[src] ?? src,
        text: translations[0].text
    };
}

// Bulk translation utility - Parallel processing for speed
export async function bulkTranslate(
    texts: string[],
    kind: "received" | "sent",
    onProgress?: (current: number, total: number) => void
): Promise<TranslationValue[]> {
    const maxMessages = Math.min(texts.length, settings.store.bulkTranslateMaxMessages);
    const batchSize = 10; // Process 10 messages at a time
    const results: TranslationValue[] = new Array(maxMessages);
    let completed = 0;

    // Process in batches for better performance
    for (let i = 0; i < maxMessages; i += batchSize) {
        const batch = texts.slice(i, Math.min(i + batchSize, maxMessages));
        const batchPromises = batch.map(async (text, index) => {
            try {
                const result = await translate(kind, text);
                return { success: true, result, index: i + index };
            } catch (e) {
                console.error(`Failed to translate message ${i + index + 1}:`, e);
                return {
                    success: false,
                    result: { text, sourceLanguage: "Error" },
                    index: i + index
                };
            }
        });

        const batchResults = await Promise.allSettled(batchPromises);

        batchResults.forEach(promiseResult => {
            if (promiseResult.status === "fulfilled") {
                const { result, index } = promiseResult.value;
                results[index] = result;
                completed++;
                onProgress?.(completed, maxMessages);
            }
        });

        // Small delay between batches to avoid overwhelming the API
        if (i + batchSize < maxMessages) {
            await new Promise(resolve => setTimeout(resolve, 100));
        }
    }

    return results.filter(r => r !== undefined);
}


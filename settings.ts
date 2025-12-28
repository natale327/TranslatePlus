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

import { definePluginSettings } from "@api/Settings";
import { OptionType } from "@utils/types";

export const settings = definePluginSettings({
    receivedInput: {
        type: OptionType.STRING,
        description: "Language that received messages should be translated from",
        default: "auto",
        hidden: true
    },
    receivedOutput: {
        type: OptionType.STRING,
        description: "Language that received messages should be translated to",
        default: "en",
        hidden: true
    },
    sentInput: {
        type: OptionType.STRING,
        description: "Language that your own messages should be translated from",
        default: "auto",
        hidden: true
    },
    sentOutput: {
        type: OptionType.STRING,
        description: "Language that your own messages should be translated to",
        default: "en",
        hidden: true
    },

    service: {
        type: OptionType.SELECT,
        description: IS_WEB ? "Translation service (Not supported on Web!)" : "Translation service",
        disabled: () => IS_WEB,
        options: [
            { label: "Google Translate", value: "google", default: true },
            { label: "DeepL Free", value: "deepl" },
            { label: "DeepL Pro", value: "deepl-pro" }
        ] as const,
        onChange: resetLanguageDefaults
    },
    deeplApiKey: {
        type: OptionType.STRING,
        description: "DeepL API key",
        default: "",
        placeholder: "Get your API key from https://deepl.com/your-account",
        disabled: () => IS_WEB
    },
    autoTranslate: {
        type: OptionType.BOOLEAN,
        description: "Automatically translate your messages before sending. You can also shift/right click the translate button to toggle this",
        default: false
    },
    autoTranslateReceived: {
        type: OptionType.BOOLEAN,
        description: "Automatically translate received messages from the current point onwards",
        default: false
    },
    showAutoTranslateTooltip: {
        type: OptionType.BOOLEAN,
        description: "Show a tooltip on the ChatBar button whenever a message is automatically translated",
        default: true
    },

    // TranslatePlus specific settings
    enableBulkTranslate: {
        type: OptionType.BOOLEAN,
        description: "Enable bulk translation feature for channels",
        default: true
    },
    bulkTranslateRange: {
        type: OptionType.NUMBER,
        description: "Number of messages before and after to translate (e.g., 10 means ±10 messages, total 20)",
        default: 10
    },
    bulkTranslateMaxMessages: {
        type: OptionType.NUMBER,
        description: "Maximum number of messages to translate in bulk (1-100)",
        default: 50
    },
    bulkTranslateDelay: {
        type: OptionType.NUMBER,
        description: "Delay between translations in milliseconds (to avoid rate limiting)",
        default: 500
    },
    enableTranslationCache: {
        type: OptionType.BOOLEAN,
        description: "Cache translations to avoid re-translating the same text",
        default: true
    },
    cacheExpiration: {
        type: OptionType.NUMBER,
        description: "Cache expiration time in hours",
        default: 24
    },
    enableTranslationHistory: {
        type: OptionType.BOOLEAN,
        description: "Keep a history of translations",
        default: true
    },
    historyMaxEntries: {
        type: OptionType.NUMBER,
        description: "Maximum number of history entries to keep",
        default: 100
    }
}).withPrivateSettings<{
    showAutoTranslateAlert: boolean;
    translationCache: Record<string, { text: string; timestamp: number; sourceLanguage: string }>;
    translationHistory: Array<{
        original: string;
        translated: string;
        sourceLanguage: string;
        targetLanguage: string;
        timestamp: number;
    }>;
}>();

export function resetLanguageDefaults() {
    if (IS_WEB || settings.store.service === "google") {
        settings.store.receivedInput = "auto";
        settings.store.receivedOutput = "en";
        settings.store.sentInput = "auto";
        settings.store.sentOutput = "en";
    } else {
        settings.store.receivedInput = "";
        settings.store.receivedOutput = "en-us";
        settings.store.sentInput = "";
        settings.store.sentOutput = "en-us";
    }
}

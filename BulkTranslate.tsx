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

import { Message } from "@vencord/discord-types";
import { showToast, Toasts } from "@webpack/common";

import { handleTranslate } from "./TranslationAccessory";
import { bulkTranslate } from "./utils";

export async function runBulkTranslation(messages: Message[]) {
    showToast(`Bulk translating ${messages.length} messages...`, Toasts.Type.INFO);

    try {
        const texts = messages.map(m => m.content);
        const translatedResults = await bulkTranslate(
            texts,
            "received"
        );

        // Apply translations to messages
        let successCount = 0;
        translatedResults.forEach((result, index) => {
            if (result && messages[index]) {
                handleTranslate(messages[index].id, result);
                successCount++;
            }
        });

        if (successCount > 0) {
            showToast(`Successfully translated ${successCount} messages`, Toasts.Type.SUCCESS);
        } else {
            showToast("No messages were translated successfully", Toasts.Type.WARNING);
        }

    } catch (e) {
        showToast(`Translation failed: ${e instanceof Error ? e.message : String(e)}`, Toasts.Type.FAILURE);
        console.error("Bulk translate error:", e);
    }
}

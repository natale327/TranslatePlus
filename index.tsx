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

import "./styles.css";

import { findGroupChildrenByChildId, NavContextMenuPatchCallback } from "@api/ContextMenu";
import { Devs } from "@utils/constants";

import definePlugin from "@utils/types";
import { Message } from "@vencord/discord-types";
import { ChannelStore, FluxDispatcher, Menu, MessageStore, UserStore } from "@webpack/common";

import { runBulkTranslation } from "./BulkTranslate";
import { settings } from "./settings";
import { TranslateChatBarIcon, TranslateIcon } from "./TranslateIcon";
import { handleTranslate, TranslationAccessory } from "./TranslationAccessory";
import { translate } from "./utils";

const messageCtxPatch: NavContextMenuPatchCallback = (children, { message }: { message: Message; }) => {
    const content = getMessageContent(message);
    if (!content) return;

    const group = findGroupChildrenByChildId("copy-text", children);
    if (!group) return;

    const insertIndex = group.findIndex(c => c?.props?.id === "copy-text") + 1;

    // Add individual translate option
    group.splice(insertIndex, 0, (
        <Menu.MenuItem
            id="vc-transplus"
            label="Translate"
            icon={TranslateIcon}
            action={async () => {
                const trans = await translate("received", content);
                handleTranslate(message.id, trans);
            }}
        />
    ));

    // Add nearby messages translate option
    if (settings.store.enableBulkTranslate) {
        group.splice(insertIndex + 1, 0, (
            <Menu.MenuItem
                id="vc-transplus-nearby"
                label="Translate Nearby Messages"
                icon={TranslateIcon}
                action={() => {
                    const allMessages = Object.values(MessageStore.getMessages(message.channel_id)._array || [])
                        .filter((m: Message) => m.content && m.content.length > 0);

                    // Find the index of the current message
                    const currentIndex = allMessages.findIndex((m: Message) => m.id === message.id);
                    if (currentIndex === -1) return;

                    // Get messages around the clicked message
                    const range = settings.store.bulkTranslateRange;
                    const startIndex = Math.max(0, currentIndex - range);
                    const endIndex = Math.min(allMessages.length, currentIndex + range + 1);
                    const messages = allMessages.slice(startIndex, endIndex);

                    if (messages.length === 0) return;

                    runBulkTranslation(messages as Message[]);
                }}
            />
        ));
    }
};

const channelCtxPatch: NavContextMenuPatchCallback = (children, { channel }) => {
    if (!settings.store.enableBulkTranslate) return;

    const group = findGroupChildrenByChildId("mark-channel-read", children);
    if (!group) return;

    group.push(
        <Menu.MenuItem
            id="vc-transplus-bulk"
            label="Bulk Translate Recent Messages"
            icon={TranslateIcon}
            action={() => {
                // Get all messages in the channel
                const allMessages = Object.values(MessageStore.getMessages(channel.id)._array || [])
                    .filter((m: Message) => m.content && m.content.length > 0);

                if (allMessages.length === 0) {
                    return;
                }

                // Get recent messages based on the range setting
                const range = settings.store.bulkTranslateRange;
                const startIndex = Math.max(0, allMessages.length - range * 2);
                const messages = allMessages.slice(startIndex);

                if (messages.length === 0) {
                    return;
                }

                runBulkTranslation(messages as Message[]);
            }}
        />
    );
};


function getMessageContent(message: Message) {
    return message.content
        || message.messageSnapshots?.[0]?.message.content
        || message.embeds?.find(embed => embed.type === "auto_moderation_message")?.rawDescription || "";
}

export default definePlugin({
    name: "TranslatePlus",
    description: "Translate messages with Google Translate or DeepL - Enhanced version with bulk translation, history, and caching",
    authors: [
        Devs.Ven,
        Devs.AshtonMemer,
        {
            name: "pentas",
            id: 1257209484091195487n
        }
    ],
    settings,
    contextMenus: {
        "message": messageCtxPatch,
        "channel-context": channelCtxPatch
    },
    translate,

    renderMessageAccessory: props => <TranslationAccessory message={props.message} />,

    chatBarButton: {
        icon: TranslateIcon,
        render: TranslateChatBarIcon
    },

    messagePopoverButton: {
        icon: TranslateIcon,
        render(message: Message) {
            const content = getMessageContent(message);
            if (!content) return null;

            return {
                label: "Translate",
                icon: TranslateIcon,
                message,
                channel: ChannelStore.getChannel(message.channel_id),
                onClick: async () => {
                    const trans = await translate("received", content);
                    handleTranslate(message.id, trans);
                }
            };
        }
    },

    async start() {
        // Auto-translate received messages
        this.onMessage = async ({ message }: { message: Message; }) => {
            if (!settings.store.autoTranslateReceived) return;

            const content = getMessageContent(message);
            if (!content) return;

            // Don't translate our own messages
            if (message.author?.id === UserStore.getCurrentUser()?.id) return;

            const japaneseRegex = /[\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]/;
            if (japaneseRegex.test(content)) return;

            try {
                const trans = await translate("received", content);
                // Use a small delay to ensure the message is rendered
                setTimeout(() => handleTranslate(message.id, trans), 100);
            } catch (e) {
                console.error("Failed to auto-translate received message:", e);
            }
        };

        FluxDispatcher.subscribe("MESSAGE_CREATE", this.onMessage);
    },

    stop() {
        if (this.onMessage) {
            FluxDispatcher.unsubscribe("MESSAGE_CREATE", this.onMessage);
        }
    },

    async onBeforeMessageSend(_, message) {
        if (!settings.store.autoTranslate) return;
        if (!message.content) return;

        const trans = await translate("sent", message.content);
        message.content = trans.text;
    }
});


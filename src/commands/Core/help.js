import {
    SlashCommandBuilder,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    AttachmentBuilder,
} from "discord.js";
import { InteractionHelper } from '../../utils/interactionHelper.js';
import { createEmbed } from "../../utils/embeds.js";
import { createSelectMenu } from "../../utils/components.js";
import { getSystemStatusSummary } from "../../services/commandStatusService.js";
import { getCachedGuideCard, renderHelpGuideCard } from "../../utils/imageGenerator.js";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { logger } from "../../utils/logger.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const CATEGORY_SELECT_ID = "help-category-select";
export const ALL_COMMANDS_ID = "help-all-commands";
export const BUG_REPORT_BUTTON_ID = "help-bug-report";
export const STATUS_BUTTON_ID = "help-system-status";
export const HELP_MENU_TIMEOUT_MS = 5 * 60 * 1000;

export const CATEGORY_ICONS = {
    Core: "ℹ️",
    Moderation: "🛡️",
    Music: "🎵",
    Leveling: "📊",
    Utility: "🔧",
    Ticket: "🎫",
    Welcome: "👋",
    Giveaway: "🎉",
    Counter: "🔢",
    Tools: "🛠️",
    Search: "🔍",
    "Reaction Roles": "🎭",
    Community: "👥",
    Birthday: "🎂",
    "Join To Create": "🔌",
    Verification: "✅",
};

export function formatCategoryName(rawCategory) {
    return rawCategory
        .replace(/_/g, '')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/\b\w/g, (char) => char.toUpperCase());
}

export async function createInitialHelpMenu(client, guildId = null) {
    const commandsPath = path.join(__dirname, "../../commands");
    const categoryDirs = (
        await fs.readdir(commandsPath, { withFileTypes: true })
    )
        .filter((dirent) => dirent.isDirectory())
        .map((dirent) => dirent.name)
        // Hanya kategori yang punya command terdaftar (folder modul lama bisa kosong).
        .filter((name) => !client?.commands || [...client.commands.values()].some((cmd) => cmd.category === name))
        .sort();

    const statusSummary = await getSystemStatusSummary(client, guildId);

    const options = [
        {
            label: "📋 Semua Command (All Commands)",
            description: `Daftar lengkap ${statusSummary.totalCommands} command Pajri`,
            value: ALL_COMMANDS_ID,
            emoji: "📋",
        },
        ...categoryDirs.map((category) => {
            const categoryName = formatCategoryName(category);
            const icon = CATEGORY_ICONS[categoryName] || "🔍";
            return {
                label: `${icon} ${categoryName}`,
                description: `Lihat daftar command divisi ${categoryName}`,
                value: category,
            };
        }),
    ];

    const botName = client?.user?.username || "Pajri";
    const healthBadge = statusSummary.overallHealth === 'healthy'
        ? '🟢 **Semua Layanan Normal**'
        : statusSummary.overallHealth === 'degraded'
        ? '⚠️ **Beberapa Command Mengalami Kendala**'
        : '🛠️ **Mode Pemeliharaan / Maintenance**';

    const embed = createEmbed({
        title: `${botName}: bantuan dan daftar command`,
        description: [
            `Gw **${botName}**. Command yang bisa lu pakai ada di menu bawah.`,
            '',
            `### 📡 Status Command Saat Ini`,
            `> ${healthBadge}`,
            `> 🟢 **${statusSummary.openCount}** Open / Aktif · 🔴 **${statusSummary.closedCount}** Closed · ⚠️ **${statusSummary.degradedCount}** Ada Kendala`,
            '',
            `*💡 **Tips Indikator Status:** Command bertanda 🟢 siap dipakai tanpa kendala. Tanda 🔴 berarti ditutup. Tanda ⚠️ berarti sedang ada kendala.*`,
        ].join('\n'),
        color: statusSummary.overallHealth === 'healthy' ? 'primary' : 'warning',
        thumbnail: client.user?.displayAvatarURL?.({ size: 1024 }),
        fields: [
            {
                name: '🚀 Panduan Penggunaan',
                value: [
                    '**1. Buka Direktori** — Gunakan dropdown menu di bawah untuk memilih kategori fitur.',
                    '**2. Cek Status** — Klik tombol **Cek Status Bot** untuk melihat latensi, database, & kesehatan node musik.',
                    '**3. Konfigurasi Server** — Pengurus server bisa menjalankan `/pengaturan` (khusus Administrator).',
                ].join('\n'),
                inline: false,
            },
            {
                name: 'Fitur utama',
                value: [
                    '• **Musik**: Putar lagu di channel suara',
                    '• **Level**: XP dari diskusi dan peringkat server',
                    '• **Tiket**: Bantuan privat dengan tim staf',
                    '• **Acara**: Polling, giveaway, dan hitung mundur',
                ].join('\n'),
                inline: false,
            },
            {
                name: 'Cara memanggil',
                value: `-# Gunakan \`/\` atau prefix \`!\``,
                inline: false,
            },
        ],
        footer: {
            text: "Panda.in",
        },
        timestamp: true,
    });

    const statusButton = new ButtonBuilder()
        .setCustomId(STATUS_BUTTON_ID)
        .setLabel("Cek Status Bot")
        .setEmoji("📊")
        .setStyle(ButtonStyle.Primary);

    const bugReportButton = new ButtonBuilder()
        .setCustomId(BUG_REPORT_BUTTON_ID)
        .setLabel("Lapor Bug / Kendala")
        .setEmoji("🐛")
        .setStyle(ButtonStyle.Danger);

    const selectRow = createSelectMenu(
        CATEGORY_SELECT_ID,
        "📂 Pilih Kategori Fitur yang Ingin Dilihat...",
        options,
    );

    const buttonRow = new ActionRowBuilder().addComponents([
        statusButton,
        bugReportButton,
    ]);

    let files = [];
    try {
        const cardBuffer = await getCachedGuideCard('help-guide-card', renderHelpGuideCard);
        if (cardBuffer) {
            files.push(new AttachmentBuilder(cardBuffer, { name: 'help-guide.png' }));
            embed.setImage('attachment://help-guide.png');
        }
    } catch (err) {
        logger.debug('Failed to render help guide card:', err?.message);
    }

    return {
        embeds: [embed],
        components: [buttonRow, selectRow],
        files,
    };
}

// Tidak didaftarkan sendiri: dipasang lewat command gabungan (src/config/commands/commandLayout.js).
export default {
    register: false,
    slashOnly: true,
    data: new SlashCommandBuilder()
        .setName("help")
        .setDescription("Menampilkan menu bantuan dan status seluruh command Pajri"),

    async execute(interaction, guildConfig, client) {
        await InteractionHelper.safeDefer(interaction);

        const { embeds, components, files } = await createInitialHelpMenu(client, interaction.guildId);

        await InteractionHelper.safeEditReply(interaction, {
            embeds,
            components,
            files: files || [],
        });

        setTimeout(async () => {
            try {
                if (!InteractionHelper.isInteractionValid(interaction)) {
                    return;
                }

                const closedEmbed = createEmbed({
                    title: "Menu Bantuan Ditutup",
                    description: "Sesi menu bantuan telah berakhir karena timeout. Ketik `/panda bantuan` lagi kapan saja saat butuh bantuan!",
                    color: "secondary",
                    footer: { text: "Panda.in" },
                });

                await InteractionHelper.safeEditReply(interaction, {
                    embeds: [closedEmbed],
                    components: [],
                });
            } catch (error) {
                logger.debug('Help menu close edit failed (interaction may have expired):', error?.message);
            }
        }, HELP_MENU_TIMEOUT_MS);
    },
};
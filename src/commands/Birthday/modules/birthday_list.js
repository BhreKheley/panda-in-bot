import { AttachmentBuilder } from 'discord.js';
import { pandaEmbed, PANDA_COLORS } from '../../../ui/panda.js';
import { getAllBirthdays } from '../../../services/birthdayService.js';
import { deleteBirthday } from '../../../utils/database.js';
import { getCachedGuideCard, renderBirthdayGuideCard } from '../../../utils/imageGenerator.js';
import { logger } from '../../../utils/logger.js';
import { InteractionHelper } from '../../../utils/interactionHelper.js';

export default {
    async execute(interaction, config, client) {
        await InteractionHelper.safeDefer(interaction);

        const guildId = interaction.guildId;

        const sortedBirthdays = await getAllBirthdays(client, guildId);

        if (sortedBirthdays.length === 0) {
            const embed = pandaEmbed()
                .setColor(PANDA_COLORS.accent)
                .setTitle('Daftar ulang tahun anggota')
                .setDescription('Belum ada tanggal ulang tahun yang tercatat di server ini.\nGunakan `/ultah set` untuk mencatatnya.');
            return await InteractionHelper.safeEditReply(interaction, {
                embeds: [embed]
            });
        }

        const userIds = sortedBirthdays.map(b => b.userId);
        const fetchedMembers = await interaction.guild.members.fetch({ user: userIds }).catch(() => null);

        let birthdayList = '';
        let displayIndex = 0;
        const staleUserIds = [];

        for (const birthday of sortedBirthdays) {
            if (fetchedMembers && !fetchedMembers.has(birthday.userId)) {
                staleUserIds.push(birthday.userId);
                continue;
            }
            displayIndex++;
            birthdayList += `\`#${displayIndex.toString().padStart(2, '0')}\` <@${birthday.userId}> • **${birthday.day} ${birthday.monthName}**\n`;
        }

        if (fetchedMembers && staleUserIds.length > 0) {
            for (const userId of staleUserIds) {
                deleteBirthday(client, guildId, userId).catch(() => null);
            }
        }

        let files = [];
        try {
            const guideBuffer = await getCachedGuideCard('birthday-guide-card', () =>
                renderBirthdayGuideCard({ guildName: interaction.guild.name })
            );
            if (guideBuffer) {
                files.push(new AttachmentBuilder(guideBuffer, { name: 'birthday-guide.png' }));
            }
        } catch (err) {
            logger.debug('Failed to render birthday guide card:', err?.message);
        }

        if (displayIndex === 0) {
            const embed = pandaEmbed()
                .setColor(PANDA_COLORS.accent)
                .setTitle('Daftar ulang tahun anggota')
                .setDescription('Belum ada data ulang tahun dari member yang aktif saat ini.');
            if (files.length) embed.setImage('attachment://birthday-guide.png');
            return await InteractionHelper.safeEditReply(interaction, {
                embeds: [embed],
                files,
            });
        }

        const embed = pandaEmbed()
            .setColor(PANDA_COLORS.accent)
            .setTitle('Daftar ulang tahun anggota')
            .setDescription(`Ulang tahun anggota **${interaction.guild.name}**:\n\n${birthdayList}\n*Total terdaftar: **${displayIndex} anggota***`);
        if (files.length) embed.setImage('attachment://birthday-guide.png');

        await InteractionHelper.safeEditReply(interaction, {
            embeds: [embed],
            files,
        });

        logger.info('Birthday list retrieved successfully', {
            userId: interaction.user.id,
            guildId,
            birthdayCount: displayIndex,
            staleRemoved: staleUserIds.length,
            commandName: 'birthday_list'
        });
    }
};
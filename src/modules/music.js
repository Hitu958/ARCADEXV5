const { EmbedBuilder, PermissionsBitField } = require('discord.js');
const { joinVoiceChannel, createAudioPlayer, createAudioResource, AudioPlayerStatus } = require('@discordjs/voice');
const play = require('play-dl');
const { spawn } = require('child_process');
const ffmpegPath = require('ffmpeg-static');
const { createEmbed } = require('../utils/embedFactory');

const musicManagers = new Map();

function getOrCreateMusicManager(guildId) {
    if (!musicManagers.has(guildId)) {
        musicManagers.set(guildId, {
            connection: null,
            player: createAudioPlayer(),
            queue: [],
            isPlaying: false,
            currentTrack: null,
            voiceChannelId: null,
            textChannelId: null,
            volume: 0.5,
            loopMode: 'none',
            autoplay: false,
            twentyFourSeven: false,
            activeFilter: null
        });

        const manager = musicManagers.get(guildId);
        manager.player.on(AudioPlayerStatus.Idle, () => {
            manager.isPlaying = false;
            handleTrackEnd(guildId);
        });
        manager.player.on('error', error => {
            console.error(`Audio Player Error: ${error.message}`);
            manager.isPlaying = false;
            handleTrackEnd(guildId);
        });
    }
    return musicManagers.get(guildId);
}

async function handleTrackEnd(guildId) {
    const manager = musicManagers.get(guildId);
    if (!manager) return;
    if (manager.loopMode === 'track' && manager.currentTrack) manager.queue.unshift(manager.currentTrack);
    else if (manager.loopMode === 'queue' && manager.currentTrack) manager.queue.push(manager.currentTrack);

    if (manager.queue.length === 0 && manager.autoplay && manager.currentTrack) {
        try {
            const related = await play.video_info(manager.currentTrack.url);
            if (related?.related_videos?.length) {
                const nextVideo = related.related_videos[0];
                manager.queue.push({
                    title: nextVideo.title,
                    url: nextVideo.url,
                    duration: nextVideo.durationRaw,
                    requester: "Autoplay"
                });
            }
        } catch (e) { console.error("Autoplay Error:", e); }
    }
    manager.currentTrack = null;
    playNext(guildId);
}

async function playNext(guildId) {
    const manager = musicManagers.get(guildId);
    if (!manager) return;
    if (manager.queue.length === 0) {
        manager.isPlaying = false;
        manager.currentTrack = null;
        if (!manager.twentyFourSeven && manager.connection) {
            manager.connection.destroy();
            manager.connection = null;
            musicManagers.delete(guildId);
        }
        return;
    }
    const track = manager.queue.shift();
    manager.currentTrack = track;
    manager.isPlaying = true;
    await playTrack(guildId, track);
}

async function playTrack(guildId, track, seekTime = 0, client) {
    const manager = musicManagers.get(guildId);
    if (!manager || !manager.connection) return;

    try {
        const streamData = await play.stream(track.url, { seek: seekTime });
        let resource;
        if (manager.activeFilter) {
            const filterArgs = [];
            switch (manager.activeFilter) {
                case 'bassboost': filterArgs.push('-af', 'bass=g=10'); break;
                case 'nightcore': filterArgs.push('-af', 'asetrate=48000*1.25,aresample=48000,atempo=1.1'); break;
                case 'vaporwave': filterArgs.push('-af', 'asetrate=48000*0.8,aresample=48000,atempo=0.9'); break;
                case '8d': filterArgs.push('-af', 'apulsator=hz=0.125'); break;
                case 'reverb': filterArgs.push('-af', 'aecho=0.8:0.9:1000:0.3'); break;
            }
            const args = ['-i', '-', ...filterArgs, '-f', 'opus', '-'];
            const ffmpegProcess = spawn(ffmpegPath, args);
            streamData.stream.pipe(ffmpegProcess.stdin);
            resource = createAudioResource(ffmpegProcess.stdout, { inlineVolume: true });
        } else {
            resource = createAudioResource(streamData.stream, { inputType: streamData.type, inlineVolume: true });
        }

        resource.volume.setVolume(manager.volume);
        manager.currentResource = resource;
        manager.player.play(resource);

        if (seekTime === 0 && manager.textChannelId && client) {
            const channel = client.channels.cache.get(manager.textChannelId);
            if (channel) {
                const embed = new EmbedBuilder()
                    .setTitle("Now Playing")
                    .setDescription(`[${track.title}](${track.url})`)
                    .addFields(
                        { name: "Duration", value: track.duration || "N/A", inline: true },
                        { name: "Requester", value: track.requester || "Unknown", inline: true }
                    )
                    .setColor(0x5865F2);
                channel.send({ embeds: [embed] }).catch(() => { });
            }
        }
    } catch (error) {
        console.error("Stream error:", error);
        handleTrackEnd(guildId);
    }
}

async function handlePlayRequest(guildId, member, query, isPremium) {
    const manager = getOrCreateMusicManager(guildId);
    if (!isPremium && manager.queue.length >= 5) return { success: false, error: "Premium limit reached (5 songs)." };
    if (!manager.connection) {
        if (!member.voice.channel) return { success: false, error: "Join a voice channel first." };
        const voiceChannel = member.voice.channel;
        const perms = voiceChannel.permissionsFor(member.guild.members.me);
        if (!perms.has(PermissionsBitField.Flags.Connect) || !perms.has(PermissionsBitField.Flags.Speak)) return { success: false, error: "Bot lacks VC permissions." };
        manager.connection = joinVoiceChannel({ channelId: voiceChannel.id, guildId, adapterCreator: member.guild.voiceAdapterCreator });
        manager.connection.subscribe(manager.player);
        manager.voiceChannelId = voiceChannel.id;
    }

    try {
        let tracksToAdd = [];
        if (query.match(/^(https?:\/\/)?(www\.)?(youtube\.com|youtu\.?be)\/.+$/)) {
            const video = await play.video_basic_info(query);
            tracksToAdd.push({ title: video.video_details.title, url: video.video_details.url, duration: video.video_details.durationRaw, requester: member.user.username });
        } else if (query.includes('spotify.com')) {
            return { success: false, error: "Spotify requires configuration. Use YouTube links." };
        } else {
            const search = await play.search(query, { limit: 1 });
            if (!search.length) return { success: false, error: "No results." };
            tracksToAdd.push({ title: search[0].title, url: search[0].url, duration: search[0].durationRaw, requester: member.user.username });
        }
        manager.queue.push(...tracksToAdd);
        if (!manager.isPlaying) { playNext(guildId); return { success: true, message: `Now playing: **${tracksToAdd[0].title}**` }; }
        return { success: true, message: `Added to queue: **${tracksToAdd[0].title}**` };
    } catch (e) { return { success: false, error: "Failed to load track." }; }
}

async function handleMusicCommand(interaction) {
    const { commandName, guildId, member, channelId, options, user } = interaction;
    const { ensureGuild, getUserEconomy, checkPremium } = require('../utils/database');
    const guildData = await ensureGuild(guildId);
    const userEco = await getUserEconomy(guildId, user.id);
    const isPremium = checkPremium(guildData) || checkPremium(userEco);

    const manager = getOrCreateMusicManager(guildId);
    manager.textChannelId = channelId;

    switch (commandName) {
        case 'play':
            await interaction.deferReply();
            const result = await handlePlayRequest(guildId, member, options.getString('query'), isPremium);
            return interaction.editReply({ embeds: [createEmbed(guildId, { title: "Music", description: result.success ? result.message : result.error, type: result.success ? "success" : "error" })] });

        case 'skip':
            if (!manager.isPlaying) return interaction.reply({ embeds: [createEmbed(guildId, { title: "Skip", description: "Nothing is playing.", type: "warning" })] });
            manager.player.stop();
            return interaction.reply({ embeds: [createEmbed(guildId, { title: "Skip", description: "Skipped!", type: "success" })] });

        case 'stop':
            manager.queue = []; manager.isPlaying = false;
            if (manager.connection) { manager.connection.destroy(); manager.connection = null; musicManagers.delete(guildId); }
            return interaction.reply({ embeds: [createEmbed(guildId, { title: "Stop", description: "Stopped and disconnected.", type: "success" })] });

        case 'pause':
            if (!isPremium) return interaction.reply({ embeds: [createEmbed(guildId, { title: "Premium", description: "Upgrade for pause/resume.", type: "error" })], ephemeral: true });
            manager.player.pause();
            return interaction.reply({ embeds: [createEmbed(guildId, { title: "Pause", description: "Paused.", type: "success" })] });

        case 'resume':
            if (!isPremium) return interaction.reply({ embeds: [createEmbed(interaction.guildId, { title: "Premium", description: "Upgrade for pause/resume.", type: "error" })], ephemeral: true });
            manager.player.unpause();
            return interaction.reply({ embeds: [createEmbed(interaction.guildId, { title: "Resume", description: "Resumed.", type: "success" })] });

        case 'queue':
            const current = manager.currentTrack ? `**Now Playing:** [${manager.currentTrack.title}](${manager.currentTrack.url})\nRequester: ${manager.currentTrack.requester}` : "Nothing playing.";
            const list = manager.queue.slice(0, 5).map((t, i) => `**${i + 1}.** ${t.title}`).join('\n') || "Empty.";
            const embed = createEmbed(guildId, { title: "Queue", description: `${current}\n\n**Next:**\n${list}` });
            return interaction.reply({ embeds: [embed] });

        case 'loop':
            if (!isPremium) return interaction.reply({ content: "Premium required.", ephemeral: true });
            manager.loopMode = options.getString('mode');
            return interaction.reply({ embeds: [createEmbed(guildId, { title: "Loop", description: `Set to **${manager.loopMode}**`, type: "success" })] });

        case 'volume':
            const level = options.getInteger('level');
            const max = isPremium ? 200 : 100;
            if (level < 0 || level > max) return interaction.reply({ content: `0-${max}% only.`, ephemeral: true });
            manager.volume = level / 100;
            if (manager.currentResource?.volume) manager.currentResource.volume.setVolume(manager.volume);
            return interaction.reply({ embeds: [createEmbed(guildId, { title: "Volume", description: `Set to **${level}%**`, type: "success" })] });

        case 'autoplay':
            if (!isPremium) return interaction.reply({ content: "Premium required.", ephemeral: true });
            manager.autoplay = !manager.autoplay;
            return interaction.reply({ embeds: [createEmbed(guildId, { title: "Autoplay", description: `Now **${manager.autoplay ? "ON" : "OFF"}**`, type: "success" })] });

        case '247':
            if (!isPremium) return interaction.reply({ content: "Premium required.", ephemeral: true });
            manager.twentyFourSeven = !manager.twentyFourSeven;
            return interaction.reply({ embeds: [createEmbed(guildId, { title: "24/7", description: `Now **${manager.twentyFourSeven ? "ON" : "OFF"}**`, type: "success" })] });

        case 'remove':
            if (!isPremium) return interaction.reply({ content: "Premium required.", ephemeral: true });
            const idx = options.getInteger('index');
            if (idx < 1 || idx > manager.queue.length) return interaction.reply({ content: "Invalid index.", ephemeral: true });
            const rem = manager.queue.splice(idx - 1, 1)[0];
            return interaction.reply({ embeds: [createEmbed(guildId, { title: "Remove", description: `Removed **${rem.title}**`, type: "success" })] });

        case 'shuffle':
            if (!isPremium) return interaction.reply({ content: "Premium required.", ephemeral: true });
            for (let i = manager.queue.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [manager.queue[i], manager.queue[j]] = [manager.queue[j], manager.queue[i]];
            }
            return interaction.reply({ embeds: [createEmbed(guildId, { title: "Shuffle", description: "Queue shuffled!", type: "success" })] });

        case 'seek':
            if (!isPremium) return interaction.reply({ content: "Premium required.", ephemeral: true });
            if (!manager.currentTrack) return interaction.reply("Nothing playing.");
            const sec = options.getInteger('seconds');
            interaction.reply({ embeds: [createEmbed(guildId, { title: "Seek", description: `Seeking to ${sec}s...`, type: "info" })] });
            manager.player.stop();
            playTrack(guildId, manager.currentTrack, sec, interaction.client);
            return;
    }
}

module.exports = { handleMusicCommand, musicManagers };

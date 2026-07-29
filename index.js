const { Client, GatewayIntentBits, SlashCommandBuilder, REST, Routes } = require('discord.js');
const express = require('express');
const fs = require('fs');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.API_KEY || "SuperTajnyKlucz123";

// ID Roli Staff oraz ID Twojego Serwera Discord
const STAFF_ROLE_ID = process.env.STAFF_ROLE_ID || "1448322776401317908";
const GUILD_ID = process.env.GUILD_ID || "1444625870013599758"; // <-- Wpisz ID Serwera!

// Baza danych w plikach JSON
let presets = fs.existsSync('./presets.json') ? JSON.parse(fs.readFileSync('./presets.json')) : {};
let activeFlight = fs.existsSync('./activeFlight.json') ? JSON.parse(fs.readFileSync('./activeFlight.json')) : null;

function saveDatabase() {
    fs.writeFileSync('./presets.json', JSON.stringify(presets, null, 2));
    fs.writeFileSync('./activeFlight.json', JSON.stringify(activeFlight, null, 2));
}

// ---------------- DISCORD BOT ----------------
const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers] });

const commands = [
    new SlashCommandBuilder()
        .setName('nowy_preset')
        .setDescription('Tworzy nowy preset lotu')
        .addStringOption(o => o.setName('numer_lotu').setDescription('Numer lotu').setRequired(true))
        .addStringOption(o => o.setName('samolot').setDescription('Samolot').setRequired(true))
        .addStringOption(o => o.setName('do').setDescription('Dokąd').setRequired(true))
        .addStringOption(o => o.setName('dep').setDescription('Kod DEP').setRequired(true))
        .addStringOption(o => o.setName('arr').setDescription('Kod ARR').setRequired(true))
        .addStringOption(o => o.setName('odlot').setDescription('Czas odlotu').setRequired(true))
        .addStringOption(o => o.setName('przylot').setDescription('Czas przylotu').setRequired(true))
        .addStringOption(o => o.setName('imageid').setDescription('ID Obrazka').setRequired(true))
        .addStringOption(o => o.setName('placeid').setDescription('ID Place').setRequired(true)),

    new SlashCommandBuilder()
        .setName('zaladuj_preset')
        .setDescription('Ładuje aktywny lot na serwerze')
        .addIntegerOption(o => o.setName('id').setDescription('ID Presetu').setRequired(true))
        .addStringOption(o => o.setName('godz').setDescription('Godzina (HH:MM)').setRequired(true))
        .addStringOption(o => o.setName('data').setDescription('Data (DD.MM.YYYY)').setRequired(true))
        .addStringOption(o => o.setName('etd').setDescription('ETD (np. 18:30)').setRequired(true))
        .addStringOption(o => o.setName('eta').setDescription('ETA (np. 20:15)').setRequired(true)),

    new SlashCommandBuilder()
        .setName('usun_preset')
        .setDescription('Usuwa wybrany preset z bazy danych')
        .addIntegerOption(o => o.setName('id').setDescription('ID Presetu do usunięcia').setRequired(true)),

    new SlashCommandBuilder()
        .setName('anuluj_lot')
        .setDescription('Anuluje trwający lot'),

    new SlashCommandBuilder()
        .setName('preset_lista')
        .setDescription('Pokazuje listę presetów'),

    new SlashCommandBuilder()
        .setName('aktywny_lot')
        .setDescription('Pokazuje id aktywnego lotu')
];

client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand()) return;

    // === STAFF LOCK ===
    const member = interaction.member;
    const hasStaffRole = member && member.roles && member.roles.cache.has(STAFF_ROLE_ID);

    if (!hasStaffRole) {
        return interaction.reply({ 
            content: '❌ Nie masz uprawnień do używania tych komend! (Wymagana rola Staff)', 
            ephemeral: true 
        });
    }

    const { commandName, options } = interaction;

    if (commandName === 'nowy_preset') {
        const id = Object.keys(presets).length + 1;
        presets[id] = {
            id,
            numerLotu: options.getString('numer_lotu'),
            samolot: options.getString('samolot'),
            do: options.getString('do'),
            dep: options.getString('dep'),
            arr: options.getString('arr'),
            odlot: options.getString('odlot'),
            przylot: options.getString('przylot'),
            imageId: options.getString('imageid').replace(/\D/g, ''),
            placeId: options.getString('placeid')
        };
        saveDatabase();
        await interaction.reply(`✅ Utworzono preset o ID: **${id}**`);
    }

    if (commandName === 'zaladuj_preset') {
        const id = options.getInteger('id');
        const godz = options.getString('godz');
        const data = options.getString('data');
        const etd = options.getString('etd');
        const eta = options.getString('eta');

        const dateRegex = /^\d{2}\.\d{2}\.(\d{2}|\d{4})$/;
        const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

        if (!dateRegex.test(data) || !timeRegex.test(godz)) {
            return interaction.reply({ content: '❌ Zła data/godzina! Format: `DD.MM.YYYY` i `HH:MM` (24h)', ephemeral: true });
        }

        if (!presets[id]) {
            return interaction.reply({ content: '❌ Nie znaleziono takiego presetu!', ephemeral: true });
        }

        activeFlight = {
            ...presets[id],
            targetGodz: godz,
            targetData: data,
            etd: etd,
            eta: eta
        };
        saveDatabase();
        await interaction.reply(`✈️ Załadowano lot **ID ${id}** na **${data} ${godz}** | ETD: **${etd}** | ETA: **${eta}**`);
    }

    if (commandName === 'usun_preset') {
        const id = options.getInteger('id');

        if (!presets[id]) {
            return interaction.reply({ content: `❌ Nie znaleziono presetu o ID **${id}**!`, ephemeral: true });
        }

        const removedPreset = presets[id];
        delete presets[id];
        saveDatabase();

        await interaction.reply(`🗑️ Pomyślnie usunięto preset **ID ${id}** (${removedPreset.dep} -> ${removedPreset.arr}).`);
    }

    if (commandName === 'anuluj_lot') {
        activeFlight = null;
        saveDatabase();
        await interaction.reply('🚫 Aktywny lot został anulowany.');
    }

    if (commandName === 'preset_lista') {
        if (Object.keys(presets).length === 0) return interaction.reply('Brak zapisanych presetów.');
        let text = Object.values(presets).map(p => `• **ID ${p.id}**: ${p.dep} -> ${p.arr} (${p.numerLotu})`).join('\n');
        await interaction.reply(`📋 **Lista Presetów:**\n${text}`);
    }

    if (commandName === 'aktywny_lot') {
        if (!activeFlight) return interaction.reply('Brak aktywnego lotu.');
        await interaction.reply(`🟢 Aktywny lot ID: **${activeFlight.id}** (${activeFlight.numerLotu}) | ETD: **${activeFlight.etd}** | ETA: **${activeFlight.eta}**`);
    }
});

// ---------------- REST API DLA ROBLOXA ----------------
app.get('/api/flight', (req, res) => {
    const key = req.headers['x-api-key'];
    if (key !== API_KEY) return res.status(403).json({ error: "Unauthorized" });

    res.json({ activeFlight });
});

app.listen(PORT, () => console.log(`API running on port ${PORT}`));

// ---------------- REJESTRACJA KOMEND NA KONKRETNYM SERWERZE ----------------
client.login(process.env.DISCORD_TOKEN).then(async () => {
    const rest = new REST().setToken(process.env.DISCORD_TOKEN);
    try {
        await rest.put(
            Routes.applicationGuildCommands(client.user.id, GUILD_ID), // <-- Zmiana na Guild Commands
            { body: commands }
        );
        console.log(`✅ Komendy zostały pomyślnie zarejestrowane na serwerze (${GUILD_ID})!`);
    } catch (error) {
        console.error("❌ Błąd rejestracji komend:", error);
    }
});

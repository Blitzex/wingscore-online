#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import initSqlJs from 'sql.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const GROUP_NAMESPACE = 'wingscore-online-v1';

function normalizeInviteCode(raw) {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '');
}

function normalizePlayerName(name) {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function parseScoreInt(v) {
  if (v === null || v === undefined || v === '' || v === '-') return 0;
  const n = Number.parseInt(String(v).trim(), 10);
  return Number.isFinite(n) ? n : 0;
}

function queryObjects(db, sql) {
  const res = db.exec(sql);
  if (res.length === 0) return [];
  const { columns, values } = res[0];
  return values.map((row) => {
    const obj = {};
    columns.forEach((c, i) => {
      obj[c] = row[i];
    });
    return obj;
  });
}

async function encryptSeed(inviteCode, payload) {
  const normCode = normalizeInviteCode(inviteCode);
  const keyMaterial = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${GROUP_NAMESPACE}:aes:${normCode}`))
  );
  const aesKey = await crypto.subtle.importKey(
    'raw',
    keyMaterial,
    { name: 'AES-GCM' },
    false,
    ['encrypt']
  );
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, encoded);
  const combined = new Uint8Array(iv.length + cipher.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(cipher), iv.length);
  return Buffer.from(combined).toString('base64');
}

async function main() {
  const inviteCode = process.env.WINGSCORE_SEED_CODE;
  if (!inviteCode || normalizeInviteCode(inviteCode).length < 4) {
    console.error('Set WINGSCORE_SEED_CODE env var (min 4 chars).');
    process.exit(1);
  }

  const dbPath =
    process.env.WINGSCORE_SEED_DB ||
    path.join(ROOT, 'referencia', 'backup_wingscore_2026-12-14T11_47_06.db');
  const wasmPath = path.join(ROOT, 'node_modules', 'sql.js', 'dist', 'sql-wasm.wasm');
  const outPath = path.join(ROOT, 'dist-apk', 'group-seed.json');

  const dbBytes = new Uint8Array(fs.readFileSync(dbPath));
  const wasmBinary = new Uint8Array(fs.readFileSync(wasmPath));
  const SQL = await initSqlJs({ wasmBinary: wasmBinary.buffer });
  const db = new SQL.Database(dbBytes);

  const rawPlayers = queryObjects(db, 'SELECT * FROM Player ORDER BY playerId ASC');
  const rawMatches = queryObjects(db, 'SELECT * FROM Match ORDER BY matchId ASC');
  const rawParticipants = queryObjects(db, 'SELECT * FROM Participant ORDER BY participantId ASC');
  const rawResults = queryObjects(db, 'SELECT * FROM PlayerResults');

  const resultsById = new Map(rawResults.map((r) => [Number(r.playerResultsId), r]));
  const partsByMatch = new Map();
  for (const part of rawParticipants) {
    const mid = Number(part.matchId);
    const list = partsByMatch.get(mid) ?? [];
    list.push(part);
    partsByMatch.set(mid, list);
  }

  // Deterministic IDs + base timestamp 1 so any live claim or edit always supersedes the seed
  const SEED_TS = 1;

  const profiles = rawPlayers.map((p) => {
    const name = String(p.playerName || `Jugador ${p.playerId}`).trim();
    return {
      id: `seed-p-${p.playerId}`,
      displayName: name,
      normalizedName: normalizePlayerName(name),
      avatarId:
        typeof p.resourceName === 'string' && p.resourceName.startsWith('PLAYER_IMAGE_')
          ? p.resourceName
          : 'PLAYER_IMAGE_0',
      status: 'unclaimed',
      createdAt: SEED_TS,
      updatedAt: SEED_TS,
    };
  });

  const matches = [];
  for (const m of rawMatches) {
    const mid = Number(m.matchId);
    const mParts = partsByMatch.get(mid) ?? [];
    if (mParts.length === 0) continue;

    const numberOfPlayers = Math.max(Number(m.numberOfPlayers ?? mParts.length), mParts.length);
    let oceania = false;
    let americas = false;
    let duetMode = false;

    for (const part of mParts) {
      const r = resultsById.get(Number(part.playerResultsId));
      if (!r) continue;
      if (Number(r.isOceaniaExpansionUsed) === 1) oceania = true;
      if (Number(r.isAmericasExpansionUsed) === 1) americas = true;
      if (r.duetTokensInLargestGroup !== null && r.duetTokensInLargestGroup !== undefined) {
        duetMode = true;
      }
    }

    const flockMode = numberOfPlayers >= 6;
    const endOfRoundType = duetMode ? 'DUET_MODE_ASIA_EXTENSION' : 'MAJORITY_OF_TARGETED_ITEM';

    const participants = [];
    for (const part of mParts) {
      const r = resultsById.get(Number(part.playerResultsId));
      if (!r) continue;
      const feathers = parseScoreInt(r.anzahlFedern);
      const bonusCards = parseScoreInt(r.bonusKarten);
      const roundGoals = parseScoreInt(r.rundenziele);
      const eggs = parseScoreInt(r.anzahlEier);
      const foodOnCards = parseScoreInt(r.gelagertesFutter);
      const tuckedCards = parseScoreInt(r.kartenUnterVoegeln);
      const nectar = oceania ? parseScoreInt(r.nektar) : null;
      const hummingbirds = americas ? parseScoreInt(r.hummingbirdTracks) : null;
      const duetTokens = duetMode ? parseScoreInt(r.duetTokensInLargestGroup) : null;
      const tieBreaker = parseScoreInt(r.tieBreaker);
      const total =
        feathers +
        bonusCards +
        roundGoals +
        eggs +
        foodOnCards +
        tuckedCards +
        (nectar ?? 0) +
        (hummingbirds ?? 0) +
        (duetTokens ?? 0);

      participants.push({
        playerId: `seed-p-${part.playerId}`,
        feathers,
        bonusCards,
        roundGoals,
        eggs,
        foodOnCards,
        tuckedCards,
        nectar,
        hummingbirds,
        duetTokens,
        tieBreaker,
        total,
        placement: parseScoreInt(part.platzierung),
      });
    }

    matches.push({
      id: `seed-m-${mid}`,
      numberOfPlayers,
      startedAt: String(m.matchStartingTime || m.legacyMatchEndingTime || ''),
      durationMinutes: parseScoreInt(m.matchDuration),
      expansions: { oceania, americas, duetMode, flockMode, endOfRoundType },
      participants,
      hostProfileId: participants[0]?.playerId ?? 'seed-p-1',
      tieBreakerUsed: false,
      source: 'wingscore_db',
      revision: 1,
      createdAt: SEED_TS,
      updatedAt: SEED_TS,
    });
  }

  db.close();

  const seedPayload = {
    schemaVersion: 1,
    profiles,
    matches,
  };

  const encryptedB64 = await encryptSeed(inviteCode, seedPayload);
  const envelope = JSON.stringify({ v: 1, alg: 'AES-256-GCM', data: encryptedB64 });
  fs.writeFileSync(outPath, envelope, 'utf8');
  console.log(
    `Generated encrypted seed: ${profiles.length} profiles, ${matches.length} matches -> ${outPath} (${envelope.length} bytes)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

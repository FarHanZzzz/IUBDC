<p align="center"><img src="public/favicon.svg" width="72" alt="IUBDC emblem"></p>

# IUBDC · Debate Studio

A voice-first debate room for practice and club tournaments. Pick a real tournament motion, take a parliamentary role, and review the arguments that decided the round.

![The IUBDC debate studio](public/mic.webp)

[Sessions](#public-sessions) · [Scoring](#scoring) · [Run locally](#run-locally) · [Deploy](#vercel-and-postgresql) · [Voice options](#voice-options)

## The floor

| Page | Purpose |
| --- | --- |
| `/motions` | Search 46,573 indexed motions by topic, year, source and tournament. |
| `/setup` | Choose a side, format, speaking role, opponent and judge. |
| `/room` | Take the floor with live audio, optional cameras, a speaking clock and points of information. |
| `/sessions` | Browse public rounds, replay speeches and inspect ballots. |
| `/tournaments` | Register, draw teams, open rooms and publish results. |
| `/profile` | Create an account, edit a profile and manage club access. |
| `/history` | Review recordings and practice notes stored in this browser. |

The library is a snapshot of [HelloMotions](https://hellomotions.org/) and [DebateData](https://debatedata.io/). Search results link to their source. The Python importer merges matches by normalized motion, event and year. Use `python catalogue.py` with Requests installed to rebuild the index.

### Public sessions

Sign in to host. Everyone must agree before a public round. Public records include the motion, names, completed audio clips, available transcripts, illustrated chamber screenshots and results. Camera streams are excluded from screenshots. The first two turns trigger automatic captures. A host can save an additional screenshot at review. Neural speech can be recorded alongside human turns. Browser-native synthetic speech is saved as text. Timer-only practice has no audio. Incomplete rounds are marked separately.

Shared media lives in PostgreSQL alongside session metadata. A clip must fit within 4 MB. At 64 kbps a seven-minute recording is approximately 3.4 MB. Monitor storage and move media to object storage before hosting a large tournament. The super admin can permanently remove public rounds and attached media. Browser history is separate. Use a private browser profile on shared devices.

### Scoring

| Format | Order and timing | Ballot |
| --- | --- | --- |
| Quick duel | Government and Opposition openings followed by rebuttals. 1–7 minutes per turn. | Manual total out of 100 or a team practice template. |
| Asian Parliamentary | PM, LO, DPM, DLO, two whips, Opposition reply, Government reply. Six 7-minute speeches and two 4-minute replies. | Manual or team practice template. |
| British Parliamentary | Four opening speeches, two extensions and two whips. Eight 7-minute speeches. | Four unique placements worth 3, 2, 1 and 0 points. |

The team practice template adapts the [World Schools judging categories](https://s3.amazonaws.com/tabroom-files/tourns/31744/postings/55039/WorldSchoolsDebateJudgeTraining.pdf) to a single bench score. Content carries 40 points, style 40 and strategy 20. This is a practice adaptation. BP uses [placement points](https://tabbycat.readthedocs.io/en/v2.1.3/features/standings-rules.html). The server checks bounds, rejects ties and computes winners from the marks. Every ballot requires reasoning.

A transcript judge cannot evaluate vocal delivery. Its two-bench decisions award one win point to the winner and zero to the other side. BP uses rankings. If a decision cannot be justified, review the recorded speeches and complete a manual ballot. Treat AI feedback as coaching. Speakers can contest interpretations.

### Roles

| Access | Debater | Admin | IUBDC super admin |
| --- | --- | --- | --- |
| Browse, host, register and manage own profile & picture | Yes | Yes | Yes |
| Create and run tournaments, draws and ballots | — | Yes | Yes |
| View member directory and sign-in counts | — | — | Yes |
| Create, edit or delete accounts, grant admin access, and delete sessions or tournaments | — | — | Yes |

Admin privileges are checked by the server. Sign-ins include registration. Active means a signed-in browser contacted the account service within the last five minutes. Removing an account revokes its sessions. Public records remain until the owner removes them.

## Run locally

Use Node.js 22.13+ and PostgreSQL. Set `DATABASE_URL` in an untracked `.env.local` file with credentials for a dedicated database. The database user must be able to create a schema.

```sh
npm ci
npm run db:setup
npm run dev
```

Open [localhost:3000](http://localhost:3000). The first setup reserves username `iubdc`. Set `IUBDC_INITIAL_PASSWORD` privately before setup or read the generated password in the ignored `.env.owner-local` or `.env.owner-production` file. Change it from Profile after signing in. Never upload those files. Repeating setup preserves the existing owner.

Run `npm run check` and `npm run build` for type and production build checks. Use `npm start` to serve that build.

## Vercel and PostgreSQL

1. Import this repository as a Next.js project. Use a personal Hobby account only for eligible noncommercial use.
2. Provision PostgreSQL in a nearby region. A pooled Supabase Postgres or Prisma Postgres URL works with the private `iubdc` schema. Initialize the chosen database via the setup command above before enabling registration.
3. Add `DATABASE_URL` to the production runtime settings. Store no secret in a public variable. Deploy and verify sign-in, new sessions and public replay.
4. For live rooms, use one device per bench and one optional judge. Share a separate ten-minute invite per participant. WebRTC uses STUN by default. Restricted networks may require TURN. `ICE_SERVERS` accepts a JSON array of RTCIceServer values which reach browsers. Use short-lived credentials.

## Voice options

**Local AI** runs speech recognition, debate generation, judging and neural speech on the host computer. Follow [the Python worker guide](VOICE.md).

**Hosted AI** uses [Vercel AI Gateway](https://vercel.com/docs/ai-gateway/pricing) with the Vercel project identity. Enable `IUBDC_FREE_GATEWAY=1` only after confirming eligibility, model coverage and spend limits. The setting switches on the integration. It cannot enforce your provider billing plan. Free credit is limited. Avoid buying credits or enabling automatic top-ups for free-only operation. This path uses Whisper, GPT-4.1 mini and TTS-1. Requests are limited per account and across the service. Hosted mode sends recordings and/or transcripts to the gateway and its model provider.

**Human rounds** use no model. Select Pass the mic or Live opponent and choose self-review or a human judge.

## Project layout

- `app/studio.ts` owns round state, the microphone gate, speaker transitions and recording.
- `app/media.ts` handles peer connections, audio playback and local clips.
- `app/Community.tsx` renders accounts, administration, ballots and replays.
- `app/api/` implements database access, authentication, tournaments, media and AI.
- `db/schema.sql` defines the PostgreSQL tables. The setup script creates the reserved account.
- `voice_service.py` provides the optional Python voice backend.

The current tournament workflow supports one published draw and result set per event. Each bench shares a device. It does not implement elimination brackets or official tabulation.


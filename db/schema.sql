BEGIN;
CREATE SCHEMA IF NOT EXISTS iubdc;
-- A new PostgreSQL schema gives other roles no access by default.
SET LOCAL search_path TO iubdc;
CREATE TABLE IF NOT EXISTS members(
 uid text PRIMARY KEY, handle text UNIQUE NOT NULL, password_hash text NOT NULL, display text NOT NULL,
 email text NOT NULL DEFAULT '',
 club text NOT NULL DEFAULT '', bio text NOT NULL DEFAULT '', preferred smallint NOT NULL DEFAULT 1,
 role text NOT NULL DEFAULT 'member' CHECK(role IN ('member','super','admin')),
 avatar bytea, avatar_mime text, avatar_v integer NOT NULL DEFAULT 0,
 availability jsonb NOT NULL DEFAULT '[]'::jsonb,
 reset_hash text, reset_expires timestamptz, reset_requested timestamptz,
 created timestamptz DEFAULT now(), last_login timestamptz, logins integer DEFAULT 0,
 CHECK((role='super')=(handle='iubdc'))
);
ALTER TABLE members ADD COLUMN IF NOT EXISTS email text NOT NULL DEFAULT '';
ALTER TABLE members ADD COLUMN IF NOT EXISTS avatar bytea;
ALTER TABLE members ADD COLUMN IF NOT EXISTS avatar_mime text;
ALTER TABLE members ADD COLUMN IF NOT EXISTS avatar_v integer NOT NULL DEFAULT 0;
ALTER TABLE members ADD COLUMN IF NOT EXISTS availability jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE members ADD COLUMN IF NOT EXISTS reset_hash text;
ALTER TABLE members ADD COLUMN IF NOT EXISTS reset_expires timestamptz;
ALTER TABLE members ADD COLUMN IF NOT EXISTS reset_requested timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS members_email_unique ON members(lower(email)) WHERE email <> '';
CREATE TABLE IF NOT EXISTS follows(
 follower_uid text REFERENCES members ON DELETE CASCADE,
 following_uid text REFERENCES members ON DELETE CASCADE,
 created timestamptz DEFAULT now(),
 PRIMARY KEY(follower_uid, following_uid),
 CHECK(follower_uid <> following_uid)
);
CREATE INDEX IF NOT EXISTS follows_following ON follows(following_uid);
CREATE TABLE IF NOT EXISTS notifications(
 id text PRIMARY KEY,
 uid text NOT NULL REFERENCES members ON DELETE CASCADE,
 actor_uid text REFERENCES members ON DELETE SET NULL,
 kind text NOT NULL DEFAULT 'availability',
 title text NOT NULL,
 body text NOT NULL DEFAULT '',
 seen boolean NOT NULL DEFAULT false,
 created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_uid ON notifications(uid, created DESC);
CREATE TABLE IF NOT EXISTS push_subs(
 endpoint text PRIMARY KEY,
 uid text NOT NULL REFERENCES members ON DELETE CASCADE,
 p256dh text NOT NULL,
 auth text NOT NULL,
 created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_subs_uid ON push_subs(uid);
CREATE TABLE IF NOT EXISTS tokens(
 digest text PRIMARY KEY, uid text REFERENCES members ON DELETE CASCADE, expires timestamptz NOT NULL, seen timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS token_members ON tokens(uid);
CREATE TABLE IF NOT EXISTS limits(bucket text PRIMARY KEY, hits int NOT NULL, expires timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS signals(id text PRIMARY KEY,expires bigint NOT NULL,offer text NOT NULL,answer text,owner text REFERENCES members ON DELETE CASCADE);
CREATE INDEX IF NOT EXISTS signals_owner ON signals(owner);
CREATE TABLE IF NOT EXISTS events(id text PRIMARY KEY,title text NOT NULL,starts bigint NOT NULL,format int NOT NULL,details text NOT NULL,owner text NOT NULL,stage text NOT NULL DEFAULT 'Registration',motion text);
CREATE TABLE IF NOT EXISTS entries(event text REFERENCES events ON DELETE CASCADE,uid text NOT NULL,team text NOT NULL,PRIMARY KEY(event,uid),UNIQUE(event,team));
CREATE TABLE IF NOT EXISTS fixtures(id text PRIMARY KEY,event text REFERENCES events ON DELETE CASCADE,gov text NOT NULL,opp text NOT NULL,winner text,invite text,expires bigint);
CREATE INDEX IF NOT EXISTS fixtures_event ON fixtures(event);
CREATE TABLE IF NOT EXISTS rounds(
 id uuid PRIMARY KEY, owner text REFERENCES members ON DELETE SET NULL, created timestamptz DEFAULT now(), updated timestamptz DEFAULT now(),
 motion text NOT NULL, format int NOT NULL CHECK(format BETWEEN 0 AND 2), judge text NOT NULL,
 judge_uid text REFERENCES members ON DELETE SET NULL,
 speakers jsonb NOT NULL, participants jsonb NOT NULL DEFAULT '{}'::jsonb,
 log jsonb DEFAULT '[]', state text DEFAULT 'Live', ballot jsonb, verdict text DEFAULT ''
);
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS judge_uid text REFERENCES members ON DELETE SET NULL;
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS participants jsonb NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS by_date ON rounds(created DESC);
CREATE INDEX IF NOT EXISTS rounds_owner ON rounds(owner);
CREATE TABLE IF NOT EXISTS media(
 round_id uuid REFERENCES rounds ON DELETE CASCADE, turn int, kind text CHECK(kind IN ('audio','image')), mime text NOT NULL, content bytea NOT NULL, PRIMARY KEY(round_id,turn,kind)
);
CREATE TABLE IF NOT EXISTS rooms(
 id uuid PRIMARY KEY,
 owner text REFERENCES members ON DELETE CASCADE,
 motion text NOT NULL,
 format int NOT NULL CHECK(format BETWEEN 0 AND 2),
 host_side int NOT NULL CHECK(host_side IN (0,1)),
 opponent_mode text NOT NULL,
 judge_mode text NOT NULL,
 gov_name text NOT NULL DEFAULT '',
 opp_name text NOT NULL DEFAULT '',
 judge_name text NOT NULL DEFAULT '',
 gov_uid text REFERENCES members ON DELETE SET NULL,
 opp_uid text REFERENCES members ON DELETE SET NULL,
 judge_uid text REFERENCES members ON DELETE SET NULL,
 opponent_invite text,
 judge_invite text,
 stage text NOT NULL DEFAULT 'Lobby',
 roster jsonb NOT NULL DEFAULT '{}'::jsonb,
 live_state jsonb NOT NULL DEFAULT '{}'::jsonb,
 round_id uuid REFERENCES rounds ON DELETE SET NULL,
 mute_seq integer NOT NULL DEFAULT 0,
 mute_locked boolean NOT NULL DEFAULT false,
 kicked jsonb NOT NULL DEFAULT '[]'::jsonb,
 spectator_uids jsonb NOT NULL DEFAULT '[]'::jsonb,
 joined_uids jsonb NOT NULL DEFAULT '[]'::jsonb,
 host_participates boolean NOT NULL DEFAULT true,
 created timestamptz DEFAULT now(),
 updated timestamptz DEFAULT now()
);
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS roster jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS mute_seq integer NOT NULL DEFAULT 0;
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS mute_locked boolean NOT NULL DEFAULT false;
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS kicked jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS spectator_uids jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS joined_uids jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS host_participates boolean NOT NULL DEFAULT true;
CREATE INDEX IF NOT EXISTS rooms_updated ON rooms(updated DESC);
CREATE TABLE IF NOT EXISTS room_peers(
 peer_id text PRIMARY KEY,
 room_id uuid REFERENCES rooms ON DELETE CASCADE,
 uid text REFERENCES members ON DELETE CASCADE,
 display text NOT NULL,
 club_role text NOT NULL DEFAULT 'member',
 room_role text NOT NULL DEFAULT 'audience',
 mic boolean NOT NULL DEFAULT false,
 cam boolean NOT NULL DEFAULT false,
 seen bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS room_peers_room ON room_peers(room_id, seen);
CREATE TABLE IF NOT EXISTS room_signals(
 id bigserial PRIMARY KEY,
 room_id uuid REFERENCES rooms ON DELETE CASCADE,
 from_peer text NOT NULL,
 to_peer text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('offer','answer')),
 sdp text NOT NULL,
 created bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS room_signals_to ON room_signals(to_peer, id);
CREATE INDEX IF NOT EXISTS room_signals_room ON room_signals(room_id);
CREATE TABLE IF NOT EXISTS spectators(
 id text PRIMARY KEY,
 room_id uuid REFERENCES rooms ON DELETE CASCADE,
 uid text REFERENCES members ON DELETE CASCADE,
 offer text NOT NULL,
 answer text,
 expires bigint NOT NULL
);
CREATE INDEX IF NOT EXISTS spectators_room ON spectators(room_id);
CREATE TABLE IF NOT EXISTS motion_briefs(
 key text PRIMARY KEY,
 motion text NOT NULL,
 info text NOT NULL DEFAULT '',
 format smallint NOT NULL DEFAULT 1,
 lens text NOT NULL DEFAULT 'global',
 brief jsonb NOT NULL,
 model text NOT NULL DEFAULT '',
 prompt_version int NOT NULL DEFAULT 1,
 created timestamptz DEFAULT now(),
 created_by text REFERENCES members ON DELETE SET NULL,
 hits int NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS motion_briefs_created ON motion_briefs(created DESC);
CREATE TABLE IF NOT EXISTS brief_feedback(
 key text REFERENCES motion_briefs ON DELETE CASCADE,
 uid text REFERENCES members ON DELETE CASCADE,
 vote smallint NOT NULL CHECK(vote IN (-1,1)),
 note text NOT NULL DEFAULT '',
 created timestamptz DEFAULT now(),
 PRIMARY KEY(key,uid)
);
COMMIT;

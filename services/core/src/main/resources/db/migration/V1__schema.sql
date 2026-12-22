create table member (
    id   text primary key,
    name text not null
);

create table admin_user (
    email         text primary key,
    name          text not null,
    role          text not null check (role in ('editor', 'viewer')),
    password_hash text not null
);

create sequence survey_number;

create table survey (
    id           text primary key,
    slug         text not null unique,
    status       text not null default 'draft' check (status in ('draft', 'published', 'closed')),
    draft        jsonb not null,
    -- Goes up on every draft change, so publishing can tell if the draft it checked is still the current one.
    revision     int not null default 1,
    live_version int,
    created_at   timestamptz not null default now(),
    updated_at   timestamptz not null default now()
);

-- Published versions never change: responses keep pointing at the exact questions they answered.
create table survey_version (
    survey_id    text not null references survey,
    version      int not null,
    content      jsonb not null,
    published_at timestamptz not null default now(),
    primary key (survey_id, version)
);

alter table survey add foreign key (id, live_version) references survey_version (survey_id, version);

-- One row per quota. Submits lock it, so parallel submits can't both take the last place.
create table quota_counter (
    survey_id    text not null references survey,
    quota_id     text not null,
    completed    int not null default 0,
    screened_out int not null default 0,
    primary key (survey_id, quota_id)
);

create sequence response_number start 1000;

create table response (
    id         bigint primary key default nextval('response_number'),
    survey_id  text not null,
    version    int not null,
    member_id  text not null references member,
    state      text not null check (state in ('in_progress', 'completed', 'screened_out')),
    answers    jsonb not null default '{}',
    quota_ids  text[] not null default '{}',
    updated_at timestamptz not null default now(),
    foreign key (survey_id, version) references survey_version (survey_id, version),
    unique (survey_id, version, member_id)
);

-- Unfinished answers move along to a new version, so a member has at most one unfinished response per survey.
create unique index one_unfinished_response on response (survey_id, member_id) where state = 'in_progress';
create index response_newest_first on response (survey_id, updated_at desc, id desc);

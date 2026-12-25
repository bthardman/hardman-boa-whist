<script lang="ts">
  // Everyone's stats, how long they've lasted in The Run, and the recent games.
  import { createEventDispatcher, onMount } from 'svelte';
  import { BADGE_MIN_ROUNDS, badgesFor, usualBid, type BadgeId, type GameKind, type PersonStats, type StatsResponse } from '../../shared/stats';
  import { pictureForKey } from '../avatarUtils';
  import { profiles } from '../utils/profiles';
  import { profileIdOf } from '../../shared/players';
  import { fetchStats } from '../utils/statsApi';
  import RecentGames from './RecentGames.svelte';
  import Icon from './ui/Icon.svelte';
  import ShareButton from './ui/ShareButton.svelte';

  const dispatch = createEventDispatcher<{ close: void }>();
  /** Family stats and rivals: online games, or ones played in person and scored on the scoresheet. */
  export let where: 'family' | 'local' = 'family';
  const places = [
    { value: 'family', label: 'Online' },
    { value: 'local', label: 'In person' }
  ] as const;

  type Tab = 'family' | 'rivals' | 'run' | 'recent';
  const tabs: { value: Tab; label: string }[] = [
    { value: 'family', label: 'Family' },
    { value: 'rivals', label: 'Rivals' },
    { value: 'run', label: 'The Run' },
    { value: 'recent', label: 'Recent' }
  ];
  const BADGE_ICONS: Record<BadgeId, string> = {
    slider: '🛷',
    early: '🐦',
    lastHeart: '❤️',
    highCaller: '📈',
    zeroCaller: '0️⃣'
  };
  /** Which tab to open on. */
  export let tab: Tab = 'family';
  let data: StatsResponse | null = null;
  let failed = false;
  let expanded: string | null = null;

  onMount(async () => {
    try {
      data = await fetchStats();
    } catch {
      failed = true;
    }
  });

  /** Their name now if we know it, otherwise the one they last played under. */
  $: personName = (key: string) =>
    $profiles.find((p) => p.id === (profileIdOf(key) ?? key))?.name ?? data?.people.find((p) => p.key === key)?.name ?? key;
  $: personPicture = (key: string) => pictureForKey(key, personName(key), $profiles);

  const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '–');
  const winRate = (s: PersonStats) => (s.games ? s.wins / s.games : 0);
  /** Most wins first, then the best win rate, then the most games. */
  function ranked(stats: StatsResponse, kind: GameKind) {
    return stats.people
      .flatMap((p) => {
        const s = p[kind];
        return s ? [{ key: p.key, s }] : [];
      })
      .sort((a, b) => b.s.wins - a.s.wins || winRate(b.s) - winRate(a.s) || b.s.games - a.s.games);
  }
  $: rows = data && tab === 'family' ? ranked(data, where) : [];
  /** Head-to-head pairs, most games together first. */
  $: rivals = (data?.headToHead ?? [])
    .filter((r) => r.kind === where)
    .sort((x, y) => y.aWins + y.bWins + y.ties - (x.aWins + x.bWins + x.ties) || personName(x.a).localeCompare(personName(y.a)));

  /** The Run: the longest first. */
  $: runners = (data?.people ?? []).flatMap((p) => (p.runs ? [{ key: p.key, ...p.runs }] : [])).sort((a, b) => b.best - a.best || a.runs - b.runs);

  /** The list on screen, as a picture to send to people. */
  $: card =
    tab === 'run' && runners.length
      ? {
          title: 'The Run',
          subtitle: 'Most hands lasted',
          heroes: [],
          rows: runners.slice(0, 10).map((r, i) => ({ picture: personPicture(r.key), name: personName(r.key), value: `${r.best} ${r.best === 1 ? 'hand' : 'hands'}`, first: !i }))
        }
      : rows.length
        ? {
            title: 'Family stats',
            subtitle: where === 'local' ? 'Games played in person' : 'Games played online',
            heroes: [],
            rows: rows.slice(0, 10).map(({ key, s }, i) => ({ picture: personPicture(key), name: personName(key), value: `${s.wins} ${s.wins === 1 ? 'win' : 'wins'} of ${s.games}`, first: !i }))
          }
        : null;

  function close() {
    dispatch('close');
  }
  function onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') close();
  }
</script>

<svelte:window on:keydown={onKeydown} />

<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="stats-title">
  <button class="overlay-dismiss" type="button" aria-label="Close stats" on:click={close}></button>
  <div class="sheet stats">
    <header>
      <h3 id="stats-title">Stats</h3>
      <button class="close" type="button" aria-label="Close stats" on:click={close}><Icon name="close" /></button>
    </header>

    <div class="segmented" role="tablist" aria-label="Which stats">
      {#each tabs as t}
        <button type="button" role="tab" class:active={tab === t.value} aria-selected={tab === t.value} on:click={() => (tab = t.value)}>
          {t.label}
        </button>
      {/each}
    </div>

    {#if data && (tab === 'family' || tab === 'rivals')}
      <div class="places" role="group" aria-label="Which games">
        {#each places as p}
          <button type="button" class:active={where === p.value} aria-pressed={where === p.value} on:click={() => (where = p.value)}>{p.label}</button>
        {/each}
      </div>
    {/if}

    {#if failed}
      <p class="note">Stats aren't available right now.</p>
    {:else if !data}
      <p class="note">Loading…</p>
    {:else if tab === 'recent'}
      {#if !data.recent.length}
        <p class="note">No games yet. Finish a game and it'll appear here.</p>
      {:else}
        <RecentGames games={data.recent} />
      {/if}
    {:else if tab === 'rivals'}
      {#if !rivals.length}
        <p class="note">Head-to-head records appear once two family members have finished a game together.</p>
      {:else}
        <p class="note small">Who finished higher in the {where === 'local' ? 'in-person' : 'online'} games they played together.</p>
        <ol class="rivals">
          {#each rivals as r (r.a + r.b)}
            <li>
              <span class="side" class:leads={r.aWins > r.bWins}>
                <img src={personPicture(r.a)} alt="" />
                <span>{personName(r.a)}</span>
              </span>
              <span class="score num">{r.aWins} – {r.bWins}</span>
              <span class="side right" class:leads={r.bWins > r.aWins}>
                <span>{personName(r.b)}</span>
                <img src={personPicture(r.b)} alt="" />
              </span>
              {#if r.ties}<span class="ties">{r.ties} {r.ties === 1 ? 'tie' : 'ties'}</span>{/if}
            </li>
          {/each}
        </ol>
      {/if}
    {:else if tab === 'run'}
      {#if runners.length}
        <ol class="runners">
          {#each runners as r (r.key)}
            <li>
              <img src={personPicture(r.key)} alt="" />
              <strong>{personName(r.key)}</strong>
              <span class="sub">{r.runs} {r.runs === 1 ? 'run' : 'runs'}</span>
              <span class="hands"><span class="num">{r.best}</span> {r.best === 1 ? 'hand' : 'hands'}</span>
            </li>
          {/each}
        </ol>
      {:else}
        <p class="note">No runs yet. Press Play when you’re on your own at the table, and see how many hands you can last.</p>
      {/if}
    {:else if !rows.length}
      <p class="note">
        {where === 'local' ? 'No in-person games yet. Playing with real cards? Keep score on the Scoresheet and finished games show up here.' : 'No online family games yet. Finish a game and it shows up here.'}
      </p>
    {:else}
      <ol class="people">
        {#each rows as { key, s }, i (key)}
          {@const badges = badgesFor(s)}
          {@const usual = usualBid(s)}
          <li>
            <button type="button" class="person" aria-expanded={expanded === key} on:click={() => (expanded = expanded === key ? null : key)}>
              <span class="rank num">{i + 1}</span>
              <img src={personPicture(key)} alt="" />
              <span class="who">
                <strong>{personName(key)}</strong>
                <span class="sub">{s.wins} {s.wins === 1 ? 'win' : 'wins'} · {s.games} {s.games === 1 ? 'game' : 'games'}</span>
              </span>
              <span class="headline">
                <span class="big num">{pct(s.wins, s.games)}</span>
                <span class="sub">won</span>
              </span>
            </button>
            {#if badges.length || usual !== null}
              <ul class="badges" aria-label="Badges">
                {#each badges as b (b.id)}
                  <li class="badge {b.id}"><span aria-hidden="true">{BADGE_ICONS[b.id]}</span> {b.label}</li>
                {/each}
                {#if usual !== null}<li class="badge usual">Usually bids {usual}</li>{/if}
              </ul>
            {/if}
            {#if expanded === key}
              <ul class="explain">
                {#each badges as b (b.id)}
                  <li><strong>{BADGE_ICONS[b.id]} {b.label}:</strong> {b.detail}.</li>
                {:else}
                  <li>
                    {s.rounds < BADGE_MIN_ROUNDS
                      ? `Badges appear after ${BADGE_MIN_ROUNDS} rounds (${s.rounds} so far).`
                      : 'No badges yet: nothing they do much more than everyone else.'}
                  </li>
                {/each}
              </ul>
            {/if}
          </li>
        {/each}
      </ol>
    {/if}
    {#if card}<div class="send"><ShareButton {card} /></div>{/if}
  </div>
</div>

<style>
  .send {
    display: grid;
    margin-top: 0.9rem;
  }
  .runners {
    display: grid;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .runners li {
    display: grid;
    grid-template-columns: 34px 1fr auto auto;
    align-items: center;
    gap: 0.7rem;
    padding: 0.35rem 0.9rem 0.35rem 0.6rem;
    border-radius: 12px;
    background: white;
  }
  .runners img {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    object-fit: cover;
  }
  .hands .num {
    font-size: 1.5rem;
    line-height: 1;
  }
  .stats {
    width: min(100%, 520px);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 0.8rem;
  }
  .close {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--ink-soft);
    cursor: pointer;
  }
  .close:hover {
    background: var(--paper-line);
  }
  /* Same look as the settings sheet's choices. */
  .segmented {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 4px;
    padding: 4px;
    border-radius: 12px;
    background: #e4ebf2;
    margin-bottom: 0.9rem;
  }
  .segmented button {
    min-height: 40px;
    border: 0;
    border-radius: 9px;
    background: transparent;
    color: var(--ink-soft);
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 1.1rem;
    line-height: 1.05;
    cursor: pointer;
  }
  .segmented button.active {
    background: var(--ink);
    color: var(--ice);
    box-shadow: 0 2px 6px rgba(14, 34, 53, 0.3);
  }
  .places {
    display: flex;
    justify-content: center;
    gap: 6px;
    margin: -0.2rem 0 0.8rem;
  }
  .places button {
    min-height: 36px;
    padding: 0 1rem;
    border: 1.5px solid var(--paper-line);
    border-radius: 999px;
    background: none;
    color: var(--ink-soft);
    font-weight: 700;
    font-size: 0.92rem;
    cursor: pointer;
  }
  .places button.active {
    border-color: var(--ink);
    color: var(--ink);
    background: white;
  }
  .note {
    margin: 0.5rem 0;
    color: var(--ink-soft);
  }
  .people {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 6px;
  }
  .people > li {
    border-radius: 12px;
    background: white;
    box-shadow: inset 0 0 0 1px var(--paper-line);
  }
  .person {
    width: 100%;
    display: grid;
    grid-template-columns: 1.4rem 40px 1fr auto;
    align-items: center;
    gap: 0.6rem;
    padding: 0.5rem 0.7rem 0.5rem 0.5rem;
    border: 0;
    background: none;
    color: var(--ink);
    text-align: left;
    cursor: pointer;
  }
  .rank {
    color: var(--ink-soft);
    text-align: center;
  }
  .person img {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    object-fit: cover;
    border: 2px solid white;
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
  }
  .who {
    display: grid;
    min-width: 0;
  }
  .sub {
    color: var(--ink-soft);
    font-size: 0.88rem;
  }
  .headline {
    display: grid;
    justify-items: end;
    line-height: 1;
  }
  .big {
    font-size: 1.6rem;
  }
  .badges {
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    margin: -0.15rem 0 0;
    /* Lined up under the name, past the rank and picture. */
    padding: 0 0.7rem 0.6rem calc(0.5rem + 1.4rem + 40px + 1.2rem);
  }
  .badge {
    padding: 0.1rem 0.55rem;
    border-radius: 999px;
    background: #fff1d6;
    color: #7a4b00;
    font-size: 0.82rem;
    font-weight: 700;
    white-space: nowrap;
  }
  .badge.usual {
    background: #e4ebf2;
    color: var(--ink-soft);
  }
  .explain {
    margin: 0;
    padding: 0 0.9rem 0.8rem calc(0.5rem + 1.4rem + 40px + 1.2rem);
    display: grid;
    gap: 0.3rem;
    color: var(--ink-soft);
    font-size: 0.9rem;
    list-style: none;
  }
  .explain strong {
    color: var(--ink);
  }
  .note.small {
    margin-top: 0;
    font-size: 0.9rem;
  }
  .rivals {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 6px;
  }
  .rivals li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 0.6rem;
    padding: 0.5rem 0.7rem;
    border-radius: 12px;
    background: white;
    box-shadow: inset 0 0 0 1px var(--paper-line);
  }
  .side {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    min-width: 0;
    color: var(--ink-soft);
    font-weight: 600;
  }
  .side.right {
    justify-content: flex-end;
  }
  .side.leads {
    color: var(--ink);
    font-weight: 800;
  }
  .side span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .side img {
    width: 30px;
    height: 30px;
    border-radius: 50%;
    object-fit: cover;
    flex: 0 0 auto;
  }
  .rivals .score {
    font-size: 1.3rem;
    white-space: nowrap;
    text-align: center;
  }
  .ties {
    grid-column: 1 / -1;
    justify-self: center;
    margin-top: -0.3rem;
    color: var(--ink-soft);
    font-size: 0.8rem;
  }
  /* Narrow phones: less indent for the badges, and names without pictures in Rivals so they fit. */
  @media (max-width: 420px) {
    .badges,
    .explain {
      padding-left: 0.8rem;
    }
    .side img {
      display: none;
    }
  }
</style>

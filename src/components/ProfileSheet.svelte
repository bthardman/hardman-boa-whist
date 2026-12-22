<script lang="ts">
  // Who uses this device: asked once, then remembered. Also where you change your photo or name,
  // sit out, or hand the device to someone else.
  import { createEventDispatcher, tick } from 'svelte';
  import { gameState } from '../store';
  import { MAX_GUEST_NAME_LENGTH, cleanGuestName, isFamilyFace, profileKey } from '../../shared/players';
  import type { ProfileChange } from '../../shared/profiles';
  import { familyFaces, getPlayerName } from '../avatarData';
  import { guestAvatarUrl, pictureForKey } from '../avatarUtils';
  import { isElsewhere, me, nameOfMe, samePerson, sittingOut, type Me } from '../utils/me';
  import { PROBLEM_TEXT, deleteProfile, passcode, profiles, refreshProfiles, saveProfile, type Problem } from '../utils/profiles';
  import { showToast } from '../utils/toast';
  import PhotoCutter from './PhotoCutter.svelte';
  import Icon from './ui/Icon.svelte';

  const dispatch = createEventDispatcher<{ close: void; guest: void }>();
  type View = 'me' | 'who' | 'passcode' | 'new' | 'photo';
  let view: View = $me ? 'me' : 'who';
  /** Where to go once the passcode has been accepted. */
  let next: View = 'new';
  let problem: Problem | null = null;
  let busy = false;

  const close = () => dispatch('close');
  function go(to: View) {
    problem = null;
    confirmingDelete = false;
    view = to;
  }
  /** Changing or making profiles needs the family passcode, once per device. */
  function goWithPasscode(to: View) {
    next = to;
    go($passcode ? to : 'passcode');
  }
  const focus = (node: HTMLElement) => void tick().then(() => node.focus());

  // ---- Who's this? ----
  type Tile = { who: Me; key: string; name: string };
  $: tiles = [
    ...familyFaces.map((face): Tile => ({
      who: { kind: 'family', avatar: face, picture: $profiles.find((p) => p.id === face)?.picture ?? undefined },
      key: face,
      name: getPlayerName(face)
    })),
    ...$profiles
      .filter((p) => !isFamilyFace(p.id))
      .map((p): Tile => ({ who: { kind: 'profile', id: p.id, name: p.name, picture: p.picture ?? undefined }, key: profileKey(p.id), name: p.name }))
  ];
  function choose({ who, name }: Tile) {
    if (isElsewhere(who, $gameState)) {
      showToast(`${name} is already at the table on another device.`);
      return;
    }
    become(who);
  }
  function become(who: Me) {
    me.set(who);
    sittingOut.set(false);
    close();
  }

  // ---- Passcode ----
  let code = '';
  async function checkPasscode() {
    if (!code.trim() || busy) return;
    busy = true;
    const known = $profiles.length;
    problem = await refreshProfiles(code.trim());
    busy = false;
    if (problem) return;
    // They may have made a profile on another device already: show those first.
    if (next === 'new' && $profiles.filter((p) => !isFamilyFace(p.id)).length > 0 && !known) go('who');
    else go(next);
  }

  // ---- Making and changing ----
  let name = '';
  let photo: string | null = null;
  let file: File | null = null;
  let backTo: View = 'me';
  $: cleanName = cleanGuestName(name);

  function pick(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) return;
    backTo = view;
    go('photo');
  }
  async function save(change: ProfileChange): Promise<Me | null> {
    if (busy) return null;
    busy = true;
    problem = null;
    const result = await saveProfile(change);
    busy = false;
    if (typeof result !== 'string') {
      const picture = result.picture ?? undefined;
      return isFamilyFace(result.id) ? { kind: 'family', avatar: result.id, picture } : { kind: 'profile', id: result.id, name: result.name, picture };
    }
    if (result === 'wrong-passcode') {
      next = view === 'photo' ? backTo : view;
      view = 'passcode';
    } else if (view === 'photo') view = backTo;
    problem = result;
    return null;
  }
  async function make() {
    if (!cleanName) return;
    const who = await save({ name: cleanName, picture: photo ?? undefined });
    if (who) become(who);
  }
  const myId = (who: Me) => (who.kind === 'family' ? who.avatar : who.kind === 'profile' ? who.id : undefined);
  async function change(what: ProfileChange) {
    if (!$me) return;
    const who = await save({ ...what, id: myId($me) });
    if (!who) return;
    me.set(who);
    go('me');
  }
  function onCut(picture: string) {
    if (backTo === 'new') {
      photo = picture;
      go('new');
    } else void change({ picture });
  }
  function onBadPhoto() {
    go(backTo);
    problem = 'bad-picture';
  }

  let confirmingDelete = false;
  async function remove() {
    if ($me?.kind !== 'profile' || busy) return;
    busy = true;
    problem = await deleteProfile($me.id);
    busy = false;
    if (problem) return;
    me.set(null);
    go('who');
  }

  let editingName = false;
  function startName() {
    if (!$passcode) return goWithPasscode('me');
    name = $me ? nameOfMe($me) : '';
    editingName = true;
  }
  async function saveName() {
    if (!cleanName) return;
    await change({ name: cleanName });
    if (!problem) editingName = false;
  }

  $: myKey = $me?.kind === 'family' ? $me.avatar : $me?.kind === 'profile' ? profileKey($me.id) : 'guest:';
  $: title = view === 'who' ? "Who's this?" : view === 'passcode' ? 'Family passcode' : view === 'new' ? 'New profile' : view === 'photo' ? 'Fit your face' : 'You';
</script>

<svelte:window on:keydown={(e) => e.key === 'Escape' && close()} />

<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="profile-title">
  <button class="overlay-dismiss" type="button" aria-label="Close" on:click={close}></button>
  <div class="sheet profile {view}">
    <header>
      <h3 id="profile-title">{title}</h3>
      <button class="close" type="button" aria-label="Close" on:click={close}><Icon name="close" /></button>
    </header>

    {#if view === 'who'}
      <p class="intro">Tap yourself. This device will remember you.</p>
      <ul class="people">
        {#each tiles as t (t.key)}
          {@const here = isElsewhere(t.who, $gameState)}
          <li>
            <button type="button" class="person" class:mine={samePerson(t.who, $me)} class:busy={here} data-avatar={t.key} on:click={() => choose(t)}>
              <img src={pictureForKey(t.key, t.name, $profiles)} alt="" />
              <span>{t.name}</span>
              {#if here}<small>Here</small>{/if}
            </button>
          </li>
        {/each}
      </ul>
      <div class="choices">
        <button class="btn btn-ghost" type="button" on:click={() => goWithPasscode('new')}><Icon name="plus" size={20} /> I'm not here</button>
        <button class="btn btn-ghost" type="button" on:click={() => dispatch('guest')}>Just visiting</button>
      </div>
    {:else if view === 'passcode'}
      <form on:submit|preventDefault={checkPasscode}>
        <p class="intro">Profiles are just for the family, so this is needed once on each device. Ask whoever set up the game if you don't know it.</p>
        <label class="field">
          <span>Passcode</span>
          <input bind:value={code} use:focus autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="go" />
        </label>
        {#if problem}<p class="problem" role="alert">{PROBLEM_TEXT[problem]}</p>{/if}
        <button class="btn btn-primary btn-block" type="submit" disabled={!code.trim() || busy}>{busy ? 'Checking…' : 'Continue'}</button>
      </form>
    {:else if view === 'photo' && file}
      <PhotoCutter {file} {busy} on:cut={(e) => onCut(e.detail)} on:cancel={() => go(backTo)} on:bad={onBadPhoto} />
    {:else if view === 'new'}
      <form on:submit|preventDefault={make}>
        <div class="portrait"><img src={photo ?? guestAvatarUrl(name.trim() || '?')} alt="" /></div>
        <div class="choices">
          <label class="btn btn-ghost only-touch"><Icon name="camera" size={20} /> Take a photo<input class="visually-hidden" type="file" accept="image/*" capture="user" on:change={pick} /></label>
          <label class="btn btn-ghost"><Icon name="image" size={20} /> Choose a photo<input class="visually-hidden" type="file" accept="image/*" on:change={pick} /></label>
        </div>
        <label class="field">
          <span>Your name</span>
          <input bind:value={name} maxlength={MAX_GUEST_NAME_LENGTH} autocomplete="given-name" autocapitalize="words" enterkeyhint="done" />
        </label>
        {#if problem}
          <p class="problem" role="alert">{PROBLEM_TEXT[problem]}</p>
        {:else if name.trim() && !cleanName}
          <p class="problem">Up to {MAX_GUEST_NAME_LENGTH} letters or numbers, and not a name already in the family pictures.</p>
        {/if}
        <button class="btn btn-primary btn-block" type="submit" disabled={!cleanName || busy}>{busy ? 'Saving…' : 'Join the table'}</button>
      </form>
    {:else if $me}
      <div class="portrait"><img src={pictureForKey(myKey, nameOfMe($me), $profiles)} alt="" /></div>
      {#if editingName}
        <form class="rename" on:submit|preventDefault={saveName}>
          <input bind:value={name} use:focus aria-label="Your name" maxlength={MAX_GUEST_NAME_LENGTH} autocapitalize="words" enterkeyhint="done" />
          <button class="btn btn-primary" type="submit" disabled={!cleanName || busy}>Save</button>
        </form>
      {:else}
        <p class="my-name">
          {nameOfMe($me)}
          {#if $me.kind === 'profile'}<button type="button" class="link" on:click={startName}>Change</button>{/if}
        </p>
      {/if}
      {#if problem}<p class="problem" role="alert">{PROBLEM_TEXT[problem]}</p>{/if}
      {#if $me.kind === 'guest'}
        <p class="intro centre">You're visiting, so this device won't remember you.</p>
      {:else if $passcode}
        <div class="choices">
          <label class="btn btn-ghost only-touch"><Icon name="camera" size={20} /> Take a photo<input class="visually-hidden" type="file" accept="image/*" capture="user" disabled={busy} on:change={pick} /></label>
          <label class="btn btn-ghost"><Icon name="image" size={20} /> Choose a photo<input class="visually-hidden" type="file" accept="image/*" disabled={busy} on:change={pick} /></label>
        </div>
      {:else}
        <div class="choices"><button class="btn btn-ghost" type="button" on:click={() => goWithPasscode('me')}><Icon name="camera" size={20} /> Change photo</button></div>
      {/if}
      <div class="choices">
        {#if $sittingOut}
          <button class="btn btn-ghost" type="button" on:click={() => { sittingOut.set(false); close(); }}>Join the table</button>
        {:else}
          <button class="btn btn-ghost" type="button" on:click={() => { sittingOut.set(true); close(); }}>Sit out</button>
        {/if}
        <button class="btn btn-ghost" type="button" on:click={() => go('who')}><Icon name="swap" size={20} /> Not {nameOfMe($me)}?</button>
      </div>
      {#if $me.kind !== 'guest'}
        <p class="small-print">
          {#if $me.picture}
            <button type="button" class="link" disabled={busy} on:click={() => change({ picture: null })}>Remove my photo</button>
          {/if}
          {#if $me.kind === 'profile'}
            {#if confirmingDelete}
              Delete {$me.name}'s profile for everyone? <button type="button" class="link danger" disabled={busy} on:click={remove}>Yes, delete</button>
              <button type="button" class="link" on:click={() => (confirmingDelete = false)}>Keep it</button>
            {:else}
              <button type="button" class="link" on:click={() => (confirmingDelete = true)}>Delete my profile</button>
            {/if}
          {/if}
        </p>
      {/if}
    {/if}
  </div>
</div>

<style>
  .profile {
    width: min(100%, 440px);
  }
  .profile.who {
    width: min(100%, 560px);
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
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
  .intro {
    margin: 0.3rem 0 0.9rem;
    color: var(--ink-soft);
  }
  .centre {
    text-align: center;
  }
  .people {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.6rem 0.5rem;
  }
  .person {
    position: relative;
    display: grid;
    justify-items: center;
    gap: 0.25rem;
    width: 100%;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink);
    font-family: var(--font-display);
    font-weight: 700;
    font-size: 1.1rem;
    line-height: 1.1;
    cursor: pointer;
    touch-action: manipulation;
  }
  .person img {
    width: min(100%, 84px, 15dvh);
    aspect-ratio: 1;
    border-radius: 28%;
    object-fit: cover;
    background: linear-gradient(160deg, var(--felt-light), var(--felt-deep));
    transition: transform 160ms var(--ease-out);
  }
  .person > span {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .person:hover img {
    transform: translateY(-2px);
  }
  .person.mine img {
    box-shadow: 0 0 0 4px var(--ice-strong);
  }
  .person.busy img {
    filter: grayscale(1) brightness(0.7);
  }
  .person small {
    position: absolute;
    top: -4px;
    padding: 0.05rem 0.5rem;
    border-radius: 999px;
    background: #5d7186;
    color: white;
    font-size: 0.85rem;
  }
  .choices {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 0.8rem;
  }
  .choices .btn {
    flex: 1 1 auto;
    min-height: 46px;
    padding: 0 0.8rem;
    font-size: 1.1rem;
    white-space: nowrap;
  }
  label.btn:focus-within {
    outline: 3px solid var(--ice-strong);
    outline-offset: 2px;
  }
  /* Computers have no camera button: choosing a photo is the way there. */
  @media (hover: hover) and (pointer: fine) {
    .only-touch {
      display: none;
    }
  }
  .portrait {
    display: grid;
    place-items: center;
  }
  .portrait img {
    width: min(132px, 22dvh);
    aspect-ratio: 1;
    border-radius: 28%;
    object-fit: cover;
    background: linear-gradient(160deg, var(--felt-light), var(--felt-deep));
  }
  .my-name {
    margin: 0.5rem 0 0;
    text-align: center;
    font-family: var(--font-display);
    font-weight: 800;
    font-size: 1.6rem;
    line-height: 1.1;
  }
  .my-name .link {
    font-family: var(--font-body);
    font-size: 0.95rem;
  }
  .rename {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 8px;
    margin-top: 0.7rem;
  }
  .field {
    display: grid;
    gap: 0.35rem;
    margin-top: 0.8rem;
    font-weight: 700;
  }
  .field input,
  .rename input {
    width: 100%;
    min-width: 0;
    min-height: 48px;
    padding: 0 0.9rem;
    border: 1.5px solid var(--paper-line);
    border-radius: 12px;
    background: white;
    color: var(--ink);
    font: inherit;
    font-weight: 600;
    font-size: 1.1rem;
  }
  .field input:focus,
  .rename input:focus {
    outline: none;
    border-color: var(--ice-strong);
    box-shadow: 0 0 0 3px var(--ice-dim);
  }
  .problem {
    margin: 0.6rem 0 0;
    color: #a5202f;
    font-size: 0.95rem;
  }
  .btn-block {
    margin-top: 1rem;
  }
  .link {
    padding: 0.35rem 0.3rem;
    border: 0;
    background: none;
    color: #1f6f95;
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }
  .link.danger {
    color: #a5202f;
  }
  .small-print {
    margin: 0.7rem 0 0;
    text-align: center;
    color: var(--ink-soft);
    font-size: 0.95rem;
  }
  /* Sideways phones: the picture beside everything else, so nothing needs scrolling. */
  @media (orientation: landscape) and (max-height: 520px) {
    .profile,
    .profile.who {
      width: min(100%, 640px);
      max-height: calc(100dvh - 12px);
      padding: 0.6rem 1.1rem 0.9rem;
    }
    .profile.me,
    .profile.new form {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      column-gap: 1.2rem;
    }
    .profile.me > :global(*),
    .profile.new form > :global(*) {
      grid-column: 2;
    }
    .profile.me header {
      grid-column: 1 / -1;
    }
    .profile.me .portrait,
    .profile.new form .portrait {
      grid-column: 1;
      grid-row: 2 / span 8;
      align-self: center;
    }
    .profile.new form .portrait {
      grid-row: 1 / span 8;
    }
    .portrait img {
      width: min(120px, 30dvh);
    }
    .people {
      grid-template-columns: repeat(8, minmax(0, 1fr));
      gap: 0.4rem;
    }
    .person {
      font-size: 0.95rem;
    }
    .intro {
      margin: 0 0 0.4rem;
      font-size: 0.92rem;
      line-height: 1.3;
    }
    .my-name {
      margin: 0;
      font-size: 1.4rem;
      text-align: left;
    }
    .choices {
      margin-top: 0.45rem;
    }
    .choices .btn {
      min-height: 42px;
      padding: 0 0.6rem;
      font-size: min(1.1rem, 17px);
    }
    .field {
      margin-top: 0.4rem;
      gap: 0.15rem;
    }
    .field input {
      min-height: 42px;
    }
    .btn-block {
      margin-top: 0.6rem;
      min-height: 44px;
    }
    .small-print {
      margin-top: 0.2rem;
      text-align: left;
      font-size: 0.88rem;
    }
  }
</style>

<script lang="ts">
  // Turns a result into a picture and shares it. The picture's drawn ahead of time, because phones only
  // open their share menu straight after a tap.
  import { onDestroy } from 'svelte';
  import { drawCard, sharePicture, type ShareCard } from '../../utils/shareCard';
  import { showToast } from '../../utils/toast';
  import Icon from './Icon.svelte';

  export let card: ShareCard;
  let picture: Promise<Blob> | null = null;
  let drawn = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  $: draw(card);
  function draw(next: ShareCard) {
    const print = JSON.stringify(next);
    if (print === drawn) return;
    drawn = print;
    picture = null;
    clearTimeout(timer);
    timer = setTimeout(prepare, 700); // once the screen's settled
  }
  function prepare(): Promise<Blob> {
    picture ??= drawCard(card);
    picture.catch(() => (picture = null));
    return picture;
  }
  onDestroy(() => clearTimeout(timer));

  let busy = false;
  async function share() {
    if (busy) return;
    busy = true;
    try {
      if ((await sharePicture(await prepare())) === 'saved') showToast('Picture saved to your downloads.');
    } catch {
      showToast("Couldn't make the picture. Try again.", 'error');
    }
    busy = false;
  }
</script>

<button type="button" class="btn btn-ghost share" on:click={share}><Icon name="share" size={20} /> Share</button>

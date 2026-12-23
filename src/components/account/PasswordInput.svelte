<script lang="ts">
  // Pole pro heslo s tlačítkem „Ukázat“ (na telefonu se heslo špatně píše naslepo).
  let {
    value = $bindable(''),
    label,
    autocomplete,
    name,
    id,
  }: { value?: string; label: string; autocomplete: 'current-password' | 'new-password'; name: string; id: string } = $props();
  let shown = $state(false);
</script>

<div class="field">
  <label for={id}>{label}</label>
  <div class="pw">
    <input
      {id}
      {name}
      type={shown ? 'text' : 'password'}
      {autocomplete}
      autocapitalize="off"
      spellcheck="false"
      maxlength="200"
      required
      bind:value
    />
    <button
      type="button"
      class="toggle"
      aria-pressed={shown}
      aria-label="Ukázat heslo"
      aria-controls={id}
      onclick={() => (shown = !shown)}>{shown ? 'Skrýt' : 'Ukázat'}</button
    >
  </div>
</div>

<style>
  .field {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.3rem;
  }
  label {
    font-weight: 600;
    font-size: var(--fs-base);
  }
  .pw {
    display: flex;
    gap: 0.4rem;
  }
  .pw input {
    flex: 1;
    min-width: 0;
  }
  .toggle {
    flex: none;
    font-size: var(--fs-sm);
    padding-inline: 0.7rem;
  }
</style>

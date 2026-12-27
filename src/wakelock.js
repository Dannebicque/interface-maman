// Garde l'écran allumé tant que la tablette est branchée.
export async function keepAwakeOnPower() {
  if (!('wakeLock' in navigator)) return;
  const battery = await navigator.getBattery?.().catch(() => null);
  let lock = null;
  let asking = false;

  const update = async () => {
    const wanted = !document.hidden && (battery?.charging ?? true);
    if (wanted && (!lock || lock.released) && !asking) {
      asking = true;
      lock = await navigator.wakeLock.request('screen').catch(() => null);
      asking = false;
    } else if (!wanted && lock) {
      await lock.release();
      lock = null;
    }
  };

  document.addEventListener('visibilitychange', update);
  battery?.addEventListener('chargingchange', update);
  await update();
}

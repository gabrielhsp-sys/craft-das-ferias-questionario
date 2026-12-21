// Garante no cliente (apos qualquer ordem de inicializacao de mods) que o provider
// curiosInventory do Blood Magic nao lance NoSuchElementException ao morrer/renascer.
ClientEvents.loggedIn(() => {
  if (typeof global.craftFeriasPatchBloodMagicCurios === 'function') {
    global.craftFeriasPatchBloodMagicCurios()
  }
})

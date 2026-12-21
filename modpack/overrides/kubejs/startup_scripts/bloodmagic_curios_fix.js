// Evita NoSuchElementException por frame no HUD do Blood Magic (CuriosCompat.getCuriosInventory)
// quando o jogador morre, renasce ou troca de dimensao sem capability Curios ativa.
const $BloodMagicAPI = Java.loadClass('wayoftime.bloodmagic.impl.BloodMagicAPI')
const $CuriosApi = Java.loadClass('top.theillusivec4.curios.api.CuriosApi')
const $NonNullList = Java.loadClass('net.minecraft.core.NonNullList')

function createEmptyItemList() {
  return $NonNullList.create ? $NonNullList.create() : $NonNullList.m_122779_()
}

function patchBloodMagicCuriosProvider() {
  try {
    const api = $BloodMagicAPI.INSTANCE
    const providers = api ? api.getInventoryProvider() : null
    if (!providers) return

    const current = providers.get('curiosInventory')
    if (!current) return
    if (global.__bmCuriosRegisteredProxy && current === global.__bmCuriosRegisteredProxy) {
      return
    }

    const original = current
    api.registerInventoryProvider('curiosInventory', function (player) {
      if (!player) return createEmptyItemList()
      try {
        const opt = $CuriosApi.getCuriosInventory(player).resolve()
        if (!opt || !opt.isPresent()) {
          return createEmptyItemList()
        }
        return original.apply(player)
      } catch (_err) {
        return createEmptyItemList()
      }
    })
    global.__bmCuriosRegisteredProxy = providers.get('curiosInventory')
  } catch (_e) {
    // Blood Magic ou Curios ausente
  }
}

global.craftFeriasPatchBloodMagicCurios = patchBloodMagicCuriosProvider

StartupEvents.postInit(() => {
  patchBloodMagicCuriosProvider()
})
